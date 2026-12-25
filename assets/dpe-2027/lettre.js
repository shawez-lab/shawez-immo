/* Lettre d'un DPE au 1er janvier 2027 (page /dpe-2027-dijon/).
   L'électricité est comptée 2,3 jusqu'à fin 2025, 1,9 en 2026 (arrêté du 13 août 2025), 1,7 dès 2027 (arrêté du 19 août 2026).
   Lettres : seuils de l'arrêté du 25 mars 2024, plus hauts pour les logements de moins de 40 m² depuis le 1er juillet 2024.
   Le numéro du DPE est cherché dans la base publique de l'ADEME. Rien n'est enregistré ni envoyé ailleurs. */
(() => {
  'use strict';

  // surface de référence, puis énergie et émissions de A à F. La lettre est perdue dès que la valeur ATTEINT la limite.
  const TABLEAU = `8 146 11 186 16 386 44 505 68 622 90 739 122
9 134 11 174 16 355 42 464 65 574 87 685 118
10 124 10 164 15 329 40 428 62 533 84 640 115
11 117 10 157 15 311 39 403 61 503 82 607 113
12 112 9 152 14 296 38 381 59 478 81 578 111
13 108 9 148 14 283 37 363 58 456 79 554 110
14 104 9 144 14 273 37 348 58 437 78 532 108
15 100 8 140 13 263 36 333 56 421 76 514 107
16 97 8 137 13 255 35 325 55 412 76 504 106
17 95 8 135 13 248 35 318 55 404 75 496 105
18 92 8 132 13 241 34 311 54 397 75 489 105
19 90 8 130 13 235 34 305 54 390 74 482 105
20 88 8 128 13 230 34 300 54 385 74 476 104
21 87 8 127 13 225 33 295 53 380 74 471 104
22 85 7 125 12 221 33 291 53 375 73 466 103
23 84 7 124 12 217 33 287 53 371 73 462 103
24 82 7 122 12 214 33 284 53 367 73 458 103
25 81 7 121 12 210 32 280 52 363 73 454 103
26 80 7 120 12 207 32 277 52 360 72 451 103
27 79 7 119 12 204 32 274 52 357 72 447 102
28 78 7 118 12 202 32 272 52 354 72 444 102
29 77 7 117 12 199 32 269 52 351 72 442 102
30 76 7 116 12 197 32 267 52 349 72 439 102
31 76 7 116 12 195 31 265 51 346 72 437 102
32 75 7 115 12 193 31 263 51 344 71 434 101
33 74 7 114 12 191 31 261 51 342 71 432 101
34 74 7 114 12 189 31 259 51 340 71 430 101
35 73 7 113 12 188 31 258 51 338 71 428 101
36 72 7 112 12 186 31 256 51 337 71 427 101
37 72 7 112 12 185 31 255 51 335 71 425 101
38 71 7 111 12 183 31 253 51 333 71 423 101
39 71 7 111 12 182 31 252 51 332 71 422 101
40 70 6 110 11 180 30 250 50 330 70 420 100`;
  const LIGNES = new Map(TABLEAU.split('\n').map(l => {
    const [m, ...v] = l.split(' ').map(Number);
    return [m, v];
  }));
  const LETTRES = 'ABCDEFG';
  const NEUF = 1.7;                 // facteur de l'électricité à partir du 1er janvier 2027
  const ARRONDI = 1e-6;             // 1,7 × 100 ne doit pas donner 169 à cause du calcul binaire

  const entier = v => Math.floor(v + ARRONDI);

  /* Limites hautes des classes A à F pour une surface, énergie puis émissions. */
  function limites(surface, montagne = false) {
    let v;
    if (surface >= 40) v = LIGNES.get(40);
    else if (surface <= 8) v = LIGNES.get(8);
    else {
      const m = Math.floor(surface), a = LIGNES.get(m), b = LIGNES.get(m + 1);
      v = a.map((x, i) => Math.round(x + (b[i] - x) * (surface - m)));
    }
    const energie = v.filter((_, i) => i % 2 === 0), climat = v.filter((_, i) => i % 2 === 1);
    // au-dessus de 800 m, les classes E et F vont plus loin
    if (montagne && surface >= 40) { energie.splice(4, 2, 390, 500); climat.splice(4, 2, 80, 110); }
    return { energie, climat };
  }

  function rang(valeur, bornes) {
    const v = entier(valeur), i = bornes.findIndex(b => v < b - ARRONDI);
    return i < 0 ? 6 : i;
  }

  /* Facteur de l'électricité imprimé sur un DPE selon sa date (AAAA-MM-JJ). */
  const facteurDu = date => date < '2026-01-01' ? 2.3 : date < '2027-01-01' ? 1.9 : NEUF;

  /* primaire : consommation connue, où l'électricité est comptée `facteur`. electricite : sa part, en énergie finale.
     Tout est en kWh par m² et par an. date : celle du DPE. */
  function recalcul({ primaire, facteur, electricite, emissions, surface, date, montagne = false }) {
    const brut = f => primaire - (facteur - f) * electricite;
    const etat = (f, l) => {
      const energie = rang(brut(f), l.energie), climat = rang(emissions, l.climat);
      return { conso: entier(brut(f)), lettre: LETTRES[Math.max(energie, climat)], energie, climat };
    };
    const l = limites(surface, montagne);
    const papier = etat(facteurDu(date), date < '2024-07-01' ? limites(40, montagne) : l);
    const neuf = etat(NEUF, l), r = LETTRES.indexOf(neuf.lettre);
    const en2026 = date < '2027-01-01' ? etat(1.9, l) : neuf;     // l'attestation de 2026, pour les DPE plus anciens
    return {
      papier, en2026, neuf, gagne: neuf.lettre < papier.lettre,
      parLeClimat: neuf.climat > neuf.energie,                    // la lettre vient des émissions, qui ne bougent pas
      manque: r && neuf.climat < r ? neuf.conso - l.energie[r - 1] + 1 : 0,
      presLimite: l.energie.some(b => Math.abs(brut(NEUF) - b) <= 1.5)
    };
  }

  /* Part d'électricité retrouvée à partir des deux consommations : seule l'électricité est multipliée. */
  const partElectrique = (primaire, finale, facteur) =>
    Math.min(primaire / facteur, Math.max(0, (primaire - finale) / (facteur - 1)));

  /* L'ADEME refait l'énergie primaire de toute sa base à chaque changement, à une date qu'elle n'annonce pas.
     Le facteur en cours se lit sur quelques logements tout électriques : énergie primaire divisée par énergie finale. */
  function facteurBase(lignes) {
    const r = (lignes || []).map(l => l.conso_5_usages_par_m2_ep / l.conso_5_usages_par_m2_ef).filter(Number.isFinite).sort((x, y) => x - y);
    if (r.length < 5) return null;
    const milieu = r[Math.floor(r.length / 2)];
    return [1.9, NEUF].find(f => Math.abs(milieu - f) < 0.04) || null;
  }

  /* Une ligne de la base publique. facteurConnu : celui de facteurBase. Sans lui, le détail des énergies de la fiche
     doit désigner 1,7 sans hésitation, sinon c'est 1,9. */
  function depuisBase(r, facteurConnu = null) {
    const surface = r.surface_habitable_logement || r.surface_habitable_immeuble;
    const finale = r.conso_5_usages_par_m2_ef, primaire = r.conso_5_usages_par_m2_ep, emissions = r.emission_ges_5_usages_par_m2;
    const date = String(r.date_etablissement_dpe || '').slice(0, 10);
    if (![surface, finale, primaire, emissions].every(v => typeof v === 'number' && v >= 0) || !surface || !finale || !date) return null;
    let lue = 0;
    for (const n of ['n1', 'n2', 'n3'])
      if (/^[ÉE]\u0301?lectricit/.test(r['type_energie_' + n] || '')) lue += r['conso_5_usages_ef_energie_' + n] || 0;
    lue = Math.min(finale, lue / surface);
    const ecart = f => Math.abs(partElectrique(primaire, finale, f) - lue);
    const facteur = date >= '2027-01-01' ? NEUF : facteurConnu || (ecart(NEUF) < 1 && ecart(1.9) > 2 ? NEUF : 1.9);
    const calcul = electricite => recalcul({
      primaire, facteur, electricite, emissions, surface, date, montagne: r.classe_altitude === 'supérieur à 800m'
    });
    const res = calcul(partElectrique(primaire, finale, facteur));
    // la fiche et le calcul inverse donnent chacun une part d'électricité : si elles mènent à deux lettres, on ne devine pas
    const toutElectrique = Math.abs(primaire / finale - facteur) < 0.02;
    if (!toutElectrique && calcul(lue).neuf.lettre !== res.neuf.lettre) return null;
    // la lettre publiée doit se retrouver avec le même calcul, sinon la fiche a une particularité que l'on ne connaît pas
    const l = limites(surface, r.classe_altitude === 'supérieur à 800m');
    if (r.etiquette_dpe && r.etiquette_dpe !== LETTRES[Math.max(rang(primaire, l.energie), rang(emissions, l.climat))]) return null;
    return { ...res, surface, date };
  }

  /* Les chiffres de la première page du DPE papier. */
  function depuisPapier({ surface, primaire, finale, emissions, date }) {
    const facteur = facteurDu(date);
    if (![surface, primaire, finale, emissions].every(v => Number.isFinite(v) && v >= 0) || surface < 5 || !finale) return null;
    if (primaire < finale - 1 || primaire > finale * facteur + 3) return null;
    return { ...recalcul({ primaire, facteur, electricite: partElectrique(primaire, finale, facteur), emissions, surface, date }), surface, date };
  }

  /* 13 caractères : année, département, une lettre, sept chiffres, une lettre. O et 0 se confondent à la lecture. */
  function numero(texte) {
    const t = String(texte || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (t.length !== 13) return '';
    const n = [...t].map((c, i) => i === 4 || i === 12
      ? ({ 0: 'O', 1: 'I' }[c] || c)
      : (i === 3 && /[AB]/.test(c) ? c : ({ O: '0', Q: '0', I: '1', L: '1', S: '5', B: '8' }[c] || c))).join('');
    return /^\d{3}[0-9AB][A-Z]\d{7}[A-Z]$/.test(n) ? n : '';
  }

  window.DPE2027 = Object.freeze({ limites, recalcul, facteurBase, depuisBase, depuisPapier, numero });
})();
