/* L'estimation complète en PDF, le rappel d'agenda et les pièces jointes : règles vérifiées sans réseau ni base.
   Le PDF est relu pour de bon : chaque page est décompressée et son texte reconstitué avec les polices du gabarit. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync, openSync, readSync, closeSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrirGabarit, ecrirePdf, honoraires, fr, dimensionsJpeg, REPERE_VUE } from '../../../functions/_lib/pdf-estimation.js';
import { vueDuCiel, cadre, adressePhoto, adresseParcelle, parcelleDe, parcelleCredible, largeurAuSol, mercator } from '../../../functions/_lib/vue-du-ciel.js';
import { CONTENU_PDF, acheteursPour } from '../../../functions/_lib/pdf-contenu.js';
import { creneauRappel, texteRappel, invitation } from '../../../functions/_lib/rappel-agenda.js';
import { mime, pieces, base64 } from '../../../functions/_lib/mail.js';
import { lire as lireFichier } from '../../../functions/_lib/fichiers.js';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const G = ouvrirGabarit(new Uint8Array(readFileSync(resolve(racine, 'assets/pdf/gabarit.bin'))));
/* L'exemple, comme le lit l'outil en ligne de commande : la vue du ciel est chargée depuis ses deux fichiers. */
const exemple = (nom) => {
  const d = JSON.parse(readFileSync(resolve(racine, 'outils/pdf', nom), 'utf8'));
  if (d.vue && d.vue.fichier) d.vue = { ...JSON.parse(readFileSync(resolve(racine, 'outils/pdf', d.vue.donnees), 'utf8')), octets: new Uint8Array(readFileSync(resolve(racine, 'outils/pdf', d.vue.fichier))) };
  return d;
};
const copie = (o) => { const { vue, ...reste } = o; return { ...JSON.parse(JSON.stringify(reste)), ...(vue ? { vue } : {}) }; };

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
test('estimation avec fourchette : 10 pages, chaque chiffre vient des données, rien d\'inventé', async () => {
  const d = exemple('exemple-estimation.json');
  const { octets, pages, lues } = await fabriquer(d);
  assert.equal(String.fromCharCode(...octets.subarray(0, 8)), '%PDF-1.7');
  assert.match(Buffer.from(octets.subarray(octets.length - 6)).toString('latin1'), /%%EOF\n$/);
  assert.equal(pages, 10); assert.equal(lues.length, 10);
  assert.ok(octets.length < 700 * 1024, `poids ${octets.length}`);
  const tout = lues.map((p) => p.texte).join('\n');
  assert.doesNotMatch(tout, /\uFFFD/, 'aucun caractère perdu');     // un glyphe sans lettre connue donnerait ce signe
  // couverture : pour qui, quel bien, quelle référence
  assert.match(lues[0].texte, /Mme Claire Exemple/); assert.match(lues[0].texte, /30 Rue Bannelier/); assert.match(lues[0].texte, /E-20261206-EX4MPL/);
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
  // la suite et l'agent : téléphone, avis Google donnés
  assert.match(lues[8].texte, /Je vous appelle/); assert.match(lues[9].texte, /07 67 57 92 28/); assert.match(lues[9].texte, /5,0\/5 sur 28 avis Google/);
  assert.ok(lues[9].liens.includes('tel:+33767579228'));
  // vocabulaire de la maison
  assert.doesNotMatch(tout, /mandataire|gratuit|intelligence artificielle|\bIA\b/i);
  assert.match(tout, /offerte/i);
});

/* ---------- ce qui donne envie d'appeler ---------- */
test('la visite : l\'écart de la fourchette en euros, les créneaux donnés, et le contact d\'un toucher sur chaque page', async () => {
  const d = exemple('exemple-estimation.json');
  const { lues } = await fabriquer(d);
  const visite = lues[5], plat = visite.texte.replace(/\n/g, ' ');
  assert.ok(visite.texte.includes('26 000 €'), 'l\'écart = haut de la fourchette moins le bas (198 000 − 172 000)');
  assert.match(plat, /entre le bas et le haut de votre fourchette/); assert.match(plat, /Trois quarts d’heure chez vous suffisent/);
  // les trois créneaux des données, chacun avec son lien : le créneau touché arrive déjà choisi sur la page /visite/
  for (const k of d.creneaux) {
    assert.ok(visite.texte.includes(k.jour.charAt(0).toUpperCase() + k.jour.slice(1)), k.jour); assert.ok(visite.texte.includes(k.heure), k.heure);
    assert.ok(visite.liens.includes(`${d.liens.rdv}&h=${encodeURIComponent(k.debut)}`), `lien du créneau ${k.debut}`);
  }
  assert.match(plat, /Créneaux proposés le 6 décembre 2026/, 'sans agenda relié, le PDF ne dit pas « libres dans mon agenda »');
  assert.match((await fabriquer({ ...copie(d), agenda: 'relie' })).lues[5].texte.replace(/\n/g, ' '), /Créneaux libres dans mon agenda le 6 décembre 2026/);
  // sans créneau à proposer : un bouton vers la page, jamais de créneau inventé
  const sans = (await fabriquer({ ...copie(d), creneaux: [] })).lues[5];
  assert.match(sans.texte, /On fixe la visite \?/); assert.doesNotMatch(sans.texte, /Mes prochains créneaux|\d{1,2} h\b/); assert.ok(sans.liens.includes(d.liens.rdv));
  // sur chaque page intérieure : appeler, écrire sur WhatsApp (message déjà écrit, avec la référence), choisir un créneau
  const wa = `https://wa.me/33767579228?text=${encodeURIComponent('Bonjour Shawez, j\'ai reçu mon estimation E-20261206-EX4MPL et je souhaite fixer la visite.')}`;
  lues.slice(1).forEach((p, i) => {
    for (const l of ['tel:+33767579228', wa, d.liens.rdv]) assert.ok(p.liens.includes(l), `page ${i + 2} : ${l.slice(0, 40)}`);
    assert.match(p.texte, /Choisir un créneau/); assert.match(p.texte, new RegExp(`page ${i + 2} sur 10`));
  });
  // sans lien donné (outil en ligne de commande) : la page /visite/ du site, en rendez-vous ordinaire
  const { liens, ...sansLien } = copie(d);
  assert.ok((await fabriquer(sansLien)).lues[9].liens.includes('https://shawez-immo.com/visite/'));
});

test('les films : trois films du même genre de bien, chacun ouvre son film, et le tableau des deux façons de vendre', async () => {
  const d = exemple('exemple-estimation.json');
  const films = (await fabriquer(d)).lues[6];
  assert.match(films.texte.replace(/\n/g, ' '), /Voilà ce que devient un appartement comme le vôtre/);
  assert.deepEqual(films.liens.filter((l) => l.endsWith('.mp4')), ['v18', 'v21', 'v35'].map((v) => `https://shawez-immo.com/${v}.mp4`));
  for (const t of ['T3 avec balcon, cave et parking', 'Un loft sous la charpente', 'Une annonce classique', 'Votre bien avec moi', 'Robin et Jason']) assert.ok(films.texte.replace(/\n/g, ' ').includes(t), t);
  // Les PDF déjà remis gardent les URL courtes. Chaque 301 doit ouvrir directement le bon MP4.
  const { noms } = JSON.parse(readFileSync(resolve(racine, 'outils/seo/medias-site.json'), 'utf8'));
  const regles = readFileSync(resolve(racine, '_redirects'), 'utf8').split(/\r?\n/).map((l) => l.trim().split(/\s+/));
  for (const f of G.films) {
    const film = noms[`${f.id}.mp4`];
    assert.match(film, /^[a-z0-9-]+\.mp4$/);
    assert.equal(f.lien, `/${f.id}.mp4`);
    assert.deepEqual(regles.filter(([src]) => src === f.lien), [[f.lien, '/' + film, '301']]);
    assert.ok(!regles.some(([src]) => src === '/' + film), `redirection en chaîne vers ${film}`);
    const fd = openSync(resolve(racine, film), 'r');
    try {
      const debut = Buffer.alloc(12);
      assert.equal(readSync(fd, debut, 0, debut.length, 0), debut.length, film);
      assert.equal(debut.toString('ascii', 4, 8), 'ftyp', film);
    } finally { closeSync(fd); }
  }
  const maison = (await fabriquer({ ...copie(d), bien: { ...d.bien, type: 'maison', terrain: 500 } })).lues[6];
  assert.match(maison.texte.replace(/\n/g, ' '), /une maison comme la vôtre/); assert.ok(maison.liens.includes('https://shawez-immo.com/v2.mp4'));
  assert.match(maison.texte.replace(/\n/g, ' '), /et le drone/);
  const studio = (await fabriquer({ ...copie(d), bien: { ...d.bien, surface: 32, pieces: 1 } })).lues[6];
  assert.ok(studio.liens.includes('https://shawez-immo.com/v3.mp4'), 'un petit appartement voit le film d\'un petit appartement');
});

test('le suivi et le calendrier : les délais promis, et des dates calculées depuis la réponse du vendeur', async () => {
  const d = exemple('exemple-estimation.json');
  const { lues } = await fabriquer(d);
  const suivi = lues[7].texte.replace(/\n/g, ' ');
  for (const t of ['Vous suivez tout sur votre téléphone', 'Dans le quart d’heure', 'Sous 48 heures', 'En 24 heures', 'Le soir même', 'ÉTAPE 7 SUR 10', 'Après chaque visite, un compte rendu le soir même, ici.', 'Visite du samedi 5 décembre', '(exemple)']) assert.ok(suivi.includes(t), t);
  assert.doesNotMatch(suivi, /\d{3} \d{3} €/, 'aucun prix dans l\'écran d\'exemple');
  // « dans les 6 mois », le 6 décembre 2026 : acte en juin 2027 au plus tard, acheteur trouvé en mars au plus tard
  const six = lues[8].texte.replace(/\n/g, ' ');
  assert.match(six, /Votre calendrier, en partant de votre date/); assert.match(six, /en juin 2027 au plus tard/); assert.match(six, /trouvé en mars au plus tard/); assert.match(six, /environ trois mois/);
  const cas = async (delai_cle) => (await fabriquer({ ...copie(d), bien: { ...d.bien, delai_cle } })).lues[8].texte.replace(/\n/g, ' ');
  const vite = await cas('asap');
  assert.match(vite, /si nous commençons cette semaine/); assert.match(vite, /un compromis signé en février donne un acte en mai/);
  assert.match(await cas('plus6mois'), /vous avez le temps, et c’est un atout/);
  // sans réponse ou sans projet : pas de calendrier, le renvoi vers l'espace à la place
  for (const k of ['', 'nsp', 'aucun']) { const s = await cas(k); assert.doesNotMatch(s, /Votre calendrier/); assert.match(s, /mon-espace/); }
});

test('la vue du ciel : la photo de l\'adresse en couverture, la parcelle au cadastre, et rien sans photo', async () => {
  const d = exemple('exemple-estimation.json');
  const avec = await fabriquer(d), brut = Buffer.from(avec.octets).toString('latin1');
  assert.match(brut, /\/Vue \d+ 0 R/); assert.match(brut, /\/FonduVue<<\/SMask<<\/Type\/Mask\/S\/Luminosity/);
  assert.match(avec.lues[0].texte, /Chez vous/); assert.match(avec.lues[0].texte, /Photo aérienne : IGN/);
  assert.match(avec.lues[1].texte.replace(/\n/g, ' '), /Au cadastre\s+Section EW, parcelle 32, 1 100 m2/);
  assert.match(avec.lues[1].texte.replace(/\n/g, ' '), /Photo aérienne de la couverture : IGN ; parcelle : cadastre \(DGFiP\)\. Licence Ouverte 2\.0\./);
  const { vue, ...reste } = d;
  const sans = await fabriquer(reste), brutSans = Buffer.from(sans.octets).toString('latin1');
  assert.doesNotMatch(brutSans, /\/Vue \d+ 0 R|FonduVue/); assert.doesNotMatch(sans.lues[0].texte + sans.lues[1].texte, /Chez vous|Photo aérienne|Au cadastre/);
  assert.equal(sans.pages, 10);
  // une image illisible n'empêche pas le PDF
  assert.equal((await fabriquer({ ...reste, vue: { octets: new Uint8Array([1, 2, 3]) } })).pages, 10);
  // terrain décrit très différent du cadastre : dit dans le PDF, pour en parler
  const maison = await fabriquer({ ...reste, vue, bien: { ...d.bien, type: 'maison', terrain: 700, etage: null } });
  assert.match(maison.lues[1].texte.replace(/\n/g, ' '), /Sa surface diffère du terrain que vous m’avez décrit/);
});

test('la vue du ciel : cadre, adresses des deux services, parcelle crédible ou écartée, pannes sans effet', async () => {
  const c = cadre(47.32475, 5.03405, { largeur: 200, ax: REPERE_VUE[0], ay: REPERE_VUE[1] });
  assert.ok(c.l >= 480 && c.l <= 1000); assert.equal(c.h, Math.round(c.l * 0.474));
  const [x, y] = mercator(47.32475, 5.03405);
  assert.ok(Math.abs((x - c.minx) / (c.maxx - c.minx) - REPERE_VUE[0]) < 1e-9); assert.ok(Math.abs((c.maxy - y) / (c.maxy - c.miny) - REPERE_VUE[1]) < 1e-9, 'l\'adresse est posée au repère demandé');
  assert.ok((c.maxx - c.minx) / c.l >= 0.30 - 1e-9, 'jamais plus fin que ce que l\'IGN publie');
  assert.match(adressePhoto(c), /^https:\/\/data\.geopf\.fr\/wms-r\/wms\?SERVICE=WMS&VERSION=1\.3\.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY\.ORTHOPHOTOS&STYLES=normal&CRS=EPSG:3857&BBOX=[\d.,-]+&WIDTH=\d+&HEIGHT=\d+&FORMAT=image\/jpeg$/);
  assert.match(decodeURIComponent(adresseParcelle(47.32475, 5.03405)), /^https:\/\/apicarto\.ign\.fr\/api\/cadastre\/parcelle\?geom=\{"type":"Point","coordinates":\[5\.03405,47\.32475\]\}$/);
  assert.equal(largeurAuSol({ type: 'appartement' }), 200); assert.equal(largeurAuSol({ type: 'maison', terrain: 400 }), 150); assert.equal(largeurAuSol({ type: 'maison', terrain: 10000 }), 420);
  // la parcelle : ses points en coordonnées de l'image
  const e = 0.0001, carre = { features: [{ properties: { section: '0A', numero: '0042', contenance: 480, nom_com: 'Dijon' }, geometry: { type: 'MultiPolygon', coordinates: [[[[5.03405 - e, 47.32475 - e], [5.03405 + e, 47.32475 - e], [5.03405 + e, 47.32475 + e], [5.03405 - e, 47.32475 + e], [5.03405 - e, 47.32475 - e]]]] } }] };
  const p = parcelleDe(carre, c);
  assert.equal(p.section, 'A'); assert.equal(p.numero, '42'); assert.equal(p.contenance, 480);
  assert.ok(p.anneaux[0].every(([u, v]) => u > 0.3 && u < 0.7 && v > 0.2 && v < 0.8), 'autour du repère');
  assert.equal(parcelleDe({ features: [] }, c), null); assert.equal(parcelleDe(null, c), null);
  assert.equal(parcelleCredible(p, { type: 'maison', terrain: 500 }), true);
  assert.equal(parcelleCredible(p, { type: 'maison', terrain: 5000 }), false, 'terrain décrit dix fois plus grand : ce n\'est pas la bonne parcelle, ou pas la seule');
  assert.equal(parcelleCredible({ ...p, etendue: [2, 0.4] }, {}), false, 'une parcelle plus grande que l\'image n\'est pas dessinée');
  // lecture : la photo et la parcelle ensemble ; une panne de l'une ou de l'autre ne casse rien
  const jpeg = readFileSync(resolve(racine, 'outils/pdf/exemple-photos/vue-du-ciel.jpg'));
  const service = (photo, parcelle) => async (adresse) => {
    if (adresse.includes('/photo')) { if (photo === 'panne') throw new Error('réseau'); return new Response(photo, { status: 200, headers: { 'content-type': photo === jpeg ? 'image/jpeg' : 'text/xml' } }); }
    if (parcelle === 'panne') throw new Error('réseau');
    return new Response(JSON.stringify(parcelle), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const o = { base: 'http://service.test/vue' };
  const v = await vueDuCiel(47.32475, 5.03405, { type: 'appartement' }, { ...o, chercher: service(jpeg, carre) });
  assert.equal(v.octets.length, jpeg.length); assert.equal(v.parcelle.numero, '42'); assert.equal(v.source, 'IGN');
  assert.equal((await vueDuCiel(47.32475, 5.03405, {}, { ...o, chercher: service(jpeg, 'panne') })).parcelle, null, 'sans cadastre : la photo seule');
  assert.equal(await vueDuCiel(47.32475, 5.03405, {}, { ...o, chercher: service('panne', carre) }), null, 'sans photo : pas de vue');
  assert.equal(await vueDuCiel(47.32475, 5.03405, {}, { ...o, chercher: service('<ServiceException/>', carre) }), null, 'une erreur du service n\'est pas une image');
  assert.equal(await vueDuCiel(NaN, 5, {}, o), null);
});

test('le contenu propre à Shawez : rien n\'est imprimé tant qu\'il ne l\'a pas donné, et jamais autre chose que ses mots', async () => {
  const d = exemple('exemple-estimation.json');
  assert.deepEqual(CONTENU_PDF.extraits.filter((e) => !e.prenom || !e.texte), [], 'un extrait d\'avis a un prénom et un texte');
  for (const e of CONTENU_PDF.extraits) assert.ok(e.texte.trim().split(/\s+/).length <= 14, `extrait court : ${e.texte}`);
  const vide = (await fabriquer({ ...copie(d), contenu: {} })).lues.map((p) => p.texte).join('\n');
  assert.doesNotMatch(vide, /Ce qu’on lit sur ma fiche Google|Mon message pour vous|acheteurs? inscrits?|garanti/i);
  const plein = await fabriquer({ ...copie(d), contenu: {
    extraits: [{ prenom: 'Camille', texte: 'Phrase d’essai un.' }, { prenom: 'Jules', texte: 'Phrase d’essai deux.' }],
    message_video: { lien: 'https://shawez-immo.com/message.mp4', duree: '40 secondes' },
    garantie: { titre: 'Titre d’essai', texte: 'Texte d’essai de la garantie.' },
    acheteurs: { nombre: 4, texte: 'acheteurs inscrits dans mon fichier cherchent en ce moment un appartement à Dijon.', releve: '2026-12-01' },
  } });
  const agent = plein.lues[9].texte.replace(/\n/g, ' ');
  assert.match(agent, /Ce qu’on lit sur ma fiche Google/); assert.match(agent, /« Phrase d’essai un\. »/); assert.match(agent, /Camille, avis Google/); assert.match(agent, /Mon message pour vous, 40 secondes/);
  assert.ok(plein.lues[9].liens.includes('https://shawez-immo.com/message.mp4')); assert.ok(plein.lues[9].liens.some((l) => l.startsWith('https://www.google.com/maps/')), 'le lien vers tous les avis');
  assert.match(plein.lues[7].texte.replace(/\n/g, ' '), /Titre d’essai.*Texte d’essai de la garantie\./);
  assert.match(plein.lues[5].texte.replace(/\n/g, ' '), /4 acheteurs inscrits dans mon fichier.*Relevé dans mon fichier d’acheteurs le 1er décembre 2026/);
  // avec le vrai contenu (les avis de sa fiche), le document garde ses dix pages : la mention légale ne part jamais seule sur une onzième
  for (const bien of [d.bien, { ...d.bien, type: 'maison', terrain: 500, etage: null }]) assert.equal((await fabriquer({ ...copie(d), bien, contenu: { ...CONTENU_PDF, acheteurs: d.contenu.acheteurs } })).pages, 10);
  // le nombre d'acheteurs : compté dans le fichier, jamais zéro, jamais un relevé ancien
  const fichier = { acheteurs: { releve: '2026-12-01', recherches: [
    { type: 'appartement', communes: ['dijon', 'talant'], budget: 200000 }, { type: 'appartement', communes: ['Dijon'], budget: 150000 },
    { type: 'maison', communes: ['dijon'], budget: 400000 }, { type: 'appartement', communes: ['beaune'], budget: 300000 },
    { type: 'appartement', communes: ['dijon'], budget: 185000, surface_min: 90 }, { type: 'appartement', communes: ['dijon'], budget: 900000 },
    { type: 'maison', autour: [47.322, 5.0415, 20], budget: 230000, chambres_min: 3 },
  ] } };
  const dijon = { type: 'appartement', commune: 'Dijon', surface: 74, chambres: 2 };
  assert.equal(acheteursPour(fichier, dijon, 172000, 198000, '2026-12-06').nombre, 1, 'même type, même commune, surface suffisante, budget entre le bas de la fourchette et une fois et demie le haut');
  assert.match(acheteursPour(fichier, dijon, 172000, 198000, '2026-12-06').texte, /^acheteur inscrit dans mon fichier cherche en ce moment un appartement dans votre secteur/);
  assert.equal(acheteursPour(fichier, { ...dijon, surface: 95 }, 172000, 198000, '2026-12-06').nombre, 2, 'assez grand pour celui qui veut 90 m²');
  assert.equal(acheteursPour(fichier, dijon, 120000, 140000, '2026-12-06').nombre, 2, 'budgets de 150 000 et 200 000 € ; 900 000 € cherche autre chose');
  assert.equal(acheteursPour(fichier, dijon, 600000, 640000, '2026-12-06').nombre, 1);
  assert.equal(acheteursPour(fichier, dijon, 960000, 990000, '2026-12-06'), null, 'aucun : rien n\'est imprimé');
  assert.equal(acheteursPour(fichier, dijon, 172000, 198000, '2027-01-15'), null, 'relevé de plus de trois semaines : plus imprimé');
  assert.equal(acheteursPour(fichier, { type: 'autre', commune: 'Dijon' }, 172000, 198000, '2026-12-06'), null);
  // « 20 km autour de Dijon » : compté pour une maison de Quetigny, pas pour une maison de Beaune
  const maison = { type: 'maison', surface: 110, chambres: 4 };
  assert.equal(acheteursPour(fichier, { ...maison, commune: 'Quetigny', lat: 47.3155, lon: 5.1087 }, 210000, 240000, '2026-12-06').nombre, 1);
  assert.equal(acheteursPour(fichier, { ...maison, commune: 'Beaune', lat: 47.0241, lon: 4.8389 }, 210000, 240000, '2026-12-06'), null);
  assert.equal(acheteursPour(fichier, { ...maison, chambres: 2, commune: 'Quetigny', lat: 47.3155, lon: 5.1087 }, 210000, 240000, '2026-12-06'), null, 'deux chambres quand il en faut trois');
  // le vrai fichier : des recherches complètes, sans rien qui désigne une personne
  for (const r of CONTENU_PDF.acheteurs.recherches) {
    assert.ok(['maison', 'appartement'].includes(r.type) && r.budget > 0 && (Array.isArray(r.communes) || Array.isArray(r.autour)), JSON.stringify(r));
    assert.deepEqual(Object.keys(r).filter((k) => !['type', 'communes', 'autour', 'budget', 'surface_min', 'chambres_min'].includes(k)), []);
  }
  assert.match(CONTENU_PDF.acheteurs.releve, /^\d{4}-\d{2}-\d{2}$/);
});

test('estimation faite à la main par l\'agent : ni questionnaire ni espace en ligne, tout le reste est pareil', async () => {
  const site = copie(exemple('exemple-estimation.json')); delete site.bien.delai_cle;
  const main = { ...copie(site), origine: 'agent' };
  const [a, b] = [await fabriquer(site), await fabriquer(main)];
  const [ta, tb] = [a, b].map((r) => r.lues.map((p) => p.texte).join('\n').replace(/\n/g, ' '));
  assert.match(ta, /vos réponses au questionnaire/); assert.match(ta, /mon-espace/);
  assert.doesNotMatch(tb, /questionnaire/); assert.doesNotMatch(tb, /mon-espace/);
  assert.match(tb, /ce que vous m’avez dit de votre bien/);
  assert.equal(a.pages, b.pages);
  assert.ok(!b.lues.some((p) => p.liens.some((l) => /mon-espace/.test(l))), 'aucun lien vers un espace qui n\'existe pas');
});

test('tableau des ventes : un nom de rue long s\'écrit en entier, un nom démesuré est coupé', async () => {
  const d = copie(exemple('exemple-estimation.json'));
  d.bien.type = 'maison'; d.bien.terrain = 700;
  d.ventes = d.ventes.map((v, i) => ({ ...v, terrain: 600, voie: i === 0 ? 'Rue Saint-Ambrosinien' : i === 1 ? 'Rue du Professeur Louis Neel et de la Résistance' : v.voie }));
  const t = (await fabriquer(d)).lues.map((p) => p.texte).join('\n');
  assert.match(t, /^Rue Saint-Ambrosinien$/m);
  assert.match(t, /^Rue du Professeur [^\n]*…$/m);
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
  assert.equal(peu.pages, 10);
  const prixPeu = peu.lues.find((p) => p.texte.includes('Pas de chiffre au hasard')).texte;
  assert.match(prixPeu.replace(/\n/g, ' '), /que 3 ventes comparables autour de votre adresse depuis 2023/);
  assert.doesNotMatch(prixPeu, /Net vendeur|Prix de marché/);
  assert.match(peu.lues.map((p) => p.texte).join('\n'), /Moins de cinq ventes comparables/);

  const alsace = await cas({ fourchette: false, raison: 'sans_dvf' });
  assert.equal(alsace.pages, 8, 'ni page du marché ni page des ventes quand il n\'y a aucune vente');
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
  assert.equal(fonds.pages, 7, 'ni marché, ni ventes, ni films pour un fonds de commerce');
  assert.doesNotMatch(fonds.lues.flatMap((p) => p.liens).join(' '), /\.mp4/);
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
  assert.ok(pages >= 10 && pages <= 14, `pages ${pages}`);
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
    // La CLI attend des chemins de fichiers. Sérialiser la vue décodée lui ferait interroger l’IGN.
    const vue = donnees.vue?.octets ? {
      fichier: resolve(racine, 'outils/pdf/exemple-photos/vue-du-ciel.jpg'),
      donnees: resolve(racine, 'outils/pdf/exemple-photos/vue-du-ciel.json'),
    } : undefined;
    writeFileSync(entree, JSON.stringify({ ...donnees, photos: [], vue }));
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

test('créneau du rappel : tout de suite en journée, sinon 9 h le prochain jour ouvré, jamais le week-end', () => {
  const c = (iso) => { const r = creneauRappel(new Date(iso)); assert.equal(r.fin - r.debut, 15 * 60000); return paris(r.debut); };
  assert.equal(c('2026-12-07T10:02:10Z'), 'lundi 07/12 11:10');      // lundi 11 h 02 à Paris : dans 5 minutes, arrondi aux 5 minutes
  assert.equal(c('2026-12-07T10:05:00Z'), 'lundi 07/12 11:10');
  assert.equal(c('2026-12-07T17:39:00Z'), 'lundi 07/12 18:45');      // 18 h 39 : encore le jour même
  assert.equal(c('2026-12-07T17:41:00Z'), 'mardi 08/12 09:00');      // 18 h 41 : demain 9 h
  assert.equal(c('2026-12-07T06:30:00Z'), 'lundi 07/12 09:00');      // 7 h 30 : le jour même à 9 h
  assert.equal(c('2026-12-05T20:00:00Z'), 'lundi 07/12 09:00');      // samedi soir : lundi
  assert.equal(c('2026-12-06T10:00:00Z'), 'lundi 07/12 09:00');      // dimanche : lundi
  assert.equal(c('2026-12-06T05:00:00Z'), 'lundi 07/12 09:00');      // dimanche très tôt : lundi aussi
  assert.equal(c('2026-12-05T10:00:00Z'), 'lundi 07/12 09:00');      // samedi en journée
  assert.equal(c('2026-12-04T17:40:01Z'), 'lundi 07/12 09:00');
  assert.equal(c('2026-12-04T17:40:00Z'), 'vendredi 04/12 18:45');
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
