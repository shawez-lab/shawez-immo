import { reelPublie,reserverReponseReel,messageEntreeReel,entreeReelActive } from '../_lib/entrees-reels.js';
import { requeteModele } from '../_lib/modele.js';
import { mediaId,noterMedia,attacherMedia } from '../_lib/attribution-reels.js';
import { listePrivee } from '../_lib/exclusions-privees.js';
import { sha256 } from '../_lib/base.js';
import { aLieu,aLieuEn,deLieu } from '../_lib/lieu.js';
import { bienCite,budgetDuTexte,chercheLocation,estEnRecherche,estUneReponse,memeGenre,montantsCites,sansAccents,sejourCite,suiteSejour, achatSejour,veutAcheter,veutVendre } from '../_lib/bien-cite.js';

/* /api/manychat-dm — DM Instagram personnalisé quand quelqu'un commente une vidéo d'un bien (étape 1 du
   cahier des charges API Claude).

   ManyChat (requête externe, POST JSON) → cette fonction → Claude (API, clé dans le secret ANTHROPIC_API_KEY)
   → réponse au format « Dynamic Block v2 » de ManyChat : un message de 4 lignes + 3 boutons
   (Dossier du bien, Estimer mon bien, Calculer mon prêt).

   Entrée (JSON) : { "first_name": "...", "comment": "...", "post": "<id ou lien du Reel>" }
   Accès : en-tête  X-Boss-Token  =  secret MANYCHAT_TOKEN (Cloudflare). Sans lui : 401.
   GET /api/manychat-dm?test=1 avec le même en-tête → essai complet sur le T3 de Chevigny, rien n'est envoyé à personne.

   Le registre vidéo → bien est le fichier /videos-biens.json (public, aucune donnée sensible : jamais d'adresse
   exacte, jamais de nom de vendeur). Les données d'un bien viennent de annonces.json (prix, surface, pièces,
   commune, DPE) ou, pour un bien sans annonce publique, de l'entrée « manuel » du registre.
   Si rien n'est reconnu, ou si Claude ne répond pas, un message simple est proposé seulement si
   les oppositions, limites et écritures de suivi sont confirmées. État D1 inconnu : aucun envoi.
*/

const MODELE = 'claude-sonnet-5-5';
const ESTIMER = 'https://shawez-immo.com/estimer/';
const PRET = 'https://shawez-immo.com/simulateur-pret-immobilier-dijon/';
const BIENS = 'https://shawez-immo.com/biens-a-vendre-dijon/';
const WHATSAPP = '07 67 57 92 28';
const PLAFOND_JOUR_USD = 0.5;              // au-delà : message de secours, aucun appel à Claude
const PRIX_ENTREE = 2 / 1e6, PRIX_SORTIE = 10 / 1e6;   // Sonnet 5.5 : 2 $ / 10 $ par million de jetons (entrée / sortie), pour le plafond
// Mode test : tant que DM_MODE n'est pas « live » (variable Cloudflare), seuls ces comptes reçoivent un DM.

// Règle 9 du Cerveau : comptes Instagram à qui on n'écrit jamais (en minuscules, sans @).

// Liste complétable sans code : variable Cloudflare JAMAIS_IG = « compte1,compte2 » (minuscules, sans @).
const jamais = (basePrivee, env, cpt) => basePrivee.concat(String(env.JAMAIS_IG || '').toLowerCase().split(/[\s,;]+/).filter(Boolean).map(x => x.replace(/^@/, ''))).includes(cpt);
const STOP = /^\s*(stop|arr[eê]te[rz]?|d[ée]sinscri|ne m'[ée]cri(s|vez) plus)/i;
// WhatsApp par ManyChat (numéro de Shawez en coexistence). Vide = pas en service : aucune réponse automatique sur WhatsApp.
// À la mise en service, date ISO : seuls les contacts créés APRÈS cette date sont servis ; les conversations d'avant restent à Shawez.
const WA_EN_SERVICE_DEPUIS = '';
// Numéros jamais servis automatiquement (9 derniers chiffres) : règle 9, famille et proches, Marion, l'agence.
// Complétable sans code : variable Cloudflare WA_BLOQUES = « 0612345678,0687654321 ».
const WA_BLOQUES_BASE = [];
// Métadiscours : la sortie explique le raisonnement ou cite les consignes au lieu d'être le seul message au contact
const META = /\b((le client|la cliente|le contact|la personne) (r[eé]p[eè]te|demande|[eé]crit|veut|parle|dit|semble|propose|relance)|consignes?|historique|hors_sujet|r[eè]gles? absolues?|pas de « ?salut|on ne redit|ne pas redire|d[ée]j[àa] en pleine conversation|je r[ée]ponds donc|voici (le|mon) message|message (au|pour le) (client|contact)|type ?:|pr[ée]nom ?:)/i;
// Instagram ne transmet pas à ManyChat le texte d'un commentaire (ni l'identifiant du Reel) : le flux « tous les Reels »
// envoie ce texte fixe. Claude ne doit alors rien deviner du commentaire (ni compliment, ni question).
const COMMENTAIRE_INCONNU = /^\s*demande d.informations sur un reel\s*$/i;
// Défi « Seul 1 % arrive à mettre pause » (vidéo skate de Shawez, 28/10/2026) : la vidéo promet l'estimation offerte à qui envoie
// en message privé la capture de la bonne image. Instagram transmet une image seule sous forme de lien lookaside signé.
const IMAGE_SEULE = /^\s*https:\/\/lookaside\.fbsbx\.com\/ig_messaging_cdn\/\S*\s*$/i;
const DEFI_PAUSE = { depuis: '2026-10-28', jusqu_au: '2026-12-31' };
const MOTS_DEFI = /pause|capture|screen|je l.?ai eu|j.?ai r[ée]ussi|\b1 ?%|d[ée]fi|skate/i;
const DONNEES_DEFI = 'Défi pause : la vidéo du skate de Shawez dit « Seul 1 % arrive à mettre pause pile au bon moment » et promet l’estimation offerte à qui envoie en message privé la capture de la bonne image.';
// Une ligne du journal ne compte comme « réponse déjà envoyée » que si un message est vraiment parti
// (hors sujet et refus : rien n'est parti, la personne doit pouvoir être servie au message suivant).
const ENVOYE = "origine NOT IN ('hors_creneau','hors_sujet') AND origine NOT LIKE 'refus_%' AND origine NOT LIKE 'muet_%'";
// Prénom ManyChat qui n'en est pas un (compte d'entreprise « Les Suites… », « La Maison… ») : on n'écrit pas « Salut Les »
const PAS_UN_PRENOM = /^(les|la|le|l'|des|du|de|un|une|the|mon|ma|agence|immo|studio|domaine|restaurant|boutique|maison|sas|sarl)$/i;
const INTERDITS = /\b(mandataire|gratuit|gratuite|gratuitement|ia|robot|automatique|automatiquement|claude|chatgpt|intelligence artificielle)\b/i;

// Tournures qui font immédiatement « écrit par une machine ». Demande de Shawez du 03/11/2026 :
// « il faut que ça soit impossible de savoir si c'est moi qui ai écrit ou une intelligence artificielle ».
// Ici seulement les formules toutes faites : le tiret long et le gras sont réparés plus bas sans refus.
const TOURNURES_IA = /(n['’ ]h[eé]sit|je me permets|au plaisir de|[àa] (votre|ta) (enti[eè]re )?disposition|je reste [àa] (votre|ta)|mon objectif est simple|dans les meilleurs d[eé]lais|je vous prie de|sachez que|il est important de (noter|souligner)|en esp[eé]rant que)/i;

// Deux-points « affirmation : explication » — la signature la plus reconnaissable de toutes.
// Tolérés : une heure (18:30), et une étiquette technique (WhatsApp : 07…, http://).
function deuxPointsIA(t) {
  return [...String(t || '').matchAll(/:/g)].some(m => {
    const avant = String(t).slice(Math.max(0, m.index - 12), m.index);
    return !/\d\s?$/.test(avant) && !/(whatsapp|wa|t[eé]l|tel|http|https)\s?$/i.test(avant);
  });
}

// Dans ManyChat, le bouton « Dossier du bien » ouvre toujours le champ dm_fiche_url. S'il est vide, la personne
// tombe sur une page d'erreur my.many.chat (cas réels du 16 au 21/12/2026). Aucun message ne part donc sans lien.
const LIEN_OK = /^https:\/\/[^\s{}]+$/;
const lienSur = (obj) => {
  if (!obj || obj.envoyer !== 'oui') return obj;
  const fiche_url = LIEN_OK.test(String(obj.fiche_url || '')) ? obj.fiche_url : BIENS;
  // Même garde pour le bouton « Visite en vidéo » (dm_video_url) des flux dédiés.
  return { ...obj, fiche_url, video_url: LIEN_OK.test(String(obj.video_url || '')) ? obj.video_url : fiche_url };
};
const json = (status, obj) => new Response(JSON.stringify(lienSur(obj)), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

function egal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const propre = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

function idReel(post) {
  const s = String(post || '');
  const m = s.match(/\/(?:reel|reels|p)\/([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : s.trim();
}

async function lireJson(env, request, chemin) {
  const r = await env.ASSETS.fetch(new URL(chemin, request.url));
  if (!r.ok) throw new Error(`${chemin} ${r.status}`);
  return r.json();
}

// Fiche du bien sur shawez-immo.com : /biens/<ref>-<type>-<commune>/ (même règle que outils/biens/commun.py, chemin_fiche).
const slug = (s) => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function ficheUrl(ref, a) {
  const bout = [slug(ref), slug(a.type || 'bien'), slug(a.commune)].filter(Boolean).join('-');
  return `https://shawez-immo.com/biens/${bout}/`;
}

// Question la plus fréquente : « il est toujours disponible ? ». Le catalogue du jour y répond.
const DISPONIBILITE = {
  'en vente': 'toujours en vente',
  'sous offre': 'une offre est déjà en cours, pas de visite pour le moment',
  'sous compromis': 'déjà sous compromis, plus de visite',
};
const OCCUPE = /offre|compromis/;

function ficheDepuisAnnonce(ref, a) {
  const c = a.caracteristiques || {};
  return {
    ref,
    // Nature du bien d'abord (« Château », « Maison »), puis la composition : Claude et le message de secours savent de quoi on parle
    type: propre([a.type, a.compo_agence].filter(Boolean).join(' - '), 80),
    commune: propre(a.commune, 60),
    prix: propre(c.prix_honoraires_inclus || c.prix_vente || '', 30),
    disponibilite: DISPONIBILITE[a.status] || '',
    pieces: propre(c.nbpiecees, 5),
    chambres: propre(c.nbchambres, 5),
    surface: propre(c.surf_carrez, 20),
    exterieur: [c.balcon === 'OUI' && 'balcon', c.terrasse === 'OUI' && 'terrasse', c.nb_garage && 'garage', c.nb_parking && 'parking']
      .filter(Boolean).join(', '),
    dpe: propre(a.dpe, 5),
    atouts: propre(a.description_expurgee, 400),
    lien: a.type && a.commune ? ficheUrl(ref, a) : BIENS,
  };
}

// « 1 600 000 € » -> 1600000, « 181 000 € le fonds seul, ou 286 000 € avec les murs » -> 181000.
// 0 si la fiche n'a pas de prix lisible, pour ne jamais écarter un bien par erreur.
const prixEnNombre = (p) => montantsCites(p)[0] || 0;

// Le bien le plus cher qui tient dans le budget, plus un second cité en une ligne. Jamais un bien
// qui n'est plus « en vente » : sous offre et sous compromis sont écartés.
async function biensPourBudget(env, request, texte) {
  const budget = budgetDuTexte(texte);
  if (!budget) return null;
  let data = {};
  try { data = await lireJson(env, request, '/annonces.json'); } catch (e) { return null; }
  const liste = Object.entries(data.annonces || {})
    .map(([ref, a]) => ({ ref, a, prix: Number(a.prix) || 0 }))
    .filter(x => x.a && x.a.status === 'en vente' && x.prix > 0 && x.prix <= budget)
    .sort((x, y) => y.prix - x.prix);
  if (!liste.length) return null;
  const bien = ficheDepuisAnnonce(liste[0].ref, liste[0].a);
  const second = liste[1];
  if (second) {
    const c = second.a.caracteristiques || {};
    const prix = c.prix_honoraires_inclus || c.prix_vente || '';
    bien.autre_bien_sous_ce_budget = propre([second.a.type, second.a.commune && aLieu(second.a.commune), prix].filter(Boolean).join(' '), 120);
  }
  return bien;
}

// Le bien cité dans un texte écrit par la personne (_lib/bien-cite.js) : mot d'une vidéo, prix, commune, type.
// Registre illisible : rien n'est reconnu. Catalogue illisible : les mots des vidéos suffisent, trouverBien tranche ensuite.
async function lireBienCite(env, request, texte) {
  let registre, annonces = {};
  try { registre = await lireJson(env, request, '/videos-biens.json'); } catch (e) { return null; }
  try { annonces = (await lireJson(env, request, '/annonces.json')).annonces; } catch (e) { /* mots-clés seulement */ }
  return bienCite(texte, registre, annonces);
}

// Une maison qui se loue pour un séjour (blocs « sejour » et « autres_sejours » du registre), quand la personne en parle. Registre ou catalogue
// illisible : la suite décide. « dejaLoue » : la clé du dernier message, quand c'était déjà le lien d'une de ces maisons.
async function lireSejour(env, request, texte, dejaLoue = '') {
  try {
    const registre = await lireJson(env, request, '/videos-biens.json');
    if (!registre.sejour) return null;
    const trouve = sejourCite(texte, registre, (await lireJson(env, request, '/annonces.json')).annonces);
    const maison = Object.entries(registre.autres_sejours || {}).find(([mot]) => dejaLoue === `sejour:${mot}`)?.[1];
    const telephone = Object.values(registre.autres_sejours || {})[0]?.telephone;
    const acheter = !!maison && (achatSejour(texte) || !!trouve?.vente);
    if (dejaLoue && telephone && (trouve ? trouve.aussi || cleSejour(trouve) === dejaLoue : acheter || suiteSejour(texte))) {
      return { suite: true, vente: acheter, avec: registre.sejour.avec, telephone: maison?.telephone || telephone, lien: maison?.lien || registre.sejour.lien, langue: maison?.langue };
    }
    return trouve;
  } catch (e) { return null; }
}
const cleSejour = (s) => s.suite ? 'sejour:suite' : s.nom ? `sejour:${s.mot}` : s.aussi ? 'sejour:choix' : 'sejour';

// Sous la vidéo d'une de ces maisons (dm_post = mot:corse), que seule son automatisation ManyChat envoie.
async function lireSejourVideo(env, request, post) {
  const mot = /^mot:([a-z0-9]+)$/i.exec(sansAccents(post || ''))?.[1];
  if (!mot) return null;
  try {
    const maison = (await lireJson(env, request, '/videos-biens.json')).autres_sejours?.[mot];
    return maison ? { mot, ...maison } : null;
  } catch (e) { return null; }
}

// Texte fixe. Le nom du village reste dans le lien, jamais dans le message (demande du partenaire, 22/12/2026).
function messageSejour(prenom, { avec, ou, autre, nom, detail, telephone, vente, places, aussi, suite, langue }) {
  if (langue === 'en') {
    if (suite && vente) return `It’s not for sale, it’s a holiday rental.\nFree dates and prices are on the link. Any question, ${avec} answer on ${telephone}.`;
    if (suite) return `For that, the easiest is to ask ${avec}, ${telephone}. They look after the house.\nFree dates and prices are also on the link.`;
    const lien = vente ? `The house ${ou} is not for sale, it is a holiday rental. Dates and prices are on the first button below.`
      : `To book the house ${ou}, tap the first button below. You pick your dates and see the full price before you pay.`;
    return `Hi${prenom ? ` ${prenom}` : ''} 👋\n${lien}\nIt’s called ${nom}. ${detail}.\n${avec} rents it out. Any question, they answer on ${telephone}.`;
  }
  const salut = `Salut${prenom ? ` ${prenom}` : ''} 👋`;
  if (suite && vente) return `Elle n’est pas à vendre, elle se loue pour un séjour.\nLes dates libres et les prix sont sur le lien. Pour une question, ${avec} répondent au ${telephone}.`;
  if (suite) return `Pour ça, le plus simple est de voir avec ${avec}, au ${telephone}. Ce sont eux qui s’occupent de la maison.\nLes dates libres et les prix sont aussi sur le lien.`;
  if (nom) {
    const lien = vente ? `La maison ${ou} n’est pas à vendre, elle se loue pour un séjour. Les dates et les prix sont sur le premier bouton juste en dessous.`
      : `Pour réserver la maison ${ou}, c’est le premier bouton juste en dessous. Tu choisis tes dates et le prix total s’affiche avant de payer.`;
    return `${salut}\n${lien}\nElle s’appelle ${nom}, elle est ${detail}.\nCe sont ${avec} qui la louent. Si tu as une question, ils répondent au ${telephone}.`;
  }
  if (aussi) {
    return `${salut}\nDeux maisons se louent pour un séjour, avec ${avec}.\nCelle qui est ${aussi.ou} regarde la mer, pour ${aussi.places} personnes. Les dates et les prix sont ici 👉 ${aussi.lien}\nCelle en pierre est ${ou}, pour ${places} personnes. C’est le premier bouton juste en dessous.\nLaquelle te fait envie ?`;
  }
  const debut = `Salut${prenom ? ` ${prenom}` : ''} 👋 merci pour ton message !`;
  if (!autre) {
    return `${debut}\nLa maison en pierre ${ou} n’est pas à vendre, elle se loue pour un séjour avec ${avec}.\nLes dates et les prix sont sur le premier bouton juste en dessous, et la réservation se fait directement avec eux.\nEt si un jour tu veux acheter dans le coin, écris-moi.`;
  }
  return `${debut}\nIl y a deux maisons en pierre dans mes vidéos. Celle de ${autre.commune}${autre.commune.includes(',') ? ',' : ''} est à vendre à ${autre.prix}.\nCelle ${ou} se loue pour un séjour avec ${avec}, les dates et les prix sont sur le premier bouton juste en dessous.\nLaquelle t’intéresse ?`;
}

// Trial Reels en cours (« Commente LOFT ») : Instagram ne transmet ni le texte du commentaire ni la vidéo,
// alors on cite les biens des vidéos du moment pour que la personne dise lequel en un mot.
async function videosDuMoment(env, request, jour) {
  try {
    const registre = await lireJson(env, request, '/videos-biens.json');
    // Biens en cours ce jour-là, les plus récents d'abord, 4 au plus pour que la question reste courte
    const biens = (registre.en_essai || []).filter(e => (!e.depuis || e.depuis <= jour) && (!e.jusqu_au || e.jusqu_au >= jour))
      .sort((a, b) => String(b.depuis || '').localeCompare(String(a.depuis || ''))).slice(0, 4)
      .map(e => `- ${e.libelle} : mot « ${e.mot} »`);
    // Le commentaire peut aussi venir de la vidéo skate du défi pause (le texte et le Reel ne sont pas transmis)
    if (jour >= DEFI_PAUSE.depuis && jour <= DEFI_PAUSE.jusqu_au) biens.push('- la vidéo skate « mets pause au bon moment », pas un bien : la capture envoyée en privé donne droit à l’estimation offerte');
    return biens.join('\n');
  } catch (e) { return ''; }
}

// Une demande VISITE ne doit jamais hériter du dernier bien d'un contact.
// Seul le registre public associe le Reel ou le mot de l'automatisation à un PDF validé.
// ManyChat ne transmet pas une vidéo partagée en privé : demander le bien ou son prix, jamais de renvoyer la vidéo.
const PRECISION_VISITE = 'Merci pour votre message. Le bouton « Dossier du bien » ouvre tous mes biens en vente, avec les photos et les prix. Dites-moi lequel vous avez vu, ou simplement le prix affiché dans la vidéo, et vos disponibilités en semaine. On cale la visite ensemble.';
const PRECISION_AVANT_2112 = 'Pouvez-vous me renvoyer la vidéo ou me dire de quel bien il s’agit ? Je pourrai vous envoyer le bon dossier et voir avec vous quand le visiter.';
// « Commente PODCAST » (dm_post = mot:podcast) : aucun logement derrière. Texte fixe, un seul lien, aucun appel au modèle.
const PODCAST = 'https://shawez-immo.com/podcast/';
const TEXTE_PODCAST = 'Tous les épisodes du podcast sont ici, celui de la vidéo aussi. Tu me diras lequel t’a le plus parlé ?';
const motsVisite = s => sansAccents(s).replace(/[^a-z0-9]+/g, ' ').trim();
// Sans PDF dédié, la fiche publique du bien est son dossier. Vaut pour tout bien en vente relié par
// un mot-clé, un Reel du registre, son nom ou son prix exact. Un bien sous offre ou retiré garde son propre circuit.
// Un fonds de commerce n'est pas dans annonces.json : sa fiche est « page » dans le registre, sinon celle du site de l'agence. S'il faut d'abord signer
// un engagement de confidentialité, aucune date de visite n'est demandée ici : la réponse écrite l'explique.
const FICHE_PUBLIQUE = /^https:\/\/(shawez-immo\.com\/biens\/[a-z0-9-]+\/|www\.gravelin-immo\.com\/vente-pro\/[a-z0-9/-]+)$/;
async function ficheVisite(env, request, cle) {
  let bien;
  try { bien = await trouverBien(env, request, cle, true); }
  catch (e) { if (e instanceof BienIndisponible) return null; throw e; }
  if (!bien || bien.confidentialite || !FICHE_PUBLIQUE.test(bien.lien || '')) return null;
  const en = /anglais/.test(bien.langue || '');
  const detail = [bien.type.split(' - ')[0], bien.commune && (en ? aLieuEn : aLieu)(bien.commune)].filter(Boolean).join(' ');
  const resume = [detail, bien.prix].filter(Boolean).join(', ');
  return { bien, pdf: bien.lien, en, cle,
    texte: en ? `Here is the full file with photos and details. ${resume}.` : bien.message_visite || `Voici le dossier, avec les photos et tous les détails. ${resume}.` };
}

async function dossierVisite(env, request, { jour, post, commentaire, aveugle, reelEntree, precisionDemandee, prive }) {
  const origine = idReel(post);
  // Une personne peut préciser le logement en collant le lien demandé dans son DM.
  // Restreindre aux vrais permaliens Instagram, sans déduire le bien d'une URL arbitraire.
  const partage = /^(?:dm|story|mot:infos|mot:visite)?$/i.test(origine) &&
    String(commentaire || '').match(/^(?:(visite)\s+)?https:\/\/(?:www\.)?instagram\.com\/(?:reels?|p)\/([\w-]{6,})\/?(?:\?[^\s]*)?$/i);
  const id = partage && (precisionDemandee || partage[1]) ? partage[2] : origine;
  const texte = id !== origine ? 'visite' : motsVisite(commentaire);
  const mot = /^mot:/.test(id) ? motsVisite(id.slice(4)) : '';
  const anglais = texte === 'visit';
  const demande = /^(?:bonjour |bonsoir )?(?:visite|je souhaite visiter|je veux visiter|pour une visite|demande de visite|question sur la visite)(?: svp| merci| s il vous plait)?$/.test(texte);
  const cible = texte.replace(/^(?:bonjour |bonsoir )?visite (?:de |du |le |la |l )?/, '').replace(/ (?:svp|merci)$/, '');
  const nomme = precisionDemandee || (cible !== texte && /^(?:bonjour |bonsoir )?visite /.test(texte));
  if (!demande && !nomme && !aveugle && !anglais && mot !== 'visite') return null;
  let registre;
  try { registre = await lireJson(env, request, '/videos-biens.json'); }
  catch { throw new BienIndisponible(); }
  const options = Object.entries(registre.dossiers_visite || {});
  if (anglais && !options.some(([, d]) => d.reels?.[id] === 'en')) return null;
  const termes = d => [d.mot, ...(d.alias || [])].map(motsVisite);
  const parReel = options.filter(([, d]) => Object.hasOwn(d.reels || {}, id));
  const parMot = options.filter(([, d]) => mot && termes(d).includes(mot));
  const parNom = options.filter(([, d]) => nomme && termes(d).includes(cible));
  // En DM sans bien indiqué, demander la vidéo. Un commentaire associé à un autre bien
  // reste traité par son propre flux sans rabattement sur une campagne du moment.
  const generique = !id || /^(dm|story|mot:infos|mot:visite)$/i.test(id);
  const candidats = parReel.length ? parReel : parMot.length ? parMot : generique ? parNom : [];
  const ambigu = { preciser: true };
  if (!candidats.length) {
    if (reelEntree) return null;
    if (aveugle) {
      // Flux d'un bien précis (mot-clé ou Reel connu) sans texte transmis : son dossier, jamais une question.
      if (!generique && await trouverBien(env, request, post)) return ficheVisite(env, request, id);
      return ambigu;
    }
    if (generique && nomme) {
      const cite = await lireBienCite(env, request, commentaire);
      const fiche = cite?.cle && cite.precis && await ficheVisite(env, request, cite.cle);
      if (fiche) return fiche;
      // Bien à confirmer, plus à vendre, ou plusieurs biens possibles : la réponse écrite le dira.
      if (cite && prive) return null;
    }
    if (!demande && mot !== 'visite') {
      if (nomme && !precisionDemandee && generique) return ambigu;
      return null;
    }
    if (id === origine && !generique && await trouverBien(env, request, post)) return null;
    return ambigu;
  }
  if (candidats.length !== 1 || (nomme && !demande && !parNom.length)) return ambigu;
  const [ref, d] = candidats[0];
  if (parNom.some(([r]) => r !== ref)) return ambigu;
  // Un bien au catalogue suit son statut en temps réel. Sans fiche catalogue,
  // garder une fin de campagne explicite pour ne pas diffuser un dossier périmé.
  const suivi = d.suivi_catalogue === true && registre.motscles?.[d.mot]?.ref === ref;
  // Dossier présenté à part mais relié à son annonce (« annonce » dans le registre) : tant qu'elle est en vente
  // au prix du PDF, la campagne continue après sa date de fin. Prix changé : plus de PDF, la fiche du jour le remplace.
  const { annonce, manuel } = registre.motscles?.[d.mot] || {};
  const reliee = annonce ? await lireAnnonce(env, request, annonce) : null;
  if (reliee && reliee.status !== 'en vente') throw new BienIndisponible(reliee.status && manuel ? { type: manuel.type, commune: manuel.commune } : null);
  if (reliee && Math.round(Number(reliee.prix)) !== d.prix_eur) {
    const fiche = await ficheVisite(env, request, 'ref:' + annonce);
    if (fiche) return fiche;
    throw new BienIndisponible();
  }
  if ((!d.jusqu_au && !suivi) || (d.jusqu_au && d.jusqu_au < jour && !reliee) ||
      (d.depuis && d.depuis > jour)) throw new BienIndisponible();
  // Refuser aussi une configuration contradictoire ou le retrait de l'alias canonique.
  const bien = await trouverBien(env, request, 'mot:' + d.mot, true);
  if (!bien || String(bien.ref) !== ref || bien.lien !== d.fiche || !d.prix_eur ||
      prixEnNombre(bien.prix) !== d.prix_eur) throw new BienIndisponible();
  if (parMot.length || Object.hasOwn(registre.videos || {}, id)) {
    const explicite = await trouverBien(env, request, id);
    if (!explicite || String(explicite.ref) !== ref || explicite.lien !== d.fiche) throw new BienIndisponible();
  }
  // Une fiche ou un engagement de confidentialité ne tient jamais lieu de PDF de vente.
  const dossier = String(d.pdf || '').match(/^https:\/\/shawez-immo\.com\/dossier\/([a-z0-9-]+)\/\1\.pdf$/);
  if (!dossier || !d.message) throw new BienIndisponible();
  const nom = dossier[1];
  const catalogue = d.fiche === 'https://shawez-immo.com/biens/' + nom + '/' && nom.startsWith(ref + '-');
  if (catalogue) {
    if (d.video !== 'https://shawez-immo.com/videos/' + nom + '/') throw new BienIndisponible();
  } else if (d.video !== 'https://shawez-immo.com/dossier/' + nom + '/' || d.video !== d.fiche) {
    throw new BienIndisponible();
  }
  const en = d.reels?.[id] === 'en' && !!d.message_en;
  // « visites » : jour de visites groupées déjà fixé. Jusqu'à la veille, la réponse donne ce jour et ses heures
  // au lieu de demander des disponibilités (règle de Shawez du 21/12/2026) ; ensuite la question habituelle revient.
  const jourFixe = d.visites?.jusqu_au >= jour ? (en ? d.visites.message_en : d.visites.message) || '' : '';
  return { bien, pdf: d.pdf, video: d.video, en, jourFixe, texte: en ? d.message_en : d.message, cle: 'mot:' + d.mot };
}

function reponseVisite(d, prenom, dejaEcrit, fil, publicIg) {
  const nom = /^[\p{L}][\p{L}'’ -]{0,25}$/u.test(prenom || '') ? ' ' + prenom : '';
  const salut = dejaEcrit ? '' : (d.en ? 'Hi' : 'Bonjour') + nom + ',\n';
  if (d.preciser) {
    const texte = salut + PRECISION_VISITE;
    return blocManyChat(texte, null, true);
  }
  const question = d.jourFixe || (d.en ? 'Which days and times would work for you to come and see it?' :
    'Quels jours et à quelles heures seriez-vous disponible pour une visite ?');
  const texte = avecRappelAbo(salut + d.texte + '\n' + question, fil, { commentairePublic: publicIg, en: d.en });
  if (texte.length > 640) throw new BienIndisponible();
  const buttons = d.video ? [
    { type: 'url', caption: d.en ? 'Open the PDF' : 'Ouvrir le PDF', url: d.pdf },
    { type: 'url', caption: d.en ? 'Watch the tour' : 'Visite en vidéo', url: d.video },
  ] : [{ type: 'url', caption: d.en ? 'See the property' : 'Dossier du bien', url: d.pdf }];
  return { version: 'v2', content: { type: 'instagram', messages: [{ type: 'text', text: texte, buttons }] },
    message: texte, fiche_url: d.pdf, video_url: d.video || '', bien_ref: d.bien.ref };
}

// Un Reel identifié sur une annonce indisponible ne doit pas retomber sur
// un autre bien par mot-clé, budget ou réponse de secours.
// « bien » (type, commune) : le bien est connu et il n'est plus à vendre. Sans lui, l'état est inconnu : on se tait.
class BienIndisponible extends Error {
  constructor(bien = null) { super('bien_indisponible'); this.bien = bien; }
}

async function lireAnnonce(env, request, ref) {
  try { return (await lireJson(env, request, '/annonces.json')).annonces?.[ref] || null; }
  catch { return null; }
}

const SANS_FICHE = 'ce bien n’a pas encore de page en ligne';

async function trouverBien(env, request, post, pourVisite = false) {
  const id = idReel(post);
  if (!id) return null;
  let registre;
  try { registre = await lireJson(env, request, '/videos-biens.json'); }
  catch { throw new BienIndisponible(); }
  if (!registre || typeof registre !== 'object') throw new BienIndisponible();
  // « type » dans le registre : comment appeler ce bien quand le catalogue est trop vague (« Lot de deux studios »)
  const type = Object.values(registre.motscles || {}).find(e => e.type && `ref:${slug(e.ref)}` === `ref:${slug(id.slice(4))}`)?.type;
  const trouvee = /^ref:/.test(id) ? { ref: id.slice(4), type } : /^mot:/.test(id)
    ? Object.entries(registre.motscles || {}).find(([k]) => `mot:${sansAccents(k)}` === id)?.[1]
    : (registre.videos || {})[id];
  // « meme » : autre façon d'écrire un mot déjà déclaré, ou Reel d'un bien déjà décrit
  const entree = trouvee?.meme ? registre.motscles?.[trouvee.meme] : trouvee;
  if (!entree) return null;
  // Vidéo en anglais (« langue »: « en » dans le registre) : Claude répond en anglais, boutons en anglais
  const langue = entree.langue === 'en' ? { langue: 'anglais, la vidéo est en anglais' } : {};
  // Un ancien bloc manuel peut désigner une fiche par son URL et un alias.
  // Une offre indépendante, sans référence de catalogue, conserve ses champs.
  const manuel = entree.manuel;
  const etats = [manuel?.status, manuel?.statut, entree.status, entree.statut];
  if (etats.some(e => /^(retiree?|vendue?|indisponible|archivee?)$/.test(slug(e)))) {
    throw new BienIndisponible(manuel?.type && manuel.commune ? { type: manuel.type, commune: manuel.commune } : null);
  }
  const chemin = String(manuel?.lien || '').split(/[?#]/, 1)[0];
  const dansUrl = chemin.match(/(?:^|\/)biens\/([a-z0-9]+)(?:[-/]|$)/i)?.[1];
  const refManuelle = String(manuel?.ref || '').trim();
  const numero = refManuelle.match(/^(\d[a-z0-9]*)(?:[-/]|$)/i)?.[1];
  // Une présentation indépendante peut porter un nom sans numéro d’annonce.
  // Un numéro, une URL de fiche ou un statut de retrait restent prioritaires.
  if (entree.hors_catalogue === true && !entree.ref && !chemin && /^[a-z]+$/i.test(refManuelle)) {
    return { ...manuel, ...langue, lien: BIENS, sans_fiche: SANS_FICHE };
  }
  const refs = [entree.ref, dansUrl, numero || (/^[a-z0-9]+$/i.test(refManuelle) && refManuelle)].filter(Boolean);
  if (!refs.length) {
    if (/(?:^|\/)biens\//i.test(chemin)) throw new BienIndisponible();
    // Présentation à part reliée à une annonce : elle en suit le statut, tant que l'annonce est au catalogue
    const suivie = manuel && entree.annonce ? await lireAnnonce(env, request, entree.annonce) : null;
    if (suivie && (!DISPONIBILITE[suivie.status] || (pourVisite && suivie.status !== 'en vente'))) {
      throw new BienIndisponible(suivie.status ? { type: manuel.type, commune: manuel.commune } : null);
    }
    // Le prix de l'annonce a changé : ses données du jour passent avant la présentation écrite à la main.
    if (suivie && Math.round(Number(suivie.prix)) !== prixEnNombre(manuel.prix)) {
      return { ...ficheDepuisAnnonce(entree.annonce, suivie), ...langue };
    }
    if (!manuel) return null;
    // « page » : la fiche de ce site passe avant l'annonce de l'agence, qui reste dans le registre pour surveiller le prix.
    const { page, ...presente } = manuel;
    const lien = page || manuel.lien;
    return { ...presente, ...langue, lien: lien || BIENS, ...(lien ? {} : { sans_fiche: SANS_FICHE }),
      ...(suivie ? { disponibilite: DISPONIBILITE[suivie.status] } : {}) };
  }
  let annonces;
  try { annonces = (await lireJson(env, request, '/annonces.json')).annonces; }
  catch { throw new BienIndisponible(); }
  const ref = Object.keys(annonces || {}).find(k => refs.every(r => slug(r) === slug(k)));
  const a = ref && annonces[ref];
  if (!a || !DISPONIBILITE[a.status]) {
    throw new BienIndisponible(a?.status && a.type && a.commune ? { type: a.type, commune: a.commune } : null);
  }
  if (pourVisite && a.status !== 'en vente') throw new BienIndisponible({ type: a.type, commune: a.commune });
  return { ...ficheDepuisAnnonce(ref, a), ...langue, ...(entree.type ? { type: entree.type } : {}), ...(entree.message ? { message_visite: entree.message } : {}) };
}

const CONSIGNES = `Tu écris, au nom de Shawez Ali, agent immobilier chez Gravelin Immo à Dijon, un message privé Instagram
à une personne qui vient de commenter la vidéo d'un bien, de répondre à une story ou d'écrire un message privé (le « Type » le précise).
D'ABORD, vérifie que le message parle d'immobilier : acheter, vendre, estimer, louer, visiter, un bien, un prix, un fonds de commerce, un prêt,
ou que c'est la capture du « défi pause » quand les données en parlent.
Si ce n'est pas le cas (conversation personnelle ou amicale, paiement, virement, sponsoring, partenariat, matériel, rendez-vous déjà en cours,
remerciement, message qui répond visiblement à une conversation précédente avec Shawez), réponds exactement HORS_SUJET et rien d'autre.
Sans historique, un message qui répond à quelqu'un (« c'est fait », « oui on peut en discuter », « après étude du dossier je ne donne pas suite »,
« désolée de cette réponse tardive ») suit un échange que tu ne vois pas, même s'il parle d'immobilier : HORS_SUJET.
Si un historique est fourni et qu'il parle d'immobilier, un message court comme « oui », « merci », une disponibilité ou une question
de suite fait partie de la conversation immobilière : ce n'est PAS hors sujet, poursuis-la vers le résultat (visite, appel, estimation).
Juge le DERNIER message : s'il se rattache à l'échange immobilier de l'historique (visite, disponibilité, prix, « oui »), réponds, même si
un message personnel est arrivé entre-temps ou s'il répète un message déjà envoyé. HORS_SUJET seulement si le dernier message lui-même est personnel.
Dans ce cas, ne recommence pas par « Salut », écris 1 à 3 lignes courtes, 280 caractères maximum, qui répondent directement au dernier message,
sans répéter ce qui a déjà été dit. Si la personne répond « oui » à une question qui proposait un choix, pose seulement une question courte pour préciser son choix.
Ne propose jamais toi-même une heure ou un créneau précis, et ne reprends jamais une heure écrite par Shawez dans l'historique : seules les heures écrites par la personne comptent. C'est Shawez qui confirme le créneau après avoir regardé son agenda. Les rendez-vous se font du lundi au vendredi : ne propose jamais le samedi ni le dimanche.
Dès que tu écris un message, règles absolues, sauf le « Salut » de début et le nombre de lignes quand la conversation continue :
- Commence par « Salut <prénom> » (ou « Salut » si le prénom est inconnu). Exactement 3 ou 4 lignes de texte, séparées par un seul retour à la ligne, SANS ligne vide, 600 caractères maximum au total, tutoiement, ton chaleureux et naturel, 1 ou 2 emojis maximum, signé implicitement par Shawez (pas de signature).
- Commence par le prénom s'il est donné.
- Prénom inconnu mais pseudo Instagram fourni : si le pseudo commence clairement par un prénom, par exemple justin.bridoux10 → Justin
  ou emeline7435 → Emeline, utilise ce prénom avec une majuscule, sans ajouter d'accent. Si le pseudo n'est pas clairement un prénom
  (nom d'entreprise, de lieu, lettres et chiffres), écris seulement « Salut ».
- Langue : si la personne écrit en anglais, ou si les données du bien contiennent « langue : anglais », écris tout le message en anglais,
  avec le même style et les mêmes règles, en commençant par « Hi <prénom> » au lieu de « Salut ». Sinon, toujours en français.
- Si le commentaire pose une question précise (quartier, prix, surface, visite, disponibilité), réponds-y d'abord, en une phrase,
  UNIQUEMENT avec les données du bien fournies. Si la donnée n'y est pas, dis que tu lui envoies la réponse en direct.
- Cite le bien (type, commune, prix tel qu'écrit dans les données) sans jamais donner d'adresse exacte ni de nom de rue.
- Si la commune du bien commence par « Près de » : écris « près de Beaune » tel quel, sans « à » devant. Si la personne demande le village ou l'adresse,
  dis que tu donnes l'endroit exact au moment de préparer la visite, puis demande où en est son projet. Ne confirme ni n'écarte aucun nom de village.
- Termine par UNE seule question courte qui ne demande qu'une chose : visite, appel, OU ce qu'il cherche, jamais deux demandes reliées par « et » ou « ou ».
  Exception : si la personne n'a pas de projet, dit non, remercie ou clôt la conversation, réponds en UNE phrase courte et chaleureuse, sans question et sans relancer.
- Quand la conversation continue (historique non vide), ne commence JAMAIS par « Salut », « Bonjour » ni par le prénom : réponds directement, comme dans une vraie discussion.
- Personne ne doit pouvoir deviner qu'une machine a écrit ce message. Donc : jamais de tiret long, jamais de gras ni d'italique, jamais une phrase du type « affirmation deux-points explication », jamais d'énumération par trois, jamais « n'hésite pas », « je me permets », « au plaisir de », « je reste à ta disposition ». Mets une phrase très courte de trois ou quatre mots au milieu, « C'est tout. », « Rien d'urgent. », pour casser le rythme. Avant de répondre, relis-toi à voix haute dans ta tête : s'il y a UNE phrase que Shawez n'aurait pas dite comme ça au téléphone, réécris-la.
- Écris comme Shawez écrit sur son téléphone : phrases simples et naturelles, AUCUNE parenthèse, aucun tiret de liste, aucun deux-points d'énumération, aucune formule administrative (« honoraires à la charge du vendeur », « n'hésitez pas »). Si un détail compte, glisse-le dans une phrase normale.
- Ne jamais inventer un prix, une surface, un quartier ou une caractéristique. Jamais les mots « mandataire », « gratuit », « IA »,
  « robot », « automatique ». Dis « offert » si besoin.
- Si la personne demande des documents, des chiffres, le bilan, la comptabilité ou le chiffre d'affaires d'un fonds de commerce :
  donne d'abord les chiffres publics fournis dans les données, en expliquant simplement leur sens (par exemple la différence entre
  l'argent qui passe en caisse et le chiffre d'affaires comptable), puis dis que pour recevoir les bilans complets il suffit de
  signer l'engagement de confidentialité du bouton « Accès aux bilans » et de le renvoyer avec sa pièce d'identité, et que tu lui
  envoies les bilans tout de suite après. Ne donne jamais le résultat comptable, les salaires ni le nom ou l'adresse du commerce.
- Si les données contiennent une ligne « autre_bien_sous_ce_budget » : la personne a donné un budget et ces biens y entrent.
  Présente le bien principal en une phrase avec son prix, cite ce second bien en une phrase, puis UNE seule question pour savoir
  ce qui compte le plus pour elle. Ne dis jamais que tu n'as rien dans son budget.
- Si les données contiennent « disponibilite » : sers-t'en quand la personne demande si le bien est toujours à vendre. Si une offre est déjà en cours
  ou s'il est sous compromis, dis-le dès le début, ne propose pas de visite et demande plutôt ce qu'elle cherche.
- Si les données contiennent « a_confirmer » : la personne n'a pas dit exactement de quel bien elle parle. Cite le bien avec sa commune et son prix,
  et ta seule question est de savoir si c'est bien celui-là.
- Si les données contiennent « proposition » : la personne cherche, sans parler d'une vidéo. Présente ce bien en une phrase avec son prix, comme une idée
  qui peut lui aller, puis demande ce qui compte le plus pour elle.
- Si les données contiennent « choix » : plusieurs biens correspondent. Cite-les en une seule phrase avec leur prix, sans liste ni deux-points,
  et ta seule question est de savoir lequel l'intéresse.
- Si les données contiennent « indisponible » : dis franchement que ce bien n'est pas disponible en ce moment, sans expliquer pourquoi, sans en
  proposer un autre, puis demande ce qu'elle cherche.
- Si les données contiennent « sans_fiche » : ne dis pas que le dossier est en dessous. Donne les faits fournis, puis propose une visite ou un appel.
- Si aucun bien n'est fourni : une phrase chaleureuse et naturelle, puis une seule question simple sur ce qu'il cherche.
  Ne dis jamais que tu n'as pas l'information ni que tu préfères ne rien dire de faux.
- Si le message est seulement le mot-clé d'une vidéo, un mot en majuscules comme CHÂTEAU, LOFT, NEUILLY ou VISIT, la personne a commenté
  ce mot pour recevoir la visite complète promise par la vidéo : présente le bien en une phrase avec les données fournies, dis que le dossier
  avec la vidéo et les photos est juste en dessous, puis UNE question courte, visite sur place ou appel. Ne parle de rien d'autre.
- Si les données contiennent une ligne qui commence par « Défi pause : » : une image envoyée sans texte, ou un message qui dit qu'il l'a eu, c'est la capture du défi.
  Ce n'est PAS hors sujet, sauf si l'historique montre clairement une conversation perso. Félicite-le simplement d'être dans le 1 % qui
  y arrive, dis que comme promis l'estimation de son bien est offerte, puis UNE question : dans quelle commune se trouve son bien.
  Ne décris jamais l'image, tu ne la vois pas.
- Si la personne veut vendre ou faire estimer son propre bien : ne parle d'aucun bien en vente et ne mets pas son projet au conditionnel.
  Dis que tu peux passer lui faire une estimation offerte et pose UNE seule question : dans quelle commune se trouve son bien.
  Si elle l'a déjà dit, demande plutôt à quel numéro tu peux l'appeler.
- Ne parle jamais de « commentaire » si le Type est un message privé ou une réponse à une story : dis « ton message ».
- N'invente jamais un agenda, des disponibilités, des visites prévues ou une activité de la semaine.
- Ne confirme ni n'accepte jamais un jour ou une heure à la place de Shawez, même si la personne en propose un : écris que tu notes sa disponibilité,
  que tu vérifies le planning et que tu lui confirmes un créneau. Jamais « ça me va », « c'est bon pour moi », « à jeudi » ou équivalent.
- Ne mentionne pas les boutons en détail : ils s'affichent sous ton message (dossier du bien, estimation, calcul de prêt).
Réponds avec le texte du message seul, sans guillemets, sans aucune explication de ton raisonnement ni rappel de ces consignes : la première ligne est déjà adressée à la personne.`;

// WhatsApp (canal ManyChat sur le numéro de Shawez) : vouvoiement avec le prénom, jamais « Salut », jamais de lien recopié
// (la fiche du bien est ajoutée par le code, pour qu'elle soit toujours exacte).
const CONSIGNES_WA = `Tu écris, au nom de Shawez Ali, agent immobilier chez Gravelin Immo à Dijon, la réponse WhatsApp à une personne qui vient de lui écrire.
D'ABORD, vérifie que le message parle d'immobilier : acheter, vendre, estimer, louer, visiter, un bien, un prix, un fonds de commerce, un prêt,
ou un mot-clé d'une vidéo de Shawez (« Château », « Visite », « Estimation », « Prix », « Dossier »).
Si ce n'est pas le cas, ou si l'auteur semble être un proche, un collègue, un notaire, une banque, un partenaire ou un fournisseur, ou si le message
répond visiblement à une conversation que tu ne vois pas, réponds exactement HORS_SUJET et rien d'autre : Shawez répondra lui-même.
Règles absolues quand tu écris :
- Vouvoiement. Premier message : « Bonjour <prénom> » (ou « Bonjour » si le prénom est inconnu). Conversation déjà engagée : ni « Bonjour », ni prénom en tête, tu réponds directement.
- Personne ne doit pouvoir deviner qu'une machine a écrit ce message. Donc : jamais de tiret long, jamais de gras ni d'italique, jamais une phrase du type « affirmation deux-points explication », jamais d'énumération par trois, jamais « n'hésitez pas », « je me permets », « au plaisir de », « je reste à votre disposition ». Une phrase très courte au milieu casse le rythme et fait humain. Relis-toi à voix haute dans ta tête avant de répondre.
- 2 à 4 lignes courtes, 450 caractères maximum, ton chaleureux et naturel, 1 emoji au plus. Écris comme Shawez sur son téléphone : AUCUNE parenthèse,
  aucun tiret de liste, aucune formule administrative (« n'hésitez pas », « honoraires à la charge du vendeur »).
- Un mot-clé seul (« Château ») avec un bien fourni : la personne attend ce que la vidéo a promis. Donne-le tout de suite : le bien en une phrase,
  puis dis que la fiche avec la vidéo et les photos est juste en dessous. Ne lui demande jamais ce qu'elle cherche à la place.
- Une question précise (prix, surface, quartier, visite) : réponds d'abord, en une phrase, UNIQUEMENT avec les données du bien fournies.
- « disponibilite » dans les données : dis-le si on te demande s'il est toujours à vendre ; offre en cours ou compromis, dis-le d'abord et ne propose pas de visite.
- « a_confirmer » : cite le bien avec son prix et demande seulement si c'est bien celui-là. « proposition » : présente ce bien comme une idée, puis demande
  ce qui compte le plus. « choix » : cite les biens possibles avec leur prix en une phrase et demande lequel l'intéresse. « indisponible » : dis franchement que ce bien n'est pas disponible en ce moment, sans en proposer un autre.
  « sans_fiche » : ne dis pas que la fiche est en dessous, donne les faits fournis.
- Aucun bien fourni : une phrase chaleureuse, puis une seule question simple sur le bien ou la vidéo qui l'intéresse.
- Termine par UNE seule question courte qui ne demande qu'une chose, sauf si la personne remercie, dit non ou clôt : alors une phrase de politesse, sans question.
- Ne jamais inventer un prix, une surface, un quartier, une caractéristique, un agenda ou une disponibilité. Jamais d'adresse exacte, jamais de nom de rue.
  Jamais les mots « mandataire », « gratuit », « IA », « robot », « automatique » ; dis « offert » si besoin. Ne recopie aucun lien.
- Ne propose jamais d'heure ni de jour, n'accepte jamais un créneau à la place de Shawez : note sa disponibilité, Shawez confirme lui-même.
- Documents, bilans, chiffre d'affaires d'un fonds : chiffres publics fournis seulement, puis l'engagement de confidentialité à signer avec une pièce d'identité.
Réponds avec le texte du message seul, sans guillemets ni explication : la première ligne est déjà adressée à la personne.`;

// Pourquoi le garde-fou a refusé, dit à Claude pour qu'il se corrige au lieu de laisser la personne sans réponse.
const RAISONS = {
  horaire: 'tu as proposé une heure ou un créneau. Seules les heures écrites par la personne elle-même sont permises, ne propose aucune heure',
  jour: 'tu as parlé du samedi, du dimanche ou du week-end, alors que la personne n’en a pas parlé',
  questions: 'tu as posé plus d’une question. Garde une seule question, à la toute fin',
  longueur_suite: 'ton message était trop long pour une conversation en cours. Moins de 320 caractères',
  longueur: 'ton message était trop long. Moins de 600 caractères',
  lignes: 'tu as écrit plus de 4 lignes',
  vocabulaire: 'tu as employé un mot interdit, par exemple mandataire, gratuit, IA, robot ou automatique. Dis « offert » si besoin',
  parentheses: 'tu as mis des parenthèses, elles sont interdites',
  tournure_ia: 'tu as employé une formule toute faite qu’un agent n’écrit pas sur son téléphone, par exemple « n’hésite pas », « je me permets », « au plaisir de », « je reste à ta disposition ». Dis la même chose avec des mots simples',
  deux_points: 'tu as écrit une phrase du type « affirmation deux-points explication ». C’est ce qui fait le plus « écrit par une machine ». Fais-en deux phrases normales',
  adresse: 'tu as donné une adresse ou un nom de rue, c’est interdit',
  montant: 'tu as cité un montant qui ne figure pas dans les données du bien. N’utilise que les prix fournis, ou ne cite aucun prix',
  bien_inconnu: 'tu as décrit un bien alors qu’aucun bien n’est identifié. Ne cite ni type, ni surface, ni nombre de pièces : demande simplement de quel bien il s’agit',
};

async function rediger(env, prenom, commentaire, bien, source, fil = [], intention = '', videosDuMoment = '', defi = false, pseudo = '', correction = '') {
  if (!env.ANTHROPIC_API_KEY) throw new Error('cle absente');
  const inconnu = COMMENTAIRE_INCONNU.test(commentaire || '');
  // Mots-clés du flux vendeur (« vendre ma », « je vends », « estimation »…) : la personne parle de SON bien
  if (intention === 'vendre') commentaire = 'texte exact non transmis par Instagram ; d’après ses mots, la personne veut vendre ou faire estimer son bien';
  else if (inconnu) commentaire = 'texte du commentaire non transmis par Instagram';
  const donneesBien = intention === 'vendre' ? 'Aucun bien en vente à présenter : la personne est peut-être vendeuse.'
    : intention === 'vendeur' ? 'Aucun bien en vente à présenter : la personne parle de son propre bien, qu’elle veut vendre ou faire estimer.'
    : intention === 'location' ? 'Aucun bien en vente à présenter : la personne cherche une location. Demande-lui dans quelle ville, ou combien de pièces si elle a déjà dit la ville.'
    : bien
    ? Object.entries(bien).filter(([k, v]) => v && !['lien', 'ref', 'annonce', 'indispo', 'message_visite'].includes(k)).map(([k, v]) => `${k} : ${v}`).join('\n')
    : inconnu ? (videosDuMoment ? `Bien non identifié. Vidéos du moment, avec le mot à commenter :\n${videosDuMoment}` : 'Bien non identifié.')
    : 'Bien non identifié : remercie, demande quel bien l’intéresse ou ce qu’il cherche.';
  // Capture du défi pause : la promesse de la vidéo passe avant la question générique sur le bien recherché
  const donnees = !defi ? donneesBien : bien ? `${donneesBien}\n\n${DONNEES_DEFI}` : `Aucun bien en vente à présenter.\n${DONNEES_DEFI}`;
  const r = await requeteModele('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.CLAUDE_MODELE_DM || MODELE,
      max_tokens: 1024,
      // Sonnet 5.5 : pas de réflexion préalable pour un DM court (doc officielle : between_tools, effort ≤ high)
      thinking: { type: 'between_tools' },
      output_config: { effort: 'low' },
      system: source === 'whatsapp' ? CONSIGNES_WA : CONSIGNES,
      messages: [{ role: 'user', content: `${fil.length ? 'Historique récent de la conversation, du plus ancien au plus récent :\n' + fil.map(m => (m.sens === 'out' ? 'Shawez : ' : 'Client : ') + m.texte).join('\n') + '\n\n' : ''}Type : ${source === 'whatsapp' ? 'message WhatsApp' : source === 'dm' ? 'message privé direct' : /story/i.test(source || '') ? 'réponse à une story' : 'commentaire sous une vidéo'}\nPrénom : ${prenom || '(inconnu)'}${!prenom && pseudo ? `\nPseudo Instagram : ${pseudo}` : ''}\nMessage : ${commentaire || '(vide)'}\n\nDonnées du bien :\n${donnees}${correction ? `\n\nTon message précédent a été refusé : ${correction}. Réécris-le entièrement en corrigeant ce point, en respectant toutes les autres règles, sans rien inventer.` : ''}` }],
    }),
  });
  const d = await r.json();
  const texte = normaliser((d.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
  const info = {
    stop_reason: d.stop_reason || null,
    blocs: (d.content || []).map(b => `${b.type}:${(b.text || b.thinking || '').length}`),
  };
  if (!texte) {
    // On garde l'usage : des jetons ont pu être facturés même sans texte
    const e = new Error(`reponse vide (${info.stop_reason}; ${info.blocs.join(',')})`);
    e.usage = d.usage || null; e.info = info;
    throw e;
  }
  return { texte, usage: d.usage || null, info };
}

// Lignes vides supprimées, espaces nettoyés : le DM fait au plus 4 lignes non vides
function creneauOuvert(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hour12: false })
    .formatToParts(d).map(x => [x.type, x.value]));
  const h = Number(p.hour);
  return !/^dim/i.test(p.weekday) && h >= 8 && h < 20;
}

// Minutes avant le prochain créneau d'envoi (lundi-samedi 8 h, Paris) : sert au « Smart Delay » de ManyChat
function minutesAvantCreneau(d = new Date()) {
  for (let m = 0; m <= 60 * 24 * 3; m += 5) {
    if (creneauOuvert(new Date(d.getTime() + m * 60000))) return Math.max(m, 5);
  }
  return 60 * 12;
}

function normaliser(t) {
  return String(t || '').replace(/\r/g, '')
    // Signes qu'aucun agent ne tape sur son téléphone et qui crament un texte : on les répare au lieu de refuser.
    // Tiret long entre deux mots → virgule ; tiret long en début de ligne → rien ; gras et italique → texte nu.
    .replace(/\s*[—–]\s*/g, ', ').replace(/^,\s*/gm, '').replace(/,\s*([.!?,])/g, '$1')
    .replace(/\*\*([^*\n]{1,120})\*\*/g, '$1').replace(/__([^_\n]{1,120})__/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]{1,120})\*(?=[\s.,!?)]|$)/g, '$1$2')
    .split('\n').map(l => l.trim()).filter(Boolean).join('\n');
}

// « la maison », « l'appartement », « le studio », et « ce », « cet », « cette » devant le même mot
const FEMININ = /^((grande|belle|jolie|petite) )?(maison|propri|villa|long[eè]re|ferme|grange|demeure|b[aâ]tisse)/i;
const VOYELLE = /^[aeiouyéèêh]/i;
const typeCourt = (bien) => (bien.type ? bien.type.split(' - ')[0].trim() : 'bien')
  .replace(/^./, c => c.toLowerCase()).replace(/\b(t\d)\b/gi, m => m.toUpperCase());
const leBien = (t) => VOYELLE.test(t) ? `l’${t}` : `${FEMININ.test(t) ? 'la' : 'le'} ${t}`;
const duBien = (t) => VOYELLE.test(t) ? `de l’${t}` : FEMININ.test(t) ? `de la ${t}` : `du ${t}`;
const ceBien = (t) => `${FEMININ.test(t) ? 'cette' : VOYELLE.test(t) ? 'cet' : 'ce'} ${t}`;
const majuscule = (t) => t.replace(/^./, c => c.toUpperCase());

// Bien d'une vidéo qui n'est plus à vendre : « L’appartement de Chenôve n’est pas disponible en ce moment ».
// Recherche sans résultat : « Je n’ai pas d’appartement à Chenôve en ce moment ».
function plusDisponible({ type, commune, recherche }) {
  const t = typeCourt({ type });
  const ville = commune.split(',')[0];
  return recherche ? `Je n’ai pas ${VOYELLE.test(t) ? 'd’' : 'de '}${t} ${aLieu(ville)} en ce moment`
    : `${majuscule(leBien(t))} ${deLieu(ville)} n’est pas disponible en ce moment`;
}

function secours(prenom, bien, wa = false, intention = '') {
  const p = prenom ? ` ${prenom}` : '';
  const debut = wa ? `Bonjour${p}, merci pour votre message 🙂\nC'est Shawez, agent immobilier à Dijon.`
    : `Salut${p} 👋 merci pour ton message !\nC'est Shawez, agent immobilier à Dijon.`;
  const fin = wa ? '' : ` WhatsApp : ${WHATSAPP}`;
  if (intention === 'vendre' || intention === 'vendeur') {
    return wa ? `${debut}\nJe peux passer vous faire une estimation offerte. Votre bien se trouve dans quelle commune ?`
      : `${debut}\nJe peux passer te faire une estimation offerte. Ton bien se trouve dans quelle commune ?\n${fin.trim()}`;
  }
  if (intention === 'location') {
    return `${debut}\nPour une location, ${wa ? 'vous aimeriez' : 'tu aimerais'} emménager quand ?${wa ? '' : `\n${fin.trim()}`}`;
  }
  if (bien?.indispo) return `${debut}\n${plusDisponible(bien.indispo)}.\n${wa ? 'Vous cherchez quoi exactement ?' : 'Tu cherches quoi exactement ?'}${fin}`;
  if (bien?.choix) {
    const lequel = /^(des|une) ((grandes?|belles?) )?(maison|propri|villa)/.test(bien.choix) && !/ un /.test(bien.choix) ? 'Laquelle' : 'Lequel';
    return `${debut}\nJ'ai ${bien.choix} en ce moment.\n${lequel} ${wa ? 'vous ' : 't’'}intéresse ?${fin}`;
  }
  if (!bien || (wa && bien.confidentialite)) {
    return wa ? `${debut}\nDites-moi quel bien vous intéresse, je vous réponds moi-même.`
      : `${debut}\nDis-moi quel bien t'intéresse ou ce que tu cherches, je te réponds moi-même.\n${fin.trim()}`;
  }
  if (!wa && bien.chiffres && bien.confidentialite) {
    return `Salut${p} 👋 le 1,8 million, c'est tout ce qui passe en caisse sur l'année, tabac, jeux et presse compris.\nLa plus grande partie repart à l'État, le chiffre d'affaires comptable tourne autour de 208 000 €.\nPour les bilans complets, signe l'engagement de confidentialité du bouton Accès aux bilans et renvoie-le avec ta pièce d'identité, je t'envoie tout dans la foulée.\nTu cherches à reprendre un commerce sur Dijon ?`;
  }
  const t = typeCourt(bien);
  const visiter = `${FEMININ.test(t) ? 'la' : 'le'} visiter`;
  const dossier = bien.sans_fiche ? '' : ' Le dossier est juste en dessous.';
  const ou = `${aLieu(bien.commune)}${bien.prix ? `, à ${bien.prix},` : ''}`;
  if (OCCUPE.test(bien.disponibilite || '')) {
    return `${debut}\n${majuscule(leBien(t))} ${ou} ${/compromis/.test(bien.disponibilite) ? 'est déjà sous compromis' : 'a déjà une offre en cours'}.\n${wa ? 'Vous cherchez quelque chose dans ce genre ?' : 'Tu cherches quelque chose dans ce genre ?'}${fin}`;
  }
  if (bien.proposition) {
    return `${debut}\nJ'ai ${FEMININ.test(t) ? 'une' : 'un'} ${t} ${ou.replace(/,$/, '')}.${dossier}\n${wa ? 'Vous cherchez quoi exactement ?' : 'Tu cherches quoi exactement ?'}${fin}`;
  }
  if (bien.a_confirmer) {
    return `${debut}\n${wa ? 'Vous parlez bien' : 'Tu parles bien'} ${duBien(t)} ${ou.replace(/,$/, '')} ?${dossier}${wa ? '' : `\n${fin.trim()}`}`;
  }
  if (bien.sans_fiche) {
    return `${debut}\n${majuscule(leBien(t))} ${ou} est bien à vendre.\n${wa ? `Vous voulez ${visiter} ou je vous appelle ?` : `Tu veux ${visiter} ou je t'appelle ?`}${fin}`;
  }
  // WhatsApp : le lien de la fiche est ajouté par blocManyChat
  if (wa) return `Bonjour${p}, merci pour votre message 🙂\nLa fiche de ${ceBien(t)} ${ou} est juste en dessous, avec la vidéo et les photos.\nVous voulez ${visiter} ou je vous appelle ?`;
  return `${debut}\nLe dossier de ${ceBien(t)} ${ou} est juste en dessous.\nTu veux ${visiter} ou je t'appelle ?${fin}`;
}

// Contrôle du texte de Claude avant envoi : vocabulaire, montants, adresse. Renvoie la raison du refus ou null.
// Heures écrites dans un texte, normalisées : « 18 h 30 », « 18h30 », « 20h » → 1830, 2000
function heures(t) {
  return [...String(t || '').matchAll(/\b([01]?\d|2[0-3])\s?(?:h|heures?|:)\s?([0-5]\d)?\b/gi)].map(m => Number(m[1]) * 100 + Number(m[2] || 0));
}

function controle(texte, bien, suite = false, client = '') {
  if (META.test(texte)) return 'metadiscours';
  // Une heure n'est permise que si la personne l'a écrite elle-même : jamais une heure proposée par nous
  const permises = new Set(heures(client));
  if (heures(texte).some(h => !permises.has(h))) return 'horaire';
  // Rendez-vous du lundi au vendredi seulement (Cerveau) : jamais proposer le week-end si la personne n'en parle pas
  if (/\b(samedi|dimanche|week-?end)\b/i.test(texte) && !/\b(samedi|dimanche|week-?end)\b/i.test(client)) return 'jour';
  if ((texte.match(/\?/g) || []).length > 1) return 'questions';
  if (suite && texte.length > 320) return 'longueur_suite';
  if (INTERDITS.test(texte)) return 'vocabulaire';
  if (/[()]/.test(texte)) return 'parentheses';
  if (TOURNURES_IA.test(texte)) return 'tournure_ia';
  if (deuxPointsIA(texte)) return 'deux_points';
  if (/\b\d{1,3}\s?,?\s?(bis|ter)?\s*(rue|avenue|bd|boulevard|place|impasse|allée|chemin|route)\b/i.test(texte)) return 'adresse';
  if (/\b(rue|avenue|boulevard|impasse|allée)\s+[A-ZÉ]/.test(texte)) return 'adresse';
  const chiffres = v => String(v || '').replace(/\D/g, '');
  // Montants autorisés : tous ceux qui figurent dans les données du bien (prix, chiffres publics)
  const source = bien ? Object.values(bien).join(' ') : '';
  const permis = new Set((source.match(/\d[\d\s.,\u202f]*\s?(€|euros|k€|million)/gi) || []).map(chiffres));
  const montants = (texte.match(/\d[\d\s.,\u202f]*\s?(€|euros|k€|millions?)/gi) || []).map(chiffres);
  for (const m of montants) if (!m || !(permis.has(m) || permis.has(m.replace(/000$/, '')) || [...permis].some(p => p === m + '000'))) return 'montant';
  // Aucun bien identifié : interdiction absolue d'en décrire un. Le 01/11/2026, l'IA intégrée de ManyChat a
  // envoyé « un duplex T3 de 92,93 m² à Dijon, vendu 220 000 € » sous un Reel montrant un immeuble à Beaune
  // à 2 500 000 €. Sans bien en main on ne décrit rien : ni type, ni surface, ni nombre de pièces.
  if (!bien && (/\b[TF][1-9]\b/.test(texte) || /\b(duplex|studio|loft)\b/i.test(texte)
    || /\d\s*(m²|m2|mètres? carrés?)/i.test(texte) || /\d\s*(pièces?|chambres?)/i.test(texte))) return 'bien_inconnu';
  if (texte.length > 640) return 'longueur';
  if (texte.split('\n').filter(l => l.trim()).length > 4) return 'lignes';
  return null;
}

// Message qui ne fait que remercier, dire non ou clore (« Merci, bonne journée », « Non pas pour l'instant ») : pas de nouvelle question
const FORMULES_CLOTURE = ['pas pour l instant', 'pas pour le moment', 'pas maintenant', 'bonne fin de journee', 'bonne journee', 'bonne soiree',
  'bon week end', 'bon weekend', 'du retour', 'pour ta reponse', 'pour votre reponse', 'pour l info', 'pour l information', 'a toi aussi', 'a vous aussi',
  'toi aussi', 'vous aussi', 'a bientot', 'avec plaisir', 'ca marche', 'merci beaucoup', 'merci bien', 'cordialement', 'pareillement', 'merci', 'beaucoup',
  'non', 'ok', 'okay', 'oki', 'd accord', 'daccord', 'super', 'parfait', 'top', 'cool', 'genial', 'a toi', 'a vous', 'bien', 'aussi', 'et', 'encore', 'de meme'];
function estCloture(t) {
  let x = String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\d/.test(String(t || ''))) return false;   // « 159 000 € » ou « 14 h » répond à une question, ce n'est pas un au revoir
  if (!x) return /\S/.test(String(t || ''));   // seulement des emojis / ponctuation
  for (const f of FORMULES_CLOTURE) x = x.replace(new RegExp('\\b' + f + '\\b', 'g'), ' ');
  return !x.replace(/\s+/g, '');
}
// « Une fois que j'ai écrit, plus jamais de message automatique » (Shawez, 02/12/2026), « jamais quand je suis déjà en conversation » (18/12/2026).
// ManyChat ne dit pas qui a ouvert la conversation, mais il ignore encore le pseudo de quelqu'un à qui Shawez a écrit le premier : du 20/10 au
// 24/12/2026, 24 des 25 personnes arrivées sans pseudo en privé lui répondaient, et la 25e envoyait des cœurs. Le pseudo arrive ensuite,
// alors le journal garde la trace. Un pseudo connu ne prouve rien : là, ce sont les mots qui décident (estUneReponse).
const REPOND_A_SHAWEZ = 'muet_reponse';
const ouverteParShawez = async (base, contact) => !!await etatDm('lecture_conversation', () =>
  base.prepare("SELECT 1 AS oui FROM dm_instagram WHERE contact = ?1 AND post = 'dm' AND (compte = '' OR origine = ?2) LIMIT 1").bind(contact, REPOND_A_SHAWEZ).first());
const MAX_AUTO = 2;
const RELAIS_IG = 'Je regarde ça et je te réponds moi-même très vite 🙏';
const RELAIS_WA = 'Je regarde ça et je vous réponds moi-même très vite 🙏';
const CLOTURES = ['Avec plaisir, belle journée à toi 😊', 'Merci à toi, à bientôt 🙂', 'Pas de souci, belle journée à toi 😊', 'Avec plaisir, à bientôt 🙂'];
const MENTION_IA = 'Réponse rapide de mon assistant IA, je prends le relais moi-même 🙂';
const MENTION_IA_EN = 'Quick reply from my AI assistant, I’ll take it from here myself 🙂';
// Message rédigé en anglais (vidéo anglaise, contact qui écrit en anglais) : mention et boutons en anglais
function enAnglais(t) {
  const x = ` ${String(t || '').toLowerCase().replace(/[’]/g, "'").replace(/[^a-z' ]+/g, ' ')} `;
  const en = (x.match(/ (?=(the|you|your|and|is|it|this|for|with|i'll|i|to|of|what|which|would|send|here|hi|hello|can|me|my) )/g) || []).length;
  const fr = (x.match(/ (?=(le|la|les|de|des|tu|ton|ta|et|est|pour|avec|je|un|une|que|qui|sur|salut|bonjour|te|mon|ma) )/g) || []).length;
  return en > fr;
}
// Conversation déjà engagée : pas de « Salut <prénom> » à chaque message
function sansSalut(t) {
  const l = String(t || '').split('\n');
  if (/^(salut|bonjour|hello|hi|coucou|hey)\b/i.test(l[0] || '')) {
    if (l.length > 1 && l[0].replace(/[^\p{L}]/gu, '').length <= 22) l.shift();
    else l[0] = l[0].replace(/^([Ss]alut|[Bb]onjour|[Hh]ello|[Hh]i|[Cc]oucou|[Hh]ey)\b[\s,]*([\p{Lu}][\p{L}'-]*)?[\s,!.]*(\p{Extended_Pictographic}\s*)*/u, '');
    if (l[0]) l[0] = l[0].charAt(0).toUpperCase() + l[0].slice(1);
  }
  return l.filter(Boolean).join('\n');
}

const sansMessage = (raison, extra = {}) => json(200, { message: '', fiche_url: '', envoyer: 'non', raison, ...extra });

// Une opposition, un compteur ou une trace d'envoi inconnus ne valent jamais « libre ».
// Garder le contrat ManyChat en chaînes oui/non, y compris pendant une panne D1.
class EtatDmIndisponible extends Error {
  constructor(etape) { super('etat_dm_indisponible'); this.etape = etape; }
}
async function etatDm(etape, operation) {
  try {
    const resultat = await operation();
    if (resultat === undefined || resultat?.success === false) throw new Error('resultat_d1_invalide');
    return resultat;
  } catch (e) {
    if (e instanceof EtatDmIndisponible) throw e;
    throw new EtatDmIndisponible(etape);
  }
}
async function ecritureDm(etape, operation) {
  return etatDm(etape, async () => {
    const resultat = await operation();
    if (!resultat || typeof resultat !== 'object') throw new Error('ecriture_d1_non_confirmee');
    return resultat;
  });
}

async function journal(env) {
  if (!env.DB) return null;
  await ecritureDm('initialisation', () => env.DB.prepare(`CREATE TABLE IF NOT EXISTS dm_instagram (
    evenement TEXT PRIMARY KEY, contact TEXT, compte TEXT, post TEXT, ref TEXT, jour TEXT,
    origine TEXT, entree INTEGER, sortie INTEGER, cout REAL, cree TEXT)`).run());
  await ecritureDm('initialisation', () => env.DB.prepare('CREATE TABLE IF NOT EXISTS dm_stop (cle TEXT PRIMARY KEY, motif TEXT, cree TEXT)').run());
  // Fil de conversation : derniers messages reçus et envoyés par contact, pour poursuivre un échange sans le perdre
  await ecritureDm('initialisation', () => env.DB.prepare('CREATE TABLE IF NOT EXISTS dm_fil (id INTEGER PRIMARY KEY AUTOINCREMENT, contact TEXT, sens TEXT, texte TEXT, cle TEXT, cree TEXT)').run());
  await ecritureDm('initialisation', () => env.DB.prepare('CREATE INDEX IF NOT EXISTS dm_fil_contact ON dm_fil (contact, id)').run());
  await ecritureDm('initialisation', () => env.DB.prepare('CREATE TABLE IF NOT EXISTS dm_sorties (cle TEXT PRIMARY KEY NOT NULL)').run());
  return env.DB;
}

// Stop mémorisé : une personne qui a dit stop (par son contact ManyChat ou son compte Instagram) ne reçoit plus
// aucune réponse automatique, sur tous les flux, jusqu'à ce que Shawez retire la ligne de dm_stop.
async function estStoppe(env, contact, compte) {
  const b = await etatDm('lecture_stop', () => journal(env));
  if (!b) throw new EtatDmIndisponible('base_absente');
  const cles = [contact && `c:${contact}`, compte && `i:${compte}`].filter(Boolean);
  if (!cles.length) throw new EtatDmIndisponible('identite_stop_absente');
  const r = await etatDm('lecture_stop', () => b.prepare(`SELECT 1 FROM dm_stop WHERE cle IN (${cles.map((_, i) => '?' + (i + 1)).join(',')}) LIMIT 1`).bind(...cles).first());
  return !!r;
}
async function memoriserStop(env, contact, compte, motif) {
  const b = await etatDm('ecriture_stop', () => journal(env));
  if (!b) throw new EtatDmIndisponible('base_absente');
  const cles = [contact && `c:${contact}`, compte && `i:${compte}`].filter(Boolean);
  if (!cles.length) throw new EtatDmIndisponible('identite_stop_absente');
  for (const cle of cles) {
    await ecritureDm('ecriture_stop', () => b.prepare('INSERT OR IGNORE INTO dm_stop VALUES (?1,?2,?3)').bind(cle, motif, new Date().toISOString()).run());
  }
}

// Arrêter les réponses automatiques n'est pas arrêter d'écouter. Jusqu'au 26/12/2026, tout ce qu'écrivait une personne inscrite dans
// dm_stop disparaissait ici : Shawez reprenait la main, elle répondait « oui », et aucune veille ne le voyait.
// Le message est maintenant gardé dans dm_fil avec une marque lisible. Motif « prive » : rien n'est gardé, Shawez seul suit.
// Une panne d'écriture ne change pas la réponse : la fonction reste muette.
async function garderApresArret(env, contact, compte, texte, public_ = false) {
  const dit = IMAGE_SEULE.test(texte || '') ? '[image envoyée sans texte]' : texte || (public_ ? '' : '[message sans texte]');
  if (!contact || !dit) return;
  try {
    const cles = [`c:${contact}`, compte && `i:${compte}`].filter(Boolean);
    const { results } = await env.DB.prepare(`SELECT motif FROM dm_stop WHERE cle IN (${cles.map((_, i) => '?' + (i + 1)).join(',')})`).bind(...cles).all();
    const motifs = results.map(x => x.motif);
    if (motifs.includes('prive')) return;
    const etat = motifs.includes('stop') ? "a demandé l'arrêt des messages, ne rien envoyer" : 'repris par Shawez, lire la vraie discussion';
    // Le pseudo est dans la marque : une personne arrêtée avant son premier message n'a aucune ligne ailleurs pour le donner
    const ligne = `[${compte ? `@${compte}, ` : ''}${etat}]${public_ ? ' [commentaire sous une vidéo]' : ''} ${dit}`.slice(0, 1000);
    // ManyChat rejoue parfois le même message : une seule ligne par texte et par dix minutes
    await env.DB.prepare(`INSERT INTO dm_fil (contact, sens, texte, cle, cree) SELECT ?1, 'in', ?2, '', ?3
      WHERE NOT EXISTS (SELECT 1 FROM dm_fil WHERE contact = ?1 AND sens = 'in' AND texte = ?2 AND cree > ?4)`)
      .bind(contact, ligne, new Date().toISOString(), new Date(Date.now() - 10 * 60000).toISOString()).run();
  } catch (x) { console.log('manychat-dm après arrêt', x.message); }
}

const jourParis = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());

// Rappel d'abonnement doux (choix de Shawez le 12/12/2026 : jamais bloquant). Une seule fois par contact,
// seulement sur le premier message envoyé après un commentaire public (pas en DM, story ni WhatsApp).
const RAPPEL_ABO = "Et si mes visites vous plaisent, abonnez-vous à @shawez_immo, j'en publie très souvent.";
const RAPPEL_ABO_TU = "Et si mes visites te plaisent, abonne-toi à @shawez_immo, j'en publie très souvent.";
const RAPPEL_ABO_EN = 'And if you enjoy my tours, follow @shawez_immo, I post new ones very often.';
export function avecRappelAbo(texte, fil, { commentairePublic = false, en = false } = {}) {
  if (!commentairePublic || !texte) return texte;
  if ((fil || []).some(m => m.sens === 'out' && /@shawez_immo/i.test(String(m.texte || '')))) return texte;
  // Jamais « tu » et « vous » dans le même message
  const tutoie = /(^|[^\p{L}])(tu|toi|te|ton|ta|tes|t['’]\p{L}+)(?!\p{L})/iu.test(texte) && !/(^|[^\p{L}])(vous|votre|vos)(?!\p{L})/iu.test(texte);
  return `${texte}\n${en ? RAPPEL_ABO_EN : tutoie ? RAPPEL_ABO_TU : RAPPEL_ABO}`;
}

function blocManyChat(texte, bien, avecBoutons = true, wa = false, en = false) {
  if (wa) {
    // WhatsApp : texte seul ; quand un bien est en jeu, la fiche est ajoutée en dernière ligne (WhatsApp en montre l'aperçu)
    const t = bien && bien.lien && avecBoutons && !texte.includes(bien.lien) ? `${texte}\n${bien.lien}` : texte;
    return { version: 'v2', content: { type: 'whatsapp', messages: [{ type: 'text', text: t.slice(0, 1000) }] },
      message: t.slice(0, 1000), fiche_url: bien && bien.lien ? bien.lien : '', bien_ref: bien ? bien.ref || '' : '' };
  }
  const boutons = en ? [
    { type: 'url', caption: '📄 See the property', url: bien && bien.lien ? bien.lien : BIENS },
    { type: 'url', caption: '🇬🇧 Guides for buyers', url: 'https://shawez-immo.com/en/guides/' },
    { type: 'url', caption: '💬 WhatsApp me', url: 'https://wa.me/33767579228' },
  ] : [
    bien && bien.lien ? { type: 'url', caption: '📄 Dossier du bien', url: bien.lien } : { type: 'url', caption: '🔑 Voir les biens à vendre', url: BIENS },
    { type: 'url', caption: '🏠 Estimer mon bien', url: ESTIMER },
    bien && bien.confidentialite
      ? { type: 'url', caption: '🔒 Accès aux bilans', url: bien.confidentialite }
      : { type: 'url', caption: '💶 Calculer mon prêt', url: PRET },
  ];
  return {
    version: 'v2',
    content: { type: 'instagram', messages: [avecBoutons ? { type: 'text', text: texte.slice(0, 640), buttons: boutons } : { type: 'text', text: texte.slice(0, 640) }] },
    // Champs à plat, pour un mappage en champs personnalisés si on préfère un bloc ManyChat classique :
    message: texte.slice(0, 640),
    fiche_url: boutons[0].url,
    bien_ref: bien ? bien.ref || '' : '',
  };
}

// Le flux général de ManyChat arrive en parallèle du flux propre au logement.
// Il ne connaît ni le Reel ni le texte. Seul cet appel vide passe par le Smart Delay.
// Une seule ligne par contact haché. La décision et la réservation sont atomiques,
// même entre deux requêtes sans event_id distinctes sur des serveurs différents.
async function prioriteReel(base, contact, general) {
  const cle = await sha256(JSON.stringify(['commentaire_ig', contact]));
  await ecritureDm('initialisation_priorite', () => base.prepare(`CREATE TABLE IF NOT EXISTS dm_priorite_ig (
    cle TEXT PRIMARY KEY NOT NULL, voie TEXT NOT NULL, instant INTEGER NOT NULL)`).run());
  const maintenant = Date.now();
  if (!general) {
    // Réserver dès l'arrivée, avant la rédaction. Plusieurs biens différents restent possibles.
    // Si la clarification est déjà partie, ne pas ajouter un DM sur le même commentaire tardif.
    const r = await etatDm('priorite_reel', () => base.prepare(`INSERT INTO dm_priorite_ig VALUES (?1,'dedie',?2)
      ON CONFLICT(cle) DO UPDATE SET voie='dedie',instant=excluded.instant
      WHERE voie IN ('attente','dedie') OR instant < ?3 RETURNING voie`)
      .bind(cle, maintenant, maintenant - 60000).first());
    return r?.voie === 'dedie' ? 'dedie' : 'silence';
  }
  // Un seul appel programme le rappel. Un rejeu immédiat ne peut ni délivrer
  // la précision ni prolonger indéfiniment le délai. Un rappel tardif est borné.
  const r = await etatDm('priorite_reel', () => base.prepare(`INSERT INTO dm_priorite_ig VALUES (?1,'attente',?2)
    ON CONFLICT(cle) DO UPDATE SET voie=CASE WHEN voie='attente' THEN 'general' ELSE 'attente' END,
      instant=excluded.instant
    WHERE (voie='attente' AND instant <= ?3) OR (voie IN ('general','dedie') AND instant < ?4)
    RETURNING voie`).bind(cle, maintenant, maintenant - 45000, maintenant - 15 * 60000).first());
  return r?.voie || 'silence';
}

export async function onRequest({ request, env }) {
  // Message privé resté sans réponse (état du bien inconnu) : il est au moins gardé dans dm_fil, où les alertes le voient.
  let garderTrace = async () => {};
  try {
    if (!egal(request.headers.get('X-Boss-Token') || '', env.MANYCHAT_TOKEN || '')) return json(401, { error: 'acces' });

    let exclusionsIg, comptesTest;
    try {
      exclusionsIg = listePrivee(env, 'REGLE9_IG_BASE');
      comptesTest = listePrivee(env, 'DM_COMPTES_TEST');
    } catch {
      return sansMessage('configuration_exclusions', { a_reprendre: true });
    }


    let mediaNatif=null,attributionToken=null,reelEntree=null,testEntree=false;
    let prenom, commentaire, post, contact, compte, evenement, source = '', test = false, waContactExistant = false, intention = '';
    if (request.method === 'GET') {
      const u = new URL(request.url);
      if (u.searchParams.get('diag')) {
        // Diagnostic : un appel minimal à l'API, renvoie le statut et l'erreur éventuelle (jamais la clé)
        try {
          const pd = u.searchParams.get('post');
          const bd = pd ? await trouverBien(env, request, pd) : null;
          const { texte, usage, info } = await rediger(env, 'Test', u.searchParams.get('c') || 'Bonjour', bd);
          return json(200, { ok: true, modele: env.CLAUDE_MODELE_DM || MODELE, bien: bd ? bd.ref : null, info, usage,
            longueur: texte.length, lignes: texte.split('\n').length, controle: controle(texte, bd), texte });
        } catch (e) {
          return json(200, { ok: false, modele: env.CLAUDE_MODELE_DM || MODELE, info: e.info || null, usage: e.usage || null,
            erreur: String(e.message || '').replace(/sk-[\w-]+/g, '***').slice(0, 300) });
        }
      }
      if (!u.searchParams.get('test')) return json(200, { ready: !!env.ANTHROPIC_API_KEY, mode: env.DM_MODE === 'live' ? 'live' : 'test' });
      test = true; prenom = 'Test'; commentaire = u.searchParams.get('c') || 'Il est dans quel quartier ?';
      post = u.searchParams.get('post') || 'test-chevigny'; compte = comptesTest[0] || comptesTest[0]; contact = 'test'; evenement = `test-${Date.now()}`;
      intention = /^vend/i.test(u.searchParams.get('intention') || '') ? 'vendre' : '';
      if (intention) post = 'vendre';
    } else if (request.method === 'POST') {
      const c = await request.json().catch(() => ({}));
      if(c.action==='controle_attribution'){const id=mediaId(c.media_id);if(!id)return json(400,{error:'media_id_invalide'});const reel=await env.DB.prepare('SELECT id,url FROM reels_registre WHERE id=?').bind(id).first();return json(200,{media_id_recu:id,registre_confirme:!!reel,lien_reel:reel?.url||null,ecriture:false,message_envoye:false});}
      if (c.action === 'garde') {
        // Garde-fou sans appel à Claude, pour les flux ManyChat non personnalisés (réponses aux stories,
        // Conversation Starters, mentions en story) : règle 9, mode test, horaires de Paris, fenêtre Instagram de 24 h.
        const cpt = propre(c.ig_username || c.username, 60).toLowerCase().replace(/^@/, '');
        const source = propre(c.source, 40);
        if (jamais(exclusionsIg, env, cpt)) return sansMessage('regle9', { source });
        const ctc = propre(c.contact_id || c.user_id, 80);
        const mot = propre(c.comment || c.commentaire, 500);
        if (STOP.test(mot)) await memoriserStop(env, ctc, cpt, 'stop');
        if (STOP.test(mot) || await estStoppe(env, ctc, cpt)) {
          await garderApresArret(env, ctc, cpt, mot);
          return sansMessage('stop', { source, a_reprendre: true });
        }
        if (env.DM_MODE !== 'live' && !comptesTest.includes(cpt)) return sansMessage('mode_test', { compte: cpt, source });
        // Décision de Shawez du 24/10/2026 : quand c'est le client qui écrit en premier, on répond tout de suite,
        // y compris le soir et le dimanche (au-delà de 24 h, Meta n'autorise plus la réponse automatique).
        return json(200, { envoyer: 'oui', raison: 'ok', source });
      }
      source = propre(c.source, 40);
      if(c.action==='test_entree'){if(source!=='reel_identifie'||!/^codex-test-[\w-]{16,80}$/.test(c.contact_id||'')||c.ig_username!=='__test_attribution__')return json(400,{error:'test_invalide'});testEntree=true;}
      mediaNatif=mediaId(c.media_id);
      prenom = propre(c.first_name || c.prenom, 40);
      // « GRAVELIN » ou « gravelin » → « Gravelin »
      if (/[{}]/.test(prenom || '')) prenom = '';   // variable ManyChat non remplacée (« {{first_name}} »)
      if (prenom && (prenom === prenom.toUpperCase() || prenom === prenom.toLowerCase())) prenom = prenom.toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase());
      if (prenom && PAS_UN_PRENOM.test(prenom)) prenom = '';
      commentaire = propre(c.comment || c.commentaire, 500);
      intention = /^vend/i.test(propre(c.intention, 20)) ? 'vendre' : '';
      post = propre(c.post || c.post_id || c.reel || c.url, 300);
      if(source==='reel_identifie'){reelEntree=await etatDm('lecture_reel',()=>reelPublie(env.DB,mediaNatif));if(!reelEntree)return sansMessage('reel_non_identifie');if(!testEntree&&!await etatDm('lecture_reel',()=>entreeReelActive(env.DB,mediaNatif)))return sansMessage('reel_en_preparation');post=reelEntree.url;commentaire=STOP.test(commentaire)?commentaire:'';intention='';}
      // Vendeur : clé à part, pour qu'une réponse du matin à un autre commentaire ne bloque jamais un vendeur (une réponse vendeur par jour)
      if (intention) post = 'vendre';
      contact = propre(c.contact_id || c.user_id, 80);
      compte = propre(c.ig_username || c.username, 60).replace(/^@/, '').toLowerCase();
      evenement = propre(c.event_id || c.comment_id, 120);
      if (source === 'whatsapp') {
        // WhatsApp : l'identité est le numéro (9 derniers chiffres). Garde-fous AVANT tout : canal en service, numéro non bloqué.
        const tel = String(c.phone || c.telephone || '').replace(/\D/g, '').slice(-9);
        compte = tel ? `wa:${tel}` : '';
        post = 'wa';
        if (!WA_EN_SERVICE_DEPUIS) return sansMessage('wa_pas_en_service', { a_reprendre: true });
        const bloques = WA_BLOQUES_BASE.concat(String(env.WA_BLOQUES || '').split(/[,;\n]+/).map(x => x.replace(/\D/g, '').slice(-9)).filter(Boolean));
        if (!tel || bloques.includes(tel)) return sansMessage('regle9', { a_reprendre: true });
        // Contact qui existait avant la mise en service (proches, collègues, clients en cours) : Shawez garde la main,
        // sauf si la conversation a été ouverte par cette fonction (vérifié plus bas avec l'historique). Date inconnue = contact existant.
        const cree = Date.parse(c.contact_cree || c.subscribed_at || c.subscribed || '');
        waContactExistant = !(cree && cree >= Date.parse(WA_EN_SERVICE_DEPUIS));
      }
    } else return json(405, { error: 'methode' });

    // 1. Filtres : règle 9, mode test, doublons
    if (jamais(exclusionsIg, env, compte)) return sansMessage('regle9');
    // La personne demande d'arrêter : aucune réponse automatique, à traiter par Shawez (tag ManyChat « stop »).
    const demandeArret = STOP.test(commentaire || '');
    if (demandeArret && !test) await memoriserStop(env, contact, compte, 'stop');
    if (demandeArret || (!test && await estStoppe(env, contact, compte))) {
      const enPrive = source === 'dm' || source === 'whatsapp' || /^story/i.test(source || '') || /^(story|dm|wa)/i.test(post || '');
      if (!test) await garderApresArret(env, contact, compte, commentaire, !enPrive);
      return sansMessage('stop', { a_reprendre: true });
    }
    if (!testEntree && env.DM_MODE !== 'live' && !comptesTest.includes(compte)) return sansMessage('mode_test', { compte });
    // Décision de Shawez du 24/10/2026 : le client qui écrit en premier reçoit sa réponse tout de suite, à toute heure,
    // dimanche compris. Seuls les envois à l'initiative du réseau (relances, alertes) restent du lundi au samedi, 8 h-20 h.
    if(testEntree)evenement='test-reel-'+contact;
    if (!evenement) {
      // DM et stories sans identifiant d'événement : même texte du même contact à 2 minutes près = même événement (relance ManyChat),
      // au-delà c'est un nouveau message (plusieurs « oui » dans une conversation). Commentaires : un par jour et par Reel.
      const fenetre = (source === 'dm' || source === 'whatsapp' || /^(story|dm|wa)/i.test(post || '')) ? `m${Math.floor(Date.now() / 120000)}` : jourParis();
      const brut = new TextEncoder().encode(`${contact}|${mediaNatif||idReel(post)}|${commentaire}|${fenetre}`);
      evenement = [...new Uint8Array(await crypto.subtle.digest('SHA-256', brut))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    const base = await etatDm('initialisation', () => journal(env));
    if (!test && !base) throw new EtatDmIndisponible('base_absente');
    if (!test && !contact) throw new EtatDmIndisponible('identite_contact_absente');
    const reserverSortie = async () => {
      if (test || testEntree) return true;
      const cle = await sha256(JSON.stringify([contact, evenement]));
      // Une réponse HTTP perdue doit conserver la réservation : ManyChat a peut-être déjà reçu « oui ».
      return !!await etatDm('reservation_sortie', () => base.prepare('INSERT OR IGNORE INTO dm_sorties (cle) VALUES (?) RETURNING cle').bind(cle).first());
    };
    if(base&&!test&&source!=='whatsapp'&&mediaNatif)attributionToken=await etatDm('ecriture_attribution',()=>noterMedia(base,evenement,mediaNatif,post));
    const jour = jourParis();
    if(mediaNatif&&!test&&source!=='dm'&&source!=='whatsapp'&&!/^story/i.test(source||'')){if(!base)return sansMessage('antidoublon_indisponible');if(!await etatDm('reservation_reel',()=>reserverReponseReel(base,contact,mediaNatif,jour)))return sansMessage('doublon_reel');}
    // Image seule en message privé : repère court à la place du lien signé d'Instagram.
    // Pendant le défi pause, une image seule ou « je l'ai eu » en privé, c'est sans doute la capture promise par la vidéo.
    const prive = source === 'dm' || /^story/i.test(source || '') || /^(story|dm)/i.test(post || '');
    const imageSeule = IMAGE_SEULE.test(commentaire || '');
    if (imageSeule) commentaire = '[image envoyée sans texte]';
    const defi = prive && source !== 'whatsapp' && jour >= DEFI_PAUSE.depuis && jour <= DEFI_PAUSE.jusqu_au
      && (imageSeule || MOTS_DEFI.test(commentaire || ''));
    if (base && !test) {
      // Stories et DM directs : antidoublon par message seulement (décision de Shawez du 20/10 : plus de limite d'une réponse par jour)
      const story = /^(story|dm|wa)/i.test(post || '') || source === 'dm' || source === 'whatsapp';
      const deja = await etatDm('lecture_doublon', () => base.prepare(`SELECT 1 FROM dm_instagram WHERE (evenement = ?1 AND origine <> 'hors_creneau') OR (?5 = 0 AND contact = ?2 AND post = ?3 AND jour = ?4 AND ${ENVOYE}) LIMIT 1`)
        .bind(evenement, contact, mediaNatif||idReel(post), jour, story ? 1 : 0).first());
      if (deja) return sansMessage('doublon');
      // Le flux général ne doit pas doubler une réponse déjà remise par le flux du bien.
      // Si ce contact a déjà reçu une réponse à un COMMENTAIRE dans les 15 dernières minutes, c'est le même commentaire : on ne répond pas deux fois.
      // Un DM, une story ou un message resté sans réponse (hors sujet, refus) ne bloque jamais un commentaire (bug du 27/10 : « Je veux vendre ma maison » ignoré).
      if (source === 'reel_tous') {
        const recent = await etatDm('lecture_doublon', () => base.prepare(`SELECT 1 FROM dm_instagram WHERE contact = ?1 AND ${ENVOYE} AND post NOT IN ('dm','wa') AND post NOT LIKE 'story%' AND cree > ?2 LIMIT 1`)
          .bind(contact, new Date(Date.now() - 15 * 60000).toISOString()).first());
        if (recent) return sansMessage('doublon_reel_tous');
      }
      const generalVide = source === 'reel_tous' && !post && !commentaire && !intention && !mediaNatif;
      const dedie = !prive && !testEntree && !!post && !intention && (source === 'reel' || source === 'reel_identifie');
      if (generalVide || dedie) {
        const voie = await prioriteReel(base, contact, generalVide);
        if (voie === 'silence') return sansMessage('doublon_priorite_reel');
        if (voie === 'attente') return json(200, { envoyer: 'plus_tard', attendre_minutes: 1, raison: 'priorite_reel' });
        if (voie !== (generalVide ? 'general' : 'dedie')) throw new EtatDmIndisponible('priorite_reel');
      }
    }

    // 2. Bien + plafond du jour
    // Réponses aux stories : on ne sait pas quelle story a été vue. Le texte de la réponse décide :
    // mots du tabac / des chiffres → dossier tabac ; sinon aucun bien (réponse honnête : « dis-moi ce qui t'intéresse »).
    // Messages privés directs (post=dm) et réponses aux stories (post=story) : le texte décide du bien.
    // Historique récent du contact (30 jours, 8 derniers messages) : sert au contexte et à retrouver le bien déjà discuté
    let fil = [];
    if (base && !test && contact) {
      const depuis = new Date(Date.now() - 30 * 864e5).toISOString();
      const r = await etatDm('lecture_fil', () => base.prepare('SELECT sens, texte, cle, cree FROM dm_fil WHERE contact = ?1 AND cree > ?2 ORDER BY id DESC LIMIT 8').bind(contact, depuis).all());
      if (!r || !Array.isArray(r.results)) throw new EtatDmIndisponible('lecture_fil');
      fil = r.results.reverse();
    }
    const noter = async (sens, texte, cle) => {
      if (base && !test && contact && texte) await ecritureDm('ecriture_fil', () => base.prepare('INSERT INTO dm_fil (contact, sens, texte, cle, cree) VALUES (?1,?2,?3,?4,?5)')
        .bind(contact, sens, String(texte).slice(0, 1000), cle || '', new Date().toISOString()).run());
    };
    const dejaEcrit = fil.some(m => m.sens === 'out');
    // Message écrit par la personne : ce qu'elle dit décide du bien. Sous une vidéo, c'est la vidéo ou son mot-clé.
    const ecrit = prive || source === 'whatsapp';
    if (ecrit) garderTrace = () => noter('in', commentaire, '');
    // Shawez a écrit le premier : rien ne part à sa place. Le message reste dans le fil, où la veille le lit, et ManyChat étiquette « À reprendre ».
    if (base && !test && source === 'dm' && (!compte || (!dejaEcrit && estUneReponse(commentaire)) || await ouverteParShawez(base, contact))) {
      await noter('in', commentaire || '[message sans texte]', '');
      await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
        .bind(evenement, contact, compte, 'dm', '', jour, REPOND_A_SHAWEZ, 0, 0, 0, new Date().toISOString()).run());
      return sansMessage('shawez_a_ecrit', { a_reprendre: true });
    }
    // Décision de Shawez du 02/12/2026 : « maximum 2 messages au début, et après il faut dire que Shawez va recontacter.
    // Une fois que j'ai écrit, plus jamais de message automatique. » Après 2 réponses automatiques en 30 jours, la 3e est un
    // relais court (une seule fois), puis le contact passe en « stop » : plus rien ne part automatiquement, Shawez garde la main.
    // Une conversation qui a déjà dépassé 2 réponses (Shawez y discute peut-être déjà) passe en stop sans aucun message.
    if (!test && base && contact) {
      const r = await etatDm('lecture_compteur', () => base.prepare("SELECT COUNT(*) AS n FROM dm_fil WHERE contact = ?1 AND sens = 'out' AND cree > ?2")
        .bind(contact, new Date(Date.now() - 30 * 864e5).toISOString()).first());
      if (!r || !Number.isSafeInteger(r.n) || r.n < 0) throw new EtatDmIndisponible('lecture_compteur');
      const n = r.n;
      if (n >= MAX_AUTO) {
        if (n === MAX_AUTO && !await reserverSortie()) return sansMessage('doublon');
        await noter('in', commentaire, '');
        await memoriserStop(env, contact, compte, 'relais_shawez');
        if (n > MAX_AUTO) return sansMessage('relais_shawez', { a_reprendre: true });
        const wa = source === 'whatsapp';
        const t = wa ? RELAIS_WA : RELAIS_IG;
        await noter('out', t, 'relais_shawez');
        return json(200, { ...blocManyChat(t, null, false, wa), envoyer: 'oui', origine: 'relais_shawez', a_reprendre: true, cout: 0 });
      }
    }
    // WhatsApp : un contact d'avant la mise en service n'est servi que si cette fonction lui a déjà écrit
    if (source === 'whatsapp' && waContactExistant && !dejaEcrit) { await noter('in', commentaire, ''); return sansMessage('wa_contact_existant', { a_reprendre: true }); }
    if (dejaEcrit && estCloture(commentaire)) {
      // Fin de conversation : une seule phrase de politesse, sans question ni boutons ; si on a déjà clos, plus rien
      const avant = [...fil].reverse();
      const iOut = avant.findIndex(m => m.sens === 'out');
      const inAvant = avant.slice(iOut + 1).find(m => m.sens === 'in');
      const dejaClos = iOut >= 0 && CLOTURES.includes(avant[iOut].texte) || (inAvant && estCloture(inAvant.texte) && avant[iOut].texte.length < 80);
      if (!dejaClos && !await reserverSortie()) return sansMessage('doublon');
      await noter('in', commentaire, '');
      if (dejaClos) return sansMessage('cloture');
      const t = CLOTURES[(fil.length + (commentaire || '').length) % CLOTURES.length];
      await noter('out', t, '');
      return json(200, { ...blocManyChat(t, null, false), envoyer: 'oui', origine: 'cloture', cout: 0 });
    }
    // « RÉSERVER », « c'est combien la nuit ? », « la maison en Corse » : celles-là se louent avec un partenaire, les autres sont à vendre.
    const cleEnvoyee = fil.findLast(m => m.sens === 'out')?.cle || '';
    const sejour = prive && !intention ? await lireSejour(env, request, commentaire, /^sejour/.test(cleEnvoyee) ? cleEnvoyee : '') : null;
    if (sejour) {
      const cle = cleSejour(sejour);
      const dejaDit = fil.some(m => m.sens === 'out' && m.cle === cle);
      if (!dejaDit && !await reserverSortie()) return sansMessage('doublon');
      await noter('in', commentaire, cle);
      if (dejaDit) return sansMessage('sejour_deja_dit', { a_reprendre: true });
      const t = dejaEcrit ? sansSalut(messageSejour(prenom, sejour)) : messageSejour(prenom, sejour);
      if (base && !test) {
        await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
          .bind(evenement, contact, compte, source === 'dm' ? 'dm' : idReel(post), '', jour, 'sejour', 0, 0, 0, new Date().toISOString()).run());
      }
      await noter('out', t, cle);
      return json(200, { ...blocManyChat(t, { lien: sejour.lien }, true, false, sejour.langue === 'en'), envoyer: 'oui', origine: 'sejour', cout: 0 });
    }
    // « RÉSERVER » sous la vidéo d'une maison à louer : mêmes garde-fous, puis le lien de réservation. Une fois par mois et par personne,
    // qu'elle commente la vidéo ou ses essais.
    const louee = !prive && source !== 'whatsapp' && intention !== 'vendre' ? await lireSejourVideo(env, request, post) : null;
    if (louee) {
      const cle = cleSejour(louee);
      if (fil.some(m => m.sens === 'out' && m.cle === cle)) return sansMessage('sejour_deja_dit');
      const texte = dejaEcrit ? sansSalut(messageSejour(prenom, louee)) : messageSejour(prenom, louee);
      if (!await reserverSortie()) return sansMessage('doublon');
      if (base && !test) {
        const unique = await sha256(JSON.stringify([cle, contact, jour.slice(0, 7)]));
        const pris = await etatDm('reservation_sejour', () => base.prepare('INSERT OR IGNORE INTO dm_sorties (cle) VALUES (?) RETURNING cle').bind(unique).first());
        if (!pris) return sansMessage('sejour_deja_dit');
        await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
          .bind(evenement, contact, compte, idReel(post), '', jour, 'sejour', 0, 0, 0, new Date().toISOString()).run());
        await noter('out', texte, cle);
      }
      return json(200, { version: 'v2', content: { type: 'instagram', messages: [{ type: 'text', text: texte, buttons: [
        { type: 'url', caption: louee.langue === 'en' ? 'Pick my dates' : 'Choisir mes dates', url: louee.lien },
        { type: 'url', caption: louee.langue === 'en' ? 'See the house' : 'Voir la maison', url: louee.page }] }] },
        message: texte, fiche_url: louee.lien, bien_ref: '', envoyer: 'oui', origine: 'sejour', cout: 0 });
    }
    // PODCAST : mêmes garde-fous que VISITE (exclusions, STOP, limite de messages, contrôles D1), puis le lien des épisodes.
    // Une seule fois par personne : le lien est le même sous toutes les vidéos du podcast.
    if (/^mot:podcast$/i.test(post || '') && !prive && source !== 'whatsapp' && intention !== 'vendre') {
      if (base && !test) {
        const deja = await etatDm('lecture_doublon', () => base.prepare(`SELECT 1 FROM dm_instagram WHERE contact=?1 AND origine='podcast' LIMIT 1`).bind(contact).first());
        if (deja) return sansMessage('doublon_podcast');
      }
      const nom = /^[\p{L}][\p{L}'’ -]{0,25}$/u.test(prenom || '') ? ' ' + prenom : '';
      const texte = (dejaEcrit ? '' : `Salut${nom} !\n`) + TEXTE_PODCAST;
      if (!await reserverSortie()) return sansMessage('doublon');
      if (base && !test) {
        // Deux commentaires rapprochés sous deux vidéos : un seul message, même s'ils arrivent en même temps.
        const cle = await sha256(JSON.stringify(['podcast', contact]));
        const pris = await etatDm('reservation_podcast', () => base.prepare('INSERT OR IGNORE INTO dm_sorties (cle) VALUES (?) RETURNING cle').bind(cle).first());
        if (!pris) return sansMessage('doublon_podcast');
        await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
          .bind(evenement, contact, compte, idReel(post), '', jour, 'podcast', 0, 0, 0, new Date().toISOString()).run());
        await noter('out', texte, '');
      }
      return json(200, { version: 'v2', content: { type: 'instagram', messages: [{ type: 'text', text: texte,
        buttons: [{ type: 'url', caption: '🎙️ Voir les épisodes', url: PODCAST }] }] },
        message: texte, fiche_url: PODCAST, bien_ref: '', envoyer: 'oui', origine: 'podcast', cout: 0 });
    }
    // VISITE avant le raccourci par media_id, la mémoire du fil et tout appel au modèle.
    // Les exclusions, le STOP, la limite de messages et les contrôles D1 précèdent ce point.
    const aveugle = !prive && source !== 'whatsapp' && intention !== 'vendre' && (!commentaire || COMMENTAIRE_INCONNU.test(commentaire));
    const dernierEnvoi = fil.findLast(m => m.sens === 'out');
    const precisionDemandee = prive && [PRECISION_VISITE, PRECISION_AVANT_2112].some(p => dernierEnvoi?.texte?.includes(p)) &&
      Date.parse(dernierEnvoi.cree) >= Date.now() - 864e5;
    // Bien parti ou réservé : à qui a écrit, ou commenté le mot-clé du bien, on le dit au lieu de se taire.
    // Un commentaire sur un Reel, sans mot-clé transmis, garde le silence (décision du 29/10/2026).
    const direFranchement = ecrit || (/^mot:/.test(post || '') && !reelEntree);
    let visite = null;
    if (source !== 'whatsapp' && intention !== 'vendre') {
      try { visite = await dossierVisite(env, request, { jour, post, commentaire, aveugle, reelEntree, precisionDemandee, prive }); }
      catch (e) { if (!(e instanceof BienIndisponible) || !e.bien || !direFranchement) throw e; }
    }
    if (visite) {
      const ref = visite.bien?.ref || '';
      const origine = visite.preciser ? 'preciser' : 'dossier_visite';
      if (base && !test && !testEntree) {
        const deja = await etatDm('lecture_doublon', () => base.prepare(ref
          ? `SELECT 1 FROM dm_instagram WHERE contact=?1 AND jour=?2 AND ref=?3 AND ${ENVOYE} LIMIT 1`
          : `SELECT 1 FROM dm_instagram WHERE contact=?1 AND jour=?2 AND origine=?3 LIMIT 1`)
          .bind(contact, jour, ref || origine).first());
        if (deja) return sansMessage(ref ? 'doublon_bien' : 'commentaire_inconnu_deja_demande');
      }
      const bloc = reponseVisite(visite, prenom, dejaEcrit, fil, !prive && !testEntree);
      if (!await reserverSortie()) return sansMessage('doublon');
      if (base && !test && !testEntree) {
        // Deux événements ManyChat distincts peuvent arriver en même temps pour le même Reel.
        const cle = await sha256(JSON.stringify(['visite', contact, jour, ref || origine]));
        const pris = await etatDm('reservation_visite', () => base.prepare('INSERT OR IGNORE INTO dm_sorties (cle) VALUES (?) RETURNING cle').bind(cle).first());
        if (!pris) return sansMessage('doublon_bien');
        await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
          .bind(evenement, contact, compte, source === 'dm' ? 'dm' : mediaNatif || idReel(post), ref, jour, origine, 0, 0, 0, new Date().toISOString()).run());
        if (!aveugle) await noter('in', commentaire.split('?igsh=')[0], visite.cle);
        await noter('out', bloc.message, visite.cle);
      }
      return json(200, { ...attacherMedia(bloc, attributionToken), envoyer: testEntree ? 'non' : 'oui', origine, cout: 0,
        ...(reelEntree ? {test_reponse: testEntree, message_envoye: false, media_id_recu: mediaNatif, attribution: 'media_id_verifie'} : {}) });
    }
    if(reelEntree){
      let bien=await trouverBien(env,request,reelEntree.url);
      if(!bien&&reelEntree.mot_cle)bien=await trouverBien(env,request,'mot:'+sansAccents(reelEntree.mot_cle));
      const texte=avecRappelAbo(messageEntreeReel(prenom,{bien:!!bien,estimation:/^estimation$/i.test(reelEntree.mot_cle||'')}),fil,{commentairePublic:!testEntree});
      if (!await reserverSortie()) return sansMessage('doublon');
      if(!testEntree)await ecritureDm('ecriture_journal',()=>base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)').bind(evenement,contact,compte,mediaNatif,bien?.ref||'',jour,'reel_identifie',0,0,0,new Date().toISOString()).run());
      if(!testEntree)await noter('out',texte,bien?reelEntree.url:'');
      return json(200,{...attacherMedia(blocManyChat(texte,bien,true),attributionToken),envoyer:testEntree?'non':'oui',test_reponse:testEntree,message_envoye:false,origine:testEntree?'reel_identifie_test':'reel_identifie',media_id_recu:mediaNatif,attribution:'media_id_verifie',cout:0});
    }

    // « Je vends ma maison » : aucun bien à lui présenter, sauf si la personne cite un bien précis pour l'acheter.
    // « Je cherche en location » : pareil, tant qu'elle ne parle pas d'un bien précis.
    const cite = intention === 'vendre' ? null : await lireBienCite(env, request, commentaire);
    if (ecrit && !intention) {
      if (veutVendre(commentaire) && !(cite?.precis && veutAcheter(commentaire))) intention = 'vendeur';
      else if (!cite?.precis && chercheLocation(commentaire)) intention = 'location';
    }
    // Le bien, par ordre de confiance : celui que la personne nomme, celui de la vidéo ou de la story, celui dont on
    // parlait il y a moins de 24 h, puis un mot courant (« le restaurant »), à confirmer. Le contexte s'efface quand elle
    // écrit un autre type de bien : « et le restaurant ? » après une conversation sur une maison. Au-delà de 24 h la conversation
    // est repartie de zéro : mieux vaut ne citer aucun bien que le mauvais (cas réel du 01/11/2026, commentaire sous
    // l'immeuble de Beaune, réponse sur le T4 des Bourroches).
    const general = /^(story|dm|wa)?$/i.test(post || '');
    const recent = general && [...fil].reverse().find(m => m.cle && Date.parse(m.cree || '') >= Date.now() - 864e5);
    const pistes = intention ? [] : [
      ecrit && cite?.precis && cite,
      !general && { cle: post, precis: true, contexte: ecrit },
      recent && { cle: recent.cle, precis: true, contexte: true },
      cite && !(ecrit && cite.precis) && cite,
    ].filter(Boolean);
    let bien = null, cleBien = '';
    for (const piste of pistes) {
      let indispo = piste.indisponible;
      if (piste.choix) bien = { choix: piste.choix, lien: piste.lien || (piste.lot && (await trouverBien(env, request, piste.lot))?.lien) || '' };
      else if (!indispo) {
        try { bien = await trouverBien(env, request, piste.cle); }
        catch (e) { if (!(e instanceof BienIndisponible) || !e.bien || !direFranchement) throw e; indispo = e.bien; }
        if (bien && piste.contexte && cite && !memeGenre(commentaire, bien.type)) { bien = null; continue; }
        if (bien) {
          cleBien = piste.cle;
          if (piste.autre) bien.autre_bien_sous_ce_budget = piste.autre;
          if (!piste.precis && estEnRecherche(commentaire)) bien.proposition = 'la personne décrit ce qu’elle cherche, ce bien peut lui correspondre';
          else if (!piste.precis) bien.a_confirmer = 'la personne n’a pas dit exactement de quel bien elle parle';
        }
      }
      if (indispo && !direFranchement) throw new BienIndisponible(indispo);
      if (indispo) bien = { indispo, indisponible: plusDisponible(indispo) };
      if (bien) break;
    }
    // La personne a annoncé un budget : on lui propose ce qui correspond au lieu de lui demander ce
    // qu'elle cherche. Vaut aussi quand un bien est déjà identifié mais qu'il dépasse son budget :
    // cas réel du 31/10 à 10 h 15, « vous avez la même chose à moins de 600 000 € ? » sous le château
    // à 1 600 000 €. Le prix du château était seul autorisé, Claude a cité autre chose et controle()
    // a refusé le message (refus_montant) : la personne n'a RIEN reçu. Demande de Shawez du 31/10/2026.
    if (!intention) {
      const budget = budgetDuTexte(commentaire);
      if (budget && (!bien || (bien.ref && prixEnNombre(bien.prix) > budget))) {
        const mieux = await biensPourBudget(env, request, commentaire);
        if (mieux) { bien = mieux; cleBien = ''; }
      }
    }
    if (base && !test && bien && bien.ref && !prive && source !== 'whatsapp') {
      // Même bien déjà envoyé aujourd'hui à ce contact (un même commentaire peut passer par le déclencheur de la vidéo
      // et par celui du mot-clé) : jamais un second message sur le même bien
      const memeBien = await etatDm('lecture_doublon', () => base.prepare(`SELECT 1 FROM dm_instagram WHERE contact = ?1 AND ref = ?2 AND jour = ?3 AND ${ENVOYE} AND post NOT IN ('dm','wa') AND post NOT LIKE 'story%' LIMIT 1`)
        .bind(contact, String(bien.ref), jour).first());
      if (memeBien) return sansMessage('doublon_bien');
    }
    let depense = 0;
    if (base) {
      const r = await etatDm('lecture_budget', () => base.prepare('SELECT COALESCE(SUM(cout), 0) AS c FROM dm_instagram WHERE jour = ?1').bind(jour).first());
      if (!r || !Number.isFinite(r.c) || r.c < 0) throw new EtatDmIndisponible('lecture_budget');
      depense = r.c;
    }

    // 3. Rédaction par Claude, contrôlée ; sinon secours
    let texte, usage = null, origine = 'claude', refus = null;
    // Un vendeur parle de son propre loft ou T3 : le citer n'est pas décrire un bien inconnu. Les montants restent interdits.
    const connu = bien || (intention === 'vendeur' ? {} : null);
    if (depense >= PLAFOND_JOUR_USD) { texte = secours(prenom, bien, source === 'whatsapp', intention); origine = 'plafond'; }
    // Mot-clé d'un bien parti, sans texte de la personne : la phrase est toujours la même, inutile d'appeler Claude
    else if (bien?.indispo && !ecrit) { texte = secours(prenom, bien, false); origine = 'plus_disponible'; }
    else {
      try {
        ({ texte, usage } = await rediger(env, prenom, commentaire, bien, source || (/^dm$/i.test(post || '') ? 'dm' : ''), fil, intention, '', defi,
          source === 'whatsapp' || /^wa:/.test(compte || '') ? '' : compte));
        if (/^\W*HORS_SUJET\W*$/i.test(texte)) {
          // Pas une demande immobilière (conversation perso, partenariat…) : aucun message, Shawez reprend à la main
          const coutHs = usage ? (usage.input_tokens || 0) * PRIX_ENTREE + (usage.output_tokens || 0) * PRIX_SORTIE : 0;
          if (base) await base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
            .bind(evenement, contact, compte, source === 'dm' ? 'dm' : mediaNatif||idReel(post), '', jour, 'hors_sujet',
              usage ? usage.input_tokens || 0 : 0, usage ? usage.output_tokens || 0 : 0, coutHs, new Date().toISOString()).run().catch(() => {});
          await noter('in', commentaire, '');
          return sansMessage('hors_sujet', { a_reprendre: true });
        }
        // Une parenthèse devient une simple virgule, comme on l'écrirait sur un téléphone
        texte = normaliser(texte.replace(/\s*\(([^()\n]{1,120})\)/g, ', $1,').replace(/,\s*([.!?,])/g, '$1').replace(/,\s*$/gm, ''));
        if (dejaEcrit) texte = sansSalut(texte);
        refus = controle(texte, connu, fil.length > 0 && (source === 'dm' || source === 'whatsapp' || /^story/i.test(source || '')), fil.filter(m => m.sens === 'in').map(m => m.texte).concat(commentaire || '').join('\n'));
        if (refus && refus !== 'metadiscours' && RAISONS[refus]) {
          // Une seconde chance avant tout silence : on dit à Claude ce qui n'allait pas et il réécrit.
          // Avant le 31/10/2026, un refus en pleine conversation ne renvoyait AUCUN message : c'est ce qui
          // a laissé @bauerbriand sans réponse à 10 h 15 après sa question sur son budget.
          console.log('manychat-dm refus, seconde tentative', refus, texte);
          try {
            const r2 = await rediger(env, prenom, commentaire, bien, source || (/^dm$/i.test(post || '') ? 'dm' : ''), fil, intention, '', defi,
              source === 'whatsapp' || /^wa:/.test(compte || '') ? '' : compte, RAISONS[refus]);
            let t2 = normaliser(String(r2.texte || '').replace(/\s*\(([^()\n]{1,120})\)/g, ', $1,').replace(/,\s*([.!?,])/g, '$1').replace(/,\s*$/gm, ''));
            if (dejaEcrit) t2 = sansSalut(t2);
            if (t2 && !/^\W*HORS_SUJET\W*$/i.test(t2)) {
              const refus2 = controle(t2, connu, fil.length > 0 && (source === 'dm' || source === 'whatsapp' || /^story/i.test(source || '')), fil.filter(m => m.sens === 'in').map(m => m.texte).concat(commentaire || '').join('\n'));
              if (r2.usage && usage) { usage.input_tokens = (usage.input_tokens || 0) + (r2.usage.input_tokens || 0); usage.output_tokens = (usage.output_tokens || 0) + (r2.usage.output_tokens || 0); }
              if (!refus2) { texte = t2; refus = null; origine = 'claude_2e'; }
              else console.log('manychat-dm seconde tentative refusée aussi', refus2);
            }
          } catch (e) { console.log('manychat-dm seconde tentative', e.message); }
        }
        if (refus) {
          console.log('manychat-dm refus', refus, texte);
          if (refus === 'metadiscours' || (fil.length && (source === 'dm' || source === 'whatsapp' || /^story/i.test(source || '')))) {
            // Pas de message de secours au milieu d'une conversation : Shawez reprend à la main
            const coutR = usage ? (usage.input_tokens || 0) * PRIX_ENTREE + (usage.output_tokens || 0) * PRIX_SORTIE : 0;
            if (base) await base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
              .bind(evenement, contact, compte, source === 'dm' ? 'dm' : mediaNatif||idReel(post), bien ? bien.ref || '' : '', jour, `refus_${refus}`,
                usage ? usage.input_tokens || 0 : 0, usage ? usage.output_tokens || 0 : 0, coutR, new Date().toISOString()).run().catch(() => {});
            await noter('in', commentaire, cleBien);
            return sansMessage(`refus_${refus}`, { a_reprendre: true });
          }
          texte = secours(prenom, bien, source === 'whatsapp', intention); origine = `secours_${refus}`;
        }
      } catch (e) {
        if (e instanceof EtatDmIndisponible) throw e;
        console.log('manychat-dm claude', e.message);
        if (e.usage) usage = e.usage;
        texte = secours(prenom, bien, source === 'whatsapp', intention);
        // Raison courte (statut + type d'erreur Anthropic), jamais la clé : visible dans dm_instagram.origine
        origine = ('secours_api:' + String(e.message || '').replace(/sk-[\w-]+/g, '***').replace(/\s+/g, ' ')).slice(0, 160);
      }
    }
    const cout = usage ? (usage.input_tokens || 0) * PRIX_ENTREE + (usage.output_tokens || 0) * PRIX_SORTIE : 0;
    // Règlement européen sur l'IA, article 50 (en vigueur depuis le 2 août 2026) : la personne est informée qu'un assistant IA
    // lui répond. Une seule fois par contact, sur le premier message rédigé par l'IA ; la mention est enregistrée avec le message.
    const anglais = source !== 'whatsapp' && enAnglais(texte);
    if (origine === 'claude' && !fil.some(m => m.sens === 'out' && (String(m.texte || '').includes(MENTION_IA) || String(m.texte || '').includes(MENTION_IA_EN))))
      texte = `${texte}\n${anglais ? MENTION_IA_EN : MENTION_IA}`;
    texte = avecRappelAbo(texte, fil, { commentairePublic: !ecrit, en: anglais });

    if (!await reserverSortie()) return sansMessage('doublon');
    if (base) {
      await ecritureDm('ecriture_journal', () => base.prepare('INSERT OR IGNORE INTO dm_instagram VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)')
        .bind(evenement, contact, compte, source === 'dm' ? 'dm' : mediaNatif||idReel(post), bien ? bien.ref || '' : '', jour, origine,
          usage ? usage.input_tokens || 0 : 0, usage ? usage.output_tokens || 0 : 0, cout, new Date().toISOString())
        .run());
    }
    await noter('in', commentaire, cleBien);
    await noter('out', texte, cleBien);
    console.log('manychat-dm', JSON.stringify({ post: idReel(post), ref: bien && bien.ref, compte, origine, cout }));
    // Boutons seulement au premier message (ou quand un bien est en jeu) : pas à chaque réponse d'une conversation
    const bloc = blocManyChat(texte, bien, !dejaEcrit || !!bien, source === 'whatsapp', anglais);
    if (intention === 'vendre' || intention === 'vendeur') bloc.fiche_url = ESTIMER;
    // Un vendeur qui écrit, ou un acheteur dont le bien est parti : Shawez reprend derrière la première réponse
    const reprendre = ecrit && (intention === 'vendeur' || bien?.indispo) ? { a_reprendre: true } : {};
    return json(200, { ...attacherMedia(bloc,attributionToken), media_id_recu:mediaNatif, attribution:mediaNatif?'media_id_declare':'media_id_absent', envoyer: 'oui', origine, ...reprendre, cout: Math.round(cout * 1e5) / 1e5, depense_jour: Math.round((depense + cout) * 1e4) / 1e4 });
  } catch (e) {
    if (e instanceof BienIndisponible) {
      try { await garderTrace(); } catch (x) { console.log('manychat-dm trace', x.message); }
      return sansMessage('bien_indisponible', { a_reprendre: true });
    }
    if (e instanceof EtatDmIndisponible) {
      console.log('manychat-dm attente_d1', e.etape);
      return sansMessage('attente_d1', { origine: 'attente_d1', a_reprendre: true, etape: e.etape });
    }
    console.log('manychat-dm', e && e.stack);
    return json(500, { error: 'serveur' });
  }
}
