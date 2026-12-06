/* Ce que seul Shawez peut donner à ses PDF (estimation et avis de valeur).

   Le gabarit n'invente rien : une rubrique vide n'est pas imprimée. Tout ce qui est écrit ici part chez chaque vendeur,
   sous son nom. Donc :
     - extraits : des passages courts d'avis de sa fiche Google, MOT POUR MOT, avec le prénom tel qu'il est publié.
       Jamais un avis réécrit, résumé ou inventé. Trois au plus sont montrés.
     - message_video : le lien de son message filmé (lui, face caméra) et sa durée dite en mots (« 40 secondes »).
     - garantie : la phrase exacte de sa garantie, validée avec l'agence ET écrite dans le mandat. Sans cela : null.
     - acheteurs : les recherches en cours de son fichier d'acheteurs, sans nom ni téléphone (type de bien, communes en
       minuscules sans accent, budget maximal), avec la date du relevé. Passé RELEVE_VALABLE jours, le chiffre n'est plus
       imprimé : un relevé ancien ne se présente pas comme « en ce moment ». */

export const CONTENU_PDF = {
  extraits: [],
  message_video: null,
  garantie: null,
  acheteurs: { releve: null, recherches: [] },
};

const RELEVE_VALABLE = 21;
const cle = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* Combien d'acheteurs du fichier cherchent ce bien-là : même type, commune dans leur secteur, et un budget qui atteint
   au moins le bas de la fourchette. Rend { nombre, texte, releve } ou null (aucun, relevé trop ancien, pas de fourchette). */
export function acheteursPour(contenu, bien = {}, bas = 0, jour = new Date().toISOString().slice(0, 10)) {
  const a = contenu && contenu.acheteurs;
  if (!a || !a.releve || !Array.isArray(a.recherches) || !(bas > 0)) return null;
  const age = (Date.parse(jour) - Date.parse(a.releve)) / 86400000;
  if (!(age >= 0 && age <= RELEVE_VALABLE)) return null;
  const type = bien.type === 'maison' || bien.type === 'appartement' ? bien.type : null, commune = cle(bien.commune);
  if (!type || !commune) return null;
  const nombre = a.recherches.filter((r) => r && r.type === type && r.budget >= bas && (r.communes || []).some((c) => cle(c) === commune)).length;
  if (!nombre) return null;
  const quoi = type === 'maison' ? 'une maison' : 'un appartement';
  return {
    nombre, releve: a.releve,
    texte: nombre > 1
      ? `acheteurs inscrits dans mon fichier cherchent en ce moment ${quoi} à ${bien.commune}, avec un budget qui correspond à votre fourchette.`
      : `acheteur inscrit dans mon fichier cherche en ce moment ${quoi} à ${bien.commune}, avec un budget qui correspond à votre fourchette.`,
  };
}
