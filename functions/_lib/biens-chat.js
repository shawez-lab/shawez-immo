/* Ce que la bulle de discussion sait des biens à vendre, et le contrôle de ce qu'elle en dit.

   assets/chat/biens.json est écrit par outils/biens/bulle.py avec les valeurs des fiches du site : une ligne par bien,
   et sa fiche. La liste part à chaque message dans la consigne du modèle, mise en cache ; une fiche entière seulement
   pour le bien de la page, et pour ceux dont le lien ou la référence est déjà dans la conversation.

   Contrôle : un montant, une surface, un pourcentage ou un lien vient de ces textes ou du visiteur. Sinon la réponse
   est refusée avec la raison, réécrite une fois, puis remplacée par la réponse de secours. */

const SITE = 'shawez-immo.com';
const PAGES = ['/', '/estimer/', '/simulateur-pret-immobilier-dijon/', '/biens-a-vendre-dijon/', '/fonds-de-commerce-a-vendre-dijon/',
  '/vendre-commerce-dijon/', '/honoraires/', '/prix-immobilier-dijon/', '/prix-immobilier-cote-d-or/', '/location-immobiliere-dijon/',
  '/dpe-2027-dijon/', '/contact/'];

export async function lireBiens(env, request) {
  try {
    const { biens } = await (await env.ASSETS.fetch(new URL('/assets/chat/biens.json', request.url))).json();
    return Array.isArray(biens) ? biens : [];
  } catch { return []; }
}

export const listeDesBiens = (biens) => (biens.length
  ? `Les biens à vendre aujourd'hui, un par ligne. Il n'y en a pas d'autre :\n${biens.map((b) => b.ligne).join('\n')}`
  : `La liste des biens n'est pas disponible : tu n'en cites aucun et tu donnes ${SITE}/biens-a-vendre-dijon/.`);

/* Fiche du bien, son film, ou sa page en anglais : /biens/438-chateau-x/, /videos/438-chateau-x/, /en/chateau-x/.
   « pres-de » devient « near » dans l'adresse anglaise. */
function bienDeLaPage(biens, page) {
  const p = String(page || '').split(/[?#]/)[0].replace(/\/*$/, '/');
  return biens.find((b) => b.fiche && [b.chemin, b.chemin.replace('/biens/', '/videos/'), b.chemin.replace(/^\/biens\/[^-]+-/, '/en/').replace('-pres-de-', '-near-')].includes(p));
}

/* Deux fiches au plus : celle de la page, puis celle du bien cité en dernier. « textes » va du plus ancien au plus récent. */
export function fichesUtiles(biens, page, textes) {
  const vus = new Set([bienDeLaPage(biens, page)]);
  for (const t of [...textes].reverse()) {
    for (const b of biens) {
      if (b.fiche && (t.includes(b.chemin.slice(0, -1)) || new RegExp(`(?:r[ée]f(?:[ée]rence)?\\.?|n°|annonce) ?:? ?${b.ref}(?![\\w-])`, 'i').test(t))) vus.add(b);
    }
  }
  vus.delete(undefined);
  return [...vus].slice(0, 2);
}

/* ---- Nombres ---- */
const ZEROS = [0x660, 0x6f0, 0x966, 0xa66];              // chiffres arabes, persans, hindis et pendjabis
const enClair = (t) => String(t || '')
  .replace(/[٠-٩۰-۹०-९੦-੯]/g, (c) => String(c.charCodeAt(0) - ZEROS.filter((z) => z <= c.charCodeAt(0)).pop()))
  .replace(/[\u00a0\u202f\u2009\u066c]/g, ' ').replace(/\u066b/g, ',');

// « 1 600 000 », « 1.600.000 », « 1,600,000 », « 1 243,02 », « 1,6 ». Jamais collé à une lettre : « T3 159 000 € » vaut 159 000.
const N = String.raw`(?<![\p{L}\d.,])(\d{1,3}(?:[ .,]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?)`;
const EUROS = '(?:€|euros?|eur|ευρώ|يورو|یورو|यूरो|ਯੂਰੋ)';
const motif = (suite) => new RegExp(`${N} ?${suite}(?!\\p{L})`, 'giu');
const MONTANTS = [[motif(EUROS), 1], [/€()(\d{1,3}(?:,\d{3})+|\d+)/g, 1], [motif(`(?:k ?(?:${EUROS})?|mille)`), 1e3], [motif(`(?:m ?€|millions?)`), 1e6]];
const SURFACES = [[motif('(?:m²|m2|mètres? carrés?|metres? carres?|sq(?:uare)? ?m(?:et(?:er|re)s?)?)'), 1], [motif('(?:hectares?|ha|acres?)'), 1]];
const TAUX = [[motif('(?:%|pour cent|percent)'), 1]];
const TOUT = [[new RegExp(N, 'gu'), 1]];

const valeur = (s) => {
  const m = s.match(/^(\d{1,3}(?:[ .,]\d{3})+)(?:[.,](\d{1,2}))?$/);
  return m ? Number(`${m[1].replace(/\D/g, '')}.${m[2] || 0}`) : Number(s.replace(',', '.'));
};
const releve = (t, motifs) => motifs.flatMap(([r, fois]) => [...enClair(t).matchAll(r)].map((m) => ({ ecrit: m[0].trim(), vaut: valeur(m[2] || m[1]) * fois })));
const inconnu = (dits, connus, ecart) => dits.find((d) => !connus.some((c) => Math.abs(c - d.vaut) < ecart));

/* ---- Liens ---- */
const LIEN = /(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+(?:com|fr|net|org|eu|io|immo|info))(?![a-z0-9-])(\/[^\s),]*)?/gi;
const MAIL = /[\w.+'-]+@[\w-]+(?:\.[\w-]+)+/g;

/* La fenêtre de discussion prend dans le lien la ponctuation qui le suit. */
export const liensPropres = (t) => String(t || '').replace(/(shawez-immo\.com\/[^\s),]*?)[.;:!?»"'’*]+(?=\s|$)/g, '$1');

/* Raison du refus, ou null. « lu » : liste, fiches et réponses déjà parties ; « visiteur » : ses messages et son budget. */
export function controleBiens(t, biens, lu, visiteur) {
  const sesNombres = releve(visiteur, TOUT).map((x) => x.vaut);
  const euros = releve(t, MONTANTS);
  const montant = inconnu(euros, [...releve(`${lu}\n${visiteur}`, MONTANTS).map((x) => x.vaut), ...sesNombres, ...sesNombres.map((n) => n * 1000)], 1);
  if (montant) return `« ${montant.ecrit} » n'est ni dans la liste des biens ni dans les mots du visiteur`;
  const surface = inconnu(releve(t, SURFACES), [...releve(lu, SURFACES).map((x) => x.vaut), ...sesNombres], 0.51);
  if (surface) return `« ${surface.ecrit} » n'est ni dans la liste des biens ni dans les mots du visiteur`;
  const taux = inconnu(releve(t, TAUX), sesNombres, 0.01);
  if (taux) return `« ${taux.ecrit} » est un pourcentage que tu n'as pas à donner`;

  const mail = (t.match(MAIL) || []).find((m) => !visiteur.toLowerCase().includes(m.toLowerCase()));
  if (mail) return 'le message donne une adresse mail que le visiteur n\'a pas écrite';
  const cites = new Set();
  for (const [, site, chemin = '/'] of t.replace(MAIL, ' ').matchAll(LIEN)) {
    const c = chemin.split(/[?#]/)[0].replace(/\/*$/, '/');
    const siens = biens.filter((b) => b.chemin === c);
    if (site.toLowerCase() !== SITE || !(PAGES.includes(c) || siens.length)) return `le lien ${site}${chemin} n'existe pas, recopie celui de la liste`;
    if (siens.length === 1) cites.add(siens[0]);
  }
  // Une réponse en ourdou ou en grec ne dit pas « sous offre » en lettres latines.
  const lettres = t.replace(LIEN, '').match(/\p{L}/gu) || [];
  const latin = lettres.filter((c) => /\p{Script=Latin}/u.test(c)).length * 2 > lettres.length;
  for (const b of cites) {
    if (latin && b.etat !== 'en vente' && !/offre|compromis|offer|agreed|sold|contract/i.test(t)) return `le bien ${b.ref} est ${b.etat}, tu dois le dire`;
    if (b.prix && euros.some((e) => e.vaut >= 20000) && !euros.some((e) => Math.abs(e.vaut - b.prix) < 1)) return `le prix du bien ${b.ref} n'est pas le bon, recopie celui de la liste`;
  }
  return null;
}

/* ---- Numéro et mail laissés par le visiteur ---- */
const TELEPHONE = /(?<![\d+])(?:(?:\+ ?|00 ?)\d{1,3}[ .-]?(?:\(0\)[ .-]?)?\d(?:[ .-]?\d){7,11}|0[1-9](?:[ .-]?\d){8}|[67](?:[ .-]?\d\d){4})(?!\d)/g;

export function coordonnees(texte) {
  const t = enClair(texte);
  const numeros = (t.match(TELEPHONE) || []).map((n) => {
    const c = n.replace(/\(0\)/, '').replace(/[^\d+]/g, '').replace(/^00/, '+');
    const francais = c.match(/^(?:\+33|0)?([1-9]\d{8})$/);
    return francais ? `0${francais[1]}`.replace(/(\d{2})(?=\d)/g, '$1 ') : c;
  });
  return [...new Set([...numeros, ...(t.match(MAIL) || []).map((m) => m.toLowerCase())])];
}
