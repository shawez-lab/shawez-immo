/* L'estimation complète, de bout en bout, sur un site local (base D1 neuve, fausse boîte d'envoi) : dès qu'une demande
   est enregistrée, l'agence reçoit l'alerte avec le rappel d'agenda ; la page demande ensuite l'estimation complète
   (comme le fait /estimer/ dès que le résultat s'affiche) : le PDF est fait et rangé, le vendeur le reçoit, l'agence
   aussi, et rien ne part deux fois. Aucun réseau extérieur, aucune adresse réelle.
   Lancer depuis outils/tests-espace/ :  npm run test:node */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { demarrer, client } from './serveur-test.mjs';

const PORT = Number(process.env.EE_NODE_PORT || 8893);
let site, ferme, liens;
before(async () => {
  site = await demarrer({ port: PORT, variables: { HORLOGE_TEST: '1' } });
  // comme en production aujourd'hui : un service d'envoi qui n'écrit qu'à l'agence, et rien de plus
  ferme = await demarrer({ port: PORT + 4, variables: { HORLOGE_TEST: '1', RESEND_API_KEY: '', MAILER: 'factice' } });
  // un service d'envoi qui ne porte pas les pièces jointes (Worker d'envoi pas encore à jour) : les e-mails donnent un lien
  // sur ce site, la vue du ciel est lue auprès d'un service local qui répond à la place de l'IGN
  liens = await demarrer({ port: PORT + 8, variables: { HORLOGE_TEST: '1', PIECES_JOINTES: '0', VUE_DU_CIEL: 'locale' } });
});
after(async () => { for (const s of [site, ferme, liens]) if (s) await s.arreter(); });

const ADMIN = 'shawez@gravelin-immo.com';
let n = 0;
const emailTest = (p, domaine = 'exemple-test.fr') => `${p}.${Date.now().toString(36)}${(n++).toString(36)}@${domaine}`;
const cleNeuve = () => 'essai-' + crypto.randomUUID();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const DIJON = { type: 'appartement', adresse: '30 Rue Bannelier 21000 Dijon', code_postal: '21000', commune: 'Dijon', citycode: '21231', lat: 47.32396, lon: 5.03633, delai: 'asap', surface: 72, pieces: 3, chambres: 2, epoque: '1948-1974', etat: 'rafraichir', etage: 2, etages_immeuble: 4, balcon: true, prix_ideal: 260000 };
const STRASBOURG = { ...DIJON, adresse: '8 Rue du Dôme 67000 Strasbourg', code_postal: '67000', commune: 'Strasbourg', citycode: '67482', lat: 48.5839, lon: 7.7507 };
const FONDS = { type: 'autre', autre_type: 'commerce', adresse: '12 Rue Musette 21000 Dijon', code_postal: '21000', commune: 'Dijon', citycode: '21231', lat: 47.3232, lon: 5.0398, delai: '6mois', surface: 85, message: 'Restaurant de 40 couverts, bail renouvelé en 2024.' };
const demander = (c, reponses, email, plus = {}) => c.appel('/estimation', { corps: { reponses, consentement: true, duree: 60000, contact: { civilite: 'Mme', prenom: 'Lina', nom: 'Essai', email, telephone: '06 11 22 33 44' }, ...plus } });
const pour = (s, adresse) => s.boite.filter((m) => [].concat(m.to).includes(adresse));
async function courriers(s, adresse, nombre = 1) {
  for (let i = 0; i < 60 && pour(s, adresse).length < nombre; i++) await attendre(100);
  return pour(s, adresse);
}
const piece = (m, motif) => (m.attachments || []).find((a) => motif.test(a.filename));
const texteDe = (a) => Buffer.from(a.content, 'base64').toString('utf8');
const deplier = (ics) => ics.replace(/\r\n /g, '');

let ref, cle, lina, emailLina;

test('estimation à Dijon : le PDF est fait tout de suite, rangé dans le dossier et proposé à la page de résultat', async () => {
  lina = client(site.base); emailLina = emailTest('lina'); cle = cleNeuve();
  const e = await demander(lina, DIJON, emailLina, { cle });
  assert.equal(e._status, 201); assert.equal(e.resultat.fourchette, true);
  assert.equal(e.espace.lien, 'indisponible', 'le résultat n\'attend ni le PDF ni l\'e-mail');
  ref = e.reference;
  // la page demande l'estimation complète : PDF et e-mail au client se font dans cette seconde requête
  const s = await lina.appel('/estimation/suite', { corps: { cle, reference: ref } });
  assert.equal(s._status, 200); assert.equal(s.etat, 'faite');
  assert.equal(s.mail, 'envoye', 'la page n\'annonce l\'e-mail que s\'il est vraiment parti');
  assert.equal(s.resultat.bas, e.resultat.bas);
  assert.equal(s.pdf.nom, `Estimation Dijon ${ref}.pdf`);
  assert.ok(s.pdf.taille > 150000 && s.pdf.taille < 700000, `poids ${s.pdf.taille}`);
  assert.equal(s.pdf.lien, `/api/espace/estimation/pdf?cle=${cle}&reference=${ref}`);
  // le fichier, par le lien de la page : il s'ouvre dans le navigateur, sans session
  const r = await fetch(site.base + s.pdf.lien);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf');
  assert.match(r.headers.get('content-disposition'), /^inline; filename="Estimation Dijon E-/);
  assert.equal(r.headers.get('content-security-policy'), null); assert.equal(r.headers.get('x-robots-tag'), 'noindex');
  const octets = new Uint8Array(await r.arrayBuffer());
  assert.equal(octets.length, s.pdf.taille); assert.equal(Buffer.from(octets.subarray(0, 5)).toString('latin1'), '%PDF-');
  const lisible = Buffer.from(octets).toString('latin1');
  assert.match(lisible, /\/Type\/Pages\/Kids\[[^\]]+\]\/Count 10/, '10 pages');
  // « Choisir un créneau » mène à la page /visite/ de ce dossier, sans connexion ; pas de vue du ciel quand elle est coupée
  assert.ok(lisible.includes(`/URI(${site.base}/visite/?c=${cle}&r=${ref})`), 'le lien du créneau porte la clé de la demande');
  assert.doesNotMatch(lisible, /\/Vue \d+ 0 R/);
  // dans l'espace du vendeur : le fichier y est, il peut l'ouvrir, pas le retirer
  const moi = await lina.appel('/moi');
  const fichiers = moi.demandes[0].fichiers.filter((f) => f.role === 'estimation');
  assert.equal(fichiers.length, 1); assert.equal(fichiers[0].depose_par, 'agence'); assert.equal(fichiers[0].nom, s.pdf.nom);
  const lu = await lina.appel('/fichier?id=' + fichiers[0].id, { brut: true });
  assert.equal(lu.status, 200); assert.match(lu.headers.get('content-disposition'), /^inline;/);
  assert.equal((await lina.appel('/fichier/supprimer', { corps: { id: fichiers[0].id } }))._status, 404, 'le vendeur ne retire pas un document de l\'agence');
});

test('le vendeur reçoit son estimation avec le PDF joint, écrite simplement', async () => {
  const [m] = await courriers(site, emailLina);
  assert.ok(m, 'e-mail au vendeur');
  assert.match(m.subject, /^Votre estimation : \d{3} \d{3} € – \d{3} \d{3} €$/);
  const pdf = piece(m, /\.pdf$/);
  assert.ok(pdf, 'PDF joint'); assert.equal(pdf.content_type, 'application/pdf');
  assert.match(pdf.filename, /^Estimation-Dijon-E-\d{8}-[A-F0-9]{6}\.pdf$/);
  assert.equal(Buffer.from(pdf.content, 'base64').subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal((m.attachments || []).length, 1, 'pas d\'invitation d\'agenda pour le vendeur');
  for (const t of ['Bonjour Lina,', 'Voici la première estimation de votre appartement, 30 Rue Bannelier 21000 Dijon.', 'ventes réelles autour de chez vous', 'Tout le détail est dans le PDF joint', 'indicative, à confirmer par une visite', 'avis de valeur détaillé', `Référence ${ref}`, 'Shawez Ali – Gravelin Immo\n07 67 57 92 28']) assert.ok(m.text.includes(t), t);
  const corps = m.text.slice(0, m.text.indexOf('Votre espace'));
  assert.doesNotMatch(corps, /[()]/, 'aucune parenthèse dans le texte');
  assert.doesNotMatch(m.text + m.html, /mandataire|gratuit|\bIA\b|intelligence artificielle/i);
  assert.match(m.html, /Ouvrir mon espace/); assert.match(m.html, /Tout le détail est dans le PDF joint/);
  // le créneau de la visite, d'un toucher : le lien de la page /visite/ de ce dossier, dans le texte et en bouton
  const visite = `${site.base}/visite/?c=${cle}&r=${ref}`;
  assert.ok(m.text.includes(`Pour choisir tout de suite le moment de la visite :\n${visite}\n`), 'le lien du créneau');
  assert.ok(m.html.includes(`href="${visite.replace(/&/g, '&amp;')}"`)); assert.match(m.html, /Choisir mon créneau de visite/);
});

test('l\'agence reçoit l\'alerte tout de suite, avec le rappel d\'agenda qui dit tout du dossier, puis le PDF dans le même fil', async () => {
  const recus = await courriers(site, ADMIN, 2);
  assert.equal(recus.length, 2, 'deux messages : l\'alerte, puis le PDF');
  const m = recus.find((x) => piece(x, /^invitation\.ics$/)), p = recus.find((x) => piece(x, /\.pdf$/));
  assert.ok(m, 'alerte à l\'agence'); assert.ok(p, 'PDF à l\'agence'); assert.notEqual(m, p);
  assert.ok(recus.indexOf(m) < recus.indexOf(p), 'l\'alerte part la première : elle n\'attend pas le PDF');
  assert.match(m.subject, /^Estimation Dijon — Mme Lina Essai — 06 11 22 33 44$/);
  assert.equal(p.subject, m.subject, 'même sujet : même fil dans la boîte');
  assert.equal(m.reply_to, emailLina); assert.equal(p.reply_to, emailLina);
  assert.equal(m.attachments.length, 1, 'l\'alerte ne porte que l\'invitation');
  assert.equal(p.attachments.length, 1, 'le second message ne porte que le PDF');
  assert.equal(piece(p, /\.pdf$/).content, piece((await courriers(site, emailLina))[0], /\.pdf$/).content, 'le même PDF que le vendeur');
  for (const t of ['Estimation complète : Le PDF suit dans un second message, sous le même sujet', '30 Rue Bannelier 21000 Dijon', '260 000 €', 'shawez-immo.com']) assert.ok(m.text.includes(t), t);
  for (const t of [`Estimation complète ${ref}`, 'Estimation complète : PDF joint à ce message', 'E-mail au client : Parti, avec le PDF', `${site.base}/admin/?q=${ref}`]) assert.ok(p.text.includes(t), t);
  assert.match(p.text, /Fourchette : \d{3} \d{3} € – \d{3} \d{3} €/);
  const inv = piece(m, /^invitation\.ics$/);
  assert.match(inv.content_type, /^text\/calendar; charset=utf-8; method=REQUEST$/);
  const ics = deplier(texteDe(inv));
  for (const l of ['METHOD:REQUEST', `UID:estimation-${ref}@shawez-immo.com`, 'LOCATION:30 Rue Bannelier 21000 Dijon', 'TRIGGER:PT0M']) assert.ok(ics.split('\r\n').includes(l), l);
  assert.match(ics, /SUMMARY:Rappeler Lina Essai : estimation Dijon \(\d{3} \d{3} € à \d{3} \d{3} €\)/);
  assert.match(ics, /ATTENDEE;[^:]*:mailto:shawez@gravelin-immo\.com/);
  const description = /DESCRIPTION:(.*)/.exec(ics)[1].replace(/\\n/g, '\n').replace(/\\([,;])/g, '$1');
  for (const t of ['QUI\nMme Lina Essai\n06 11 22 33 44\n' + emailLina, 'D\'OÙ\nEstimation en ligne sur shawez-immo.com', `Référence ${ref}.`, 'Prix en tête : 260 000 €.', 'LE BIEN\n', 'L\'ESTIMATION\n', 'ventes comparables',
    'À DIRE\nProposer la visite d\'estimation, offerte, sous 48 heures.', `LIENS\nDossier : ${site.base}/admin/?q=${ref}`, 'Estimation complète en PDF : dans le dossier']) assert.ok(description.includes(t), t);
  // le créneau : 15 minutes, jamais le week-end, entre 9 h et 19 h à Paris
  const debut = /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/.exec(ics), fin = /DTEND:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/.exec(ics);
  const date = (x) => new Date(Date.UTC(+x[1], x[2] - 1, +x[3], +x[4], +x[5], +x[6]));
  assert.equal(date(fin) - date(debut), 15 * 60000);
  const parties = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date(debut));
  assert.ok(!['Sat','Sun'].includes(parties.find((x) => x.type === 'weekday').value));
  const h = +parties.find((x) => x.type === 'hour').value;
  assert.ok(h >= 9 && h < 19, `heure du rappel : ${h} h`);
  assert.ok(date(debut) > Date.now() - 60000, 'un rappel à venir');
});

test('rien ne part deux fois : la page redemande, le formulaire est renvoyé, les tâches repassent', async () => {
  await attendre(400);
  const avant = site.boite.length;
  const s2 = await lina.appel('/estimation/suite', { corps: { cle, reference: ref } });
  assert.equal(s2.etat, 'faite'); assert.equal(s2.mail, 'envoye'); assert.ok(s2.pdf);
  const rejoue = await demander(lina, DIJON, emailLina, { cle });
  assert.equal(rejoue._status, 200); assert.equal(rejoue.rejoue, true); assert.equal(rejoue.reference, ref);
  const plusTard = new Date(Date.now() + 30 * 60000).toISOString();
  const t = await lina.appel('/taches?maintenant=' + encodeURIComponent(plusTard));
  assert.equal(t._status, 200); assert.equal(t.suites, 0);
  await attendre(600);
  assert.equal(site.boite.length, avant, 'aucun courrier de plus');
  assert.equal((await lina.appel('/moi')).demandes[0].fichiers.filter((f) => f.role === 'estimation').length, 1, 'un seul PDF');
});

test('le PDF ne s\'ouvre qu\'avec la clé de la demande', async () => {
  const autre = client(site.base);
  assert.equal((await autre.appel(`/estimation/pdf?reference=${ref}`))._status, 400);
  assert.equal((await autre.appel(`/estimation/pdf?cle=${cleNeuve()}&reference=${ref}`))._status, 404);
  assert.equal((await autre.appel(`/estimation/pdf?cle=${cle}&reference=E-20000101-ABCDEF`))._status, 404);
  assert.equal((await autre.appel('/estimation/suite', { corps: { cle: cleNeuve(), reference: ref } }))._status, 404);
  assert.equal((await autre.appel('/estimation/suite', { corps: { reference: ref } }))._status, 400);
  assert.equal((await autre.appel('/estimation/suite', { corps: { cle, reference: ref }, entetes: { Origin: 'https://ailleurs.example' } }))._status, 403);
});

test('adresse d\'essai (@test.invalid) : le PDF est fait, aucun courrier ne part, même pas l\'alerte', async () => {
  await attendre(300);
  const avant = site.boite.length, c = client(site.base), k = cleNeuve();
  const e = await demander(c, DIJON, emailTest('essai', 'test.invalid'), { cle: k });
  assert.equal(e._status, 201); assert.equal(e.espace.lien, 'indisponible');
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.mail, 'non'); assert.ok(s.pdf.taille > 150000);
  await attendre(600);
  assert.equal(site.boite.length, avant);
});

test('demande douteuse (champ leurre rempli) : ni PDF ni rappel, l\'alerte part marquée « à vérifier »', async () => {
  const c = client(site.base), k = cleNeuve(), email = emailTest('robot');
  const e = await demander(c, DIJON, email, { cle: k, ee_hp: 'http://spam.example' });
  assert.equal(e._status, 201);
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, null); assert.equal(s.pdf, null);
  assert.equal((await c.appel(`/estimation/pdf?cle=${k}&reference=${e.reference}`))._status, 404);
  for (let i = 0; i < 40 && !site.boite.some((m) => m.reply_to === email); i++) await attendre(100);
  const m = site.boite.find((x) => x.reply_to === email);
  assert.ok(m, 'alerte'); assert.match(m.subject, /^\[à vérifier\] Estimation Dijon/);
  assert.equal((m.attachments || []).length, 0);
  assert.equal(pour(site, email).length, 0, 'rien au « client »');
});

test('fonds de commerce : pas de fourchette, un PDF de 7 pages, et un courrier qui dit pourquoi', async () => {
  const c = client(site.base), k = cleNeuve(), email = emailTest('fonds');
  const e = await demander(c, FONDS, email, { cle: k });
  assert.equal(e._status, 201); assert.equal(e.resultat.fourchette, false); assert.equal(e.resultat.raison, 'type');
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.mail, 'envoye');
  const pdf = Buffer.from(await (await fetch(site.base + s.pdf.lien)).arrayBuffer()).toString('latin1');
  assert.match(pdf, /\/Type\/Pages\/Kids\[[^\]]+\]\/Count 7/);
  const [m] = await courriers(site, email);
  assert.equal(m.subject, 'Votre demande d\'estimation est bien arrivée');
  for (const t of ['J\'ai bien reçu votre demande pour votre bien, 12 Rue Musette 21000 Dijon.', 'Ce type de bien ne se calcule pas en ligne.', 'Le récapitulatif de votre demande est dans le PDF joint']) assert.ok(m.text.includes(t), t);
  assert.doesNotMatch(m.text, /\d{3} \d{3} €/, 'aucun prix dans le courrier');
  assert.ok(piece(m, /\.pdf$/));
  for (let i = 0; i < 40 && !site.boite.some((x) => x.reply_to === email); i++) await attendre(100);
  const ics = deplier(texteDe(piece(site.boite.find((x) => x.reply_to === email), /^invitation\.ics$/)));
  assert.match(ics, /SUMMARY:Rappeler Lina Essai : estimation Dijon\r\n/, 'pas de prix dans le titre du rappel');
  assert.match(ics, /Pas de fourchette automatique/); assert.match(ics, /Pas de chiffre envoyé/);
});

test('hors Côte-d\'Or, page fermée avant la fourchette : la reprise finit le travail, une seule fois', async () => {
  await attendre(300);
  const c = client(site.base), k = cleNeuve(), email = emailTest('alsace');
  const avant = site.boite.length;
  const e = await demander(c, STRASBOURG, email, { cle: k });
  assert.equal(e._status, 201); assert.equal(e.resultat.raison, 'calcul', 'la fourchette se calcule dans un second temps');
  // l'alerte part tout de suite, avec son rappel d'agenda ; rien au client tant que la fourchette n'est pas connue
  for (let i = 0; i < 40 && !site.boite.some((x) => x.reply_to === email); i++) await attendre(100);
  await attendre(400);
  assert.equal(site.boite.length, avant + 1, 'l\'alerte, et rien d\'autre');
  const alerte = site.boite.find((x) => x.reply_to === email);
  assert.match(alerte.text, /Hors Côte-d'Or : fourchette calculée dans la foulée/);
  assert.ok(piece(alerte, /^invitation\.ics$/)); assert.equal(alerte.attachments.length, 1);
  assert.match(deplier(texteDe(piece(alerte, /^invitation\.ics$/))), /Fourchette en cours de calcul/);
  assert.equal(pour(site, email).length, 0);
  const dans = (min) => '/taches?maintenant=' + encodeURIComponent(new Date(Date.now() + min * 60000).toISOString());
  assert.equal((await c.appel(dans(1))).suites, 0, 'la page a deux minutes pour finir elle-même');
  assert.equal((await c.appel(dans(10))).suites, 1);
  const [m] = await courriers(site, email);
  assert.equal(m.subject, 'Votre demande d\'estimation est bien arrivée');
  assert.match(m.text, /Dans votre secteur, l'État ne publie pas les prix des ventes/);
  assert.ok(piece(m, /\.pdf$/));
  // puis le PDF à l'agence, sous le même sujet
  for (let i = 0; i < 40 && site.boite.filter((x) => x.reply_to === email).length < 2; i++) await attendre(100);
  const pdfAgence = site.boite.filter((x) => x.reply_to === email)[1];
  assert.ok(piece(pdfAgence, /\.pdf$/)); assert.equal(pdfAgence.subject, alerte.subject);
  assert.match(pdfAgence.text, /Fourchette : Pas de fourchette automatique/);
  const total = site.boite.length;
  assert.equal((await c.appel(dans(20))).suites, 0);
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.resultat.raison, 'sans_dvf'); assert.ok(s.pdf);
  await attendre(500);
  assert.equal(site.boite.length, total, 'aucun courrier de plus');
});

test('hors Côte-d\'Or, second appel perdu : la page de résultat fait finir le calcul et reçoit le résultat', async () => {
  const c = client(site.base), k = cleNeuve(), email = emailTest('alsace2');
  const e = await demander(c, STRASBOURG, email, { cle: k });
  assert.equal(e.resultat.raison, 'calcul');
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.resultat.fourchette, false); assert.equal(s.resultat.raison, 'sans_dvf');
  assert.ok(s.pdf); assert.equal(s.mail, 'envoye');
  assert.equal((await courriers(site, email)).length, 1);
});

test('quand le site ne peut écrire qu\'à l\'agence : le PDF est fait, et le courrier du vendeur est gardé prêt au journal', async () => {
  const c = client(ferme.base), k = cleNeuve(), email = emailTest('ferme');
  const e = await demander(c, DIJON, email, { cle: k });
  assert.equal(e._status, 201); assert.equal(e.espace.lien, 'indisponible', 'la page ne promet pas d\'e-mail');
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.mail, 'indisponible'); assert.ok(s.pdf.taille > 150000);
  assert.equal(pour(ferme, email).length, 0);
  // le journal du dossier, lu dans la base locale
  const dossier = join(ferme.etat, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const fichier = readdirSync(dossier).find((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  const sqlite = new DatabaseSync(join(dossier, fichier), { readOnly: true });
  const ligne = sqlite.prepare("SELECT e.detail, e.par FROM evenements e JOIN demandes d ON d.id = e.demande_id WHERE d.reference = ? AND e.type = 'suite_estimation'").all(e.reference);
  const pdf = sqlite.prepare("SELECT COUNT(*) AS n FROM evenements e JOIN demandes d ON d.id = e.demande_id WHERE d.reference = ? AND e.type = 'estimation_pdf'").get(e.reference).n;
  sqlite.close();
  assert.equal(ligne.length, 1); assert.equal(pdf, 1); assert.equal(ligne[0].par, 'systeme');
  const d = JSON.parse(ligne[0].detail);
  assert.equal(d.mail_client, 'indisponible'); assert.ok(d.pdf);
  assert.equal(d.courrier.a, email); assert.equal(d.courrier.pdf, `Estimation Dijon ${e.reference}.pdf`);
  assert.match(d.courrier.sujet, /^Votre estimation : \d{3} \d{3} € – \d{3} \d{3} €$/);
  for (const t of ['Bonjour Lina,', 'Tout le détail est dans le PDF joint', 'Je vous appelle pour en parler.', `Référence ${e.reference}`]) assert.ok(d.courrier.texte.includes(t), t);
  assert.doesNotMatch(d.courrier.texte, /mon-espace/, 'pas de renvoi vers l\'espace : sans e-mail du site, le vendeur n\'y recevrait pas son lien');
  assert.ok(d.courrier.texte.endsWith('Shawez\n07 67 57 92 28'), 'signature nue, comme un mail écrit de sa boîte');
  assert.doesNotMatch(d.courrier.texte, /lien=|[()]/, 'ni lien de connexion ni parenthèse');
  assert.deepEqual(d.courrier.texte.match(/https?:\S+/g), [`${ferme.base}/visite/?c=${k}&r=${e.reference}`], 'un seul lien : celui du créneau de visite (le PDF part en pièce jointe)');
  // l'autre texte, pour le cas où la pièce ne peut pas être jointe : la même lettre, avec le lien vers le PDF
  assert.ok(d.courrier.texte_lien.includes(`Elle s'ouvre ici :\n${ferme.base}/api/espace/estimation/pdf?cle=${k}&reference=${e.reference}\n`));
  assert.doesNotMatch(d.courrier.texte_lien, /PDF joint/);
});

test('quand le service d\'envoi ne porte pas les pièces jointes : pas de « PDF joint » annoncé, un lien qui ouvre le PDF', async () => {
  const c = client(liens.base), k = cleNeuve(), email = emailTest('lien');
  const e = await demander(c, DIJON, email, { cle: k });
  assert.equal(e._status, 201);
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.equal(s.mail, 'envoye'); assert.ok(s.pdf.taille > 150000);
  const adresse = `${liens.base}/api/espace/estimation/pdf?cle=${k}&reference=${e.reference}`;
  // le vendeur : aucune pièce, la phrase ne parle pas de pièce jointe, le lien suit et ouvre bien le PDF
  const [m] = await courriers(liens, email);
  assert.equal((m.attachments || []).length, 0);
  assert.doesNotMatch(m.text + m.html, /PDF joint/);
  assert.ok(m.text.includes(`Tout le détail est dans votre estimation complète en PDF, avec les ventes une par une et ce qu'il vous reste une fois les honoraires déduits. Elle s'ouvre ici :\n${adresse}\n`), 'la phrase, puis le lien');
  assert.ok(m.html.includes(`href="${adresse.replace(/&/g, '&amp;')}"`), 'le bouton du PDF'); assert.match(m.html, /Ouvrir mon estimation complète/);
  const r = await fetch(adresse);
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/pdf');
  // l'agence : l'alerte, puis le second message avec le lien
  const recus = (await courriers(liens, ADMIN, 2)).filter((x) => x.reply_to === email);
  assert.equal(recus.length, 2);
  const p = recus[1];
  assert.equal((p.attachments || []).length, 0);
  for (const t of ['à ouvrir par le bouton ci-dessous', 'E-mail au client : Parti, avec le lien vers son PDF', `Le PDF : ${adresse}`]) assert.ok(p.text.includes(t), t);
  assert.doesNotMatch(p.text + p.html, /PDF joint/);
  // le journal le dit
  const dossier = join(liens.etat, 'v3', 'd1', 'miniflare-D1DatabaseObject');
  const sqlite = new DatabaseSync(join(dossier, readdirSync(dossier).find((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')), { readOnly: true });
  const d = JSON.parse(sqlite.prepare("SELECT e.detail FROM evenements e JOIN demandes d ON d.id = e.demande_id WHERE d.reference = ? AND e.type = 'suite_estimation'").get(e.reference).detail);
  sqlite.close();
  assert.equal(d.pdf_joint, false); assert.equal(d.mail_client, 'envoye'); assert.equal(d.alertes, 1);
});

test('la vue du ciel : lue quand le PDF se fabrique, posée en couverture avec son fondu', async () => {
  const c = client(liens.base), k = cleNeuve();
  const e = await demander(c, DIJON, emailTest('vue', 'test.invalid'), { cle: k });
  assert.equal(e._status, 201);
  const s = await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  assert.equal(s.etat, 'faite'); assert.ok(s.pdf.taille > 200000 && s.pdf.taille < 800000, `poids ${s.pdf.taille}`);
  const pdf = Buffer.from(await (await fetch(liens.base + s.pdf.lien)).arrayBuffer()).toString('latin1');
  assert.match(pdf, /\/Vue \d+ 0 R/); assert.match(pdf, /\/FonduVue<<\/SMask/); assert.match(pdf, /\/Type\/Pages\/Kids\[[^\]]+\]\/Count 10/);
});

test('le créneau de visite depuis le PDF : la clé de la demande suffit, rien à retaper, une seule demande, l\'agence prévenue', async () => {
  const c = client(site.base), k = cleNeuve(), email = emailTest('visite');
  const e = await demander(c, DIJON, email, { cle: k });
  assert.equal(e._status, 201);
  await c.appel('/estimation/suite', { corps: { cle: k, reference: e.reference } });
  await courriers(site, ADMIN, 1);
  // un autre navigateur, sans session : celui qui ouvre le PDF reçu par e-mail
  const autre = client(site.base), q = `?cle=${k}&reference=${e.reference}`;
  const v = await autre.appel('/estimation/visite' + q);
  assert.equal(v._status, 200); assert.equal(v.prenom, 'Lina'); assert.equal(v.commune, 'Dijon'); assert.equal(v.ouverte, true); assert.equal(v.visite, null);
  assert.ok(v.jours.length >= 3, 'des créneaux sur plusieurs jours');
  assert.deepEqual(Object.keys(v).filter((x) => x !== '_status').sort(), ['agenda', 'commune', 'duree', 'jours', 'ouverte', 'prenom', 'visite'], 'ni e-mail, ni téléphone, ni adresse, ni prix');
  const creneau = v.jours[1].heures[0].debut, avant = pour(site, ADMIN).filter((m) => m.reply_to === email).length;
  const d = await autre.appel('/estimation/visite', { corps: { cle: k, reference: e.reference, creneau } });
  assert.equal(d._status, 201); assert.equal(d.creneau, creneau);
  // le même créneau redemandé (double toucher, page rechargée) : rien de plus
  const encore = await autre.appel('/estimation/visite', { corps: { cle: k, reference: e.reference, creneau } });
  assert.equal(encore._status, 200); assert.equal(encore.rejoue, true);
  await attendre(600);
  const alertes = pour(site, ADMIN).filter((m) => m.reply_to === email).slice(avant);
  assert.equal(alertes.length, 1, 'une alerte de visite, une seule');
  // la page le redit, le créneau n'est plus proposé à personne, et le vendeur le voit dans son espace
  const apres = await autre.appel('/estimation/visite' + q);
  assert.deepEqual(apres.visite, { etat: 'demandee', debut: null, creneaux: [creneau] });
  assert.ok(!apres.jours.some((j) => j.heures.some((h) => h.debut === creneau)), 'le créneau demandé n\'est plus proposé');
  assert.ok(!(await client(site.base).appel('/creneaux')).jours.some((j) => j.heures.some((h) => h.debut === creneau)));
  assert.ok(JSON.stringify((await c.appel('/moi')).demandes[0]).includes(creneau), 'la visite demandée est dans l\'espace du vendeur');
  // il change d'avis : un autre créneau libre remplace le premier
  const second = apres.jours[2].heures[0].debut;
  assert.equal((await autre.appel('/estimation/visite', { corps: { cle: k, reference: e.reference, creneau: second } }))._status, 201);
  assert.deepEqual((await autre.appel('/estimation/visite' + q)).visite.creneaux, [second]);
  // sans la bonne clé, rien ; un créneau qui n'existe pas ou déjà pris est refusé
  assert.equal((await autre.appel(`/estimation/visite?cle=${cleNeuve()}&reference=${e.reference}`))._status, 404);
  assert.equal((await autre.appel('/estimation/visite', { corps: { cle: cleNeuve(), reference: e.reference, creneau } }))._status, 404);
  assert.equal((await autre.appel('/estimation/visite', { corps: { cle: k, reference: e.reference, creneau: '2020-01-06T09:00:00.000Z' } })).error, 'creneau_pris');
  const voisin = client(site.base), k2 = cleNeuve(), e2 = await demander(voisin, DIJON, emailTest('voisin'), { cle: k2 });
  assert.equal((await voisin.appel('/estimation/visite', { corps: { cle: k2, reference: e2.reference, creneau: second } })).error, 'creneau_pris', 'deux vendeurs ne prennent pas le même créneau');
});
