/* L'estimation complète en PDF, le rappel d'agenda et les pièces jointes : règles vérifiées sans réseau ni base.
   Le PDF est relu pour de bon : chaque page est décompressée et son texte reconstitué avec les polices du gabarit. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrirGabarit, ecrirePdf, honoraires, fr, dimensionsJpeg } from '../../../functions/_lib/pdf-estimation.js';
import { creneauRappel, texteRappel, invitation } from '../../../functions/_lib/rappel-agenda.js';
import { mime, pieces, base64 } from '../../../functions/_lib/mail.js';
import { lire as lireFichier } from '../../../functions/_lib/fichiers.js';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const G = ouvrirGabarit(new Uint8Array(readFileSync(resolve(racine, 'assets/pdf/gabarit.bin'))));
const exemple = (nom) => JSON.parse(readFileSync(resolve(racine, 'outils/pdf', nom), 'utf8'));
const copie = (o) => JSON.parse(JSON.stringify(o));

/* ---------- lecture d'un PDF fabriqué par le gabarit ---------- */
function pagesDe(octets) {
  const brut = Buffer.from(octets), txt = brut.toString('latin1');
  const objet = (n) => { const i = txt.indexOf(`\n${n} 0 obj\n`); assert.ok(i >= 0, `objet ${n}`); return i + `\n${n} 0 obj\n`.length; };
  const kids = /\/Type\/Pages\/Kids\[([^\]]+)\]/.exec(txt)[1].match(/\d+(?= 0 R)/g).map(Number);
  const inverse = {};
  for (const P of Object.values(G.polices)) {
    const m = new Map();
    for (const [cp, gid] of P.car) if (!m.has(gid)) m.set(gid, String.fromCodePoint(cp));
    for (const [gid, tn] of P.tnum) if (m.has(gid)) m.set(tn, m.get(gid));
    inverse[P.res] = m;
  }
  return kids.map((k) => {
    const d = objet(k), dict = txt.slice(d, txt.indexOf('endobj', d));
    const c = objet(+/\/Contents (\d+) 0 R/.exec(dict)[1]);
    const tete = txt.slice(c, txt.indexOf('stream\n', c)), longueur = +/\/Length (\d+)/.exec(tete)[1];
    const debut = txt.indexOf('stream\n', c) + 7;
    let flux = brut.subarray(debut, debut + longueur);
    if (/FlateDecode/.test(tete)) flux = inflateSync(flux);
    const lignes = [];
    for (const bloc of flux.toString('latin1').match(/BT [\s\S]*?ET/g) || []) {
      let police = null, s = '';
      for (const m of bloc.matchAll(/\/(F\d+) [\d.]+ Tf|<([0-9A-F]+)>/g)) {
        if (m[1]) police = m[1];
        else for (let i = 0; i < m[2].length; i += 4) s += inverse[police].get(parseInt(m[2].slice(i, i + 4), 16)) ?? '\uFFFD';
      }
      lignes.push(s.replace(/ /g, ' '));
    }
    return { texte: lignes.join('\n'), liens: (dict.match(/\/URI\(([^)]*)\)/g) || []).map((u) => u.slice(5, -1)) };
  });
}
const fabriquer = async (d) => { const r = await ecrirePdf(G, d); return { ...r, lues: pagesDe(r.octets) }; };

/* ---------- le PDF ---------- */
test('estimation avec fourchette : 7 pages, chaque chiffre vient des données, rien d\'inventé', async () => {
  const d = exemple('exemple-estimation.json');
  const { octets, pages, lues } = await fabriquer(d);
  assert.equal(String.fromCharCode(...octets.subarray(0, 8)), '%PDF-1.7');
  assert.match(Buffer.from(octets.subarray(octets.length - 6)).toString('latin1'), /%%EOF\n$/);
  assert.equal(pages, 7); assert.equal(lues.length, 7);
  assert.ok(octets.length < 600 * 1024, `poids ${octets.length}`);
  const tout = lues.map((p) => p.texte).join('\n');
  assert.doesNotMatch(tout, /\uFFFD/, 'aucun caractère perdu');     // un glyphe sans lettre connue donnerait ce signe
  // couverture : pour qui, quel bien, quelle référence
  assert.match(lues[0].texte, /Mme Claire Exemple/); assert.match(lues[0].texte, /12 Rue de l’Exemple/); assert.match(lues[0].texte, /E-20261206-EX4MPL/);
  assert.match(lues[0].texte, /Shawez Ali, agent immobilier/);
  // le bien, tel que décrit
  for (const t of ['74 m2', '3 pièces, dont 2 chambres', '2e étage, immeuble de 4 étages', 'À rafraîchir', 'Balcon, Cave, Place de parking', '215 000 €']) assert.ok(lues[1].texte.includes(t), `page bien : ${t}`);
  // le marché et les ventes : les chiffres des données, tels quels
  assert.match(lues[2].texte, /40\n.*ventes comparables étudiées/s); assert.ok(lues[2].texte.includes('2 603 €'));
  assert.ok(lues[3].texte.includes(fr(d.ventes[0].voie)), 'la rue de la première vente'); assert.ok(lues[3].texte.includes('189 000 €'));
  assert.equal((lues[3].texte.match(/\d{2}\/\d{4}/g) || []).length, d.ventes.length, 'une ligne par vente citée');
  // les trois prix et le net vendeur selon le barème publié
  const prix = lues[4].texte;
  for (const t of ['172 000 €', '198 000 €', 'Prix de présentation', 'Prix de marché', 'Prix plancher', 'Net vendeur']) assert.ok(prix.includes(t), `page prix : ${t}`);
  const marche = Math.round(2498 * 74 / 1000) * 1000;                // prix au m² × surface, arrondi au millier
  assert.ok(prix.includes(marche.toLocaleString('fr-FR').replace(/\s/g, ' ') + ' €'), 'prix de marché = prix au m² × surface');
  for (const p of [198000, marche, 172000]) {
    const net = p - honoraires(p).montant;
    assert.ok(prix.includes(net.toLocaleString('fr-FR').replace(/\s/g, ' ') + ' €'), `net vendeur de ${p}`);
  }
  // la suite et l'agent : téléphone, avis Google donnés, liens vers l'espace
  assert.match(lues[5].texte, /Je vous appelle/); assert.match(lues[6].texte, /07 67 57 92 28/); assert.match(lues[6].texte, /5,0\/5 sur 28 avis Google/);
  assert.ok(lues[6].liens.includes('https://shawez-immo.com/mon-espace/')); assert.ok(lues[6].liens.includes('tel:+33767579228'));
  // vocabulaire de la maison
  assert.doesNotMatch(tout, /mandataire|gratuit|intelligence artificielle|\bIA\b/i);
  assert.match(tout, /offerte/i);
});

test('le même dossier donne le même fichier, à l\'octet près', async () => {
  const d = exemple('exemple-estimation.json');
  const a = await ecrirePdf(G, copie(d)), b = await ecrirePdf(G, copie(d));
  assert.deepEqual(Buffer.from(a.octets), Buffer.from(b.octets));
});

test('sans fourchette : pas de chiffre, la vraie raison, et la page du marché ne reste pas vide', async () => {
  const base = exemple('exemple-estimation.json');
  const cas = (estimation, marche = {}, ventes = []) => fabriquer({ ...copie(base), estimation, marche, ventes });
  const peu = await cas({ fourchette: false, raison: 'peu_de_ventes', comparables: 3, rayon: 2000, annees: [2023, 2024, 2025] }, { comparables: 3, rayon: 2000, annees: [2023, 2024, 2025] }, base.ventes.slice(0, 3));
  assert.equal(peu.pages, 7);
  const prixPeu = peu.lues.find((p) => p.texte.includes('Pas de chiffre au hasard')).texte;
  assert.match(prixPeu.replace(/\n/g, ' '), /que 3 ventes comparables autour de votre adresse depuis 2023/);
  assert.doesNotMatch(prixPeu, /Net vendeur|Prix de marché/);
  assert.match(peu.lues.map((p) => p.texte).join('\n'), /Moins de cinq ventes comparables/);

  const alsace = await cas({ fourchette: false, raison: 'sans_dvf' });
  assert.equal(alsace.pages, 5, 'ni page du marché ni page des ventes quand il n\'y a aucune vente');
  assert.match(alsace.lues[2].texte.replace(/\n/g, ' '), /l’État ne publie pas les prix des ventes/);
  assert.match(alsace.lues[2].texte, /Ce que je regarde pendant la visite/);

  const panne = await cas({ fourchette: false, raison: 'donnees_indisponibles' });
  assert.match(panne.lues[2].texte.replace(/\n/g, ' '), /n’ont pas pu être lues aujourd’hui/);

  const aucune = await cas({ fourchette: false, raison: 'peu_de_ventes', comparables: 0, annees: [2023, 2024, 2025] }, { comparables: 0 });
  assert.match(aucune.lues[2].texte.replace(/\n/g, ' '), /Aucune vente comparable n’a été publiée autour de votre adresse depuis 2023/);
  for (const r of [peu, alsace, panne, aucune]) assert.doesNotMatch(r.lues.map((p) => p.texte).join('\n'), /\d{3} \d{3} € à|Fourchette estimée/);
});

test('fonds de commerce, murs, immeuble, terrain : des mots justes pour chaque bien', async () => {
  const base = exemple('exemple-estimation.json');
  const autre = (autre_type, type_libelle) => fabriquer({
    ...copie(base), estimation: { fourchette: false, raison: 'type' }, marche: {}, ventes: [],
    bien: { type: 'autre', autre_type, type_libelle, adresse: '4 Rue de l\'Exemple 21000 Dijon', code_postal: '21000', commune: 'Dijon', surface: 85, lignes: [['Votre message', 'Restaurant de 40 couverts.']] },
  });
  const fonds = await autre('commerce', 'Fonds de commerce');
  assert.equal(fonds.pages, 5);
  const tout = fonds.lues.map((p) => p.texte).join('\n').replace(/\n/g, ' ');
  assert.match(tout, /Un fonds de commerce ne se calcule pas en ligne/); assert.match(tout, /Les trois derniers bilans/);
  assert.match(tout, /engagement de confidentialité/, 'un fonds se vend dans la discrétion');
  assert.doesNotMatch(tout, /drone|filmé|Surface habitable/, 'ni film ni « surface habitable » pour un fonds de commerce');
  assert.match(tout, /Restaurant de 40 couverts/);
  const terrain = (await autre('terrain', 'Terrain')).lues.map((p) => p.texte).join(' ').replace(/\n/g, ' ');
  assert.match(terrain, /Un terrain ne se calcule pas en ligne/); assert.match(terrain, /plan local d’urbanisme/);
  const immeuble = (await autre('immeuble', 'Immeuble')).lues.map((p) => p.texte).join(' ').replace(/\n/g, ' ');
  assert.match(immeuble, /Chaque lot, sa surface, son état et son loyer/);
});

test('avis de valeur : même gabarit, avec les photos, les biens en vente et les trois prix de l\'agent', async () => {
  const d = exemple('exemple-avis.json');
  d.photos = d.photos.map((p) => ({ ...p, octets: new Uint8Array(readFileSync(resolve(racine, 'outils/pdf', p.fichier))) }));
  assert.ok(dimensionsJpeg(d.photos[0].octets).l > 100);
  const { pages, lues, octets } = await fabriquer(d);
  assert.ok(pages >= 8 && pages <= 12, `pages ${pages}`);
  assert.ok(octets.length < 3 * 1024 * 1024);
  const tout = lues.map((p) => p.texte).join('\n');
  assert.match(lues[0].texte, /Avis de valeur/);
  for (const t of ['Prix de présentation', 'Prix de marché', 'Prix plancher', 'Net vendeur', 'Les biens en vente en ce moment', 'mandat exclusif']) assert.ok(tout.includes(t), t);
  for (const p of Object.values(d.prix)) assert.ok(tout.includes(p.toLocaleString('fr-FR').replace(/\s/g, ' ') + ' €'), `prix ${p}`);
  assert.ok(d.ventes.length >= 5 && d.en_vente.length >= 4, 'la règle : au moins 5 biens vendus et 4 biens en vente');
});

test('l\'outil en ligne de commande : un avis de valeur sans ses 5 biens vendus, ses 4 biens en vente ou ses trois prix n\'est pas fabriqué', () => {
  const cli = resolve(racine, 'outils/pdf/estimation.mjs'), dossier = mkdtempSync(join(tmpdir(), 'ee-pdf-'));
  const lancer = (donnees, ...options) => {
    const entree = join(dossier, 'donnees.json'), sortie = join(dossier, 'sortie.pdf');
    rmSync(sortie, { force: true });
    writeFileSync(entree, JSON.stringify({ ...donnees, photos: [] }));
    const r = spawnSync(process.execPath, [cli, entree, sortie, ...options], { encoding: 'utf8' });
    return { code: r.status, erreur: r.stderr, sortie: r.stdout, fait: existsSync(sortie) };
  };
  try {
    const avis = exemple('exemple-avis.json');
    const complet = lancer(avis);
    assert.equal(complet.code, 0, complet.erreur); assert.ok(complet.fait); assert.match(complet.sortie, /\d+ pages/);
    const court = lancer({ ...avis, ventes: avis.ventes.slice(0, 3) });
    assert.equal(court.code, 1); assert.equal(court.fait, false); assert.match(court.erreur, /3 biens vendus sur 5/);
    const seul = lancer({ ...avis, en_vente: avis.en_vente.slice(0, 1), prix: { marche: 200000 } });
    assert.equal(seul.code, 1); assert.match(seul.erreur, /1 bien en vente sur 4/); assert.match(seul.erreur, /les trois prix/);
    const desordre = lancer({ ...avis, prix: { presentation: 180000, marche: 190000, plancher: 170000 } });
    assert.equal(desordre.code, 1); assert.match(desordre.erreur, /dans l'ordre/);
    const force = lancer({ ...avis, ventes: avis.ventes.slice(0, 3) }, '--forcer');
    assert.equal(force.code, 0); assert.ok(force.fait); assert.match(force.erreur, /Attention/);
    // une estimation en ligne n'a pas cette exigence : elle part des ventes publiées, quel que soit leur nombre
    assert.equal(lancer(exemple('exemple-estimation.json')).code, 0);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
});

test('honoraires : le barème publié sur /honoraires/', () => {
  assert.equal(honoraires(60000).montant, 4500);
  assert.equal(honoraires(69999).montant, 4500);
  assert.equal(honoraires(70000).montant, 4900);        // 7 %
  assert.equal(honoraires(100000).montant, 7000);
  assert.equal(honoraires(150000).montant, 9750);       // 6,5 %
  assert.equal(honoraires(200000).montant, 13000);
  assert.equal(honoraires(250000).montant, 15000);      // 6 %
  assert.equal(honoraires(300000).montant, 18000);
  assert.equal(honoraires(400000).montant, 22000);      // 5,5 %
  assert.equal(honoraires(0), null);
  const page = readFileSync(resolve(racine, 'honoraires/index.html'), 'utf8').replace(/&nbsp;| | /g, ' ');
  for (const t of ['4 500 €', '7 %', '6,5 %', '6 %', '5,5 %']) assert.ok(page.includes(t), `la page des honoraires annonce ${t}`);
});

test('typographie française : espaces insécables, apostrophes', () => {
  assert.equal(fr("l'État : 172 000 € le m²"), 'l’État : 172 000 € le m²');
  assert.equal(fr('À 450 m, 40 ventes'), 'À 450 m, 40 ventes');
});

/* ---------- le rappel dans l'agenda ---------- */
const paris = (iso) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

test('créneau du rappel : tout de suite en journée, sinon 9 h le prochain jour ouvré, jamais le dimanche', () => {
  const c = (iso) => { const r = creneauRappel(new Date(iso)); assert.equal(r.fin - r.debut, 15 * 60000); return paris(r.debut); };
  assert.equal(c('2026-12-07T10:02:10Z'), 'lundi 07/12 11:10');      // lundi 11 h 02 à Paris : dans 5 minutes, arrondi aux 5 minutes
  assert.equal(c('2026-12-07T10:05:00Z'), 'lundi 07/12 11:10');
  assert.equal(c('2026-12-07T17:39:00Z'), 'lundi 07/12 18:45');      // 18 h 39 : encore le jour même
  assert.equal(c('2026-12-07T17:41:00Z'), 'mardi 08/12 09:00');      // 18 h 41 : demain 9 h
  assert.equal(c('2026-12-07T06:30:00Z'), 'lundi 07/12 09:00');      // 7 h 30 : le jour même à 9 h
  assert.equal(c('2026-12-05T20:00:00Z'), 'lundi 07/12 09:00');      // samedi soir : lundi
  assert.equal(c('2026-12-06T10:00:00Z'), 'lundi 07/12 09:00');      // dimanche : lundi
  assert.equal(c('2026-12-06T05:00:00Z'), 'lundi 07/12 09:00');      // dimanche très tôt : lundi aussi
  assert.equal(c('2026-12-05T10:00:00Z'), 'samedi 05/12 11:05');     // samedi en journée : tout de suite
  assert.equal(c('2026-07-06T20:30:00Z'), 'mardi 07/07 09:00');      // heure d'été : 22 h 30 à Paris
  assert.equal(c('2026-07-06T07:10:00Z'), 'lundi 06/07 09:15');      // heure d'été : 9 h 10 à Paris
});

test('texte du rappel : un bloc par question, rien de vide', () => {
  const t = texteRappel({ contact: 'Mme Claire Martin\n06 12 34 56 78', origine: 'Estimation en ligne.', bien: 'Type : Appartement', estimation: '201 000 € à 246 000 €', aDire: ['Proposer la visite.', '', null], liens: ['Dossier : https://shawez-immo.com/admin/?q=E-1', ''] });
  assert.deepEqual(t.split('\n\n').map((b) => b.split('\n')[0]), ['QUI', 'D\'OÙ', 'LE BIEN', 'L\'ESTIMATION', 'À DIRE', 'LIENS']);
  assert.doesNotMatch(t, /\n\n\n|null|undefined/);
  assert.deepEqual(texteRappel({ contact: 'Claire' }).split('\n'), ['QUI', 'Claire']);
});

test('invitation : format iCalendar lisible par Google Agenda, même événement à chaque envoi', () => {
  const o = {
    uid: 'estimation-E-20261206-ABCDEF@shawez-immo.com', titre: 'Rappeler Claire Martin : estimation Dijon (201 000 € à 246 000 €)',
    description: 'QUI\nMme Claire Martin ; 06 12 34 56 78, claire@exemple-test.fr\n\nÀ DIRE\nProposer la visite d\'estimation, offerte, sous 48 heures.',
    lieu: '30 Rue Bannelier 21000 Dijon', debut: new Date('2026-12-07T10:10:00Z'), fin: new Date('2026-12-07T10:25:00Z'),
    organisateur: 'estimation@shawez-immo.com', destinataire: 'shawez@gravelin-immo.com', maintenant: new Date('2026-12-07T10:02:00Z'),
  };
  const ics = invitation(o);
  assert.equal(ics, invitation(o), 'même contenu pour les mêmes données');
  assert.ok(ics.endsWith('\r\n')); assert.ok(!/[^\r]\n/.test(ics), 'fins de ligne CRLF partout');
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l, 'utf8') <= 75, `ligne de ${Buffer.byteLength(l, 'utf8')} octets`);
  const deplie = ics.replace(/\r\n /g, '');
  for (const l of ['BEGIN:VCALENDAR', 'METHOD:REQUEST', 'BEGIN:VEVENT', 'UID:estimation-E-20261206-ABCDEF@shawez-immo.com', 'DTSTART:20261207T101000Z', 'DTEND:20261207T102500Z',
    'DTSTAMP:20261207T100200Z', 'LOCATION:30 Rue Bannelier 21000 Dijon', 'BEGIN:VALARM', 'TRIGGER:PT0M', 'END:VEVENT', 'END:VCALENDAR']) assert.ok(deplie.split('\r\n').includes(l), l);
  assert.match(deplie, /SUMMARY:Rappeler Claire Martin : estimation Dijon \(201 000 € à 246 000 €\)/);
  assert.match(deplie, /DESCRIPTION:QUI\\nMme Claire Martin \\; 06 12 34 56 78\\, claire@exemple-test\.fr\\n\\nÀ DIRE\\n/, 'virgules, points-virgules et retours échappés');
  assert.match(deplie, /ATTENDEE;[^:]*:mailto:shawez@gravelin-immo\.com/); assert.match(deplie, /ORGANIZER;[^:]*:mailto:estimation@shawez-immo\.com/);
});

/* ---------- les pièces jointes ---------- */
test('pièces jointes : nom sans accent, contenu intact, invitation dans le corps et en pièce', () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x37, 0, 255, 128, 10, 13]);
  const [p] = pieces([{ nom: 'Estimation Fontaine-lès-Dijon E-20261206-ABCDEF.pdf', octets: pdf }]);
  assert.match(p.nom, /^[\x20-\x7E]+\.pdf$/); assert.doesNotMatch(p.nom, /[\/\\"]/);
  assert.equal(p.type, 'application/pdf');
  assert.deepEqual(new Uint8Array(Buffer.from(p.b64, 'base64')), pdf);
  assert.equal(base64(pdf), Buffer.from(pdf).toString('base64'));
  const gros = new Uint8Array(400000).map((_, i) => (i * 31) % 256);
  assert.equal(base64(gros), Buffer.from(gros).toString('base64'), 'un gros fichier ne fait pas déborder la pile');

  const brut = mime({ from: 'Shawez Ali <estimation@shawez-immo.com>', to: 'shawez@gravelin-immo.com', subject: 'Estimation Dijon — Mme Claire Martin', text: 'Bonjour', html: '<p>Bonjour</p>', pieces: [p], agenda: 'BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nEND:VCALENDAR\r\n' });
  assert.match(brut, /Content-Type: multipart\/mixed; boundary="/);
  assert.match(brut, /Content-Type: multipart\/alternative; boundary="/);
  assert.match(brut, /Content-Type: text\/calendar; charset="?utf-8"?; method=REQUEST/i);
  assert.match(brut, /Content-Disposition: attachment; filename="invitation\.ics"/);
  assert.match(brut, new RegExp('Content-Disposition: attachment; filename="' + p.nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"'));
  assert.ok(brut.replace(/\r\n/g, '').includes(p.b64.slice(0, 16)));
  const simple = mime({ from: 'a@b.fr', to: 'c@d.fr', subject: 'Sujet', text: 'Bonjour', html: '<p>Bonjour</p>' });
  assert.doesNotMatch(simple, /multipart\/mixed|text\/calendar/, 'sans pièce ni invitation, le courrier garde sa forme simple');
});

test('lecture d\'un fichier : l\'estimation du site s\'ouvre dans le navigateur, tout autre PDF se télécharge, isolé', async () => {
  const env = { FICHIERS: { async get() { return { body: 'x', async arrayBuffer() { return new ArrayBuffer(1); } }; } } };
  const f = (plus) => ({ id: 'a', nom: 'Estimation Dijon E-1.pdf', type: 'application/pdf', taille: 1, stockage: 'r2', role: 'estimation', depose_par: 'agence', ...plus });
  const site = (await lireFichier(env, f())).headers;
  assert.match(site.get('Content-Disposition'), /^inline; filename="Estimation Dijon E-1\.pdf"/);
  assert.equal(site.get('Content-Security-Policy'), null, 'sans isolement, sinon la visionneuse du navigateur reste blanche');
  assert.equal(site.get('X-Content-Type-Options'), 'nosniff'); assert.equal(site.get('X-Robots-Tag'), 'noindex'); assert.equal(site.get('Referrer-Policy'), 'no-referrer');
  for (const autre of [f({ role: 'document' }), f({ role: 'avis' }), f({ depose_par: 'client' }), f({ role: 'estimation', type: 'image/heic' })]) {
    const h = (await lireFichier(env, autre)).headers;
    assert.match(h.get('Content-Disposition'), /^attachment;/); assert.match(h.get('Content-Security-Policy'), /sandbox/);
  }
});
