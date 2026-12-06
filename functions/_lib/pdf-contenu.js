/* Ce que seul Shawez peut donner à ses PDF (estimation et avis de valeur).

   Le gabarit n'invente rien : une rubrique vide n'est pas imprimée. Tout ce qui est écrit ici part chez chaque vendeur,
   sous son nom. Donc :
     - extraits : des passages courts d'avis de sa fiche Google, MOT POUR MOT, avec le prénom tel qu'il est publié.
       Jamais un avis réécrit, résumé ou inventé. Trois au plus sont montrés, quatorze mots au plus chacun, un seul
       passage par avis. Relevés sur sa fiche le 06/12/2026 (accord de Shawez du même jour pour citer les prénoms).
     - message_video : le lien de son message filmé (lui, face caméra) et sa durée dite en mots (« 40 secondes »).
     - garantie : la phrase exacte de sa garantie, validée avec l'agence ET écrite dans le mandat. Sans cela : null.
     - acheteurs : les recherches ACTIVES de son registre d'acheteurs (Google Doc « Acquéreurs — critères et alertes »),
       sans nom ni téléphone : type de bien, communes (ou « autour » : latitude, longitude, kilomètres), budget maximal
       dit par l'acheteur, surface et chambres minimales s'il les a données. Une recherche sans budget connu n'est pas
       comptée. Avec la date du relevé : passé RELEVE_VALABLE jours, le chiffre n'est plus imprimé, parce qu'un relevé
       ancien ne se présente pas comme « en ce moment ». */

export const CONTENU_PDF = {
  extraits: [
    { prenom: 'Raman', texte: 'Un agent immobilier très professionnel, sérieux, disponible et à l’écoute.' },
    { prenom: 'Alexandra', texte: 'Il fait preuve d’une grande dimension humaine.' },
    { prenom: 'Muhammad', texte: 'C’est un vrai plaisir d’avoir eu affaire à vous. Je recommande vivement !' },
  ],
  message_video: null,
  garantie: null,
  acheteurs: {
    releve: '2026-12-06',
    recherches: [
      { type: 'appartement', communes: ['dijon'], budget: 190000, chambres_min: 2 },
      { type: 'maison', autour: [47.3220, 5.0415, 20], budget: 235000, surface_min: 80, chambres_min: 3 },
      { type: 'appartement', communes: ['saint-apollinaire', 'chevigny-saint-sauveur', 'fontaine-les-dijon'], budget: 220000, surface_min: 60, chambres_min: 2 },
      { type: 'appartement', communes: ['dijon'], budget: 250000 },
      { type: 'appartement', communes: ['dijon'], budget: 180000, surface_min: 60 },
    ],
  },
};

const RELEVE_VALABLE = 21;
const cle = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; };

/* Combien d'acheteurs du fichier cherchent ce bien-là : même type, commune dans leur secteur, surface et chambres
   suffisantes quand ils en demandent, et un budget maximal qui atteint le bas de la fourchette sans dépasser une fois et
   demie le haut (au-delà, l'acheteur cherche autre chose). Rend { nombre, texte, releve }, ou null : aucun acheteur,
   relevé trop ancien, pas de fourchette. bien : { type, commune, surface, chambres, lat, lon }. */
export function acheteursPour(contenu, bien = {}, bas = 0, haut = 0, jour = new Date().toISOString().slice(0, 10)) {
  const a = contenu && contenu.acheteurs;
  if (!a || !a.releve || !Array.isArray(a.recherches) || !(bas > 0) || !(haut >= bas)) return null;
  const age = (Date.parse(jour) - Date.parse(a.releve)) / 86400000;
  if (!(age >= 0 && age <= RELEVE_VALABLE)) return null;
  const type = bien.type === 'maison' || bien.type === 'appartement' ? bien.type : null, commune = cle(bien.commune);
  if (!type) return null;
  const nombre = a.recherches.filter((r) => {
    if (!r || r.type !== type || !(r.budget >= bas && r.budget <= haut * 1.5)) return false;
    if (r.surface_min && bien.surface > 0 && bien.surface < r.surface_min) return false;
    if (r.chambres_min && bien.chambres != null && bien.chambres !== '' && +bien.chambres < r.chambres_min) return false;
    if (Array.isArray(r.autour)) return Number.isFinite(+bien.lat) && Number.isFinite(+bien.lon) && km(r.autour[0], r.autour[1], +bien.lat, +bien.lon) <= r.autour[2];
    return !!commune && (r.communes || []).some((c) => cle(c) === commune);
  }).length;
  if (!nombre) return null;
  const quoi = type === 'maison' ? 'une maison' : 'un appartement';
  return {
    nombre, releve: a.releve,
    texte: `${nombre > 1 ? 'acheteurs inscrits dans mon fichier cherchent' : 'acheteur inscrit dans mon fichier cherche'} en ce moment ${quoi} dans votre secteur, avec un budget compatible avec votre fourchette.`,
  };
}
