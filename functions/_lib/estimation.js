/* Fourchette indicative à partir des ventes réelles DVF (donnees-estimation/, produit par outils/dvf.py).

   1. Comparables : même type (appartement / maison), surface comparable, vendus dans les 36 derniers mois
      publiés, les plus proches de l'adresse. Le rayon s'élargit tant qu'il y a moins de 12 ventes.
   2. Prix au m² de référence : chaque vente est ramenée à la surface (et au terrain) du bien, puis on prend la médiane
      en comptant davantage les ventes les plus proches, les plus semblables et les plus récentes (reference()).
      L'écart avec la médiane simple est affiché, sur la ligne « Surface, terrain et ventes les plus proches ».
      Essai du 24/12/2026 : les 14 484 ventes signées en Côte-d'Or de juillet 2024 à juin 2026, chaque semestre estimé
      avec les 36 mois d'avant. Écart avec le prix signé (la moitié des ventes fait mieux) avec la médiane simple, puis
      ainsi : à Dijon et 12 km autour, appartements 14,1 puis 13,0 %, maisons 15,3 puis 14,1 % ; ailleurs, appartements
      19,3 puis 16,8 %, maisons 23,8 puis 21,8 %. Le progrès vaut aussi pour les maisons de 130 m² et plus (18,1 puis
      16,3 %). Limite connue : les appartements de 90 m² et plus sortent environ 4 % trop bas en moyenne. Remettre en
      plus chaque vente au niveau de prix du dernier semestre n'aidait pas : on ne le fait pas.
   3. Ajustements bornés selon l'état, l'étage et l'ascenseur, l'extérieur, le stationnement, l'époque.
   4. Fourchette : ± la moitié de l’écart interquartile (entre 5 et 10 % ; jusqu'à 12 % s'il y a peu de ventes
      ou s'il a fallu les chercher loin), arrondie. Le rayon affiché est la distance de la vente retenue la plus éloignée.
   Moins de 5 comparables : pas de fourchette, on annonce un rappel.
   Hors de la Côte-d'Or (décision de Shawez du 27/10/2026 : l'estimation marche partout en France), les mêmes ventes DVF
   sont lues à la demande, commune par commune (functions/_lib/dvf-france.js), avec exactement la même méthode. */

import { chercherFrance } from './dvf-france.js';

const RAYONS = {
  appartement: [300, 500, 800, 1200, 2000, 3000, 5000],
  maison: [500, 1000, 2000, 3000, 5000, 8000, 12000],
};
const VISE = 12;
const MINI = 5;

/* donnees-estimation/ : les 36 derniers mois publiés. donnees-dvf/ (années complètes, faites pour les pages de prix)
   ne sert que si le premier dossier n'a pas été copié, par exemple sur le site de l'agence. */
const DOSSIERS = ['/donnees-estimation', '/donnees-dvf'];

const tuiles = new Map();
let index = null;
let dossier = DOSSIERS[0];

async function lireJson(env, base, chemin) {
  const r = await env.ASSETS.fetch(new URL(chemin, base));
  if (!r.ok) return null;
  return r.json();
}

export async function chargerIndex(env, base) {
  if (index) return index;
  for (const d of DOSSIERS) {
    const i = await lireJson(env, base, `${d}/index.json`).catch(() => null);
    if (i) { dossier = d; index = i; break; }
  }
  return index;
}

async function tuile(env, base, nom) {
  if (!tuiles.has(nom)) tuiles.set(nom, index.tuiles.includes(nom) ? (await lireJson(env, base, `${dossier}/t/${nom}.json`)) || [] : []);
  return tuiles.get(nom);
}

function distance(lat1, lon1, lat2, lon2) {
  const k = Math.PI / 180;
  const x = (lon2 - lon1) * k * Math.cos(((lat1 + lat2) / 2) * k);
  const y = (lat2 - lat1) * k;
  return Math.sqrt(x * x + y * y) * 6371000;
}

function quantile(tri, q) {
  const p = (tri.length - 1) * q;
  const b = Math.floor(p);
  return tri[b] + (tri[Math.min(b + 1, tri.length - 1)] - tri[b]) * (p - b);
}

/* ---------- Prix au m² de référence ----------
   Effets mesurés sur les ventes simples de Côte-d'Or de 2021 à 2025, à secteur égal : le prix au m² baisse quand la
   surface augmente et monte avec le terrain. Un bien 20 % plus grand vaut environ 4 % de moins au m². */
const EFFET_SURFACE = { appartement: -0.19, maison: -0.23 };
const EFFET_TERRAIN = 0.125;
const ECART_MAX = 0.25;   // le prix de référence reste à 25 % au plus de la médiane simple
const nMois = (aaaamm) => Math.floor(aaaamm / 100) * 12 + (aaaamm % 100);

/* Quantile de valeurs qui n'ont pas toutes le même poids. */
function quantilePondere(paires, q) {
  const tri = paires.slice().sort((a, b) => a[0] - b[0]);
  const vise = tri.reduce((s, p) => s + p[1], 0) * q;
  let cumul = 0;
  let avant = null;
  for (const [v, p] of tri) {
    const milieu = cumul + p / 2;
    if (milieu >= vise) return avant ? avant[0] + (v - avant[0]) * ((vise - avant[1]) / (milieu - avant[1])) : v;
    avant = [v, milieu];
    cumul += p;
  }
  return avant[0];
}

/* comps : ventes retenues, triées par distance. dernier : mois (aaaamm) de la dernière vente publiée.
   Rend le prix au m² de référence, son premier et son troisième quart, et « terrain » : le terrain a-t-il compté ? */
export function reference(comps, r, dernier) {
  const maison = r.type === 'maison';
  // portée : la distance à laquelle une vente ne compte plus que pour un tiers, plus courte là où les ventes sont serrées
  const portee = 0.7 * Math.max(100, comps[Math.min(VISE, comps.length) - 1].d);
  // le terrain publié comprend le sol de la maison : une maison sans jardin a au moins son emprise
  const terrain = maison && r.terrain != null && comps.some((c) => c.terrain > 0) ? Math.max(r.terrain, r.surface / 2) : null;
  const paires = comps.map((c) => {
    const taille = Math.log(r.surface / c.surface);
    let prix = Math.log(c.pm2) + EFFET_SURFACE[r.type] * taille;
    let poids = Math.exp(-c.d / portee - 0.5 * (taille / 0.35) ** 2 - 0.3 * Math.max(0, nMois(dernier) - nMois(c.mois)) / 12);
    if (terrain != null) {
      if (c.terrain > 0) {
        const t = Math.log((terrain + 50) / (c.terrain + 50));
        prix += EFFET_TERRAIN * t;
        poids *= Math.exp(-0.5 * t ** 2);
      } else poids *= 0.5;
    }
    return [prix, poids];
  });
  return {
    m2: Math.exp(quantilePondere(paires, 0.5)), bas: Math.exp(quantilePondere(paires, 0.25)), haut: Math.exp(quantilePondere(paires, 0.75)),
    terrain: terrain != null,
  };
}

function arrondi(v) {
  const pas = v >= 500000 ? 5000 : 1000;
  return Math.round(v / pas) * pas;
}

/* terrainCompte : le terrain est déjà dans le prix de référence, on ne le compte pas une seconde fois. */
export function ajustements(r, { terrainCompte = false } = {}) {
  const lignes = [];
  const add = (libelle, v) => { if (v) lignes.push([libelle, v]); };
  const etat = { travaux: -0.12, rafraichir: -0.05, bon: 0, neuf: 0.06 }[r.etat] || 0;
  add('État général', etat);
  const epoque = { avant1948: 0, '1948-1974': -0.03, '1975-2000': 0, '2001-2012': 0.02, apres2012: 0.04 }[r.epoque] || 0;
  add('Époque de construction', epoque);
  if (r.type === 'appartement') {
    const et = r.etage ?? 0;
    if (et === 0) add('Rez-de-chaussée', -0.05);
    if (et >= 3 && !r.ascenseur) add('Étage élevé sans ascenseur', -Math.min(0.08, 0.03 * (et - 2)));
    if (et >= 4 && r.ascenseur) add('Étage élevé avec ascenseur', 0.02);
    if (et > 0 && r.etages_immeuble && et >= r.etages_immeuble) add('Dernier étage', 0.02);
    if (r.terrasse) add('Terrasse', 0.05); else if (r.balcon) add('Balcon', 0.02);
    if (r.parking_box) add('Garage ou box', 0.03); else if (r.parking) add('Place de parking', 0.02);
    if (r.cave) add('Cave', 0.01);
    if (r.gardien) add('Gardien', 0.01);
  } else {
    if (r.piscine) add('Piscine', 0.04);
    if (r.garage) add('Garage', 0.03);
    if (r.plain_pied) add('Plain-pied', 0.02);
    if (r.terrasse) add('Terrasse', 0.02);
    if (terrainCompte) { /* déjà compté */ } else if ((r.terrain || 0) >= 1500) add('Grand terrain', 0.03);
    else if (r.terrain != null && r.terrain < 150) add('Petit terrain', -0.03);
  }
  let total = lignes.reduce((s, [, v]) => s + v, 0);
  total = Math.max(-0.25, Math.min(0.18, total));
  return { total, lignes };
}

/* Ventes à plat (hors Côte-d'Or) : même règle que la recherche par tuiles — même type, surface comparable, rayon qui
   s'élargit tant qu'il y a moins de VISE ventes. Le détail de chaque vente voyage avec elle (det). */
function comparer(lignes, r, t) {
  const [smin, smax] = t ? [0.6, 1.7] : [0.6, 1.6];
  const tous = [];
  for (const v of lignes) {
    if (v[2] !== t) continue;
    const ratio = v[3] / r.surface;
    if (ratio < smin || ratio > smax) continue;
    tous.push({ d: distance(r.lat, r.lon, v[0], v[1]), pm2: v[4], surface: v[3], mois: v[5], pieces: v[6], terrain: v[7], det: [v[8], v[9], v[10], v[11]] });
  }
  tous.sort((a, b) => a.d - b.d);
  let comps = [];
  let rayon = 0;
  for (const rr of RAYONS[r.type]) {
    rayon = rr;
    comps = tous.filter((c) => c.d <= rr);
    if (comps.length >= VISE) break;
  }
  return { comps, recherche: rayon };
}

/* Recherche des ventes comparables autour du bien. Rend { comps, recherche } (comps : toutes les ventes du dernier
   rayon essayé, avec la tuile et le rang de chacune pour retrouver son détail), ou { raison } quand on ne cherche pas. */
async function chercher(env, base, idx, r, distant = true) {
  if (r.type !== 'appartement' && r.type !== 'maison') return { raison: 'type' };
  if (r.lat == null || r.lon == null || !r.surface) return { raison: 'adresse' };
  const t = r.type === 'maison' ? 1 : 0;
  if (!String(r.code_postal || '').startsWith(idx.departement)) {
    // hors Côte-d'Or : calcul en deux temps (la demande est enregistrée d'abord, la fourchette suit : voir l'API)
    if (!distant) return { raison: 'calcul' };
    const rayons = RAYONS[r.type];
    // grande ville : seule la zone proche du bien est lue (1,2 km pour un appartement, 3 km pour une maison), où les
    // ventes ne manquent pas ; c'est ce qui garde le calcul court
    return chercherFrance(base, idx, r, { rayonMax: rayons[rayons.length - 1], rayonZone: rayons[3], vise: VISE, distance, comparer: (lignes) => comparer(lignes, r, t) });
  }
  const [smin, smax] = t ? [0.6, 1.7] : [0.6, 1.6];
  const pas = idx.tuile;
  let comps = [];
  let rayon = 0;
  for (const rr of RAYONS[r.type]) {
    rayon = rr;
    const dLat = rr / 111320;
    const dLon = rr / (111320 * Math.cos((r.lat * Math.PI) / 180));
    const noms = [];
    for (let x = Math.floor((r.lon - dLon) / pas); x <= Math.floor((r.lon + dLon) / pas); x++)
      for (let y = Math.floor((r.lat - dLat) / pas); y <= Math.floor((r.lat + dLat) / pas); y++) noms.push(`${x}_${y}`);
    comps = [];
    for (const nom of noms) {
      const lignes = await tuile(env, base, nom);
      for (let i = 0; i < lignes.length; i++) {
        const v = lignes[i];
        if (v[2] !== t) continue;
        const ratio = v[3] / r.surface;
        if (ratio < smin || ratio > smax) continue;
        const d = distance(r.lat, r.lon, v[0], v[1]);
        if (d <= rr) comps.push({ d, pm2: v[4], surface: v[3], mois: v[5], pieces: v[6], terrain: v[7], nom, i });
      }
    }
    if (comps.length >= VISE) break;
  }
  comps.sort((a, b) => a.d - b.d);
  return { comps, recherche: rayon };
}

const moisDe = (jour) => +String(jour).slice(0, 4) * 100 + +String(jour).slice(5, 7);

export async function estimer(env, requestUrl, r, { distant = true } = {}) {
  const base = new URL(requestUrl).origin;
  const idx = await chargerIndex(env, base);
  const meta = idx ? { donnees_du: idx.derniere_vente, annees: idx.annees, source: idx.source } : { donnees_du: null };
  const sans = (raison) => ({ fourchette: false, raison, ...meta });

  if (!idx) return sans('donnees_absentes');
  const trouve = await chercher(env, base, idx, r, distant);
  Object.assign(meta, trouve.periode);
  if (trouve.raison) return sans(trouve.raison);
  let { comps } = trouve;
  const recherche = trouve.recherche;
  if (comps.length < MINI) return { ...sans('peu_de_ventes'), comparables: comps.length, rayon: recherche };

  // au plus les 40 ventes les plus proches
  comps = comps.slice(0, 40);
  // rayon affiché : la distance réelle de la vente retenue la plus éloignée (arrondie aux 50 m supérieurs),
  // pas le rayon de recherche — on ne dit pas « à moins de 300 m » si tout est à moins de 150 m, ni l'inverse
  const rayon = Math.min(recherche, Math.max(50, Math.ceil(comps[comps.length - 1].d / 50) * 50));
  const med = quantile(comps.map((c) => c.pm2).sort((a, b) => a - b), 0.5);
  const ref = reference(comps, r, moisDe(meta.donnees_du));
  const ecart = Math.max(-ECART_MAX, Math.min(ECART_MAX, ref.m2 / med - 1));
  let marge = Math.max(0.05, Math.min(0.1, (ref.haut - ref.bas) / 2 / ref.m2));
  // peu de ventes, ou ventes cherchées loin : la fourchette s'élargit
  const loin = recherche >= RAYONS[r.type][4];
  if (comps.length < 10 || loin) marge = Math.min(0.12, marge + 0.02);
  const aj = ajustements(r, { terrainCompte: ref.terrain });
  if (Math.round(ecart * 100)) aj.lignes.unshift([ref.terrain ? 'Surface, terrain et ventes les plus proches' : 'Surface et ventes les plus proches', ecart]);
  const m2 = med * (1 + ecart) * (1 + aj.total);
  const centre = m2 * r.surface;
  return {
    fourchette: true,
    bas: arrondi(centre * (1 - marge)),
    haut: arrondi(centre * (1 + marge)),
    prix_m2: Math.round(m2),
    m2_quartier: Math.round(med),
    comparables: comps.length,
    rayon,
    ajustements: aj.lignes.map(([l, v]) => ({ libelle: l, pct: Math.round(v * 100) })),
    ...meta,
  };
}

/* ---------- Ventes comparables détaillées, pour l'avis de valeur ----------
   Les mêmes ventes que l'estimation (même recherche), dont on garde les « n » plus proches du bien par la distance,
   la surface et la date, avec leur détail réel publié par DVF : mois de la vente, voie (sans numéro), commune,
   surface, pièces, prix signé, prix au m². Aucune valeur calculée ni arrondie : si le détail d'une vente manque,
   son prix reste vide. Rend aussi le marché (nombre de ventes, rayon, médiane) et « assez » (au moins 5 ventes). */
/* Le détail d'une tuile : une vente par ligne de texte. On ne décode que les lignes demandées. */
const details = new Map();
async function detail(env, base, nom) {
  if (!details.has(nom)) {
    let lignes = null;
    try { const r = await env.ASSETS.fetch(new URL(`${dossier}/d/${nom}.txt`, base)); if (r.ok) lignes = (await r.text()).split('\n'); } catch (e) { /* détail absent */ }
    details.set(nom, lignes);
  }
  return details.get(nom);
}
function ligneDetail(lignes, i) {
  if (!lignes || !lignes[i]) return null;
  try { const l = JSON.parse(lignes[i]); return Array.isArray(l) ? l : null; } catch (e) { return null; }
}

const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'aux', 'au', 'en', 'sur', 'sous', 'et', 'a', 'l', 'd']);
export function voieLisible(v) {
  const abr = { R: 'Rue', RUE: 'Rue', AV: 'Avenue', AVE: 'Avenue', BD: 'Boulevard', BLD: 'Boulevard', PL: 'Place', IMP: 'Impasse', ALL: 'Allée', CHE: 'Chemin', CRS: 'Cours', QU: 'Quai', QUAI: 'Quai', RTE: 'Route', SQ: 'Square', PAS: 'Passage', LOT: 'Lotissement', RES: 'Résidence', CITE: 'Cité', HAM: 'Hameau', VLA: 'Villa', RPT: 'Rond-point', PROM: 'Promenade', SEN: 'Sente', TRA: 'Traverse', MTE: 'Montée', FG: 'Faubourg', CR: 'Chemin rural', VC: 'Voie communale', ZA: 'ZA' };
  const mots = String(v || '').trim().split(/\s+/).filter(Boolean);
  return mots.map((m, i) => {
    if (i === 0 && abr[m.toUpperCase()]) return abr[m.toUpperCase()];
    const bas = m.toLowerCase();
    if (i > 0 && PETITS.has(bas.replace(/['’]$/, ''))) return bas;
    return bas.replace(/(^|[-'’])([a-zà-ÿ])/g, (_, s, c) => s + c.toUpperCase());
  }).join(' ').replace(/(^| )([dl]) (?=[aeiouyhéèàâêîôûAEIOUYHÉÈÀÂÊÎÔÛ])/g, (_, a, c) => `${a}${c}'`);
}
const communeLisible = (c) => String(c || '').toLowerCase().replace(/(^|[\s-])(?!(?:de|du|des|la|le|les|sur|sous|en|et|aux?|lès|lez)(?:[\s-]|$))([a-zà-ÿ])/g, (_, s, x) => s + x.toUpperCase()).replace(/^./, (x) => x.toUpperCase());

export async function ventesComparables(env, requestUrl, r, { n = 12, candidats = 20, choix = null } = {}) {
  const base = new URL(requestUrl).origin;
  const idx = await chargerIndex(env, base);
  const marche = idx ? { donnees_du: idx.derniere_vente, donnees_depuis: idx.premiere_vente, annees: idx.annees, source: idx.source } : { donnees_du: null };
  if (!idx) return { ventes: [], candidats: [], assez: false, raison: 'donnees_absentes', marche };
  const trouve = await chercher(env, base, idx, r);
  Object.assign(marche, trouve.periode);
  if (trouve.raison) return { ventes: [], candidats: [], assez: false, raison: trouve.raison, marche };
  const comps = trouve.comps.slice(0, 40);
  // ventes atypiques : prix au m² très loin des autres (au-delà de 1,5 fois l'écart interquartile) ; elles restent
  // comptées et proposées, mais ne sont pas citées d'office
  let bornes = [0, Infinity];
  if (comps.length) {
    const pm2 = comps.map((c) => c.pm2).sort((a, b) => a - b);
    const q1 = quantile(pm2, 0.25), q3 = quantile(pm2, 0.75);
    if (comps.length >= MINI) bornes = [q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)];
    Object.assign(marche, {
      comparables: comps.length, m2_median: Math.round(quantile(pm2, 0.5)), m2_bas: Math.round(q1), m2_haut: Math.round(q3),
      rayon: Math.min(trouve.recherche, Math.max(50, Math.ceil(comps[comps.length - 1].d / 50) * 50)),
      // pour l'estimation en PDF : chaque vente sur l'axe des prix, et la médiane année par année (à partir de 3 ventes)
      points: pm2,
      par_annee: (marche.annees || []).map((a) => {
        const l = comps.filter((c) => Math.floor(c.mois / 100) === a).map((c) => c.pm2).sort((x, y) => x - y);
        return { annee: a, ventes: l.length, m2_median: l.length >= 3 ? Math.round(quantile(l, 0.5)) : null };
      }),
    });
  } else Object.assign(marche, { comparables: 0, rayon: trouve.recherche });
  // les plus proches du bien : distance, écart de surface, ancienneté de la vente
  const dmax = Math.max(1, comps.length ? comps[comps.length - 1].d : 1);
  const dernier = marche.donnees_du ? nMois(moisDe(marche.donnees_du)) : 0;
  const note = (c) => c.d / dmax + 1.5 * Math.abs(Math.log(c.surface / r.surface)) + 0.5 * Math.max(0, dernier - nMois(c.mois)) / 36;
  const proches = comps.map((c) => ({ c, s: note(c) })).sort((a, b) => a.s - b.s).slice(0, candidats).map((x) => x.c);
  const liste = [];
  for (const c of proches) {
    const l = c.det || ligneDetail(await detail(env, base, c.nom), c.i);
    const mois = `${Math.floor(c.mois / 100)}-${String(c.mois % 100).padStart(2, '0')}`;
    const v = {
      mois, surface: c.surface, pieces: c.pieces || null, terrain: r.type === 'maison' ? c.terrain || null : null,
      prix: l ? l[0] : null, prix_m2: c.pm2, voie: l ? voieLisible(l[1]) : '', commune: l ? communeLisible(l[2]) : '', distance: Math.round(c.d / 10) * 10,
      atypique: c.pm2 < bornes[0] || c.pm2 > bornes[1],
    };
    v.cle = [v.mois, v.prix ?? v.prix_m2, v.surface, v.voie].join('|');
    liste.push(v);
  }
  // ventes citées : celles que l'agent a choisies, sinon les « n » plus proches hors ventes atypiques
  const voulu = Array.isArray(choix) && choix.length ? new Set(choix) : null;
  let cites = 0;
  for (const v of liste) {
    v.retenue = voulu ? voulu.has(v.cle) && cites < n : !v.atypique && cites < n;
    if (v.retenue) cites++;
  }
  if (voulu && !cites) for (const v of liste) { v.retenue = !v.atypique && cites < n; if (v.retenue) cites++; }   // choix périmé (données refaites)
  const parDate = (a, b) => (a.mois < b.mois ? 1 : a.mois > b.mois ? -1 : a.distance - b.distance);
  return { ventes: liste.filter((v) => v.retenue).sort(parDate), candidats: liste.slice().sort(parDate), assez: comps.length >= MINI, marche };
}
