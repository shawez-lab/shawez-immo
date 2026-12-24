/* Le calcul de la fourchette (functions/_lib/estimation.js) et la lecture des ventes hors Côte-d'Or, sans réseau ni base.
   Lancer : node --test node/estimation-calcul.test.mjs (depuis outils/tests-espace/). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const lib = join(racine, 'functions/_lib/estimation.js');
let n = 0;
const neuf = () => import(`${lib}?essai=${n++}`);   // l'index est gardé en mémoire : un module neuf par cas
const { reference, ajustements } = await neuf();

/* Les fichiers du site, limités aux dossiers donnés. */
const site = (...dossiers) => ({ ASSETS: { async fetch(u) {
  const p = new URL(u).pathname, f = join(racine, p);
  return dossiers.some((d) => p.startsWith(`/${d}/`)) && existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 });
} } });
const vente = (o) => ({ d: 200, pm2: 3000, surface: 100, mois: 202606, terrain: 0, ...o });
const APPART = { type: 'appartement', lat: 47.3216, lon: 5.0415, surface: 65, etat: 'bon', etage: 2, ascenseur: true, code_postal: '21000', citycode: '21231' };
const MAISON = { type: 'maison', lat: 47.344, lon: 5.023, surface: 150, terrain: 600, etat: 'bon', code_postal: '21121', citycode: '21278' };

test('prix de référence : la surface, la distance, le terrain et la date comptent', () => {
  const dix = Array.from({ length: 10 }, () => vente({}));
  assert.equal(Math.round(reference(dix, { type: 'appartement', surface: 100 }, 202606).m2), 3000);
  assert.ok(reference(dix, { type: 'appartement', surface: 150 }, 202606).m2 < 2850, 'plus grand, moins cher au m²');
  assert.ok(reference(dix, { type: 'appartement', surface: 60 }, 202606).m2 > 3200, 'plus petit, plus cher au m²');
  const deuxRues = [...Array.from({ length: 6 }, () => vente({ d: 50, pm2: 3500 })), ...Array.from({ length: 10 }, () => vente({ d: 900, pm2: 2500 }))];
  assert.ok(reference(deuxRues, { type: 'appartement', surface: 100 }, 202606).m2 > 3400, 'les ventes de la rue passent avant');
  const deuxDates = [...Array.from({ length: 10 }, () => vente({ pm2: 3400, mois: 202306 })), ...Array.from({ length: 6 }, () => vente({ pm2: 2800 }))];
  assert.ok(reference(deuxDates, { type: 'appartement', surface: 100 }, 202606).m2 < reference(deuxDates.map((v) => ({ ...v, mois: 202606 })), { type: 'appartement', surface: 100 }, 202606).m2, 'les ventes récentes pèsent plus');
  const maisons = Array.from({ length: 10 }, () => vente({ terrain: 500 }));
  const m = (terrain) => reference(maisons, { type: 'maison', surface: 100, terrain }, 202606);
  assert.ok(m(1500).m2 > m(500).m2 && m(500).m2 > m(0).m2);
  assert.equal(m(500).terrain, true); assert.equal(m(null).terrain, false);
  // hors Côte-d'Or, le terrain n'est pas dans les ventes lues : il n'est pas compté dans la référence
  assert.equal(reference(dix, { type: 'maison', surface: 100, terrain: 900 }, 202606).terrain, false);
});

test('le terrain n’est jamais compté deux fois', () => {
  const r = { type: 'maison', terrain: 2000 };
  assert.deepEqual(ajustements(r).lignes, [['Grand terrain', 0.03]]);
  assert.deepEqual(ajustements(r, { terrainCompte: true }).lignes, []);
});

test('Côte-d’Or : les 36 derniers mois publiés, et le calcul affiché redonne le prix au m²', async () => {
  const { estimer, ventesComparables, chargerIndex } = await neuf();
  const env = site('donnees-estimation', 'donnees-dvf');
  const idx = await chargerIndex(env, 'https://site.test');
  assert.ok(idx.premiere_vente && idx.derniere_vente > '2026-01');
  for (const r of [APPART, MAISON]) {
    const e = await estimer(env, 'https://site.test/estimer/', r);
    assert.equal(e.fourchette, true); assert.equal(e.donnees_du, idx.derniere_vente); assert.ok(e.comparables >= 12);
    assert.ok(e.bas < e.haut && e.bas > 0.5 * e.m2_quartier * r.surface && e.haut < 1.6 * e.m2_quartier * r.surface);
    const refait = e.ajustements.reduce((s, a) => s * (1 + a.pct / 100), e.m2_quartier);
    assert.ok(Math.abs(refait / e.prix_m2 - 1) < 0.02, `${refait} et ${e.prix_m2}`);
    const v = await ventesComparables(env, 'https://site.test/', r);
    assert.equal(v.marche.m2_median, e.m2_quartier); assert.equal(v.marche.donnees_depuis, idx.premiere_vente);
    assert.equal(v.marche.par_annee.reduce((s, a) => s + a.ventes, 0), e.comparables);
  }
});

test('sans donnees-estimation/ (site de l’agence pas encore à jour), les années complètes prennent le relais', async () => {
  const { estimer } = await neuf();
  const e = await estimer(site('donnees-dvf'), 'https://site.test/estimer/', APPART);
  assert.equal(e.fourchette, true); assert.match(e.donnees_du, /^2025-12/);
  const rien = await (await neuf()).estimer(site(), 'https://site.test/estimer/', APPART);
  assert.deepEqual([rien.fourchette, rien.raison], [false, 'donnees_absentes']);
});

test('hors Côte-d’Or : la date des ventes lues, et l’archive retirée ne devient pas « aucune vente »', async (t) => {
  const vrai = globalThis.fetch; t.after(() => { globalThis.fetch = vrai; });
  const tete = 'id_mutation,date_mutation,nature_mutation,valeur_fonciere,adresse_nom_voie,nom_commune,id_parcelle,lot1_numero,type_local,surface_reelle_bati,nombre_pieces_principales,longitude,latitude';
  const csv = (an) => [tete, ...Array.from({ length: 8 }, (_, i) => `${an}-${i},${an}-11-0${i + 1},Vente,${200000 + i * 1000},RUE A,Tours,p${an}${i},${i},Appartement,60,3,0.6889,47.3941`)].join('\n');
  const bien = { type: 'appartement', lat: 47.3941, lon: 0.6889, surface: 60, etat: 'bon', etage: 1, code_postal: '37000', citycode: '37261' };
  const env = site('donnees-estimation');
  const avec = async (repondre) => { globalThis.fetch = async (u, o) => repondre(String(u), o); return (await neuf()).estimer(env, 'https://site.test/estimer/', bien); };

  const tours = await avec((u) => (/\/37261\.csv$/.test(u) ? new Response(csv(u.match(/csv\/(\d{4})/)[1])) : new Response('', { status: 404 })));
  assert.equal(tours.fourchette, true); assert.equal(tours.donnees_du, '2025-11-08'); assert.deepEqual(tours.annees, [2023, 2024, 2025]);

  const hameau = await avec((u) => (/33063\.csv$/.test(u) ? new Response('') : new Response(/geo\.api/.test(u) ? '[]' : '', { status: /geo\.api/.test(u) ? 200 : 404 })));
  assert.deepEqual([hameau.fourchette, hameau.raison], [false, 'peu_de_ventes']);

  const retiree = await avec((u) => new Response(/geo\.api/.test(u) ? '[]' : '', { status: /geo\.api/.test(u) ? 200 : 404 }));
  assert.deepEqual([retiree.fourchette, retiree.raison], [false, 'donnees_indisponibles']);
});
