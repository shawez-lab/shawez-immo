/* Pages d'atterrissage des vidéos publicitaires (« En savoir plus »), demande de Shawez du 19/12/2026.

   Un vendeur arrive d'une vidéo, répond à deux questions de tri sur la page, puis fait l'estimation /estimer/.
   La demande porte la page d'origine (attribution.origine, vérifiée par originePublique) et les réponses de tri
   (qualif). Ce fichier dit seulement : de quelle campagne vient la demande, et le vendeur est-il sérieux ?
   Aucune lecture ni écriture de la base ici. */

export const CAMPAGNES = {
  '/vendre-en-60-jours/': { nom: 'Pub vidéo « Vendre en 60 jours »', court: 'pub 60 jours' },
  '/second-avis/': { nom: 'Pub vidéo « Second avis »', court: 'pub second avis' },
};

const CHOIX = {
  proprietaire: ['oui', 'non'],
  statut: ['pas_en_vente', 'agence', 'seul'],
  depuis: ['moins3', '3a6', 'plus6'],
  video: ['v1', 'v2', 'v3', 'v4', 'v5', 'v6'],
};

export const LIBELLES_QUALIF = {
  statut: { pas_en_vente: 'Pas encore en vente', agence: 'Déjà en vente avec une agence', seul: 'Déjà en vente, seul (particulier)' },
  depuis: { moins3: 'depuis moins de 3 mois', '3a6': 'depuis 3 à 6 mois', plus6: 'depuis plus de 6 mois' },
};

export function campagneDe(origine) {
  return (typeof origine === 'string' && CAMPAGNES[origine]) || null;
}

/* Réponses de tri : seules les valeurs connues sont gardées, le reste est ignoré sans erreur. */
export function lireQualif(q) {
  if (!q || typeof q !== 'object') return null;
  const r = {};
  for (const [k, liste] of Object.entries(CHOIX)) if (liste.includes(q[k])) r[k] = q[k];
  return Object.keys(r).length ? r : null;
}

/* Sérieux = propriétaire (s'il l'a dit) et projet de vente dans les 6 mois, ou bien déjà en vente. */
export function qualifie(rep) {
  const q = rep && rep.qualif || {};
  if (q.proprietaire === 'non') return false;
  if (q.statut === 'agence' || q.statut === 'seul') return true;
  return rep && (rep.delai === 'asap' || rep.delai === '6mois');
}

export function texteQualif(rep) {
  const q = rep && rep.qualif || {};
  const l = [];
  if (q.statut) l.push(LIBELLES_QUALIF.statut[q.statut] + (q.depuis && q.statut !== 'pas_en_vente' ? ' ' + LIBELLES_QUALIF.depuis[q.depuis] : ''));
  if (q.proprietaire) l.push(q.proprietaire === 'oui' ? 'Propriétaire' : 'Pas propriétaire');
  if (q.video) l.push('Vidéo ' + q.video.toUpperCase());
  return l.join(' · ');
}
