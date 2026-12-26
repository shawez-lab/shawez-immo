/* Où se trouve un bien, tel qu'on l'écrit en public. Même règle que outils/biens/lieux.py.

   Certains biens ne disent pas leur commune (outils/biens/lieux-discrets.json) : dans annonces.json, leur « commune »
   est un lieu plus large qui commence par « Près de ». On écrit alors « près de Beaune », jamais « à Près de Beaune ».
   La commune et l'adresse, Shawez les donne lui-même à un acheteur sérieux et qualifié. */
const PRES_DE = /^près (de |d['’])/i;
const VOYELLE = /^[aeiouyéèêh]/i;

export const lieuDiscret = (commune) => PRES_DE.test(commune || '');

// « à Talant », « près de Beaune »
export const aLieu = (commune) => lieuDiscret(commune) ? `p${commune.slice(1)}` : `à ${commune}`;

// « in Dijon », « near Beaune »
export const aLieuEn = (commune) => lieuDiscret(commune) ? `near ${commune.replace(PRES_DE, '')}` : `in ${commune}`;

// « de Talant », « d’Ahuy », « près de Beaune »
export const deLieu = (commune) => lieuDiscret(commune) ? aLieu(commune) : `${VOYELLE.test(commune) ? 'd’' : 'de '}${commune}`;
