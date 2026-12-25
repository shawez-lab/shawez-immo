// Lettre du DPE au 1er janvier 2027 : calcul (assets/dpe-2027/lettre.js) et chiffres écrits dans la page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const racine = new URL('../../../', import.meta.url);
const lire = f => readFileSync(new URL(f, racine), 'utf8');
const window = {};
vm.runInNewContext(lire('assets/dpe-2027/lettre.js'), { window });
const D = window.DPE2027;

// logement fictif, tel que la base publique le donne quand elle compte l'électricité `facteur`
function fiche({ surface, electricite, gaz = 0, emissions, date, facteur, ...reste }) {
  const primaire = Math.round((electricite * facteur + gaz) * 10) / 10, l = D.limites(surface);
  const rang = (v, b) => { const i = b.findIndex(x => Math.floor(v + 1e-6) < x); return i < 0 ? 6 : i; };
  return {
    date_etablissement_dpe: date, surface_habitable_logement: surface, classe_altitude: 'inférieur à 400m',
    conso_5_usages_par_m2_ep: primaire, conso_5_usages_par_m2_ef: Math.round((electricite + gaz) * 10) / 10,
    emission_ges_5_usages_par_m2: emissions, etiquette_dpe: 'ABCDEFG'[Math.max(rang(primaire, l.energie), rang(emissions, l.climat))],
    type_energie_n1: gaz > electricite ? 'Gaz naturel' : 'Électricité', conso_5_usages_ef_energie_n1: Math.max(gaz, electricite) * surface,
    type_energie_n2: gaz > electricite ? 'Électricité' : 'Gaz naturel', conso_5_usages_ef_energie_n2: Math.min(gaz, electricite) * surface, ...reste
  };
}

test('les limites sont celles de l’arrêté, plus hautes sous 40 m² et au-dessus de 800 m', () => {
  assert.deepEqual([...D.limites(55).energie], [70, 110, 180, 250, 330, 420]);
  assert.deepEqual([...D.limites(20).energie], [88, 128, 230, 300, 385, 476]);
  assert.deepEqual([...D.limites(6).energie], [146, 186, 386, 505, 622, 739]);
  assert.deepEqual([...D.limites(55, true).energie], [70, 110, 180, 250, 390, 500]);
  const entre = D.limites(20.5).energie;
  assert.ok(entre[2] < 230 && entre[2] > 225);
});

test('la lettre est perdue dès que la limite est atteinte', () => {
  const lettre = finale => D.depuisPapier({ surface: 60, primaire: finale * 1.9, finale, emissions: 5, date: '2026-05-01' }).neuf.lettre;
  assert.equal(lettre(105.8), 'C');       // 179,9
  assert.equal(lettre(105.9), 'D');       // 180,0
});

test('une attestation réelle de 2026 se retrouve à l’unité', () => {
  const r = D.depuisPapier({ surface: 11.98, primaire: 688, finale: 688 / 2.3, emissions: 21, date: '2023-03-01' });
  assert.deepEqual([r.papier.lettre, r.en2026.lettre, r.en2026.conso, r.neuf.lettre, r.neuf.conso, r.manque], ['G', 'F', 568, 'F', 508, 30]);
});

test('la réponse ne dépend pas du jour où l’ADEME refait sa base', () => {
  for (const cas of [
    { surface: 62, electricite: 118, emissions: 8, date: '2024-11-20' },
    { surface: 18, electricite: 210, emissions: 14, date: '2023-02-02' },
    { surface: 95, electricite: 30, gaz: 140, emissions: 33, date: '2025-06-10' },
    { surface: 33.4, electricite: 95, gaz: 10, emissions: 9, date: '2026-04-03' }
  ]) {
    const [avant, apres] = [1.9, 1.7].map(facteur => D.depuisBase(fiche({ ...cas, facteur }), facteur));
    assert.equal(avant.neuf.lettre, apres.neuf.lettre);
    assert.equal(avant.papier.lettre, apres.papier.lettre);
    assert.ok(Math.abs(avant.neuf.conso - apres.neuf.conso) <= 1);
    assert.ok(avant.neuf.lettre <= avant.papier.lettre, 'aucun logement ne perd de lettre');
  }
});

test('le coefficient de la base se lit sur des logements tout électriques', () => {
  const lignes = f => Array.from({ length: 8 }, (_, i) => ({ conso_5_usages_par_m2_ep: (150 + i * 9) * f, conso_5_usages_par_m2_ef: 150 + i * 9 }));
  assert.equal(D.facteurBase(lignes(1.9)), 1.9);
  assert.equal(D.facteurBase(lignes(1.7)), 1.7);
  assert.equal(D.facteurBase(lignes(2.3)), null);
  assert.equal(D.facteurBase(lignes(1.9).slice(0, 3)), null);
  assert.equal(D.facteurBase([]), null);
});

test('une fiche incomplète ou qui se contredit ne donne pas de lettre', () => {
  const bonne = { surface: 62, electricite: 118, emissions: 8, date: '2024-11-20', facteur: 1.9 };
  assert.ok(D.depuisBase(fiche(bonne), 1.9));
  assert.equal(D.depuisBase(fiche({ ...bonne, etiquette_dpe: 'A' }), 1.9), null);
  assert.equal(D.depuisBase(fiche({ ...bonne, conso_5_usages_par_m2_ef: null }), 1.9), null);
  assert.equal(D.depuisBase(fiche({ ...bonne, surface_habitable_logement: 0 }), 1.9), null);
  assert.equal(D.depuisPapier({ surface: 60, primaire: 150, finale: 200, emissions: 5, date: '2025-02-01' }), null);
  assert.equal(D.depuisPapier({ surface: NaN, primaire: 150, finale: 100, emissions: 5, date: '2025-02-01' }), null);
});

test('le numéro du DPE accepte les espaces et les confusions de lecture', () => {
  assert.equal(D.numero(' 2621e 0000 001x '), '2621E0000001X');
  assert.equal(D.numero('262IEOOOOOO1X'), '2621E0000001X');
  assert.equal(D.numero('2621E000001X'), '');
  assert.equal(D.numero(''), '');
});

const page = lire('dpe-2027-dijon/index.html'), chiffres = JSON.parse(lire('outils/seo/dpe-2027.json'));
const nombre = n => n.toLocaleString('fr-FR');

test('le tableau de la page donne la même lettre que le calcul', () => {
  const lignes = [...page.matchAll(/<th scope="row"><b class="dp-lettre dp-([A-G])">\1<\/b><\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)];
  assert.equal(lignes.length, 7);
  for (const [, lettre, ...colonnes] of lignes) colonnes.forEach((texte, i) => {
    const date = i ? '2026-06-01' : '2025-06-01', facteur = i ? 1.9 : 2.3;
    for (const n of texte.match(/\d+/g).map(Number)) {
      const r = D.depuisPapier({ surface: 60, primaire: n, finale: n / facteur, emissions: 2, date });
      assert.equal(r.neuf.lettre, lettre, `${n} pour un DPE du ${date}`);
    }
  });
});

test('les chiffres de la page sont ceux du relevé', () => {
  for (const zone of [chiffres.dijon, chiffres.cote_dor]) {
    const change = Object.entries(zone.passages).filter(([k]) => k[0] !== k[1]);
    assert.equal(change.reduce((s, [, n]) => s + n, 0), zone.change);
    assert.ok(change.every(([k]) => k[1] < k[0]));
    assert.ok(page.includes(nombre(zone.change)) && page.includes(nombre(zone.n)));
  }
  assert.ok(chiffres.dijon.change * 4 > chiffres.dijon.n, 'plus d’un logement sur quatre');
  const csv = lire('assets/dpe-2027/dpe-2027-cote-d-or.csv').trim().split('\n');
  assert.equal(csv.length, chiffres.communes.length + 2);
  assert.ok(csv.some(l => l.startsWith(`21231;Dijon;${chiffres.dijon.n};${chiffres.dijon.change};`)));
});

test('la page peut interroger l’ADEME et ne montre aucun numéro de DPE', () => {
  const regle = lire('_headers').split('/dpe-2027-dijon/*\n')[1].split('\n/')[0];
  assert.match(regle, /connect-src 'self' https:\/\/data\.ademe\.fr /);
  assert.match(regle, /! Content-Security-Policy/);
  assert.doesNotMatch(page, /\b\d{4}[A-Z]\d{7}[A-Z]\b/);
});
