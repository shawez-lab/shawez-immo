/* Quel bien une personne cite-t-elle dans un message écrit (message privé, réponse à une story, WhatsApp) ?

   Le mot d'une vidéo (« CHÂTEAU ») est facile à reconnaître. Les vrais messages ressemblent plutôt à « le restaurant à
   Dijon à 49000€ », « la maison de Montchapet » ou « j'ai plusieurs commerces à vendre ». Jusqu'au 25/12/2026, aucun
   restaurant n'était reconnu, la maison de Montchapet donnait un deux-pièces, le prix écrit ne servait à rien et un
   vendeur recevait une maison à visiter.

   Ordre de confiance :
   1. le mot d'une vidéo écrit seul ;
   2. un mot précis, ou plusieurs mots qui vont ensemble (le plus long gagne) ;
   3. le prix affiché dans la vidéo ;
   4. la commune et le type, cherchés dans le catalogue du jour ;
   5. un mot courant (« maison », « restaurant ») : la réponse demande alors si c'est bien ce bien-là.

   Le registre (videos-biens.json) et le catalogue (annonces.json) arrivent en argument : aucun appel réseau ici.
   Réglages facultatifs d'un mot du registre :
   - « usage » : « seul »    → compte seulement écrit seul (« JARDIN »), jamais dans « une maison avec jardin » ;
   - « usage » : « courant » → compte aussi dans une phrase, en dernier recours, et la réponse demande confirmation ;
   - « meme » : « <mot> »    → autre façon d'écrire un mot déjà déclaré ;
   - « quartier » : true    → le mot désigne un quartier de Dijon ;
   - « choix » : [{ « mot » ou « ref », « dit » }] → plusieurs biens possibles, cités avec leur prix du jour ;
   - un mot qui contient « + » (« maison+montchapet ») demande tous ses mots, dans n'importe quel ordre.
   Les blocs « sejour » et « autres_sejours » du registre décrivent les maisons des vidéos qui se louent pour un séjour (sejourCite).

   Résultat : { cle, precis } un bien, { choix, lien ou lot, precis } plusieurs biens possibles,
   { indisponible: { type, commune, recherche }, precis } plus rien de ce genre à vendre là-bas, ou null. */
import { aLieu, lieuDiscret } from './lieu.js';

export const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const enMots = (s) => ` ${sansAccents(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;

// Montants écrits par une personne : « 54900€ », « 54 900 », « 49.000 € », « 450k », « 1,6 million ».
// Sous 20 000 €, c'est un loyer, une surface ou une année, jamais le prix d'un bien.
export function montantsCites(texte) {
  const t = String(texte || '').replace(/[\u00a0\u202f]/g, ' ');
  const vus = new Set();
  // Une lettre collée devant n'est pas un prix : « T3 159 000 € » vaut 159 000, pas 3 159 000.
  for (const m of t.matchAll(/(?<![\d.,a-z])(\d{1,3}(?:[ .]\d{3})+|\d{4,7})(?!\d)/gi)) vus.add(Number(m[1].replace(/\D/g, '')));
  for (const m of t.matchAll(/(?<![\d.,a-z])(\d{2,4}) ?k(?![a-z])/gi)) vus.add(Number(m[1]) * 1000);
  for (const m of t.matchAll(/(?<!\d)(\d+(?:[.,]\d+)?) ?(?:m€|millions?)(?![a-z])/gi)) vus.add(Math.round(Number(m[1].replace(',', '.')) * 1e6));
  return [...vus].filter(n => n >= 20000);
}
const enEuros = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + ' €';

// Budget annoncé (« vous avez la même chose à moins de 600 000 € ? ») : il faut une tournure de budget explicite.
const CUE_BUDGET = /\b(moins de|en dessous|au dessous|sous|maxi|maximum|max|budget|jusqu|pas plus de|abordable)\b/i;
export function budgetDuTexte(texte) {
  const t = sansAccents(texte).replace(/[\u00a0\u202f]/g, ' ');
  if (!CUE_BUDGET.test(t)) return 0;
  let max = 0;
  for (const m of t.matchAll(/(\d[\d\s.]{0,12}\d|\d)\s*(k\b|€|euros?\b)?/g)) {
    let n = parseInt(String(m[1]).replace(/[\s.]/g, ''), 10);
    if (!Number.isFinite(n)) continue;
    if (/^k/i.test(m[2] || '')) n *= 1000;
    if (n >= 20000 && n <= 5000000 && n > max) max = n;
  }
  return max;
}

/* ---- Ce que la personne veut faire ---- */

// « Je vends ma maison », « combien vaut mon appartement », « j'ai plusieurs commerces à vendre » : elle parle de SON bien.
// « Le studio à vendre », « je cherche une maison à vendre » ou « vous vendez » n'en font pas partie.
const VENDRE = [
  / (je|j|on|nous) (\w+ )?((peut etre|bientot|aussi|egalement|prochainement) )?((a|de) )?(vends|vend|vendons|vendre) /,
  / (vendre|estimer|evaluer|expertiser) (\w+ )?(ma|mon|mes|notre|nos) /,
  / (estimation|valeur|prix) de (ma|mon|mes|notre|nos) /,
  / (vaut|vaudrait|valent) (ma|mon|mes|notre|nos) /,
  / faire (estimer|une estimation) | (voudrais|veux|souhaite|souhaiterais|aimerais|besoin) (d |avoir )?(une |l )?estimation /,
];
const EN_VEND = / (j ai|jai|on a|nous avons) (un|une|deux|trois|plusieurs|des|mon|ma|mes|notre|nos|\d+) (\w+ ){0,5}a vendre /;
const DEMANDE = / (question|questions|info|infos|renseignement|renseignements|interet) /;
export function veutVendre(texte) {
  const mots = enMots(texte);
  return /^(estimation|estimer|vendre|vendeur)$/.test(motSeul(mots)) || VENDRE.some(r => r.test(mots)) || (EN_VEND.test(mots) && !DEMANDE.test(mots));
}

// « Je cherche une maison à Dijon » : elle décrit ce qu'elle cherche, elle ne parle pas d'un bien vu en vidéo.
export const estEnRecherche = (texte) => budgetDuTexte(texte) > 0 || / (cherche|cherches|cherchons|chercher|recherche|recherchons|rechercher) /.test(enMots(texte));

export const veutAcheter = (texte) => / (achat|achet\w*|acquerir|acquisition|acquereur|invest\w*|interess\w*|visite\w*|reprendre|reprise|dossier) /.test(enMots(texte));

// « Je cherche un appartement en location » : aucun bien à vendre à présenter. Un investisseur, lui, achète pour louer.
export function chercheLocation(texte) {
  const mots = enMots(texte);
  return / (location|louer|colocation|locataire) /.test(mots) && !veutAcheter(texte)
    && !/ (vendre|vente|rapport|rendement|locatif|mettre|saisonniere) /.test(mots);
}

// « Merci pour votre message », « C'est fait », « Désolée de cette réponse tardive », « Ça ne m'intéresse pas », un cœur : la personne
// répond à quelqu'un, elle ne demande rien. Une politesse de fin (« merci d'avance pour votre retour ») ne compte pas,
// et « oui, ça m'intéresse » non plus : c'est peut-être la réponse à une vidéo.
const SALUT = /^( (bonjour|bonsoir|salut|slt|hello|hey|hi|coucou|cc|shawez|ali|monsieur|mr|a toi|a vous))+(?= )/;
const REPONSE = [
  /^ merci (\w+ ){0,3}(pour|de) (ton|ta|tes|votre|vos|l|la|le|les|cette|ces) (message|retour|reponse|infos?|informations?|precisions?|proposition|invitation) /,
  /^ (\w+ ){0,2}(desolee?|pardon) (\w+ ){0,5}(reponse|repondre|reponds|retard|(ton|votre) message) /,
  /^ merci( (a|toi|vous|beaucoup|bcp|bien|encore|mille|fois|le|mon|chef|boss|frere|frero|fro|bro|ami|shawez|ali|et|bonne|bon|journee|soiree|week|end|weekend))* $/,
];
const FAIT = /^ (\w+ ){0,2}c ?est (tout bon c ?est )?(bien )?fait /;
const REFUSE = / (passe mon tour|(pas|plus) interess\w*|interesse pas|pas (donner )?suite|personne pour|rien a vendre|pas pour (moi|nous)) /;
export function estUneReponse(texte) {
  const mots = enMots(texte);
  if (!mots.trim()) return /\S/.test(String(texte || ''));
  const debut = mots.replace(SALUT, '');
  return REPONSE.some(r => r.test(debut)) || (!/\?/.test(texte) && (FAIT.test(debut) || REFUSE.test(mots)));
}

/* ---- Reconnaître le bien ---- */

// Politesse autour d'un mot-clé : « Bonjour, CHÂTEAU svp » reste un mot-clé écrit seul.
const POLITESSE = new Set(('bonjour bonsoir salut hello coucou hey hi svp stp merci s il te vous plait please d avance beaucoup '
  + 'le la les l un une de du des pour visite visiter info infos dossier mot').split(' '));
const motSeul = (mots) => mots.trim().split(' ').filter(m => !POLITESSE.has(m)).join(' ');

const present = (mots, cle) => cle.includes('+')
  ? cle.split('+').every(m => mots.includes(enMots(m)))
  : mots.includes(enMots(cle));
const longueur = (cle) => cle.split(/[ +]/).length;

const RETIRE = /^(retiree?|vendue?|indisponible|archivee?)$/;
const retire = (x) => [x?.status, x?.statut].some(e => RETIRE.test(sansAccents(e)));
const enVente = (a) => a?.status === 'en vente';

// L'entrée d'un mot, ou celle du mot qu'il remplace (« meme »).
const motDe = (registre, mot) => {
  const entree = registre.motscles?.[mot];
  return entree?.meme ? registre.motscles[entree.meme] : entree;
};

// Ce que désigne un mot ou une référence, et son prix du jour. Null si le bien n'est plus à vendre.
function aVendre({ mot, ref }, registre, annonces) {
  const entree = mot ? motDe(registre, mot) : { ref };
  if (!entree || retire(entree) || retire(entree.manuel)) return null;
  const cle = mot ? `mot:${sansAccents(mot)}` : `ref:${ref}`;
  if (entree.ref) return enVente(annonces[entree.ref]) ? { cle, prix: Math.round(Number(annonces[entree.ref].prix)) || 0 } : null;
  if (!entree.manuel) return null;
  const suivie = annonces[entree.annonce];
  return suivie && !enVente(suivie) ? null : { cle, prix: montantsCites(entree.manuel.prix)[0] || 0 };
}

const phrase = (morceaux) => morceaux.length < 2 ? morceaux.join('') : `${morceaux.slice(0, -1).join(', ')} et ${morceaux.at(-1)}`;

// Plusieurs biens possibles. Un budget départage : le plus cher qui y entre, et le suivant cité à côté.
// Sinon on les cite tous avec leur prix, et la personne dit lequel.
function departager(biens, budget, precis, lien) {
  const cite = (b) => `${b.dit}${b.prix ? ` à ${enEuros(b.prix)}` : ''}`;
  if (budget) {
    const [bien, autre] = biens.filter(b => b.prix && b.prix <= budget).sort((a, b) => b.prix - a.prix);
    return bien ? { cle: bien.cle, precis, ...(autre ? { autre: cite(autre) } : {}) } : null;
  }
  if (biens.length < 2) return biens.length ? { cle: biens[0].cle, precis } : null;
  return { choix: phrase(biens.map(cite)), precis, ...(lien ? { lien } : {}) };
}

function parMot(mot, registre, annonces, budget, precis) {
  const cible = motDe(registre, mot);
  if (!cible?.choix) return { cle: `mot:${sansAccents(mot)}`, precis };
  const biens = cible.choix.map(c => ({ ...aVendre(c, registre, annonces), dit: c.dit })).filter(b => b.cle);
  return departager(biens, budget, precis, cible.lien);
}

const CHOIX_MAX = 5;
const EN_LETTRES = ['', '', 'deux', 'trois', 'quatre', 'cinq'];
// Le prix affiché en grand dans la vidéo désigne le bien s'il est le seul en vente à ce prix.
function parPrix(texte, registre, annonces) {
  const montants = montantsCites(texte);
  if (!montants.length) return null;
  const trouves = new Map();
  for (const [ref, a] of Object.entries(annonces)) {
    if (enVente(a) && montants.includes(Math.round(Number(a.prix)))) trouves.set(ref, `ref:${ref}`);
  }
  for (const [mot, entree] of Object.entries(registre.motscles || {})) {
    if (!entree.manuel || !aVendre({ mot }, registre, annonces)) continue;
    if (!montantsCites(entree.manuel.prix).some(p => montants.includes(p))) continue;
    if (entree.annonce) trouves.delete(entree.annonce);   // même bien, présenté à part
    if (!trouves.has(entree.manuel.ref)) trouves.set(entree.manuel.ref, `mot:${sansAccents(mot)}`);
  }
  // Deux lots au même prix, vendus aussi ensemble (« 544-545 ») : l'annonce des deux si elle parle des deux.
  const refs = [...trouves.keys()].sort();
  const lot = refs.length > 1 && enVente(annonces[refs.join('-')]) ? `ref:${refs.join('-')}` : '';
  if (lot && / (deux|2|lots?|ensemble|studios|appartements) /.test(enMots(texte))) return { cle: lot, precis: true };
  if (refs.length === 1) return { cle: trouves.get(refs[0]), precis: true };
  if (!refs.length) {
    // Le prix d'un bien réservé ou parti : c'est de celui-là qu'elle parle, pas d'un autre du même type.
    const [parti, ...autres] = Object.entries(annonces).filter(([, a]) => a?.type && a.commune && montants.includes(Math.round(Number(a.prix))));
    if (!parti || autres.length) return null;
    const { type, commune, status } = parti[1];
    return ['sous offre', 'sous compromis'].includes(status) ? { cle: `ref:${parti[0]}`, precis: true } : { indisponible: { type, commune }, precis: true };
  }
  // Plusieurs biens du même type, dans la même ville, à ce prix : on le dit, sans en choisir un au hasard.
  const [a, ...autres] = refs.map(r => annonces[r]);
  const pareils = a?.type && refs.length <= CHOIX_MAX && autres.every(b => b?.type === a.type && b.commune === a.commune);
  return pareils ? { choix: `${EN_LETTRES[refs.length]} ${a.type.toLowerCase()}s ${aLieu(a.commune)} à ${enEuros(Math.round(Number(a.prix)))} chacun`, precis: true, ...(lot ? { lot } : {}) } : null;
}

// Type demandé → types du catalogue. « Appartement » ne ramène pas les studios : la personne l'aurait dit.
const GENRES = [
  ['studio', / studios? /, /^studio/],
  ['maison', / (maisons?|villas?|pavillons?|house) /, /^(maison|propriete|villa)/],
  ['appartement', / (appartements?|apparts?|apartments?|flat) /, /^(appartement|duplex)/],
  ['immeuble', / immeubles? /, /^immeuble/],
  ['terrain', / (terrains?|parcelles?) /, /^terrain/],
  ['duplex', / duplex /, /^duplex/],
  ['loft', / lofts? /, /^loft/],
];
// Les fonds de commerce ne sont pas dans annonces.json : seuls les mots du registre y mènent.
const COMMERCE = / (restaurants?|restos?|restau|bars?|cafes?|commerces?|fonds|tabacs?|boutiques?|bureaux) /;
// « Un T3 » sans autre précision est un appartement, jamais un immeuble de trois lots ni une maison.
const LOGEMENT = { 1: /^(studio|appartement)/, autre: /^(appartement|duplex)/ };
const NOMBRES = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };
const VOISINE = /^((les|lez) (dijon|beaune|genlis|echirey)|sur (ouche|saone|tille|norges))$/;   // « sur Dijon » veut dire à Dijon
const FEMININ = /^(maison|propriete|villa|longere|ferme)/;
// Communes demandées autour de Dijon et de Beaune, même quand rien n'y est à vendre : la réponse le dit
// au lieu de proposer un bien à l'autre bout du département.
const AUTOUR = ('Ahuy|Arc-sur-Tille|Asnières-lès-Dijon|Auxonne|Beaune|Bligny-lès-Beaune|Bressey-sur-Tille|Bretenière|Brochon|Chalon-sur-Saône|'
  + 'Chenôve|Chevigny-Saint-Sauveur|Chorey-les-Beaune|Corcelles-les-Monts|Couchey|Couternon|Daix|Darois|Dole|Fauverney|Fixin|Fontaine-lès-Dijon|'
  + 'Genlis|Gevrey-Chambertin|Hauteville-lès-Dijon|Is-sur-Tille|Longvic|Magny-sur-Tille|Marsannay-la-Côte|Messigny-et-Vantoux|Meursault|Montbard|'
  + 'Neuilly-Crimolois|Norges-la-Ville|Nuits-Saint-Georges|Ouges|Perrigny-lès-Dijon|Plombières-lès-Dijon|Quetigny|Rouvres-en-Plaine|'
  + 'Ruffey-lès-Echirey|Saint-Apollinaire|Saulon-la-Chapelle|Saulon-la-Rue|Savigny-lès-Beaune|Savigny-le-Sec|Semur-en-Auxois|Sennecey-lès-Dijon|Seurre|'
  + 'Talant|Varois-et-Chaignot|Velars-sur-Ouche').split('|');
const TROP_COURT = /^(is|arc|nuits)$/;   // « is », « arc », « nuits » : le nom entier est nécessaire
const AUTOUR_DE_DIJON = / (autour|alentours?|environs?|proches?|pres|peripherie|couronne|agglo|agglomeration|region|cotes?) (de |d |a )?dijon /;

// « Neuilly » suffit pour Neuilly-Crimolois, mais « Fontaine-lès-Dijon » n'est pas Dijon
// et « Bligny-lès-Beaune » n'est ni Bligny-sur-Ouche ni Beaune.
// Un bien « Près de Beaune » répond à qui cherche à Beaune : son vrai village ne s'écrit nulle part.
function communeCitee(commune, mots) {
  if (lieuDiscret(commune)) return communeCitee(commune.replace(/^\S+ (de |d['’])/, ''), mots);
  const entier = enMots(commune).trim();
  const noms = entier.split(' ');
  if (noms.length > 1 && mots.includes(` ${entier} `)) return true;
  if (TROP_COURT.test(noms[0])) return false;
  const court = noms.slice(0, /^(saint|sainte|la|le)$/.test(noms[0]) ? 2 : 1);
  const t = mots.trim().split(' ');
  return t.some((_, i) => court.every((mot, j) => t[i + j] === mot)
    && !VOISINE.test(`${t[i - 1]} ${court[0]}`)
    && !VOISINE.test(`${t[i + court.length]} ${t[i + court.length + 1]}`));
}

const DEMANDE_BIEN = / (biens?|annonces?|video|reel|cherche|recherche|interess\w*|dispo\w*|vendre|vente|vendue?|visit\w*|achat|achet\w*|prix|combien|infos?|informations?|renseignements?|projets?) /;
function dansLeCatalogue(mots, annonces, budget) {
  const tous = Object.entries(annonces).filter(([, a]) => a?.type && a.commune);
  const demandes = GENRES.filter(([, demande]) => demande.test(mots));
  const genres = demandes.map(([, , offre]) => offre);
  const p = mots.match(/ [tf] ?([1-9]) | (\d|deux|trois|quatre|cinq|six) pieces /);
  const pieces = p ? Number(p[1] || NOMBRES[p[2]] || p[2]) : 0;
  // « Je suis à Chevigny » donne une adresse, pas une demande : sans type ni mot d'achat, la commune seule ne dit rien.
  if (!genres.length && !pieces && (COMMERCE.test(mots) || !DEMANDE_BIEN.test(mots))) return null;
  const citees = [...new Set([...tous.map(([, a]) => a.commune), ...AUTOUR])].filter(c => communeCitee(c, mots));
  const ailleurs = citees.filter(c => c !== 'Dijon');
  if (!ailleurs.length && !genres.length && !pieces) return null;
  if (pieces && !genres.length) genres.push(LOGEMENT[pieces] || LOGEMENT.autre);
  // Un lot de deux biens (« 544-545 ») n'est pas un « deux-pièces », même s'il compte deux pièces.
  const trouver = (communes) => tous.filter(([ref, a]) => (!communes.length || communes.includes(a.commune)) && !(pieces && ref.includes('-'))
    && (!genres.length || genres.some(g => g.test(sansAccents(a.type))))
    && (!pieces || Number(a.pieces || a.caracteristiques?.nbpiecees) === pieces));
  // « Neuilly près de Dijon » parle de Neuilly. « Talant ou Dijon » accepte Dijon quand Talant n'a rien.
  const aDijon = citees.includes('Dijon');
  let precis = ailleurs.length > 0;
  let trouves = trouver(precis ? ailleurs : citees);
  let dispo = trouves.filter(([, a]) => enVente(a));
  if (!dispo.length && precis) {
    const encours = trouves.find(([, a]) => ['sous offre', 'sous compromis'].includes(a.status));
    if (encours) return { cle: `ref:${encours[0]}`, precis };
    if (aDijon) {
      precis = false;
      trouves = trouver(['Dijon']);
      dispo = trouves.filter(([, a]) => enVente(a));
    }
  }
  // « Un terrain autour de Dijon » : les villages des environs conviennent aussi.
  if (!dispo.length && !precis && AUTOUR_DE_DIJON.test(mots)) dispo = trouver([]).filter(([, a]) => enVente(a));
  if (!dispo.length && citees.length) {
    const types = [...new Set(trouves.map(([, a]) => a.type.toLowerCase()))];
    const type = pieces ? `T${pieces}` : demandes.length === 1 ? demandes[0][0] : types.length === 1 ? types[0] : '';
    return { indisponible: { type, commune: ailleurs.find(c => !lieuDiscret(c)) || 'Dijon', recherche: true }, precis: true };
  }
  if (!dispo.length) return null;
  const liste = dispo.map(([ref, a]) => ({ cle: `ref:${ref}`, prix: Math.round(Number(a.prix)) || 0, commune: a.commune,
    nom: pieces && /^(appartement|duplex)/.test(sansAccents(a.type)) ? `T${pieces}` : a.type.toLowerCase().replace(' à bâtir', '') }))
    .sort((a, b) => a.prix - b.prix);
  const semblable = (a, b) => a.nom === b.nom && a.commune === b.commune;
  const distincts = liste.filter((b, i) => liste.findIndex(x => x.prix === b.prix && semblable(x, b)) === i);
  if (!budget && distincts.length > CHOIX_MAX) return null;
  // Un même type au même endroit se résume par ses prix, sinon chaque bien est nommé.
  if (!budget && distincts.length > 1 && distincts.every(b => b.prix && semblable(b, liste[0]))) {
    const { nom, commune } = liste[0];
    return { choix: `des ${/^T\d$/.test(nom) ? nom : nom + 's'} ${aLieu(commune)} à ${phrase(distincts.map(b => enEuros(b.prix)))}`, precis };
  }
  return departager(distincts.map(b => ({ ...b, dit: `${FEMININ.test(sansAccents(b.nom)) ? 'une' : 'un'} ${b.nom} ${aLieu(b.commune)}` })), budget, precis);
}

// « Ma maison », « notre appartement » : son bien à elle, jamais une annonce.
const LE_SIEN = / (ma|mon|mes|notre(?! dame )|nos|sa|son|leur|leurs) \w+(?= )/g;

// La question peut-elle porter sur ce bien ? « Le restaurant est à combien ? » ne parle pas de la maison discutée la veille.
export function memeGenre(texte, type) {
  const mots = enMots(texte).replace(LE_SIEN, '');
  const t = sansAccents(type).replace(/^(grande?|belle?|beau|jolie?|petite?) /, '');
  if (COMMERCE.test(mots)) return /(commerce|restaurant|tabac)/.test(t);
  const demandes = GENRES.filter(([, demande]) => demande.test(mots));
  return !demandes.length || demandes.some(([, , offre]) => offre.test(t));
}

// « J'ai rien à vendre, je reprendrai la maison de mes parents », « j'ai personne pour ton restaurant » : aucun bien demandé.
const REFUS = / (rien a vendre|pas a vendre|personne pour|(pas|plus) interess\w*|pas pour (moi|nous)) /;

export function bienCite(texte, registre, annonces) {
  registre = registre || {};
  annonces = annonces || {};
  const mots = enMots(texte).replace(LE_SIEN, '');
  if (!mots.trim() || REFUS.test(mots)) return null;
  const cles = Object.keys(registre.motscles || {});
  const budget = budgetDuTexte(texte);
  const seul = motSeul(mots);
  const ecritSeul = seul && cles.find(k => motSeul(enMots(k.replace(/\+/g, ' '))) === seul);
  if (ecritSeul) return parMot(ecritSeul, registre, annonces, budget, true);
  const presents = (usage) => cles.filter(k => registre.motscles[k].usage === usage && present(mots, k)).sort((a, b) => longueur(b) - longueur(a));
  const disponible = (k) => !!aVendre({ mot: k }, registre, annonces) || !!motDe(registre, k)?.choix;
  const precis = presents(undefined);
  if (precis.length) return parMot(precis.find(disponible) || precis[0], registre, annonces, budget, true);
  const prix = budget ? null : parPrix(texte, registre, annonces);
  if (prix) return prix;
  const catalogue = dansLeCatalogue(mots, annonces, budget);
  // « Montchapet ou Fontaine » : rien à Fontaine, mais le quartier cité a un bien.
  const quartier = catalogue?.indisponible && presents('courant').find(k => registre.motscles[k].quartier && disponible(k));
  if (catalogue?.precis && !quartier) return catalogue;
  const courant = quartier || presents('courant').find(disponible);
  return (!quartier && catalogue) || (courant ? parMot(courant, registre, annonces, budget, false) : null);
}

/* ---- Un séjour, pas un achat ---- */

// La maison en pierre des vidéos se loue pour un séjour, avec un partenaire (bloc « sejour » du registre). Celle de Corcelles lui ressemble
// mais elle est à vendre, jamais à louer (Shawez, 24/12/2026).
const FETE = 'mariage|anniversaire|cousinade|seminaire|reveillon|nouvel an|evjf|evg|vacances|nuits?';
const DORMIR = [
  / (reserver|reservation|les reservations|resas?|privatiser) | (veux|voudrais?|aimerais?|souhaite|peu[tx]|puis je|comment|pour|possible de) (\w+ )?reserve /,   // « je veux réservé »
  new RegExp(` (louer|loue|louez|locations?|dormir) (\\w+ ){0,6}(${FETE}|nuitees?|sejours?|week end|weekend|(?<!cette )semaines?(?! (prochaine|pro|derniere))) `),
  new RegExp(` (dispo|disponible|libre|possible) (\\w+ ){0,6}(${FETE}) `),   // « dispo cette semaine ? » parle d'un rendez-vous
  / (prix|tarifs?|combien|coute) ((c|est|ce|la|le|les|une?|du|de|d|par|pour|deux|trois|\d+) )*(nuits?|nuitees?|semaine|week end|weekend) /,
  / (la|le|une?|par) (nuit|nuitee|semaine|week end|weekend) ((c|est|a|ca|fait|coute|revient) )*(combien|quel prix|quel tarif) /,
  / (la|cette|votre|ta) (\w+ )?maison (\w+ ){0,4}(louer|loue|location) | (louer|loue|loues|louez) (la|cette|votre|ta) (\w+ )?maison | (se loue|la louer) /,
  / gites? (\w+ ){0,6}(louer|location|personnes|vacances|week end|weekend|nuits?|semaine|sejour) | (louer|location) (\w+ ){0,3}gites? /,
];
// « Réserver un créneau pour visiter », « vous êtes dispo pendant les vacances ? », « acheter et la louer », « j'augmente vos réservations » :
// ni une nuit ni un week-end là-bas.
const PAS_DORMIR = new RegExp(' (visit\\w*|creneaux?|places?|rdv|rendez vous|appel\\w*|acompte|offre|option|tables?|couverts?'
  + '|aucune|(vos|votre|tes|ta|mes|ma) (reservations?|resas?)|(suis|etes|es|est on|on est|sommes|seriez|seras|serez) (vous |tu )?(\\w+ )?(dispo\\w*|libres?)'
  + '|achat|achet\\w*|acquerir|acquisition|invest\\w*|a vendre|vente|credit|banque|financ\\w*|rendement|rentab\\w*|locati[fv]e?|rapport) ');
const AUTRE_BIEN = / (studios?|appartements?|apparts?|lofts?|duplex|immeubles?|terrains?|chateaux?|[tf]\d|(a|sur|de) dijon) /;
const ACHETER = / (a vendre|en vente|vend\w*|achat|achet\w*|acquerir|acquisition|invest\w*|for sale|buy\w*|purchas\w*) /;

// Les autres maisons du partenaire (« autres_sejours »). « lieux » ne suffit pas seul dans une phrase : « je rentre de Corse lundi » ne
// demande rien. « atouts » départage quand la personne veut dormir quelque part : « réserver la maison avec la piscine ».
const PARLE_MAISON = / (maisons?|villas?|louer|loue|louez|locations?|sejours?|vacances|reserv\w*|prix|tarifs?|combien|dispo\w*|liens?|infos?|informations?) /;
const DE_PASSAGE = / (suis|sommes|es|etes|rentre|rentrons|reviens|revenons|habite|habitons|vis|vivons|pars|etais|etions) (\w+ ){0,3}(en|de|a) (corse|bastia) /;
function autreSejour(mots, registre, dormir) {
  for (const [mot, maison] of Object.entries(registre.autres_sejours || {})) {
    const dit = (liste) => (liste || []).some(m => present(mots, m));
    const situee = dit(maison.lieux) && !DE_PASSAGE.test(mots) && (dormir || PARLE_MAISON.test(mots) || mots.trim().split(' ').length <= 3);
    if (dit(maison.mots) || situee || (dormir && dit(maison.atouts))) return { mot, ...maison };
  }
  return null;
}

// Résultat : null, ou { lien, avec, ou, autre }. « autre » (commune, prix) quand la personne peut aussi parler de la maison à vendre :
// « la maison en pierre », « le gîte », ou un séjour avec cave. Il faut alors citer les deux.
// « RÉSERVER » sans rien d'autre : { …, places, aussi }, « aussi » étant l'autre maison du partenaire. Une maison de « autres_sejours »
// nommée : son bloc entier, avec « vente » quand la personne croit qu'elle est à vendre.
export function sejourCite(texte, registre, annonces) {
  const sejour = registre?.sejour;
  const t = String(texte || '');
  if (!sejour?.lien || t.length > 200 || /https?:/i.test(t) || veutVendre(t)) return null;
  const mots = enMots(t).replace(/ nuits (saint|st) georges(?= )| (a|sur|vers) nuits(?= )/g, '');
  if (REFUS.test(mots)) return null;
  const { lien, avec, ou } = sejour;
  // Un autre bien ou une autre commune nommés précisément : c'est de cela qu'elle parle.
  const vendue = motDe(registre, sejour.autre);
  const cite = bienCite(t, registre, annonces);
  const lesNotres = cite?.cle ? vendue && motDe(registre, cite.cle.slice(4)) === vendue
    : cite?.indisponible && enMots(ou).includes(enMots(cite.indisponible.commune));
  if (cite?.precis && !lesNotres) return null;
  const recherche = estEnRecherche(t);
  const pasDormir = PAS_DORMIR.test(mots);
  const dormir = !pasDormir && DORMIR.some(r => r.test(mots));
  const nomDuPartenaire = (m) => enMots(avec).includes(enMots(m));
  const nommees = sejour.mots.filter(m => present(mots, m));
  const ailleurs = nommees.every(nomDuPartenaire) && autreSejour(mots, registre, dormir);
  if (ailleurs) return { ...ailleurs, vente: ACHETER.test(mots) || (recherche && !dormir) };
  const [aussi] = Object.entries(registre.autres_sejours || {}).map(([mot, maison]) => ({ mot, ...maison }));
  const lesDeux = aussi ? { places: sejour.places, aussi } : {};
  // « Les Suites Indivio, c'est vous ? » nomme le partenaire, pas une maison.
  if (nommees.length && !recherche) return { lien, avec, ou, ...(nommees.every(nomDuPartenaire) ? lesDeux : {}) };
  if (AUTRE_BIEN.test(mots) || COMMERCE.test(mots)) return null;
  // « Je cherche une maison en pierre » décrit une recherche, « acheter un gîte » mène à celui qui est à vendre.
  const ressemblent = / maisons? (\w+ ){0,3}pierres? /.test(mots) ? !recherche : / gites? /.test(mots) && !pasDormir;
  const nommee = present(mots, sejour.autre);   // « le gîte de Corcelles » : la réponse habituelle de ce bien suffit
  if (!dormir && (!ressemblent || nommee)) return null;
  const citerLesDeux = (!dormir || nommee || / (piscine|cave) /.test(mots)) && aVendre({ mot: sejour.autre }, registre, annonces || {});
  if (citerLesDeux) return { lien, avec, ou, autre: { commune: vendue.manuel.commune, prix: vendue.manuel.prix } };
  return { lien, avec, ou, ...(dormir && !/ (gites?|pierres?|cave) /.test(mots) ? lesDeux : {}) };
}

// Après le lien d'une maison à louer : « en août c'est libre ? », « les chiens sont acceptés ? », « on serait 8 ». Ce n'est plus une question
// pour Shawez, le partenaire tient le calendrier et la maison. Un mot d'un autre sujet (visiter, acheter, un studio) et la suite décide.
const MOIS = 'janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre';
const QUESTION_SEJOUR = new RegExp(` (dates?|${MOIS}|(cet|l|en) ete|printemps|automne|hiver|noel|paques|toussaint|semaines?|week end|weekend|nuits?|prix|tarifs?|combien|cher`
  + '|dispo\\w*|libres?|personnes|adultes?|enfants?|bebes?|chiens?|chats?|animal|animaux|piscine|menage|draps|linge|caution|acompte|arriver|arrivee|depart|parking|plages?'
  + '|clim\\w*|wifi|lits?|chambres?|reserv\\w*|resas?|louer|location|liens?|sites?|telephone|numero|appeler|photos?|premiere|deuxieme|seconde|celle|corse|mer'
  + '|book|booking|available|availability|free|price|how much|nights?|week|june|july|august|september|people|adults|kids|dogs?|pets?|pool|link|corsica) | \\d{1,2} (au|et|a) \\d{1,2} ');
// « Elle est à vendre ? », « is it for sale? » juste après le lien : une phrase courte, sur cette maison et aucun autre bien.
const CETTE_MAISON = / (elle|celle (ci|la)|(cette|la) (maison|villa)|it|(this|the) (house|villa|place)) /;
export function achatSejour(texte) {
  const mots = enMots(texte);
  return ACHETER.test(mots) && CETTE_MAISON.test(mots) && mots.trim().split(' ').length <= 9
    && !AUTRE_BIEN.test(mots) && !COMMERCE.test(mots) && !veutVendre(texte);
}
export function suiteSejour(texte) {
  const mots = enMots(texte);
  return QUESTION_SEJOUR.test(mots) && !ACHETER.test(mots) && !AUTRE_BIEN.test(mots) && !COMMERCE.test(mots)
    && !/ (vente|estim\w*|credit|banque|mandat|visit\w*|rdv|rendez vous) /.test(mots) && !veutVendre(texte);
}
