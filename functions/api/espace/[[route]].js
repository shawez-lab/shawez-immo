import { originePublique } from '../../_lib/origine-publique.js';
import { rattacherDemande } from '../../_lib/attribution-reels.js';
/* API de l'espace estimation — /api/espace/*  (Cloudflare Pages Functions + D1, liaison DB)

   Le même code sert les deux sites (shawez-immo.com et le site de l'agence) : même base, « site » noté sur chaque demande.

   Public
     GET  /api/espace/sante                 état : base, données DVF, e-mail
     POST /api/espace/estimation            parcours /estimer/ : enregistre la demande, crée le compte (sans mot de passe),
                                            renvoie la fourchette tout de suite
     POST /api/espace/estimation/suite      { cle, reference } → l'estimation complète de cette demande : la page la lance dès
                                            que le résultat s'affiche. Le PDF est fabriqué et rangé, l'e-mail part au client
                                            (PDF joint, ou lien), puis le PDF à l'agence. Rend le lien du PDF et l'état de
                                            l'e-mail. L'alerte à l'agence, elle, est partie avec POST /estimation
     GET  /api/espace/estimation/pdf?cle=…&reference=…   le PDF, pour celui qui vient de faire l'estimation
     GET  /api/espace/estimation/visite?cle=…&reference=…   page /visite/ (lien « Choisir un créneau » du PDF) : prénom,
                                            créneaux libres et visite déjà demandée ou fixée, sans connexion
     POST /api/espace/estimation/visite     { cle, reference, creneau } → demande de visite sur ce créneau, pour ce dossier
     POST /api/espace/acces                 { email } → 1re étape de la connexion : « mot_de_passe » si l'espace en a un,
                                            sinon lien de connexion envoyé (même réponse pour une adresse inconnue)
     POST /api/espace/lien                  { email, vers? } → lien de connexion par e-mail (30 min, usage unique) ;
                                            vers: 'admin' (adresse de l'agence seulement) : le lien ouvre /admin/
     POST /api/espace/lien/ouvrir           { jeton } → ouvre la session
     POST /api/espace/connexion             { email, mot_de_passe } (pour ceux qui ont choisi un mot de passe)
     POST /api/espace/deconnexion           { partout?: true } : cet appareil, ou tous les appareils du compte
     POST /api/espace/inscription          compte sans estimation (ex. accès admin)
     POST /api/espace/mot-de-passe/oubli    { email } → lien par e-mail (si l'envoi est possible)
     POST /api/espace/mot-de-passe/reinit   { jeton, mot_de_passe }
     GET  /api/espace/verifier?jeton=…      anciens liens de confirmation : renvoi vers /mon-espace/?lien=…
     GET  /api/espace/flux/site.csv?cle=…   demandes pour le Google Sheet (IMPORTDATA), protégé par une clé
     GET  /api/espace/flux/promesses.csv?cle=…   les 7 promesses en chiffres (7 et 30 jours), sans aucun nom : pour un onglet
                                            du Google Sheet et pour le contrôle du soir ; même clé
     GET  /api/espace/creneaux              créneaux de visite d'estimation proposables (lundi-vendredi, 9 h-19 h, 45 min),
                                            sans les moments déjà pris (visites fixées, agenda Google si relié : _lib/agenda.js)
     POST /api/espace/rdv                   rendez-vous en 2 clics sans estimation (accueil, contact, /merci/) :
                                            { creneau, prenom, telephone, adresse, email?, consentement: true } → demande
                                            « Nouvelle » + visite demandée sur ce créneau + alerte à l'agence
     GET  /api/espace/taches                tâches à heure fixe (rappel de visite la veille à 18 h, e-mails gardés la nuit
                                            et envoyés à 8 h) ; sans effet si rien n'est dû
   Client connecté
     GET  /api/espace/moi                   compte + ses demandes (frise, prochaine étape, visite) + ses fichiers
     GET  /api/espace/moi/export            RGPD : toutes ses données dans un fichier JSON (téléchargement)
     POST /api/espace/visite                { demande, creneaux: [1 à 3 débuts], message?, deplacer? } : demande de visite
     POST /api/espace/verification          renvoie le lien de vérification
     POST /api/espace/mot-de-passe/definir  { mot_de_passe, actuel? } : choisir ou changer son mot de passe
     POST /api/espace/compte/supprimer      { mot_de_passe } ou { confirmation: 'SUPPRIMER' }
     POST /api/espace/fichier?demande=…     dépôt d'une photo ou d'un document (corps = le fichier, 10 Mo max)
     GET  /api/espace/fichier?id=…          téléchargement (le client pour ses demandes, l'agence pour toutes)
     POST /api/espace/fichier/supprimer     { id }
   Admin (e-mail dans ADMIN_EMAILS et vérifié)
     GET  /api/espace/admin/demandes
     GET  /api/espace/admin/comptes
     POST /api/espace/admin/demande         { id, statut?, notes?, rappel_le?, raison?, prevenir? } ; un changement de statut
                                            est noté au journal et annoncé au vendeur par e-mail (sauf prevenir: false)
     POST /api/espace/admin/visite          { demande, debut | debut_local, prevenir? } fixe la visite ; { demande, annuler: true }
     GET  /api/espace/admin/avis?demande=…  avis de valeur : brouillon, ventes comparables réelles (DVF), valeurs proposées
     POST /api/espace/admin/avis            { demande, contenu } enregistre le brouillon (notes, atouts, vigilance, fourchette, stratégie)
     POST /api/espace/admin/avis/pdf        { demande } fabrique le PDF du brouillon avec le gabarit unique (invisible pour le vendeur)
     POST /api/espace/admin/avis/brouillon?demande=…   dépôt d'un PDF fait ailleurs comme brouillon (corps = le PDF)
     POST /api/espace/admin/avis/valider    { demande, prevenir? } : le brouillon devient l'avis de valeur du vendeur
     GET  /api/espace/admin/journal?demande=…   tout ce qui s'est passé sur un dossier
     POST /api/espace/admin/reglages        { rdv_url } : page de réservation Google Agenda (facultatif) ;
                                            { agenda_ics } : adresse secrète iCal de l'agenda Google (lecture des moments pris)
     GET  /api/espace/admin/suite?demande=… après le mandat : comptes rendus de visite, offres, notaire d'un dossier
     POST /api/espace/admin/compte-rendu    { demande, id?, visite_le, texte, publie, prevenir? } ; { id, supprimer: true }
     POST /api/espace/admin/offre           { demande, id?, montant, recue_le, conditions, statut, prevenir? } ; { id, supprimer: true }
     POST /api/espace/admin/notaire         { demande, nom, coordonnees, etapes: { cle: { fait, le } }, prevenir? }
     POST /api/espace/admin/dossier         { contact: { civilite?, prenom, nom, telephone, email? }, bien: { type, adresse, … },
                                            statut?, notes?, prevenir?, cle? } : l'agence ouvre un dossier à la main (vendeur
                                            venu par téléphone, recommandation, mandat déjà signé) ; avec un e-mail, le vendeur
                                            a son espace tout de suite
     POST /api/espace/admin/dossier/espace  { demande, email?, prevenir? } : ouvre l'espace d'un vendeur dont le dossier n'en a pas
     POST /api/espace/admin/demande/supprimer { id }
     POST /api/espace/admin/fichier?demande=…&role=avis|document   dépôt de l'avis de valeur (PDF) ou d'un document
     POST /api/espace/admin/compte/supprimer { id }
     POST /api/espace/admin/compte/lien     { id, type: 'acces' | 'reinit', jours?: 7 } : lien (24 h, ou 7 jours) à transmettre au client
     POST /api/espace/admin/flux            nouvelle clé pour le Google Sheet (affichée une seule fois)
     GET  /api/espace/admin/export.csv?quoi=demandes|comptes&site=…&statut=…
     GET  /api/espace/admin/promesses       les 7 promesses faites au vendeur, sur 7 et 30 jours : tenue / ratée, délai médian
     GET  /api/espace/admin/promesses.csv?jours=7|30   les mêmes mesures, une ligne par mesure
     GET  /api/espace/admin/ombre?jours=7   B03 d'AIMMO : décisions du site et du socle AIMMO côte à côte, écarts par règle,
                                            sans donnée personnelle ({ actif: false } tant que le socle n'est pas relié)
     GET  /api/espace/admin/journal-agence  qui a exporté, supprimé, fabriqué un lien, changé un réglage (200 dernières lignes ;
                                            { actif: false } tant que la migration 2026-10-18-admin.sql n'est pas appliquée)

   Sessions : glissantes (30 jours sans visite pour un vendeur, 7 jours pour l'agence), cookie HttpOnly + Secure + SameSite=Lax,
   prolongées au plus une fois par jour. Toute requête qui modifie doit venir du site lui-même (en-tête Origin).
*/
import {
  SQL_COURRIERS_DUS, SQL_COURRIERS_NETTOYAGE, db, json, Erreur, corps, texte, entier, choix, email as lireEmail, telephone, motDePasse, verifierOrigine,
  ip, limiter, hacher, verifierMdp, jeton, sha256, ouvrirSession, cookieEfface, temoinPresent, compteSession, fermerSession,
  estAdmin, admins, comptepublic, maintenant, STATUTS, STATUTS_CLIENT, PARCOURS, SORTIES, reglerHachage,
  fermerSessions, renouvellement, verifierLeurre,
} from '../../_lib/base.js';
import { chargerIndex, estimer, ventesComparables } from '../../_lib/estimation.js';
import {
  paris, deParis, quandFr, quandCourt, creneauValide, prochaineAction, lireCreneaux, frise, suiteVendeur,
  mailStatut, mailVisite, mailOuverture, lienAgenda, heureFr, AGENCE, DUREE_VISITE,
  OFFRES, ETAPES_NOTAIRE, DOCUMENTS, mailCompteRendu, mailOffre, mailNotaire, heuresCalmes, eurosFr,
} from '../../_lib/suivi.js';
import { envoyer, mailPossible, mailClients, peutEcrire, peutJoindre, origineImages, destinatairesAlerte, adresseDeTest, gabarit, paragraphe, bouton, esc, pieces as piecesJointes } from '../../_lib/mail.js';
import { deposer, ranger, octetsDe, lire as lireFichier, supprimerFichier, fichiersDe, supprimerFichiersDe, TAILLE_MAX } from '../../_lib/fichiers.js';
import { ouvrirGabarit, ecrirePdf, REPERE_VUE } from '../../_lib/pdf-estimation.js';
import { vueDuCiel } from '../../_lib/vue-du-ciel.js';
import { CONTENU_PDF, acheteursPour } from '../../_lib/pdf-contenu.js';
import { creneauRappel, texteRappel, invitation } from '../../_lib/rappel-agenda.js';
import { campagneDe, lireQualif, qualifie, texteQualif } from '../../_lib/campagnes.js';
import { mesurer, tableau, delaiFr, PROMESSES, PERIODES } from '../../_lib/promesses.js';
import { creneauxLibres, reglage, adresseIcsValide } from '../../_lib/agenda.js';
import { ombre, rapportOmbre, socleConfigure } from '../../_lib/socle.js';
import { panneDeBase, plafondSecours, LIGNE_SECOURS } from '../../_lib/secours.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const chemin = '/' + [].concat(params.route || []).join('/');
  try {
    reglerHachage(env);
    origineImages(request.url);
    verifierOrigine(request);
    const r = ROUTES[`${request.method} ${chemin}`];
    if (!r) return json(404, { error: 'introuvable' });
    const reponse = await r(context);
    // Le réveil dédié ne doit jamais exécuter les courriers du matin ni les suites d’estimation.
    if (r !== rappelsVisite) tachesAuPassage(context);
    // session prolongée pendant cette requête : le cookie prolongé repart avec la réponse (sauf si elle pose déjà le sien)
    const prolongee = renouvellement(request);
    if (prolongee && !reponse.headers.has('Set-Cookie')) {
      try { prolongee.forEach((c) => reponse.headers.append('Set-Cookie', c)); } catch (e) { /* réponse figée : la session reste valable */ }
    }
    return reponse;
  } catch (e) {
    // session expirée : le témoin « connecté » est retiré en même temps (le pictogramme ne ment plus)
    if (e instanceof Erreur) return json(e.status, { error: e.code, ...(e.extra || {}) }, e.code === 'connexion' && temoinPresent(request) ? { 'Set-Cookie': cookieEfface } : {});
    console.log('erreur', e && e.stack);
    return json(500, { error: 'serveur' });
  }
}

const ROUTES = {
  'GET /sante': sante,
  'POST /estimation': estimation,
  'POST /estimation/fourchette': estimationFourchette,
  'POST /estimation/suite': estimationSuite,
  'GET /estimation/pdf': estimationPdf,
  'GET /estimation/visite': estimationVisiteLire,
  'POST /estimation/visite': estimationVisiteDemander,
  'POST /acces': acces,
  'POST /lien': lienDemander,
  'POST /lien/ouvrir': lienOuvrir,
  'POST /connexion': connexion,
  'POST /deconnexion': deconnexion,
  'POST /inscription': inscription,
  'POST /mot-de-passe/oubli': oubli,
  'POST /mot-de-passe/reinit': reinit,
  'POST /mot-de-passe/definir': definirMdp,
  'GET /verifier': verifier,
  'GET /flux/site.csv': flux,
  'GET /flux/promesses.csv': fluxPromesses,
  'GET /moi': moi,
  'GET /moi/export': exporterMesDonnees,
  'POST /verification': renvoyerVerification,
  'POST /compte/supprimer': supprimerCompte,
  'POST /fichier': fichierDeposer,
  'GET /fichier': fichierLire,
  'POST /fichier/supprimer': fichierSupprimer,
  'GET /admin/demandes': adminDemandes,
  'GET /admin/comptes': adminComptes,
  'POST /admin/demande': adminDemande,
  'POST /admin/demande/supprimer': adminSupprimerDemande,
  'POST /admin/dossier': adminDossier,
  'POST /admin/dossier/espace': adminDossierEspace,
  'POST /admin/fichier': adminFichier,
  'POST /admin/compte/supprimer': adminSupprimerCompte,
  'POST /admin/compte/lien': adminLien,
  'POST /admin/flux': adminFlux,
  'GET /admin/export.csv': adminExport,
  'GET /creneaux': creneauxDispo,
  'POST /rdv': rdvExpress,
  'POST /mesure': mesureBien,
  'GET /admin/mesures-biens': adminMesuresBiens,
  'GET /taches': taches,
  'POST /rappels-visite': rappelsVisite,
  'POST /visite': visiteDemander,
  'POST /admin/visite': adminVisite,
  'GET /admin/avis': adminAvisLire,
  'POST /admin/avis': adminAvisEnregistrer,
  'POST /admin/avis/pdf': adminAvisPdf,
  'POST /admin/avis/brouillon': adminAvisBrouillon,
  'POST /admin/avis/valider': adminAvisValider,
  'GET /admin/journal': adminJournal,
  'GET /admin/ombre': adminOmbre,
  'POST /admin/reglages': adminReglages,
  'GET /admin/suite': adminSuite,
  'POST /admin/compte-rendu': adminCompteRendu,
  'POST /admin/offre': adminOffre,
  'POST /admin/notaire': adminNotaire,
  'GET /admin/promesses': adminPromesses,
  'GET /admin/promesses.csv': adminPromessesCsv,
  'GET /admin/journal-agence': adminJournalAgence,
};

/* ------------------------------------------------------------------ */

/* Version de l'API : les tests sur l'aperçu attendent de la voir avant de commencer (le site met une à deux minutes
   à se mettre à jour après une poussée). À changer à chaque évolution de l'API. */
const VERSION = '2026-12-06.1';

/* Clé du flux Google Sheet : on ne garde que son empreinte. Celle-ci est la clé de mise en service ; dès qu'un admin
   en génère une nouvelle (/admin/ → « Google Sheet »), c'est l'empreinte en base qui fait foi. */
const FLUX_EMPREINTE = '110715548f718204106d44b452f1921511623524842c05e24cbf6926a6ac4472';

async function cleValide(env, cle) {
  if (typeof cle !== 'string' || cle.length < 30 || cle.length > 100) return false;
  let attendu = String(env.FLUX_CLE_SHA256 || FLUX_EMPREINTE);
  try {
    const r = await (await db(env)).prepare("SELECT valeur FROM reglages WHERE cle = 'flux'").first();
    if (r && r.valeur) attendu = r.valeur;
  } catch (e) { /* base absente : clé de mise en service */ }
  const h = await sha256(cle);
  let diff = h.length ^ attendu.length;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ attendu.charCodeAt(i % attendu.length);
  return diff === 0;
}

async function sante({ env, request }) {
  const url = new URL(request.url);
  let base = false, dvf = null;
  try { await (await db(env)).prepare('SELECT 1').first(); base = true; } catch (e) { /* base absente */ }
  try {
    const i = await chargerIndex(env, url.origin);
    if (i) dvf = { ventes: i.ventes, derniere_vente: i.derniere_vente, annees: i.annees };
  } catch (e) { /* pas de données */ }
  const rep = { version: VERSION, base, dvf, email: mailPossible(env), email_clients: mailClients(env) };
  // dernier envoi d'alerte à l'agence : parti ou non, et pourquoi (aucune adresse, aucune donnée de client)
  if (base) {
    try { const a = await (await db(env)).prepare("SELECT valeur FROM reglages WHERE cle = 'alerte'").first(); if (a) rep.derniere_alerte = JSON.parse(a.valeur); } catch (e) { /* rien */ }
  }
  // Détail réservé au porteur de la clé (aucune donnée personnelle de client) : contrôle de mise en service.
  const cle = url.searchParams.get('cle');
  if (cle && base && (await cleValide(env, cle))) {
    const b = await db(env);
    const un = async (sql, ...a) => (await b.prepare(sql).bind(...a).first()) || {};
    rep.detail = {
      site: site(request, env),
      comptes: (await un('SELECT COUNT(*) AS n FROM comptes')).n,
      demandes: (await un('SELECT COUNT(*) AS n FROM demandes')).n,
      demandes_suspectes: (await un('SELECT COUNT(*) AS n FROM demandes WHERE suspect = 1')).n,
      derniere_demande: (await un('SELECT MAX(cree_le) AS d FROM demandes')).d || null,
      fichiers: (await un('SELECT COUNT(*) AS n, COALESCE(SUM(taille),0) AS o FROM fichiers')),
      admins: await Promise.all(admins(env).map(async (a) => {
        const c = await un('SELECT verifie, mdp, cree_le, derniere_connexion FROM comptes WHERE email = ?1', a);
        return { email: a, compte: c.cree_le ? { cree_le: c.cree_le, verifie: !!c.verifie, mot_de_passe: !!c.mdp, derniere_connexion: c.derniere_connexion || null } : null };
      })),
      alertes_vers: destinatairesAlerte(env),
      voies: { resend: !!env.RESEND_API_KEY, email: !!env.EMAIL, mailer: !!env.MAILER, client_mail: String(env.CLIENT_MAIL || '') === '1' },
    };
    if (url.searchParams.get('email') === '1') {
      // e-mail d'essai, uniquement vers les adresses d'alerte de l'agence
      await limiter(env, 'essai-mail', 4, 3600);
      rep.essai = [];
      for (const to of destinatairesAlerte(env)) {
        const detail = {};
        const ok = await envoyer(env, {
          to, subject: 'Essai : les alertes du site arrivent bien',
          text: `Bonjour,\n\nCeci est un essai d'envoi depuis l'espace estimation (${url.hostname}), le ${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}.\nSi vous lisez ce message, les alertes « nouvelle estimation » arrivent bien dans cette boîte.\n\nRien à faire.`,
          html: gabarit('Les alertes arrivent bien', paragraphe(`Ceci est un essai d'envoi depuis l'espace estimation (${esc(url.hostname)}).<br>Si vous lisez ce message, les alertes « nouvelle estimation » arrivent bien dans cette boîte. Rien à faire.`), site(request, env)),
        }, detail);
        rep.essai.push({ to, envoye: ok, ...detail });
      }
    }
  }
  return json(200, rep);
}

/* Robot probable : champ leurre rempli, ou parcours bouclé en moins de 4 secondes.
   La demande n'est jamais jetée (un remplissage automatique peut remplir le leurre) : elle est gardée et signalée. */
function antiRobot(d) {
  if (d.website || d.ee_hp) return true;
  const ms = Number(d.duree);
  return !Number.isFinite(ms) || ms < 4000;
}

const BOOL = (v) => v === true;

const enFrance = (la, lo) => (la > 41 && la < 52 && lo > -6 && lo < 10)   // métropole et Corse
  || (la > 14 && la < 18.3 && lo > -63.3 && lo < -60.6)                     // Guadeloupe, Martinique, Saint-Martin, Saint-Barthélemy
  || (la > 1.5 && la < 6.1 && lo > -55 && lo < -51)                          // Guyane
  || (la > -21.5 && la < -20.8 && lo > 55.1 && lo < 56)                      // La Réunion
  || (la > -13.1 && la < -12.5 && lo > 44.9 && lo < 45.4);                   // Mayotte

function lireReponses(d) {
  const type = choix(d.type, ['appartement', 'maison', 'autre'], { requis: true, nom: 'type' });
  const r = {
    type,
    adresse: texte(d.adresse, 200, { requis: true, nom: 'adresse' }),
    code_postal: texte(d.code_postal, 5, { nom: 'code_postal' }),
    commune: texte(d.commune, 100, { nom: 'commune' }),
    citycode: texte(d.citycode, 5, { nom: 'citycode' }),
    lat: d.lat == null || d.lat === '' ? null : Number(d.lat),
    lon: d.lon == null || d.lon === '' ? null : Number(d.lon),
    prix_ideal: entier(d.prix_ideal, 0, 100000000, { nom: 'prix_ideal' }),
    delai: choix(d.delai, ['asap', '6mois', 'plus6mois', 'nsp', 'aucun'], { requis: true, nom: 'delai' }),
    message: texte(d.message, 1500, { nom: 'message' }),
  };
  if (r.code_postal && !/^\d{5}$/.test(r.code_postal)) throw new Erreur(400, 'champs', { champ: 'code_postal' });
  // Toute la France : métropole et Corse, Antilles, Guyane, La Réunion, Mayotte (estimation partout en France, 27/10/2026)
  if (r.lat != null && !Number.isFinite(r.lat)) throw new Erreur(400, 'champs', { champ: 'lat' });
  if (r.lon != null && !Number.isFinite(r.lon)) throw new Erreur(400, 'champs', { champ: 'lon' });
  if (r.lat != null && r.lon != null && !enFrance(r.lat, r.lon)) throw new Erreur(400, 'champs', { champ: 'lat' });
  if (type === 'autre') {
    r.autre_type = choix(d.autre_type, ['commerce', 'murs', 'immeuble', 'terrain', 'autre'], { requis: true, nom: 'autre_type' });
    r.surface = entier(d.surface, 1, 100000, { nom: 'surface' });
    return r;
  }
  Object.assign(r, {
    surface: entier(d.surface, 5, 2000, { requis: true, nom: 'surface' }),
    pieces: entier(d.pieces, 1, 30, { requis: true, nom: 'pieces' }),
    chambres: entier(d.chambres, 0, 20, { requis: true, nom: 'chambres' }),
    epoque: choix(d.epoque, ['avant1948', '1948-1974', '1975-2000', '2001-2012', 'apres2012', 'nsp'], { requis: true, nom: 'epoque' }),
    etat: choix(d.etat, ['travaux', 'rafraichir', 'bon', 'neuf'], { requis: true, nom: 'etat' }),
    terrasse: BOOL(d.terrasse),
  });
  if (type === 'appartement') {
    Object.assign(r, {
      etage: entier(d.etage, 0, 60, { requis: true, nom: 'etage' }),
      etages_immeuble: entier(d.etages_immeuble, 0, 60, { requis: true, nom: 'etages_immeuble' }),
      ascenseur: BOOL(d.ascenseur), balcon: BOOL(d.balcon), cave: BOOL(d.cave), gardien: BOOL(d.gardien),
      parking: BOOL(d.parking), parking_box: BOOL(d.parking_box),
    });
  } else {
    Object.assign(r, {
      terrain: entier(d.terrain, 0, 1000000, { requis: true, nom: 'terrain' }),
      niveaux: entier(d.niveaux, 1, 6, { requis: true, nom: 'niveaux' }),
      plain_pied: BOOL(d.plain_pied), piscine: BOOL(d.piscine), garage: BOOL(d.garage),
    });
  }
  return r;
}

function lireContact(c) {
  if (!c || typeof c !== 'object') throw new Erreur(400, 'champs', { champ: 'contact' });
  return {
    civilite: choix(c.civilite, ['M.', 'Mme'], { nom: 'civilite' }),
    prenom: texte(c.prenom, 80, { requis: true, nom: 'prenom' }),
    nom: texte(c.nom, 80, { requis: true, nom: 'nom' }),
    email: lireEmail(c.email),
    telephone: telephone(c.telephone),
  };
}

function reference() {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `E-${d}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/* Site d'où vient la demande : « shawez » ou « gravelin ». Variable SOURCE du projet, sinon indication de la page,
   sinon nom de domaine. */
const siteDe = (s) => (/gravelin/i.test(String(s || '')) ? 'gravelin' : 'shawez');
function site(request, env, d) {
  if (env.SOURCE) return siteDe(env.SOURCE);
  if (d && (d.site === 'gravelin' || d.site === 'shawez')) return d.site;
  return siteDe(new URL(request.url).hostname);
}

const enAttenteDe = async (base, compteId) => (await base.prepare('SELECT COUNT(*) AS n FROM demandes WHERE compte_id = ?1 AND en_attente = 1').bind(compteId).first()).n;

async function estimation(ctx) {
  const d = await corps(ctx.request);
  try { return await estimationEnregistree(ctx, d); }
  catch (e) {
    if (!panneDeBase(e)) throw e;
    const secours = await estimationSansBase(ctx, d, e);
    if (secours) return secours;
    throw e;
  }
}

/* La base refuse (quota du jour atteint, panne) : la fourchette se calcule quand même, elle ne lit que des fichiers du
   site, et la demande part par e-mail à l'agence. Pas d'espace ni de PDF. Rend null si la demande n'a pas pu partir :
   la page dit alors que l'envoi a échoué, comme avant. */
async function estimationSansBase(ctx, d, panne) {
  const { request, env } = ctx;
  console.log('estimation secours', panne && panne.message);
  let rep, contact;
  try {
    rep = lireReponses(d.reponses || {});
    if (d.consentement !== true) return null;
    contact = lireContact(d.contact);          // une personne déjà connectée n'envoie que son téléphone : on ne sait pas qui c'est
  } catch (e) { return null; }
  if (adresseDeTest(contact.email)) return null;
  if (!plafondSecours(request)) throw new Erreur(429, 'trop_de_demandes');
  const suspect = antiRobot(d);
  const originePage = await originePublique(env, d.attribution?.origine);
  if (originePage) rep.attribution = { origine: originePage };
  if (campagneDe(originePage)) { const q = lireQualif(d.qualif); if (q) rep.qualif = q; }
  const lieu = site(request, env, d);
  const res = await estimer(env, request.url, rep, { distant: false }).catch(() => ({ fourchette: false, raison: 'donnees_indisponibles' }));
  const ref = reference();
  const partis = await notifier(env, request, ref, rep, contact, res, lieu, suspect, { agenda: lieu === 'shawez' && !suspect, creeLe: maintenant(), secours: true })
    .catch((e) => { console.log('notification secours', e && e.message); return 0; });
  if (!partis) return null;
  return json(201, {
    reference: ref, resultat: res, demande_id: null, compte: null,
    espace: { connecte: false, nouveau: false, existant: false, en_attente: false, lien: 'indisponible', mot_de_passe: false },
  });
}

async function estimationEnregistree(ctx, d) {
  const { request, env } = ctx;
  const suspect = antiRobot(d);
  // par adresse IP : 30 par heure et 80 par jour (une box ou un opérateur mobile partage la sienne entre plusieurs personnes)
  await limiter(env, 'est:' + ip(request), 30, 3600);
  await limiter(env, 'estj:' + ip(request), 80, 86400);

  const rep = lireReponses(d.reponses || {});
  const originePage = await originePublique(env, d.attribution?.origine);
  if (originePage) rep.attribution = { origine: originePage };
  if (campagneDe(originePage)) { const q = lireQualif(d.qualif); if (q) rep.qualif = q; }
  if (d.consentement !== true) throw new Erreur(400, 'champs', { champ: 'consentement' });
  const base = await db(env);
  const lieu = site(request, env, d);
  const cle = typeof d.cle === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d.cle) ? d.cle : null;
  const session = await compteSession(request, env);

  // Double envoi (double clic, réseau lent, nouvel essai) : même clé → même demande, pas de doublon.
  const rejouer = async () => {
    const deja = cle && (await base.prepare('SELECT * FROM demandes WHERE cle = ?1').bind(cle).first());
    if (!deja) return null;
    const c = deja.compte_id ? await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(deja.compte_id).first() : null;
    let cookie = null;
    let connecte = !!(session && c && session.id === c.id);
    // la première réponse (avec le cookie) s'est perdue en route : on rouvre la session du compte tout juste créé
    if (!connecte && c && !deja.en_attente && !c.verifie && !c.mdp && c.cree_le === deja.cree_le && Date.now() - Date.parse(deja.cree_le) < 600000) {
      cookie = await ouvrirSession(env, c.id);
      connecte = true;
    }
    // l'e-mail de la première réponse est peut-être parti, mais rien ne le garantit : on ne l'annonce pas
    let res = null;
    try { res = JSON.parse(deja.resultat || 'null'); } catch (e) { /* ancien format */ }
    return json(200, {
      reference: deja.reference, resultat: res || { fourchette: false, raison: 'rappel' }, rejoue: true,
      demande_id: connecte && !deja.en_attente ? deja.id : null,
      compte: connecte ? comptepublic(c, env) : null,
      espace: { connecte, nouveau: connecte && !c.verifie && !c.mdp, existant: !connecte && !!c, en_attente: !!deja.en_attente, lien: 'indisponible', mot_de_passe: !!(c && c.mdp) },
    }, cookie ? { 'Set-Cookie': cookie } : {});
  };
  const rejoue = await rejouer();
  if (rejoue) return rejoue;

  const t = maintenant();
  let compte = session;
  let cookie = null;
  let contact;
  let nouveau = false;
  let enAttente = 0;

  if (compte) {
    contact = { civilite: compte.civilite, prenom: compte.prenom, nom: compte.nom, email: compte.email, telephone: compte.telephone };
    if (d.contact && d.contact.telephone) contact.telephone = telephone(d.contact.telephone);
  } else {
    contact = lireContact(d.contact);
    let existant = await base.prepare('SELECT * FROM comptes WHERE email = ?1').bind(contact.email).first();
    if (!existant) {
      // Compte créé avec l'e-mail, sans mot de passe : rien ne retarde l'affichage du résultat.
      try {
        compte = await base.prepare(
          `INSERT INTO comptes (email, mdp, civilite, prenom, nom, telephone, source, consentement_le, cree_le)
           VALUES (?1, '', ?2, ?3, ?4, ?5, ?6, ?7, ?7) RETURNING *`
        ).bind(contact.email, contact.civilite, contact.prenom, contact.nom, contact.telephone, lieu, t).first();
        nouveau = true;
      } catch (e) {
        existant = await base.prepare('SELECT * FROM comptes WHERE email = ?1').bind(contact.email).first();
        if (!existant) throw e;
      }
    }
    if (existant) {
      // Un espace existe déjà avec cet e-mail : la demande y est rattachée, mais on n'ouvre pas la session à sa place.
      // Si l'adresse n'a jamais été prouvée, la demande n'apparaît dans l'espace qu'après une connexion par lien.
      compte = existant;
      enAttente = existant.verifie ? 0 : 1;
    }
  }

  // Hors Côte-d'Or, la fourchette se calcule dans un second appel (POST /estimation/fourchette) : la demande est
  // toujours enregistrée et l'agence prévenue d'abord, même si la lecture des ventes de la commune échoue ensuite.
  const res = await estimer(env, request.url, rep, { distant: false });
  // Estimation complète (PDF, e-mails, rappel d'agenda) : sur shawez-immo.com, pour toute demande qui n'a pas l'air d'un robot.
  const complete = lieu === 'shawez' && !suspect;
  const ref = reference();
  let demandeId = null;
  try {
    demandeId = (await base.prepare(
      `INSERT INTO demandes (reference, compte_id, source, type, adresse, code_postal, commune, lat, lon, reponses, contact,
         prix_bas, prix_haut, prix_m2, comparables, rayon, donnees_du, cree_le, en_attente, cle, suspect, resultat, suite)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23) RETURNING id`
    ).bind(ref, compte.id, lieu, rep.type, rep.adresse, rep.code_postal, rep.commune, rep.lat, rep.lon,
      JSON.stringify(rep), JSON.stringify(contact),
      res.fourchette ? res.bas : null, res.fourchette ? res.haut : null, res.fourchette ? res.prix_m2 : null,
      res.comparables ?? null, res.rayon ?? null, res.donnees_du || null, t, enAttente, cle, suspect ? 1 : 0, JSON.stringify(res), complete ? 'a_faire' : null).first()).id;
  } catch (e) {
    // deux envois arrivés en même temps avec la même clé : le second rend la demande du premier
    const r = await rejouer();
    if (r) return r;
    throw e;
  }
  if(!suspect&&d.reel_source)await rattacherDemande(base,demandeId,d.reel_source).catch(()=>{});
  // promesse n° 1 (la fourchette en 2 minutes) : la durée du parcours, telle que le navigateur l'a comptée, notée au
  // journal avec la demande (une demande d'essai supprimée dans la seconde ne laisse ainsi rien derrière elle)
  if (!suspect) await journal(base, demandeId, 'estimation', 'client', { duree: Math.round(Math.min(Number(d.duree) || 0, 2 * 3600000)), fourchette: !!res.fourchette }).catch((e) => console.log('journal estimation', e && e.message));
  if (nouveau) cookie = await ouvrirSession(env, compte.id);

  // L'alerte à l'agence part tout de suite, comme toujours : elle n'attend ni le PDF ni l'e-mail au client. Pour une
  // estimation complète, elle porte l'invitation d'agenda « Rappeler … ».
  if (!adresseDeTest(contact.email)) ctx.waitUntil(notifier(env, request, ref, rep, contact, res, lieu, suspect, { agenda: complete, creeLe: t }).catch((e) => console.log('notification', e && e.message)));

  // Estimation complète (PDF, e-mail au client avec le PDF, PDF à l'agence) : c'est une seconde requête, que la page
  // lance dès que le résultat s'affiche (POST /estimation/suite). Chaque requête garde ainsi un temps de calcul court,
  // et le résultat ne dépend jamais du PDF. Si la page ne la lance pas, la reprise s'en charge (voir suitesDues).
  // Sans estimation complète (site de l'agence) : l'e-mail au client part d'ici, attendu 8 s au plus, pour que la page
  // ne dise « un e-mail vient de partir » que s'il est vraiment parti. Fourchette encore en calcul : il part au second appel.
  let mailParti = false;
  if (!complete && !suspect && res.raison !== 'calcul' && peutEcrire(env, contact.email)) {
    const envoi = mailResultat(env, request, compte, ref, rep, contact, res, lieu).catch((e) => { console.log('mail client', e && e.message); return false; });
    ctx.waitUntil(envoi);
    mailParti = await Promise.race([envoi, new Promise((r) => setTimeout(() => r(false), 8000))]);
  }

  const connecte = !!session || nouveau;
  return json(201, {
    reference: ref, resultat: res,
    demande_id: connecte && !enAttente ? demandeId : null,
    compte: connecte ? comptepublic(compte, env) : null,
    espace: { connecte, nouveau, existant: !connecte, en_attente: !!enAttente, lien: mailParti === true ? 'envoye' : 'indisponible', mot_de_passe: !!compte.mdp },
  }, cookie ? { 'Set-Cookie': cookie } : {});
}

/* ---------------------- Connexion ---------------------- */

/* Second temps de l'estimation hors Côte-d'Or (partout en France) : les ventes DVF de la commune et de ses voisines sont
   lues à la demande (functions/_lib/dvf-france.js), la demande est complétée, puis l'e-mail au client part avec la
   fourchette. Appelé par la page juste après POST /estimation, avec la clé et la référence de la demande. */
async function estimationFourchette(ctx) {
  const { request, env } = ctx;
  const d = await corps(request);
  await limiter(env, 'four:' + ip(request), 30, 3600);
  const cle = typeof d.cle === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d.cle) ? d.cle : null;
  const ref = typeof d.reference === 'string' ? d.reference.slice(0, 40) : '';
  if (!cle || !ref) throw new Erreur(400, 'champs', { champ: 'cle' });
  const base = await db(env);
  const dem = await base.prepare('SELECT * FROM demandes WHERE cle = ?1 AND reference = ?2').bind(cle, ref).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  let avant = null;
  try { avant = JSON.parse(dem.resultat || 'null'); } catch (e) { /* ancien format */ }
  if (!avant || avant.raison !== 'calcul') return json(200, { resultat: avant || { fourchette: false, raison: 'rappel' }, lien: 'indisponible' });
  let rep = {};
  try { rep = JSON.parse(dem.reponses || '{}'); } catch (e) { /* réponses illisibles : pas de calcul */ }
  let res;
  try { res = await estimer(env, request.url, rep); } catch (e) {
    console.log('fourchette', e && e.message);
    res = { fourchette: false, raison: 'donnees_indisponibles', donnees_du: avant.donnees_du || null, annees: avant.annees, source: avant.source };
  }
  await base.prepare(
    'UPDATE demandes SET prix_bas = ?1, prix_haut = ?2, prix_m2 = ?3, comparables = ?4, rayon = ?5, donnees_du = ?6, resultat = ?7 WHERE id = ?8'
  ).bind(res.fourchette ? res.bas : null, res.fourchette ? res.haut : null, res.fourchette ? res.prix_m2 : null,
    res.comparables ?? null, res.rayon ?? null, res.donnees_du || null, JSON.stringify(res), dem.id).run();
  let lien = 'indisponible';
  let contact = {};
  try { contact = JSON.parse(dem.contact || '{}'); } catch (e) { /* contact illisible */ }
  // estimation complète : le PDF et l'e-mail au client partent avec la requête suivante de la page (POST /estimation/suite)
  if (dem.suite) return json(200, { resultat: res, lien });
  const compte = dem.compte_id ? await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(dem.compte_id).first() : null;
  if (compte && !dem.suspect && contact.email && !adresseDeTest(contact.email) && peutEcrire(env, contact.email)) {
    const envoi = mailResultat(env, request, compte, dem.reference, rep, contact, res, dem.source).catch((e) => { console.log('mail client', e && e.message); return false; });
    ctx.waitUntil(envoi);
    if ((await Promise.race([envoi, new Promise((r) => setTimeout(() => r(false), 8000))])) === true) lien = 'envoye';
  }
  return json(200, { resultat: res, lien });
}

/* =====================================================================================================
   ESTIMATION COMPLÈTE : le PDF, l'e-mail au client, le PDF à l'agence
   =====================================================================================================
   À l'enregistrement d'une estimation sur shawez-immo.com (POST /estimation), l'alerte part tout de suite à l'agence,
   avec une invitation d'agenda « Rappeler … » qui dit tout du dossier : elle n'attend rien.
   L'estimation complète est une seconde requête, lancée par la page dès que le résultat s'affiche
   (POST /estimation/suite). Dans l'ordre :
     1. l'estimation complète en PDF (gabarit unique, functions/_lib/pdf-estimation.js), rangée dans le dossier ;
     2. l'e-mail au client, PDF joint (si le site peut lui écrire) ;
     3. le PDF à l'agence, dans le fil de l'alerte (même sujet) ;
     4. le journal du dossier.
   Deux requêtes plutôt qu'une : chacune garde un temps de calcul court, et ni le résultat ni l'alerte ne dépendent du PDF.
   Un seul traitement par demande : « suite » passe de a_faire à en_cours (prise en charge) puis faite. Si la page ne lance
   pas la seconde requête, ou si le traitement s'interrompt, la reprise (visiteurs suivants, puis /api/espace/taches
   chaque heure) le refait. Jamais deux fois. */

const SUITE_PERIMEE = 4 * 60000;      // une prise en charge sans fin au bout de 4 minutes : on la considère perdue
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

let GABARIT_PDF = null;
let AVIS_GOOGLE;
async function gabaritPdf(env, request) {
  if (!GABARIT_PDF) {
    const r = await env.ASSETS.fetch(new URL('/assets/pdf/gabarit.bin', request.url));
    if (!r.ok) throw new Error('gabarit du PDF absent (' + r.status + ')');
    GABARIT_PDF = ouvrirGabarit(new Uint8Array(await r.arrayBuffer()));
  }
  return GABARIT_PDF;
}
/* Note et nombre d'avis de la fiche Google de Shawez, tels que le site les affiche (avis.json, tenu par outils/avis.py). */
async function avisGoogle(env, request) {
  if (AVIS_GOOGLE === undefined) {
    try {
      const r = await env.ASSETS.fetch(new URL('/avis.json', request.url));
      const j = r.ok ? await r.json() : null;
      AVIS_GOOGLE = j && j.fiche && j.fiche.note && j.fiche.nombre ? { note: j.fiche.note, nombre: j.fiche.nombre, releve: j.fiche.releve_le || '', lien: /^https:\/\//.test(j.fiche.lien_avis || '') ? j.fiche.lien_avis : '' } : null;
    } catch (e) { AVIS_GOOGLE = null; }
  }
  return AVIS_GOOGLE;
}

/* La vue du ciel de l'adresse, pour la couverture du PDF : photo aérienne de l'IGN et parcelle du cadastre, lues au moment
   de fabriquer le PDF (functions/_lib/vue-du-ciel.js). Sans coordonnées ou sans réponse à temps, la couverture reste celle
   de toujours. VUE_DU_CIEL=0 la coupe ; une adresse http y met un service de remplacement (tests). */
async function vueAdresse(env, rep) {
  if (env.VUE_DU_CIEL === '0') return null;
  const lat = +rep.lat, lon = +rep.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon)) return null;
  return vueDuCiel(lat, lon, { type: rep.type, terrain: rep.terrain }, { ax: REPERE_VUE[0], ay: REPERE_VUE[1], base: /^https?:\/\//.test(env.VUE_DU_CIEL || '') ? env.VUE_DU_CIEL : undefined })
    .catch((e) => { console.log('vue du ciel', e && e.message); return null; });
}

/* Trois créneaux de visite libres, à des moments différents de la journée quand c'est possible (matin, après-midi, fin de
   journée), sur trois jours : ceux que le PDF propose d'un toucher. */
async function creneauxPdf(env) {
  try {
    const { jours, agenda } = await creneauxLibres(await db(env), new Date());
    const heure = (h) => paris(new Date(h.debut)).h, voulu = [(h) => heure(h) <= 11, (h) => heure(h) >= 14 && heure(h) <= 16, (h) => heure(h) >= 17];
    const liste = [];
    for (const j of jours) {
      if (liste.length >= 3 || !j.heures || !j.heures.length) continue;
      const h = j.heures.find(voulu[liste.length]) || j.heures[Math.min(j.heures.length - 1, liste.length * 2)];
      liste.push({ debut: h.debut, jour: j.libelle, heure: h.h });
    }
    return { liste, agenda };
  } catch (e) { console.log('créneaux du pdf', e && e.message); return { liste: [], agenda: 'non' }; }
}
const lienVisite = (request, dem) => new URL(dem.cle ? `/visite/?c=${encodeURIComponent(dem.cle)}&r=${encodeURIComponent(dem.reference)}` : '/visite/', request.url).toString();

/* Les données du PDF d'une demande : ce que le vendeur a décrit, la fourchette calculée, les ventes comparables réelles,
   et ce qui donne envie d'appeler (vue du ciel de l'adresse, créneaux libres, contenu propre à l'agent). */
async function donneesPdf(env, request, dem, rep, c, res) {
  let comp = { ventes: [], marche: {}, assez: false };
  const [ventes, vue, cre] = await Promise.all([
    rep.type !== 'autre' ? ventesComparables(env, request.url, rep, { n: 12 }).catch((e) => { console.log('ventes du pdf', e && e.message); return comp; }) : comp,
    vueAdresse(env, rep),
    creneauxPdf(env),
  ]);
  comp = ventes;
  const jour = paris(new Date(dem.cree_le)).date;
  return {
    vue, creneaux: cre.liste, agenda: cre.agenda, liens: { rdv: lienVisite(request, dem) },
    contenu: { ...CONTENU_PDF, acheteurs: res && res.fourchette ? acheteursPour(CONTENU_PDF, { type: rep.type, commune: dem.commune, surface: rep.surface, chambres: rep.chambres, lat: rep.lat, lon: rep.lon }, res.bas, res.haut, jour) : null },
    genre: 'estimation', reference: dem.reference, date: paris(new Date(dem.cree_le)).date, fabrique_le: maintenant(),
    client: { civilite: c.civilite || '', prenom: c.prenom || '', nom: c.nom || '' },
    bien: {
      type: rep.type === 'autre' ? 'autre' : rep.type, autre_type: rep.type === 'autre' ? rep.autre_type || 'autre' : '', type_libelle: typeLibelle(rep), adresse: dem.adresse || rep.adresse || '', code_postal: dem.code_postal || '', commune: dem.commune || '',
      surface: rep.surface ?? null, pieces: rep.pieces ?? null, chambres: rep.chambres ?? null,
      etage: rep.type === 'appartement' ? rep.etage ?? null : null, etages_immeuble: rep.type === 'appartement' ? rep.etages_immeuble ?? null : null,
      terrain: rep.type === 'maison' ? rep.terrain ?? null : null, niveaux: rep.type === 'maison' ? rep.niveaux ?? null : null,
      epoque: rep.epoque && rep.epoque !== 'nsp' ? LIBELLES.epoque[rep.epoque].replace(' – ', ' à ') : '', etat: LIBELLES.etat[rep.etat] || '',
      atouts: Object.keys(ATOUTS_LIB).filter((k) => rep[k]).map((k) => ATOUTS_LIB[k]),
      delai: rep.delai && rep.delai !== 'nsp' ? LIBELLES.delai[rep.delai] || '' : '', delai_cle: rep.delai || '', prix_ideal: rep.prix_ideal || null,
      lignes: rep.type === 'autre' && rep.message ? [['Votre message', rep.message]] : [],
    },
    estimation: res || {}, marche: comp.marche || {}, ventes: comp.ventes || [],
    avis_google: await avisGoogle(env, request),
  };
}
const nomPdf = (dem) => `Estimation ${[dem.commune, dem.reference].filter(Boolean).join(' ')}.pdf`;

async function pdfDemande(env, request, dem, rep, c, res) {
  const { octets, pages } = await ecrirePdf(await gabaritPdf(env, request), await donneesPdf(env, request, dem, rep, c, res));
  return { octets, pages, nom: nomPdf(dem) };
}

/* Le PDF d'une demande, tel qu'il est rangé dans son dossier ; fabriqué et rangé s'il n'y est pas encore. */
async function pdfRange(env, request, dem, { fabriquer = true } = {}) {
  const base = await db(env);
  let fichier = (await fichiersDe(env, [dem.id])).find((f) => f.role === 'estimation') || null;
  if (fichier) return { fichier, octets: null };
  if (!fabriquer) return { fichier: null, octets: null };
  const rep = lireJson(dem.reponses), c = lireJson(dem.contact), res = lireJson(dem.resultat);
  const pdf = await pdfDemande(env, request, dem, rep, c, res);
  fichier = await ranger(env, pdf.octets, { demandeId: dem.id, compteId: dem.compte_id, role: 'estimation', par: 'agence', pdfSeul: true, nom: pdf.nom });
  await journal(base, dem.id, 'estimation_pdf', 'systeme', { fichier: fichier.id, pages: pdf.pages, octets: pdf.octets.length }).catch(() => {});
  return { fichier, octets: pdf.octets };
}

async function suiteEstimation(ctx, demandeId, { calculer = false } = {}) {
  const { request, env } = ctx;
  const base = await db(env);
  const pris = await base.prepare(
    `UPDATE demandes SET suite = 'en_cours', suite_le = ?1, suite_essais = suite_essais + 1
      WHERE id = ?2 AND (suite = 'a_faire' OR (suite = 'en_cours' AND suite_le < ?3))`
  ).bind(maintenant(), demandeId, new Date(Date.now() - SUITE_PERIMEE).toISOString()).run();
  if (!(pris.meta && pris.meta.changes === 1)) return { pris: false };
  let dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(demandeId).first();
  const rep = lireJson(dem.reponses), c = lireJson(dem.contact);
  let res = lireJson(dem.resultat);
  // hors Côte-d'Or, fourchette jamais calculée (page fermée avant le second appel) : la reprise la calcule ici
  if (res.raison === 'calcul') {
    if (!calculer) { await base.prepare("UPDATE demandes SET suite = 'a_faire' WHERE id = ?1").bind(dem.id).run(); return { pris: false, attente: true }; }
    try { res = await estimer(env, request.url, rep); } catch (e) { res = { fourchette: false, raison: 'donnees_indisponibles', donnees_du: res.donnees_du || null, annees: res.annees, source: res.source }; }
    await base.prepare('UPDATE demandes SET prix_bas = ?1, prix_haut = ?2, prix_m2 = ?3, comparables = ?4, rayon = ?5, donnees_du = ?6, resultat = ?7 WHERE id = ?8')
      .bind(res.fourchette ? res.bas : null, res.fourchette ? res.haut : null, res.fourchette ? res.prix_m2 : null, res.comparables ?? null, res.rayon ?? null, res.donnees_du || null, JSON.stringify(res), dem.id).run();
    dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(dem.id).first();
  }
  // 1. le PDF. S'il ne se fabrique pas (ou au troisième essai), l'e-mail au client part quand même, sans lui.
  let fichier = null, octets = null;
  if (dem.suite_essais <= 2) {
    try {
      const r = await pdfRange(env, request, dem);
      fichier = r.fichier; octets = r.octets || (await octetsDe(env, r.fichier));
    } catch (e) { console.log('pdf estimation', e && e.stack); }
  }
  // 2. les courriers : le même PDF pour le client et pour l'agence. Une reprise après un incident ne les renvoie pas :
  //    le journal fait foi (« suite_estimation » est écrit juste après l'envoi). L'alerte, elle, est déjà partie.
  let mail = 'non', alertes = 0, courrier = null;
  const deja = await base.prepare("SELECT detail FROM evenements WHERE demande_id = ?1 AND type = 'suite_estimation' ORDER BY id DESC LIMIT 1").bind(dem.id).first();
  if (deja) {
    await base.prepare("UPDATE demandes SET suite = 'faite', suite_le = ?1 WHERE id = ?2").bind(maintenant(), dem.id).run();
    return { pris: true, fichier, mail: lireJson(deja.detail).mail_client || 'non' };
  }
  let joint = false;
  if (!adresseDeTest(c.email)) {
    // Le PDF part en pièce jointe quand le service d'envoi sait la porter ; sinon l'e-mail donne un lien vers lui.
    // Jamais un « PDF joint » annoncé sans le PDF.
    joint = !!(fichier && octets) && await peutJoindre(env);
    const jointes = joint ? piecesJointes([{ nom: fichier.nom, octets }]) : [];
    const pdf = fichier && dem.cle ? new URL(`/api/espace/estimation/pdf?cle=${encodeURIComponent(dem.cle)}&reference=${encodeURIComponent(dem.reference)}`, request.url).toString() : null;
    mail = 'indisponible';
    const visite = dem.cle && VISITE_OUVERTE.includes(dem.statut) ? lienVisite(request, dem) : null;
    const compte = dem.compte_id ? await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(dem.compte_id).first() : null;
    if (compte && c.email && peutEcrire(env, c.email)) {
      const parti = await mailResultat(env, request, compte, dem.reference, rep, c, res, dem.source, { pieces: jointes, pdf, visite }).catch((e) => { console.log('mail client', e && e.message); return false; });
      if (parti === true) mail = 'envoye';
    }
    // le PDF à l'agence, dans le fil de l'alerte partie avec la demande (même sujet) : Shawez l'a sous la main, et c'est
    // la pièce du relais quand le site ne peut pas écrire au client
    if (fichier) alertes = (await notifierPdf(env, request, dem, rep, c, res, { pieces: jointes, pdf, mailClient: mail }).catch((e) => { console.log('pdf agence', e && e.message); return 0; })) || 0;
    if (mail === 'indisponible' && compte && c.email) {
      // le courrier du client, prêt à partir de la boîte de l'agence : « texte » accompagne le PDF en pièce jointe,
      // « texte_lien » le remplace quand la pièce ne peut pas être jointe
      const avecPiece = await mailResultat(env, request, compte, dem.reference, rep, c, res, dem.source, { pieces: fichier ? [{}] : [], relais: true, visite }).catch(() => null);
      const avecLien = fichier && pdf ? await mailResultat(env, request, compte, dem.reference, rep, c, res, dem.source, { pdf, relais: true, visite }).catch(() => null) : null;
      if (avecPiece) courrier = { ...avecPiece, ...(avecLien ? { texte_lien: avecLien.texte } : {}), pdf: fichier ? fichier.nom : null };
    }
  }
  await journal(base, dem.id, 'suite_estimation', 'systeme', { pdf: fichier ? fichier.id : null, pdf_joint: joint, mail_client: mail, alertes, ...(courrier ? { courrier } : {}) }).catch((e) => console.log('journal suite', e && e.message));
  await base.prepare("UPDATE demandes SET suite = 'faite', suite_le = ?1 WHERE id = ?2").bind(maintenant(), dem.id).run();
  return { pris: true, fichier, mail };
}

/* Reprise : les demandes dont la suite n'a pas abouti (page fermée avant la fourchette, incident en cours de route). */
async function suitesDues(ctx, max = 2, now = new Date()) {
  const base = await db(ctx.env);
  const t = now.getTime(), iso = (ms) => new Date(t - ms).toISOString();
  const r = await base.prepare(
    `SELECT id FROM demandes WHERE cree_le > ?1 AND ((suite = 'a_faire' AND cree_le < ?2) OR (suite = 'en_cours' AND suite_le < ?3)) ORDER BY id LIMIT ?4`
  ).bind(iso(3 * 86400000), iso(2 * 60000), iso(SUITE_PERIMEE), max).all();
  let n = 0;
  for (const l of r.results || []) {
    const s = await suiteEstimation(ctx, l.id, { calculer: true }).catch((e) => { console.log('reprise suite', e && e.stack); return null; });
    if (s && s.pris) n++;
  }
  return n;
}

const demandeParCle = async (base, cle, ref) => {
  if (typeof cle !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(cle) || typeof ref !== 'string' || !ref || ref.length > 40) throw new Erreur(400, 'champs', { champ: 'cle' });
  const dem = await base.prepare('SELECT * FROM demandes WHERE cle = ?1 AND reference = ?2').bind(cle, ref).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  return dem;
};

/* La page de résultat demande l'estimation complète : la suite se fait ici (PDF, e-mail au client, PDF à l'agence), ou
   on attend celle qu'une autre requête a déjà prise en charge. Fourchette hors Côte-d'Or jamais calculée (second appel
   de la page perdu) : elle se calcule ici, et la réponse rend aussi le résultat, que la page affiche. */
async function estimationSuite(ctx) {
  const { request, env } = ctx;
  const d = await corps(request);
  await limiter(env, 'suite:' + ip(request), 60, 3600);
  const base = await db(env);
  let dem = await demandeParCle(base, d.cle, typeof d.reference === 'string' ? d.reference.slice(0, 40) : '');
  if (dem.suite === 'a_faire' || dem.suite === 'en_cours') {
    const travail = suiteEstimation(ctx, dem.id, { calculer: true }).catch((e) => { console.log('suite estimation', e && e.stack); return null; });
    ctx.waitUntil(travail);        // le visiteur peut fermer la page : le PDF et les e-mails vont au bout
    await travail;
    for (let i = 0; i < 24; i++) {
      dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(dem.id).first();
      if (!dem || dem.suite === 'faite') break;
      await attendre(500);
    }
  }
  if (!dem) throw new Erreur(404, 'introuvable');
  const fichier = (await fichiersDe(env, [dem.id])).find((f) => f.role === 'estimation') || null;
  const trace = await base.prepare("SELECT detail FROM evenements WHERE demande_id = ?1 AND type = 'suite_estimation' ORDER BY id DESC LIMIT 1").bind(dem.id).first();
  const res = lireJson(dem.resultat);
  return json(200, {
    etat: dem.suite || null,
    resultat: res.raison === 'calcul' ? null : res,
    pdf: fichier ? { nom: fichier.nom, taille: fichier.taille, lien: `/api/espace/estimation/pdf?cle=${encodeURIComponent(dem.cle)}&reference=${encodeURIComponent(dem.reference)}` } : null,
    mail: trace ? lireJson(trace.detail).mail_client || 'indisponible' : 'indisponible',
  });
}

/* Le PDF, pour celui qui vient de faire l'estimation (il a la clé de sa demande, gardée par son navigateur). */
async function estimationPdf({ request, env }) {
  const url = new URL(request.url);
  await limiter(env, 'pdf:' + ip(request), 60, 3600);
  const base = await db(env);
  const dem = await demandeParCle(base, url.searchParams.get('cle'), String(url.searchParams.get('reference') || '').slice(0, 40));
  // le PDF se fabrique à la demande s'il manque encore (estimation complète seulement, et jamais pendant le calcul de la fourchette)
  const { fichier } = await pdfRange(env, request, dem, { fabriquer: !!dem.suite && lireJson(dem.resultat).raison !== 'calcul' });
  if (!fichier) throw new Erreur(404, 'introuvable');
  return lireFichier(env, fichier);
}

/* Le créneau de visite, pour celui qui tient son estimation en main (« Choisir un créneau » du PDF et de l'e-mail) : la clé
   de sa demande suffit, sans connexion. Elle n'ouvre rien d'autre que ce choix : ni le dossier, ni ses documents. */
const VISITE_OUVERTE = ['recue', 'appele', 'visite'];
async function estimationVisiteLire({ request, env }) {
  const url = new URL(request.url);
  await limiter(env, 'viscle:' + ip(request), 120, 3600);
  const base = await db(env);
  const dem = await demandeParCle(base, url.searchParams.get('cle'), String(url.searchParams.get('reference') || '').slice(0, 40));
  const c = lireJson(dem.contact), v = (await visitesDe(base, [dem.id])).get(dem.id) || null;
  const ouverte = VISITE_OUVERTE.includes(dem.statut) && !dem.en_attente;
  const { jours, agenda } = ouverte ? await creneauxLibres(base, new Date()) : { jours: [], agenda: 'non' };
  return json(200, {
    prenom: c.prenom || '', commune: dem.commune || '', ouverte, duree: DUREE_VISITE, jours, agenda,
    visite: v && v.etat !== 'annulee' ? { etat: v.etat, debut: v.debut || null, creneaux: lireCreneaux(v) } : null,
  }, { 'Cache-Control': 'no-store' });
}
async function estimationVisiteDemander(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 2000);
  await limiter(env, 'viscle:' + ip(request), 30, 3600);
  const base = await db(env);
  const dem = await demandeParCle(base, d.cle, typeof d.reference === 'string' ? d.reference.slice(0, 40) : '');
  if (dem.en_attente || !VISITE_OUVERTE.includes(dem.statut)) throw new Erreur(409, 'visite_close');
  const now = new Date(), creneau = typeof d.creneau === 'string' ? d.creneau : '';
  const ancienne = (await visitesDe(base, [dem.id])).get(dem.id);
  // une visite déjà fixée se déplace par téléphone ou depuis l'espace, pas d'un toucher sur un PDF qui a pu circuler
  if (ancienne && ancienne.etat === 'fixee' && new Date(ancienne.debut).getTime() > now.getTime()) throw new Erreur(409, 'visite_fixee');
  // le même créneau redemandé (double toucher, page rechargée) : rien de plus
  if (ancienne && ancienne.etat === 'demandee' && lireCreneaux(ancienne).join() === creneau) return json(200, { creneau, rejoue: true });
  const { jours } = await creneauxLibres(base, now);
  if (!creneauValide(creneau, now) || !jours.some((j) => j.heures.some((h) => h.debut === creneau))) throw new Erreur(409, 'creneau_pris');
  const t = maintenant(), liste = JSON.stringify([creneau]);
  if (ancienne && ancienne.etat !== 'annulee') {
    await base.prepare("UPDATE visites SET etat = 'demandee', creneaux = ?1, debut = NULL, message = '', demandee_le = ?2, fixee_le = NULL, rappel_le = NULL, maj_le = ?2 WHERE id = ?3").bind(liste, t, ancienne.id).run();
  } else {
    await base.prepare("INSERT INTO visites (demande_id, etat, creneaux, duree, message, demandee_le, cree_le) VALUES (?1, 'demandee', ?2, ?3, '', ?4, ?4)").bind(dem.id, liste, DUREE_VISITE, t).run();
  }
  await journal(base, dem.id, 'visite_demandee', 'client', { creneaux: [creneau], depuis: 'estimation' });
  const contact = lireJson(dem.contact);
  if (!adresseDeTest(contact.email)) ctx.waitUntil(alerteVisite(env, request, dem, contact, [creneau], '', false).catch((e) => console.log('alerte visite', e && e.message)));
  return json(201, { creneau });
}

async function connexion({ request, env }) {
  const d = await corps(request, 2000);
  const e = lireEmail(d.email);
  await limiter(env, 'cnx:' + ip(request), 20, 900);
  await limiter(env, 'cnx:' + e, 10, 900);
  const c = await (await db(env)).prepare('SELECT * FROM comptes WHERE email = ?1').bind(e).first();
  // sans compte (ou sans mot de passe) : le même calcul est fait, le temps de réponse ne dit rien de l'adresse
  const ok = c && c.mdp ? typeof d.mot_de_passe === 'string' && (await verifierMdp(d.mot_de_passe, c.mdp)) : await verifierLeurre(d.mot_de_passe);
  if (!ok) {
    // le compte existe mais n'a pas de mot de passe : on le dit, sinon la personne croit n'avoir « jamais créé de compte »
    if (c && !c.mdp) throw new Erreur(401, 'sans_mot_de_passe', { lien: peutEcrire(env, e) });
    throw new Erreur(401, 'identifiants');
  }
  return json(200, { compte: comptepublic(c, env) }, { 'Set-Cookie': await ouvrirSession(env, c.id) });
}

/* { partout: true } : déconnecte aussi tous les autres appareils du compte (téléphone perdu, ordinateur partagé). */
async function deconnexion({ request, env }) {
  let partout = false;
  try { partout = (await corps(request, 200)).partout === true; } catch (e) { /* corps vide ou absent : cet appareil seulement */ }
  const c = partout ? await compteSession(request, env) : null;
  if (c) {
    await fermerSessions(env, c.id);
    await noterAgence(env, c, 'deconnexion_partout', null);
  } else await fermerSession(request, env);
  return json(200, { ok: true, partout: !!c }, { 'Set-Cookie': cookieEfface });
}

async function inscription(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 4000);
  if (d.website || d.ee_hp) return json(202, { ok: true });
  await limiter(env, 'ins:' + ip(request), 5, 3600);
  if (d.consentement !== true) throw new Erreur(400, 'champs', { champ: 'consentement' });
  const c = lireContact(d);
  const mdp = motDePasse(d.mot_de_passe);
  const base = await db(env);
  if (await base.prepare('SELECT id FROM comptes WHERE email = ?1').bind(c.email).first()) throw new Erreur(409, 'compte_existe');
  const compte = await base.prepare(
    `INSERT INTO comptes (email, mdp, civilite, prenom, nom, telephone, source, consentement_le, cree_le)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8) RETURNING *`
  ).bind(c.email, await hacher(mdp), c.civilite, c.prenom, c.nom, c.telephone, site(request, env, d), maintenant()).first();
  ctx.waitUntil(lienVerification(env, request, compte).catch(() => {}));
  return json(201, { compte: comptepublic(compte, env) }, { 'Set-Cookie': await ouvrirSession(env, compte.id) });
}

async function nouveauJeton(env, compteId, usage, secondes, { garder = false } = {}) {
  const t = jeton();
  const base = await db(env);
  const maintenantS = Math.floor(Date.now() / 1000);
  await base.batch([
    garder ? base.prepare('DELETE FROM jetons WHERE expire < ?1').bind(maintenantS)
      : base.prepare('DELETE FROM jetons WHERE (compte_id = ?1 AND usage = ?2) OR expire < ?3').bind(compteId, usage, maintenantS),
    base.prepare('INSERT INTO jetons (id, compte_id, usage, expire) VALUES (?1, ?2, ?3, ?4)').bind(await sha256(t), compteId, usage, maintenantS + secondes),
  ]);
  return t;
}

// Usage unique : le jeton est effacé à la lecture.
async function consommerJeton(env, t, usages) {
  if (typeof t !== 'string' || t.length < 20 || t.length > 100) return null;
  const base = await db(env);
  const id = await sha256(t);
  const liste = [].concat(usages);
  const r = await base.prepare(`DELETE FROM jetons WHERE id = ?1 AND expire > ?2 AND usage IN (${liste.map((_, i) => `?${i + 3}`).join(',')}) RETURNING compte_id`)
    .bind(id, Math.floor(Date.now() / 1000), ...liste).first();
  return r ? r.compte_id : null;
}

// L'adresse est prouvée (lien reçu par e-mail ou transmis par l'agence) : le compte est vérifié,
// et les demandes en attente de preuve rejoignent l'espace.
// Première preuve, depuis un navigateur qui n'était pas déjà connecté à ce compte : rien ne dit que le mot de passe
// et les sessions posés avant viennent du vrai titulaire (n'importe qui peut ouvrir un compte avec l'e-mail d'un autre,
// y compris celui de l'agence). On les retire : seul celui qui lit la boîte e-mail garde la main.
// Renvoie true si un mot de passe a été retiré (l'espace le dit, pour en choisir un nouveau).
async function prouver(env, compteId, session) {
  const base = await db(env);
  const c = await base.prepare('SELECT verifie, mdp FROM comptes WHERE id = ?1').bind(compteId).first();
  if (!c) return false;
  const ops = [
    base.prepare('UPDATE comptes SET verifie = 1 WHERE id = ?1').bind(compteId),
    base.prepare('UPDATE demandes SET en_attente = 0 WHERE compte_id = ?1').bind(compteId),
  ];
  const memePersonne = !!(session && session.id === compteId);
  let retire = false;
  if (!c.verifie && !memePersonne) {
    ops.push(base.prepare('DELETE FROM sessions WHERE compte_id = ?1').bind(compteId));
    if (c.mdp) { ops.push(base.prepare("UPDATE comptes SET mdp = '' WHERE id = ?1").bind(compteId)); retire = true; }
  }
  await base.batch(ops);
  return retire;
}

/* Lien de connexion (« lien magique ») : 30 minutes, usage unique. */
const DUREE_LIEN = 30 * 60;
async function lienConnexion(env, request, compteId, chemin = '/mon-espace/') {
  const t = await nouveauJeton(env, compteId, 'magique', DUREE_LIEN);
  return `${new URL(request.url).origin}${chemin}?lien=${t}`;
}

const SIGNATURE = 'Shawez Ali – Gravelin Immo\n07 67 57 92 28';
const SIGNATURE_HTML = '<b>Shawez Ali</b> – Gravelin Immo<br><a href="tel:+33767579228" style="color:inherit;">07 67 57 92 28</a>';

async function lienDemander({ request, env }) {
  const d = await corps(request, 1000);
  return json(200, await envoyerLien(request, env, d, lireEmail(d.email)));
}

/* Connexion en deux temps : l'e-mail d'abord. L'espace a un mot de passe → on le demande (rien n'est envoyé) ;
   sinon (pas de mot de passe, ou pas d'espace) → le lien part tout de suite, avec la même réponse dans les deux cas. */
async function acces({ request, env }) {
  const d = await corps(request, 1000);
  const e = lireEmail(d.email);
  await limiter(env, 'acces:' + ip(request), 30, 3600);
  const c = await (await db(env)).prepare('SELECT mdp FROM comptes WHERE email = ?1').bind(e).first();
  if (c && c.mdp) return json(200, { etape: 'mot_de_passe' });
  return json(200, { etape: 'lien', ...(await envoyerLien(request, env, d, e)) });
}

async function envoyerLien(request, env, d, e) {
  await limiter(env, 'lien:' + ip(request), 8, 3600);
  await limiter(env, 'lien:' + e, 4, 3600);
  if (!peutEcrire(env, e)) return { envoye: false, raison: 'email_indisponible' };
  const base = await db(env);
  let c = await base.prepare('SELECT * FROM comptes WHERE email = ?1').bind(e).first();
  // l'agence n'a pas à « créer un compte » : le premier lien demandé par une adresse d'admin crée le sien
  if (!c && admins(env).includes(e)) {
    c = await base.prepare(
      `INSERT INTO comptes (email, mdp, prenom, nom, source, consentement_le, cree_le) VALUES (?1, '', '', '', ?2, ?3, ?3)
       ON CONFLICT(email) DO UPDATE SET email = email RETURNING *`
    ).bind(e, site(request, env, d), maintenant()).first();
  }
  if (c) {
    const lieu = site(request, env, d);
    // demandé depuis /admin/ par une adresse de l'agence : le lien ouvre directement l'espace agence
    const agence = d.vers === 'admin' && admins(env).includes(e);
    const lien = await lienConnexion(env, request, c.id, agence ? '/admin/' : '/mon-espace/');
    const quoi = agence ? "l'espace agence" : 'votre espace';
    await envoyer(env, {
      to: c.email,
      subject: agence ? 'Votre lien de connexion à l\'espace agence' : 'Votre lien de connexion',
      text: `Bonjour ${c.prenom || ''},\n\nVoici votre lien pour ouvrir ${quoi} (valable 30 minutes, une seule fois) :\n${lien}\n\nSi vous n'avez rien demandé, ignorez ce message.\n\n${SIGNATURE}`,
      html: gabarit('Votre lien de connexion', paragraphe(`Bonjour ${esc(c.prenom || '')},<br>voici votre lien pour ouvrir ${quoi}. Il est valable 30 minutes et ne sert qu'une fois.`) + `<tr><td style="padding:0 24px 16px;">${bouton(lien, agence ? 'Ouvrir l\'espace agence' : 'Ouvrir mon espace', true, lieu)}</td></tr>` + paragraphe(`<span style="font-size:14px;color:#6B655C;">Si vous n'avez rien demandé, ignorez ce message.</span><br><br>${SIGNATURE_HTML}`), lieu),
    });
  }
  // même réponse que le compte existe ou non
  return { envoye: true };
}

async function lienOuvrir({ request, env }) {
  const d = await corps(request, 1000);
  await limiter(env, 'ouvrir:' + ip(request), 30, 3600);
  const id = await consommerJeton(env, d.jeton, ['magique', 'acces', 'verif', 'suivi']);
  if (!id) throw new Erreur(400, 'jeton');
  const session = await compteSession(request, env);
  const retire = await prouver(env, id, session);
  const c = await (await db(env)).prepare('SELECT * FROM comptes WHERE id = ?1').bind(id).first();
  if (!c) throw new Erreur(400, 'jeton');
  return json(200, { compte: comptepublic(c, env), mot_de_passe_retire: retire }, { 'Set-Cookie': await ouvrirSession(env, id, true) });
}

async function lienVerification(env, request, compte) {
  if (!peutEcrire(env, compte.email)) return false;
  const t = await nouveauJeton(env, compte.id, 'verif', 7 * 24 * 3600);
  const lien = `${new URL(request.url).origin}/mon-espace/?lien=${t}`;
  const lieu = site(request, env);
  return envoyer(env, {
    to: compte.email,
    subject: 'Confirmez votre adresse e-mail',
    text: `Bonjour ${compte.prenom || ''},\n\nPour confirmer votre adresse e-mail et sécuriser votre espace, ouvrez ce lien (valable 7 jours) :\n${lien}\n\n${SIGNATURE}`,
    html: gabarit('Confirmez votre adresse e-mail', paragraphe(`Bonjour ${esc(compte.prenom || '')},<br>pour confirmer votre adresse et sécuriser votre espace, cliquez ci-dessous. Le lien est valable 7 jours.`) + `<tr><td style="padding:0 24px 16px;">${bouton(lien, 'Confirmer mon adresse', true, lieu)}</td></tr>`, lieu),
  });
}

// Anciens liens de confirmation (/api/espace/verifier?jeton=…) : renvoyés vers la page, qui échange le jeton elle-même
// (un lien ouvert par l'antivirus d'une messagerie ne consomme ainsi rien).
async function verifier({ request }) {
  const t = new URL(request.url).searchParams.get('jeton') || '';
  return Response.redirect(new URL('/mon-espace/?lien=' + encodeURIComponent(t), request.url).toString(), 303);
}

async function renvoyerVerification({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  await limiter(env, 'ver:' + c.id, 3, 3600);
  const ok = await lienVerification(env, request, c);
  return json(200, { envoye: !!ok });
}

async function oubli({ request, env }) {
  const d = await corps(request, 1000);
  const e = lireEmail(d.email);
  await limiter(env, 'oubli:' + ip(request), 5, 3600);
  if (!peutEcrire(env, e)) return json(200, { envoye: false, raison: 'email_indisponible' });
  const c = await (await db(env)).prepare('SELECT * FROM comptes WHERE email = ?1').bind(e).first();
  if (c) {
    const lieu = site(request, env, d);
    const t = await nouveauJeton(env, c.id, 'reinit', 3600);
    const lien = `${new URL(request.url).origin}/mon-espace/?reinit=${t}`;
    await envoyer(env, {
      to: c.email,
      subject: 'Nouveau mot de passe pour votre espace',
      text: `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n${lien}\n\nSi vous n'avez rien demandé, ignorez ce message.\n\n${SIGNATURE}`,
      html: gabarit('Nouveau mot de passe', paragraphe('Pour choisir un nouveau mot de passe, cliquez ci-dessous. Le lien est valable 1 heure. Si vous n\'avez rien demandé, ignorez ce message.') + `<tr><td style="padding:0 24px 16px;">${bouton(lien, 'Choisir un mot de passe', true, lieu)}</td></tr>`, lieu),
    });
  }
  // même réponse que le compte existe ou non
  return json(200, { envoye: true });
}

async function reinit({ request, env }) {
  const d = await corps(request, 1000);
  const mdp = motDePasse(d.mot_de_passe);
  await limiter(env, 'reinit:' + ip(request), 10, 3600);
  const id = await consommerJeton(env, d.jeton, 'reinit');
  if (!id) throw new Erreur(400, 'jeton');
  const base = await db(env);
  // le lien reçu prouve aussi l'adresse
  await prouver(env, id, null);
  await base.batch([
    base.prepare('UPDATE comptes SET mdp = ?1 WHERE id = ?2').bind(await hacher(mdp), id),
    base.prepare('DELETE FROM sessions WHERE compte_id = ?1').bind(id),
  ]);
  const c = await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(id).first();
  return json(200, { compte: comptepublic(c, env) }, { 'Set-Cookie': await ouvrirSession(env, id, true) });
}

/* Choisir un mot de passe (facultatif) depuis son espace ou juste après le résultat ; ou le changer. */
async function definirMdp({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  const d = await corps(request, 1000);
  const mdp = motDePasse(d.mot_de_passe);
  await limiter(env, 'mdp:' + c.id, 10, 3600);
  // changer un mot de passe existant : l'ancien, sauf si la session vient d'un lien reçu par e-mail
  if (c.mdp && !c.session_prouvee && !(await verifierMdp(typeof d.actuel === 'string' ? d.actuel : '', c.mdp))) throw new Erreur(401, 'identifiants');
  const base = await db(env);
  await base.batch([
    base.prepare('UPDATE comptes SET mdp = ?1 WHERE id = ?2').bind(await hacher(mdp), c.id),
    base.prepare('DELETE FROM sessions WHERE compte_id = ?1 AND id != ?2').bind(c.id, c.session_id),
  ]);
  return json(200, { compte: comptepublic({ ...c, mdp: 'x' }, env) });
}

/* ---------------------- Espace client ---------------------- */

function demandePublique(d, statuts = STATUTS_CLIENT) {
  let rep = {};
  try { rep = JSON.parse(d.reponses || '{}'); } catch (e) { /* illisible */ }
  return {
    id: d.id, reference: d.reference, cree_le: d.cree_le, type: d.type, adresse: d.adresse, commune: d.commune,
    surface: rep.surface ?? null, pieces: rep.pieces ?? null,
    // « agence » : dossier ouvert à la main par l'agence (pas d'estimation en ligne à montrer)
    origine: rep.origine === 'agence' ? 'agence' : '',
    prix_bas: d.prix_bas, prix_haut: d.prix_haut, prix_m2: d.prix_m2, comparables: d.comparables, rayon: d.rayon, donnees_du: d.donnees_du,
    statut: d.statut, statut_libelle: statuts[d.statut] || d.statut, maj_le: d.maj_le,
  };
}

async function moi({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) {
    // le témoin « connecté » traîne alors que la session a expiré : on le retire
    return json(200, { compte: null, email: mailClients(env) }, temoinPresent(request) ? { 'Set-Cookie': cookieEfface } : {});
  }
  const base = await db(env);
  const r = await base.prepare('SELECT * FROM demandes WHERE compte_id = ?1 AND en_attente = 0 ORDER BY cree_le DESC').bind(c.id).all();
  const ids = r.results.map((d) => d.id);
  const fichiers = await fichiersDe(env, ids);
  const visites = await visitesDe(base, ids);
  const dates = await datesStatuts(base, ids);
  const suites = await suiteDe(base, ids);
  return json(200, {
    compte: comptepublic(c, env),
    demandes: r.results.map((d) => ({
      ...demandePublique(d),
      ...suiviVendeur(d, visites.get(d.id), dates.get(d.id), etatOffre(suites.get(d.id).offres)),
      ...suiteVendeurPublique(suites.get(d.id)),
      // le brouillon de l'avis de valeur reste à l'agence tant qu'il n'est pas validé
      fichiers: fichiers.filter((f) => f.demande_id === d.id && f.role !== 'brouillon').map(fichierPublic),
    })),
    en_attente: await enAttenteDe(base, c.id),
    email: peutEcrire(env, c.email),
    taille_max: TAILLE_MAX,
    rdv_url: await reglage(base, 'rdv_url'),
  });
}

/* Droit d'accès et de portabilité (RGPD, articles 15 et 20) : tout ce que l'espace contient sur la personne, dans un
   fichier JSON lisible, téléchargé depuis son espace. Les notes internes de l'agence et les brouillons n'y sont pas :
   une copie complète se demande à l'agence (le fichier le dit). */
async function exporterMesDonnees({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  await limiter(env, 'export:' + c.id, 10, 3600);
  const base = await db(env);
  const dem = (await base.prepare('SELECT * FROM demandes WHERE compte_id = ?1 AND en_attente = 0 ORDER BY cree_le').bind(c.id).all()).results;
  const ids = dem.map((d) => d.id);
  const visites = await visitesDe(base, ids);
  const suites = await suiteDe(base, ids);
  const fichiers = await fichiersDe(env, ids);
  const contenu = {
    explication: `Export de votre espace, fait le ${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}. Il contient votre compte, vos estimations et dossiers, `
      + 'les visites, offres, comptes rendus et étapes chez le notaire que vous voyez dans votre espace, et la liste de vos fichiers (téléchargeables depuis votre espace). '
      + 'Pour une copie complète de toutes les informations détenues par GRAVELIN IMMO, ou pour les faire corriger : shawez@gravelin-immo.com, 30 rue Bannelier, 21000 Dijon.',
    compte: {
      email: c.email, civilite: c.civilite || '', prenom: c.prenom || '', nom: c.nom || '', telephone: c.telephone || '',
      email_confirme: !!c.verifie, mot_de_passe: c.mdp ? 'défini (seule une empreinte chiffrée est gardée)' : 'aucun',
      site: siteDe(c.source), consentement_le: c.consentement_le || null, cree_le: c.cree_le, derniere_connexion: c.derniere_connexion || null,
    },
    dossiers: dem.map((d) => {
      const s = suites.get(d.id);
      return {
        reference: d.reference, cree_le: d.cree_le, statut: STATUTS_CLIENT[d.statut] || d.statut, adresse: d.adresse || '', code_postal: d.code_postal || '', commune: d.commune || '',
        vos_reponses: lireJson(d.reponses), coordonnees_donnees: lireJson(d.contact),
        estimation: d.prix_bas ? { prix_bas: d.prix_bas, prix_haut: d.prix_haut, prix_m2: d.prix_m2, ventes_comparables: d.comparables, rayon_m: d.rayon, donnees_du: d.donnees_du } : null,
        visite: visitePublique(visites.get(d.id)),
        ...suiteVendeurPublique(s),
        fichiers: fichiers.filter((f) => f.demande_id === d.id && f.role !== 'brouillon').map((f) => ({ nom: f.nom, type: f.type, taille: f.taille, depose_par: f.depose_par, depose_le: f.cree_le, nature: DOCUMENTS[f.libelle] || (f.role === 'avis' ? 'Avis de valeur' : '') })),
      };
    }),
  };
  return new Response(JSON.stringify(contenu, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="mes-donnees-${paris(new Date()).date}.json"`,
    },
  });
}

async function supprimerCompte({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  const d = await corps(request, 1000);
  if (c.mdp && !c.session_prouvee) {
    if (typeof d.mot_de_passe !== 'string' || !(await verifierMdp(d.mot_de_passe, c.mdp))) throw new Erreur(401, 'identifiants');
  } else if (String(d.confirmation || '').trim().toUpperCase() !== 'SUPPRIMER') {
    throw new Erreur(400, 'champs', { champ: 'confirmation' });
  }
  await effacerCompte(env, c.id);
  return json(200, { ok: true }, { 'Set-Cookie': cookieEfface });
}

async function effacerCompte(env, id) {
  const base = await db(env);
  const dem = await base.prepare('SELECT id FROM demandes WHERE compte_id = ?1').bind(id).all();
  await supprimerFichiersDe(env, dem.results.map((d) => d.id));
  await effacerSuivi(base, dem.results.map((d) => d.id));
  await base.batch([
    base.prepare('DELETE FROM demandes WHERE compte_id = ?1').bind(id),
    base.prepare('DELETE FROM sessions WHERE compte_id = ?1').bind(id),
    base.prepare('DELETE FROM jetons WHERE compte_id = ?1').bind(id),
    base.prepare('DELETE FROM comptes WHERE id = ?1').bind(id),
  ]);
}

/* ---------------------- Fichiers (photos, documents, avis de valeur) ---------------------- */

const fichierPublic = (f) => ({ id: f.id, nom: f.nom, type: f.type, taille: f.taille, role: f.role, depose_par: f.depose_par, cree_le: f.cree_le, libelle: DOCUMENTS[f.libelle] || '' });

async function fichierDeposer({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  await limiter(env, 'fic:' + c.id, 40, 3600);
  const url = new URL(request.url);
  const demandeId = entier(url.searchParams.get('demande'), 1, 1e12, { requis: true, nom: 'demande' });
  const dem = await (await db(env)).prepare('SELECT id FROM demandes WHERE id = ?1 AND compte_id = ?2 AND en_attente = 0').bind(demandeId, c.id).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  const f = await deposer(env, request, { demandeId, compteId: c.id, role: url.searchParams.get('role') === 'document' ? 'document' : 'photo', par: 'client' });
  return json(201, { fichier: fichierPublic(f) });
}

async function fichierLire({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  const id = texte(new URL(request.url).searchParams.get('id'), 64, { requis: true, nom: 'id' });
  const base = await db(env);
  const f = await base.prepare('SELECT f.*, d.compte_id AS proprietaire, d.en_attente AS attente FROM fichiers f JOIN demandes d ON d.id = f.demande_id WHERE f.id = ?1').bind(id).first();
  if (!f || !(estAdmin(c, env) || (f.proprietaire === c.id && !f.attente && f.role !== 'brouillon'))) throw new Erreur(404, 'introuvable');
  return lireFichier(env, f);
}

async function fichierSupprimer({ request, env }) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  const d = await corps(request, 500);
  const id = texte(d.id, 64, { requis: true, nom: 'id' });
  const base = await db(env);
  const f = await base.prepare('SELECT f.*, d.compte_id AS proprietaire FROM fichiers f JOIN demandes d ON d.id = f.demande_id WHERE f.id = ?1').bind(id).first();
  // le client retire ce qu'il a déposé ; l'agence retire tout
  if (!f || !(estAdmin(c, env) || (f.proprietaire === c.id && f.depose_par === 'client'))) throw new Erreur(404, 'introuvable');
  await supprimerFichier(env, f);
  return json(200, { ok: true });
}

async function adminFichier(ctx) {
  const { request, env } = ctx;
  const moiAdmin = await exigerAdmin(request, env);
  const url = new URL(request.url);
  const demandeId = entier(url.searchParams.get('demande'), 1, 1e12, { requis: true, nom: 'demande' });
  const base = await db(env);
  const dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(demandeId).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  const role = url.searchParams.get('role') === 'avis' ? 'avis' : 'document';
  // nature du document (mandat, diagnostics, compromis…) : le vendeur le retrouve sous ce nom
  const libelle = role === 'document' ? choix(url.searchParams.get('libelle') || '', Object.keys(DOCUMENTS), { nom: 'libelle' }) : '';
  const f = await deposer(env, request, { demandeId, compteId: moiAdmin.id, role, par: 'agence', pdfSeul: role === 'avis', libelle });
  if (role === 'document') await journal(base, demandeId, 'document', 'agence', { fichier: f.id, nom: f.nom, libelle: DOCUMENTS[libelle] || '' });
  let statut = dem.statut;
  // l'avis de valeur est déposé : le dossier passe à « avis de valeur envoyé »
  if (role === 'avis') {
    await journal(base, demandeId, 'avis_envoye', 'agence', { fichier: f.id, depot: 'manuel' });
    if (avant(dem.statut, 'avis')) statut = (await changerStatut(ctx, dem, 'avis', { prevenir: new URL(request.url).searchParams.get('prevenir') !== '0' })).statut;
  }
  return json(201, { fichier: fichierPublic(f), statut });
}

/* ---------------------------- Admin ---------------------------- */

async function exigerAdmin(request, env) {
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  if (!estAdmin(c, env)) throw new Erreur(403, admins(env).includes(c.email) ? 'admin_non_verifie' : 'interdit');
  return c;
}

const lireJson = (s) => { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } };

async function adminDemandes({ request, env }) {
  await exigerAdmin(request, env);
  const base = await db(env);
  const r = await base.prepare(
    `SELECT d.*, c.email AS compte_email, c.derniere_connexion AS compte_vu FROM demandes d LEFT JOIN comptes c ON c.id = d.compte_id ORDER BY d.cree_le DESC LIMIT 2000`
  ).all();
  const ids = r.results.map((d) => d.id);
  const fichiers = await fichiersDe(env, ids);
  const visites = await visitesDe(base, ids);
  const traces = await dernieresTraces(base);
  const offres = await etatOffres(base);
  const avis = new Map((await base.prepare('SELECT demande_id, fichier_id, prepare_le, valide_le FROM avis').all()).results.map((a) => [a.demande_id, a]));
  return json(200, {
    statuts: STATUTS,
    parcours: PARCOURS,
    stockage: env.FICHIERS ? 'r2' : 'd1',
    taille_max: TAILLE_MAX,
    email_clients: mailClients(env),
    rdv_url: await reglage(base, 'rdv_url'),
    agenda_relie: !!(await reglage(base, 'agenda_ics')),
    statuts_offre: OFFRES, documents: DOCUMENTS, aujourdhui: paris(new Date()).date,
    demandes: r.results.map((d) => ligneAgence(d, {
      visite: visites.get(d.id), offres: offres.get(d.id), trace: traces.get(d.id), avis: avis.get(d.id),
      fichiers: fichiers.filter((f) => f.demande_id === d.id),
    })),
  });
}

/* Une ligne de la liste de l'agence : le dossier, son vendeur, son espace (compte, dernière visite du vendeur). */
function ligneAgence(d, { visite, offres, trace, avis, fichiers = [] } = {}) {
  return {
    ...vueAgence(d, visite, offres),
    test: adresseDeTest(lireJson(d.contact).email),
    contact: lireJson(d.contact), reponses: lireJson(d.reponses), compte_email: d.compte_email || null,
    compte_id: d.compte_id || null, compte_vu: d.compte_vu || null,
    trace: trace || null,
    avis: avis ? { prepare_le: avis.prepare_le, valide_le: avis.valide_le } : null,
    fichiers: fichiers.map(fichierPublic),
  };
}

/* La même ligne pour un seul dossier, relue en base (après une ouverture de dossier ou d'espace). */
async function ligneDossier(env, id) {
  const base = await db(env);
  const d = await base.prepare('SELECT d.*, c.email AS compte_email, c.derniere_connexion AS compte_vu FROM demandes d LEFT JOIN comptes c ON c.id = d.compte_id WHERE d.id = ?1').bind(id).first();
  if (!d) throw new Erreur(404, 'introuvable');
  const e = await base.prepare('SELECT type, vers, par, cree_le FROM evenements WHERE demande_id = ?1 ORDER BY id DESC LIMIT 1').bind(id).first();
  return ligneAgence(d, {
    visite: (await visitesDe(base, [id])).get(id), offres: (await etatOffres(base, id)).get(id),
    trace: e ? { type: e.type, vers: e.vers, par: e.par, le: e.cree_le } : null,
    avis: await base.prepare('SELECT prepare_le, valide_le FROM avis WHERE demande_id = ?1').bind(id).first(),
    fichiers: await fichiersDe(env, [id]),
  });
}

async function adminComptes({ request, env }) {
  await exigerAdmin(request, env);
  const r = await (await db(env)).prepare(
    `SELECT c.id, c.email, c.civilite, c.prenom, c.nom, c.telephone, c.verifie, c.source, c.cree_le, c.derniere_connexion, (c.mdp != '') AS mot_de_passe,
            (SELECT COUNT(*) FROM demandes d WHERE d.compte_id = c.id) AS demandes
     FROM comptes c ORDER BY c.cree_le DESC LIMIT 5000`
  ).all();
  return json(200, { comptes: r.results.map((c) => ({ ...c, site: siteDe(c.source), mot_de_passe: !!c.mot_de_passe, admin: estAdmin(c, env) })) });
}

async function adminDemande(ctx) {
  const { request, env } = ctx;
  await exigerAdmin(request, env);
  const d = await corps(request, 8000);
  const id = entier(d.id, 1, 1e12, { requis: true, nom: 'id' });
  const sets = [];
  const vals = [];
  const statut = d.statut != null ? choix(d.statut, Object.keys(STATUTS), { requis: true, nom: 'statut' }) : null;
  if (d.notes != null) { sets.push('notes = ?'); vals.push(texte(d.notes, 5000, { nom: 'notes' })); }
  if (d.raison != null) { sets.push('raison = ?'); vals.push(texte(d.raison, 300, { nom: 'raison' }) || null); }
  if (d.rappel_le != null) {
    const j = texte(d.rappel_le, 10, { nom: 'rappel_le' });
    if (j && (!/^\d{4}-\d{2}-\d{2}$/.test(j) || Number.isNaN(Date.parse(j)))) throw new Erreur(400, 'champs', { champ: 'rappel_le' });
    sets.push('rappel_le = ?'); vals.push(j || null);
  }
  if (d.suspect === false) sets.push('suspect = 0');
  if (!sets.length && !statut) throw new Erreur(400, 'champs');
  const base = await db(env);
  let r = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(id).first();
  if (!r) throw new Erreur(404, 'introuvable');
  // Laisser intact un rappel historique si seule une autre rubrique est modifiée.
  if (d.rappel_le && d.rappel_le !== r.rappel_le && d.rappel_le >= paris().date &&
      [0, 6].includes(new Date(d.rappel_le + 'T12:00:00Z').getUTCDay())) {
    throw new Erreur(400, 'champs', { champ: 'rappel_le' });
  }
  if (sets.length) {
    sets.push('maj_le = ?');
    vals.push(maintenant(), id);
    r = await base.prepare(`UPDATE demandes SET ${sets.join(', ')} WHERE id = ? RETURNING *`).bind(...vals).first();
  }
  // le changement de statut : noté au journal, annoncé au vendeur (un e-mail court), sauf demande contraire
  let mail = 'non';
  if (statut && statut !== r.statut) {
    r = await changerStatut(ctx, r, statut, { prevenir: d.prevenir !== false, raison: r.raison || undefined });
    mail = r._mail;
  }
  return json(200, { demande: vueAgence(r, (await visitesDe(base, [id])).get(id), (await etatOffres(base, id)).get(id)), mail });
}

/* ---------------------- Dossier ouvert par l'agence ----------------------
   Tous les vendeurs ne passent pas par l'estimation en ligne : un appel, une recommandation, un mandat déjà signé.
   L'agence ouvre alors le dossier elle-même, au statut où il en est ; avec un e-mail, le vendeur a son espace tout de
   suite (un lien à lui transmettre, ou un e-mail quand l'envoi aux vendeurs est ouvert). Jamais de fourchette ici :
   elle se décide à la visite, dans l'avis de valeur. */

/* Le compte du vendeur : celui qui existe déjà avec cet e-mail, sinon un nouveau, sans mot de passe (il s'ouvre par
   un lien). Compte existant dont l'adresse n'a jamais été prouvée : le dossier n'y apparaît qu'au premier lien ouvert
   (n'importe qui a pu créer un compte avec l'e-mail d'un autre). */
async function compteVendeur(base, contact, lieu) {
  let c = await base.prepare('SELECT * FROM comptes WHERE email = ?1').bind(contact.email).first();
  if (c) return { compte: c, enAttente: c.verifie ? 0 : 1 };
  try {
    c = await base.prepare(
      `INSERT INTO comptes (email, mdp, civilite, prenom, nom, telephone, source, cree_le) VALUES (?1, '', ?2, ?3, ?4, ?5, ?6, ?7) RETURNING *`
    ).bind(contact.email, contact.civilite || '', contact.prenom || '', contact.nom || '', contact.telephone || '', lieu, maintenant()).first();
    return { compte: c, enAttente: 0 };
  } catch (e) {
    c = await base.prepare('SELECT * FROM comptes WHERE email = ?1').bind(contact.email).first();   // créé à l'instant par une autre requête
    if (!c) throw e;
    return { compte: c, enAttente: c.verifie ? 0 : 1 };
  }
}

/* L'e-mail du vendeur n'est jamais une adresse de l'agence : le dossier irait dans l'espace de l'agence, et le lien
   « de son espace » envoyé au vendeur ouvrirait l'espace agence. */
function pasAgence(env, e) {
  if (e && admins(env).includes(e)) throw new Erreur(400, 'champs', { champ: 'email_agence' });
}

async function adminDossier(ctx) {
  const { request, env } = ctx;
  await exigerAdmin(request, env);
  const d = await corps(request, 12000);
  const c = d.contact && typeof d.contact === 'object' ? d.contact : {};
  const b = d.bien && typeof d.bien === 'object' ? d.bien : {};
  const contact = {
    civilite: choix(c.civilite, ['M.', 'Mme'], { nom: 'civilite' }),
    prenom: texte(c.prenom, 80, { nom: 'prenom' }),
    nom: texte(c.nom, 80, { nom: 'nom' }),
    email: c.email ? lireEmail(c.email) : '',
    telephone: c.telephone ? telephone(c.telephone) : '',
  };
  if (!contact.prenom && !contact.nom) throw new Erreur(400, 'champs', { champ: 'nom_vendeur' });
  if (!contact.telephone && !contact.email) throw new Erreur(400, 'champs', { champ: 'telephone' });
  pasAgence(env, contact.email);
  const type = choix(b.type, ['appartement', 'maison', 'autre'], { requis: true, nom: 'type' });
  const rep = {
    type,
    ...(type === 'autre' ? { autre_type: choix(b.autre_type, ['commerce', 'murs', 'immeuble', 'terrain', 'autre'], { nom: 'autre_type' }) || 'autre' } : {}),
    adresse: texte(b.adresse, 200, { requis: true, nom: 'adresse' }),
    code_postal: texte(b.code_postal, 5, { nom: 'code_postal' }),
    commune: texte(b.commune, 100, { nom: 'commune' }),
    citycode: texte(b.citycode, 5, { nom: 'citycode' }),
    lat: b.lat == null || b.lat === '' ? null : Number(b.lat),
    lon: b.lon == null || b.lon === '' ? null : Number(b.lon),
    surface: entier(b.surface, 1, 100000, { nom: 'surface' }),
    pieces: entier(b.pieces, 1, 30, { nom: 'pieces' }),
    origine: 'agence',
  };
  if (rep.code_postal && !/^\d{5}$/.test(rep.code_postal)) throw new Erreur(400, 'champs', { champ: 'code_postal' });
  if (rep.lat != null && !(rep.lat > 41 && rep.lat < 52)) throw new Erreur(400, 'champs', { champ: 'adresse' });
  if (rep.lon != null && !(rep.lon > -6 && rep.lon < 10)) throw new Erreur(400, 'champs', { champ: 'adresse' });
  const statut = choix(d.statut, PARCOURS, { nom: 'statut' }) || 'appele';
  const notes = texte(d.notes, 5000, { nom: 'notes' });
  const cle = typeof d.cle === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d.cle) ? 'ag-' + d.cle : null;
  const base = await db(env);

  // double clic, réseau lent : la même clé rend le même dossier
  const deja = cle && (await base.prepare('SELECT id FROM demandes WHERE cle = ?1').bind(cle).first());
  if (deja) return json(200, { demande: await ligneDossier(env, deja.id), mail: 'non', rejoue: true });

  const lieu = site(request, env, d);
  const { compte, enAttente } = contact.email ? await compteVendeur(base, contact, lieu) : { compte: null, enAttente: 0 };
  const t = maintenant();
  let dem;
  try {
    dem = await base.prepare(
      `INSERT INTO demandes (reference, compte_id, source, type, adresse, code_postal, commune, lat, lon, reponses, contact,
         statut, statut_le, notes, cree_le, en_attente, cle, suspect, resultat)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 0, ?18) RETURNING *`
    ).bind(reference(), compte ? compte.id : null, lieu, type, rep.adresse, rep.code_postal, rep.commune, rep.lat, rep.lon,
      JSON.stringify(rep), JSON.stringify(contact), statut, statut === 'recue' ? null : t, notes, t, enAttente, cle,
      JSON.stringify({ fourchette: false, raison: 'agence' })).first();
  } catch (e) {
    const autre = cle && (await base.prepare('SELECT id FROM demandes WHERE cle = ?1').bind(cle).first());   // deux envois en même temps
    if (autre) return json(200, { demande: await ligneDossier(env, autre.id), mail: 'non', rejoue: true });
    throw e;
  }
  await journal(base, dem.id, 'ouverture', 'agence', { statut, espace: !!compte });
  // l'espace existe : le vendeur l'apprend par e-mail quand l'envoi est ouvert ; sinon l'agence lui transmet le lien
  let mail = 'non';
  if (compte && d.prevenir !== false) mail = await annoncer(ctx, dem, mailOuverture(), 'ouverture');
  return json(201, { demande: await ligneDossier(env, dem.id), mail });
}

/* Un dossier sans espace (demande de rappel, dossier ouvert sans e-mail) : l'e-mail du vendeur suffit à l'ouvrir. */
async function adminDossierEspace(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 2000);
  const dem = await demandeAdmin(request, env, d.demande);
  if (dem.compte_id) throw new Erreur(409, 'espace_existe');
  const contact = lireJson(dem.contact);
  const e = d.email ? lireEmail(d.email) : contact.email ? lireEmail(contact.email) : '';
  if (!e) throw new Erreur(400, 'champs', { champ: 'email' });
  pasAgence(env, e);
  contact.email = e;
  const base = await db(env);
  const { compte, enAttente } = await compteVendeur(base, contact, siteDe(dem.source));
  const r = await base.prepare('UPDATE demandes SET compte_id = ?1, en_attente = ?2, contact = ?3, maj_le = ?4 WHERE id = ?5 AND compte_id IS NULL RETURNING *')
    .bind(compte.id, enAttente, JSON.stringify(contact), maintenant(), dem.id).first();
  if (!r) throw new Erreur(409, 'espace_existe');
  await journal(base, dem.id, 'espace_ouvert', 'agence', null);
  let mail = 'non';
  if (d.prevenir !== false) mail = await annoncer(ctx, r, mailOuverture(), 'ouverture');
  return json(200, { demande: await ligneDossier(env, dem.id), mail });
}

async function adminSupprimerDemande({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const d = await corps(request, 500);
  const id = entier(d.id, 1, 1e12, { requis: true, nom: 'id' });
  const base = await db(env);
  const dem = await base.prepare('SELECT id, reference FROM demandes WHERE id = ?1').bind(id).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  await supprimerFichiersDe(env, [id]);
  await effacerSuivi(base, [id]);
  await base.prepare('DELETE FROM demandes WHERE id = ?1').bind(id).run();
  await noterAgence(env, moiAdmin, 'demande_supprimee', { reference: dem.reference });
  return json(200, { ok: true });
}

async function adminSupprimerCompte({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const d = await corps(request, 500);
  const id = entier(d.id, 1, 1e12, { requis: true, nom: 'id' });
  if (id === moiAdmin.id) throw new Erreur(400, 'soi_meme');
  const c = await (await db(env)).prepare('SELECT id, email FROM comptes WHERE id = ?1').bind(id).first();
  if (!c) throw new Erreur(404, 'introuvable');
  // un compte de l'agence ne s'efface pas depuis l'espace agence (on se priverait d'accès par erreur)
  if (admins(env).includes(String(c.email).toLowerCase())) throw new Erreur(400, 'compte_agence');
  const n = (await (await db(env)).prepare('SELECT COUNT(*) AS n FROM demandes WHERE compte_id = ?1').bind(id).first()).n;
  await effacerCompte(env, id);
  await noterAgence(env, moiAdmin, 'compte_supprime', { compte: id, demandes: n });
  return json(200, { ok: true });
}

/* ---------------------- Journal de l'agence ----------------------
   Qui, dans l'agence, a exporté, supprimé, fabriqué un lien de connexion ou changé un réglage, et quand (RGPD :
   traçabilité des accès aux données). Table journal_agence : migration functions/migrations/2026-10-18-admin.sql.
   Tant qu'elle n'est pas créée, rien n'est noté et rien ne casse. Jamais de mot de passe ni de lien dans le détail. */
async function noterAgence(env, compte, action, detail) {
  if (!compte || !estAdmin(compte, env)) return;
  try {
    await (await db(env)).prepare('INSERT INTO journal_agence (par, action, detail, cree_le) VALUES (?1, ?2, ?3, ?4)')
      .bind(compte.email, action, detail ? JSON.stringify(detail) : null, maintenant()).run();
  } catch (e) { /* table pas encore créée : migration à appliquer */ }
}

async function adminJournalAgence({ request, env }) {
  await exigerAdmin(request, env);
  try {
    const r = await (await db(env)).prepare('SELECT par, action, detail, cree_le FROM journal_agence ORDER BY id DESC LIMIT 200').all();
    return json(200, { actif: true, journal: r.results.map((l) => ({ ...l, detail: l.detail ? lireJson(l.detail) : null })) });
  } catch (e) {
    return json(200, { actif: false, journal: [] });
  }
}

/* Lien à transmettre au client (WhatsApp, SMS, e-mail) : connexion directe, ou choix d'un nouveau mot de passe. 24 h ;
   7 jours pour le lien d'un dossier (jours: 7), comme les liens des e-mails de suivi : le vendeur ne lit pas toujours
   son téléphone dans la journée. */
async function adminLien({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const d = await corps(request, 500);
  const id = entier(d.id, 1, 1e12, { requis: true, nom: 'id' });
  const type = d.type === 'reinit' ? 'reinit' : 'acces';
  const c = await (await db(env)).prepare('SELECT id, email FROM comptes WHERE id = ?1').bind(id).first();
  if (!c) throw new Erreur(404, 'introuvable');
  // jamais de lien « à transmettre » vers un compte de l'agence : il ouvrirait l'espace agence à qui le reçoit
  if (admins(env).includes(String(c.email).toLowerCase())) throw new Erreur(400, 'compte_agence');
  const jours = type === 'acces' && Number(d.jours) === 7 ? 7 : 1;
  const t = await nouveauJeton(env, id, type, jours * 24 * 3600, { garder: jours === 7 });
  // préparé depuis un dossier : noté à son journal (« dernière trace »)
  if (d.demande != null) {
    const base = await db(env);
    const dem = await base.prepare('SELECT id FROM demandes WHERE id = ?1 AND compte_id = ?2').bind(entier(d.demande, 1, 1e12, { nom: 'demande' }), id).first();
    if (dem) await journal(base, dem.id, 'lien_espace', 'agence', { jours });
  }
  await noterAgence(env, moiAdmin, 'lien_fabrique', { compte: id, type, jours });
  return json(200, { type, jours, lien: `${new URL(request.url).origin}/mon-espace/?${type === 'reinit' ? 'reinit' : 'lien'}=${t}` });
}

async function adminFlux({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const cle = jeton();
  await (await db(env)).prepare("INSERT INTO reglages (cle, valeur) VALUES ('flux', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1").bind(await sha256(cle)).run();
  await noterAgence(env, moiAdmin, 'cle_flux', null);
  const adresse = `${new URL(request.url).origin}/api/espace/flux/site.csv?cle=${cle}`;
  const promesses = adresse.replace('/flux/site.csv', '/flux/promesses.csv');
  return json(200, { adresse, formule: `=IMPORTDATA("${adresse}")`, promesses, formule_promesses: `=IMPORTDATA("${promesses}")` });
}

const csvCase = (v, sep) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^\+\d[\d ]+$/.test(s)) s = "'" + s;   // pas de formule dans le tableur
  return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (lignes, sep) => lignes.map((l) => l.map((v) => csvCase(v, sep)).join(sep)).join('\r\n');

const LIBELLES = {
  delai: { asap: 'Dès que possible', '6mois': 'Dans les 6 mois', plus6mois: 'Dans plus de 6 mois', nsp: 'Ne sait pas encore', aucun: 'Pas de projet de vente' },
  etat: { travaux: 'Travaux importants', rafraichir: 'Quelques travaux', bon: 'Bon état', neuf: 'Refait à neuf' },
  epoque: { avant1948: 'Avant 1948', '1948-1974': '1948 – 1974', '1975-2000': '1975 – 2000', '2001-2012': '2001 – 2012', apres2012: 'Après 2012', nsp: 'Ne sait pas' },
  autre_type: { commerce: 'Fonds de commerce', murs: 'Murs commerciaux', immeuble: 'Immeuble', terrain: 'Terrain', autre: 'Autre', rdv: 'Rendez-vous d\'estimation', visite_bien: 'Visite d\'un bien à vendre' },
};
const euros = (n) => (n == null ? '' : Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' €');
const typeLibelle = (rep) => (rep.type === 'autre' ? LIBELLES.autre_type[rep.autre_type] || 'Autre' : rep.type === 'maison' ? 'Maison' : 'Appartement');
const rayonLibelle = (r) => (r >= 1000 ? (r / 1000).toLocaleString('fr-FR') + ' km' : r + ' m');
const jourFr = (iso) => { const [a, m, j] = String(iso || '').slice(0, 10).split('-'); return a && m && j ? `${j}/${m}/${a}` : ''; };
const moisFr = (iso) => { try { return new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return ''; } };

async function adminExport({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const p = new URL(request.url).searchParams;
  const quoi = p.get('quoi') === 'comptes' ? 'comptes' : 'demandes';
  await noterAgence(env, moiAdmin, 'export', { quoi, site: p.get('site') || '', statut: p.get('statut') || '' });
  const base = await db(env);
  let lignes;
  if (quoi === 'comptes') {
    const r = await base.prepare('SELECT id, cree_le, email, civilite, prenom, nom, telephone, verifie, source, derniere_connexion FROM comptes ORDER BY cree_le DESC').all();
    lignes = [['id', 'créé le', 'e-mail', 'civilité', 'prénom', 'nom', 'téléphone', 'e-mail vérifié', 'site', 'dernière connexion'],
      ...r.results.map((c) => [c.id, c.cree_le, c.email, c.civilite, c.prenom, c.nom, c.telephone, c.verifie ? 'oui' : 'non', siteDe(c.source), c.derniere_connexion])];
  } else {
    const r = await base.prepare('SELECT * FROM demandes ORDER BY cree_le DESC').all();
    const fSite = p.get('site'), fStatut = p.get('statut');
    lignes = [['référence', 'reçue le', 'site', 'statut', 'rappeler avant', 'civilité', 'prénom', 'nom', 'e-mail', 'téléphone', 'type', 'adresse', 'code postal', 'commune',
      'surface', 'pièces', 'chambres', 'étage', 'état', 'époque', 'terrain', 'prix idéal', 'délai', 'fourchette basse', 'fourchette haute', 'prix m²', 'comparables', 'rayon (m)', 'données du', 'notes', 'réponses (JSON)']];
    for (const d of r.results) {
      if (fSite && siteDe(d.source) !== fSite) continue;
      if (fStatut && d.statut !== fStatut) continue;
      const c = lireJson(d.contact);
      const q = lireJson(d.reponses);
      lignes.push([d.reference, d.cree_le, siteDe(d.source), STATUTS[d.statut] || d.statut, d.rappel_le, c.civilite, c.prenom, c.nom, c.email, c.telephone, typeLibelle(q), d.adresse, d.code_postal, d.commune,
        q.surface, q.pieces, q.chambres, q.etage, LIBELLES.etat[q.etat], LIBELLES.epoque[q.epoque], q.terrain, q.prix_ideal, LIBELLES.delai[q.delai], d.prix_bas, d.prix_haut, d.prix_m2, d.comparables, d.rayon, d.donnees_du, d.notes, d.reponses]);
    }
  }
  return new Response('﻿' + csv(lignes, ';'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
      'Content-Disposition': `attachment; filename="${quoi}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

/* ---------------------- Flux pour le Google Sheet « Relance leads », onglet « Site » ----------------------
   =IMPORTDATA("https://…/api/espace/flux/site.csv?cle=…") en A1 : Google relit l'adresse environ toutes les heures.
   Une ligne par demande, de la plus ancienne à la plus récente (les lignes ne bougent pas quand une demande arrive). */
const STATUTS_SHEET = {
  recue: 'nouvelle', appele: 'appelé', visite: 'visite prévue', avis: 'avis envoyé', mandat: 'mandat signé', annonce: 'annonce en ligne',
  visites: 'visites en cours', offre: 'offre reçue', compromis: 'compromis signé', acte: 'acte signé', pause: 'pas maintenant', close: 'perdu',
};

function telephoneLisible(t) {
  const s = String(t || '').trim();
  const c = s.replace(/[^\d+]/g, '');
  if (/^0\d{9}$/.test(c)) return c.replace(/(\d{2})(?=\d)/g, '$1 ');                       // 06 12 34 56 78
  if (/^\+33\d{9}$/.test(c)) return '+33 ' + c[3] + ' ' + c.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ');
  return s;
}

/* Prochaine action, telle qu'elle s'écrit dans le tableau : « Appeler — avant le 08/10 à 10 h 15 ». */
const echeanceFr = (iso) => { const p = paris(new Date(iso)); return `${String(p.j).padStart(2, '0')}/${String(p.m).padStart(2, '0')} à ${heureFr(iso)}`; };
function actionSheet(d, visite, offres) {
  const a = prochaineAction(d, visite, new Date(), offres || {});
  if (!a.texte) return '';
  return a.echeance ? `${a.texte} — ${a.rdv ? 'le' : 'avant le'} ${echeanceFr(a.echeance)}${a.retard ? ' (en retard)' : ''}` : a.texte;
}

async function flux({ request, env }) {
  const url = new URL(request.url);
  await limiter(env, 'flux:' + ip(request), 120, 3600);
  if (!(await cleValide(env, url.searchParams.get('cle')))) throw new Erreur(403, 'interdit');
  const r = await (await db(env)).prepare('SELECT * FROM demandes ORDER BY id ASC').all();
  const visites = await visitesDe(await db(env), null);
  const offres = await etatOffres(await db(env));
  const lignes = [['date', 'site', 'civilité', 'prénom', 'nom', 'téléphone', 'e-mail', 'adresse du bien', 'type', 'surface', 'fourchette', 'délai de vente', 'prix idéal', 'statut', 'prochaine action', 'notes', 'référence']];
  for (const d of r.results) {
    const c = lireJson(d.contact);
    if (adresseDeTest(c.email)) continue;                       // les essais ne vont jamais dans le tableau
    const q = lireJson(d.reponses);
    const quand = new Date(d.cree_le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
    lignes.push([
      quand, siteDe(d.source), c.civilite || '', c.prenom || '', c.nom || '', telephoneLisible(c.telephone), c.email || '', d.adresse || '',
      typeLibelle(q), q.surface ? `${q.surface} m²` : '',
      d.prix_bas ? `${euros(d.prix_bas)} – ${euros(d.prix_haut)}` : q.origine === 'agence' ? 'dossier ouvert par l\'agence' : 'pas de fourchette (rappel)',
      LIBELLES.delai[q.delai] || '', q.prix_ideal ? euros(q.prix_ideal) : '',
      STATUTS_SHEET[d.statut] || d.statut, actionSheet(d, visites.get(d.id), offres.get(d.id)),
      [d.suspect ? 'Robot possible : à vérifier.' : '', d.raison ? `Raison : ${d.raison}.` : '', d.notes || ''].filter(Boolean).join(' '), d.reference,
    ]);
  }
  const tsv = url.searchParams.get('format') === 'tsv';
  return new Response(tsv ? lignes.map((l) => l.map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n') : csv(lignes, ','), {
    headers: { 'Content-Type': `${tsv ? 'text/tab-separated-values' : 'text/csv'}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

/* ------------------------- E-mails ------------------------- */

function fiche(rep) {
  const L = [];
  const add = (k, v) => { if (v !== '' && v != null && v !== false) L.push([k, v === true ? 'oui' : String(v)]); };
  add('Type', typeLibelle(rep));
  add('Adresse', rep.adresse);
  add('Surface', rep.surface ? rep.surface + ' m²' : '');
  add('Pièces', rep.pieces); add('Chambres', rep.chambres);
  if (rep.type === 'appartement') {
    add('Étage', rep.etage === 0 ? 'Rez-de-chaussée' : rep.etage);
    add("Étages de l'immeuble", rep.etages_immeuble);
  }
  if (rep.type === 'maison') { add('Terrain', rep.terrain != null ? rep.terrain + ' m²' : ''); add('Niveaux', rep.niveaux); }
  add('Époque', LIBELLES.epoque[rep.epoque]); add('État', LIBELLES.etat[rep.etat]);
  const sp = ['ascenseur', 'balcon', 'terrasse', 'cave', 'gardien', 'parking', 'parking_box', 'plain_pied', 'piscine', 'garage']
    .filter((k) => rep[k]).map((k) => ({ parking_box: 'garage ou box', plain_pied: 'plain-pied' }[k] || k));
  add('Atouts', sp.join(', '));
  add('Prix idéal', rep.prix_ideal ? euros(rep.prix_ideal) : '');
  add('Délai', LIBELLES.delai[rep.delai]);
  add('Message', rep.message);
  return L;
}

/* Alerte immédiate à l'agence : fiche complète, fourchette, bouton appeler, lien vers la demande dans l'admin. */
async function notifier(env, request, ref, rep, c, res, lieu, suspect, { agenda = false, creeLe = null, secours = false } = {}) {
  if (!mailPossible(env)) { await noterAlerte(env, { quand: maintenant(), destinataires: destinatairesAlerte(env).length, partis: 0, voies: [], erreurs: ['aucun service d\'envoi relié au site'] }); return 0; }
  const nom = [c.civilite, c.prenom, c.nom].filter(Boolean).join(' ');
  const fourchette = res.fourchette ? `${euros(res.bas)} – ${euros(res.haut)} (${res.comparables} ventes, rayon ${rayonLibelle(res.rayon)})` : res.raison === 'calcul' ? "Hors Côte-d'Or : fourchette calculée dans la foulée sur les ventes DVF de sa commune, à voir dans l'espace agence" : 'Pas de fourchette automatique : rappel promis au plus vite';
  const lignes = [['Contact', nom], ['Téléphone', c.telephone], ['E-mail', c.email], ['Fourchette', fourchette], ...fiche(rep), ['Site', lieu === 'gravelin' ? 'gravelin-immo.com' : 'shawez-immo.com']];
  if (suspect) lignes.unshift(['À vérifier', 'Robot possible (formulaire rempli trop vite ou champ caché rempli)']);
  if (agenda && !secours) lignes.push(['Estimation complète', 'Le PDF suit dans un second message, sous le même sujet']);
  // Pages d'atterrissage des vidéos pub : la campagne et le tri sont dans l'alerte ; l'agenda ne reçoit que les vendeurs sérieux.
  const campagne = campagneDe(rep.attribution && rep.attribution.origine);
  const serieux = campagne ? qualifie(rep) : null;
  if (campagne) lignes.unshift(['Provenance', `${campagne.nom} : ${serieux ? 'VENDEUR SÉRIEUX' : 'pas qualifié (pas de rappel dans l\'agenda)'}${texteQualif(rep) ? ' · ' + texteQualif(rep) : ''}`]);
  if (campagne && !serieux) agenda = false;
  const tel = 'tel:' + c.telephone.replace(/[^\d+]/g, '');
  const admin = new URL('/admin/?q=' + encodeURIComponent(ref), request.url).toString();
  // rappel pour l'agenda : tout de suite en journée, sinon à 9 h le prochain jour ouvré
  const quand = agenda ? creneauRappel(new Date()) : null;
  const rappel = quand ? {
    titre: `${campagne ? '★ ' : ''}Rappeler ${[c.prenom, c.nom].filter(Boolean).join(' ')} : estimation ${rep.commune || ''}${res.fourchette ? ` (${euros(res.bas)} à ${euros(res.haut)})` : ''}`.replace(/\s+/g, ' ').trim(),
    description: texteRappel({
      contact: [nom, c.telephone, c.email].filter(Boolean).join('\n'),
      origine: `${campagne ? `${campagne.nom} → page « En savoir plus ».\n${texteQualif(rep)}\n` : ''}Estimation en ligne sur shawez-immo.com${creeLe ? `, ${quandFr(creeLe)}` : ''}.\nRéférence ${ref}.${LIBELLES.delai[rep.delai] ? `\nSon projet de vente : ${LIBELLES.delai[rep.delai].toLowerCase()}.` : ''}${rep.prix_ideal ? `\nPrix en tête : ${euros(rep.prix_ideal)}.` : ''}`,
      bien: fiche(rep).filter(([k]) => !['Prix idéal', 'Délai', 'Message'].includes(k)).map(([k, v]) => `${k} : ${v}`).join('\n') + (rep.message ? `\nSon message : ${rep.message}` : ''),
      estimation: res.fourchette ? `${euros(res.bas)} à ${euros(res.haut)}, soit environ ${euros(res.prix_m2)} le m².\n${res.comparables} ventes comparables, à moins de ${rayonLibelle(res.rayon)}.`
        : res.raison === 'calcul' ? 'Fourchette en cours de calcul sur les ventes de sa commune : elle est dans le dossier et dans le PDF.'
          : 'Pas de fourchette automatique : la valeur est à étudier.',
      aDire: [campagne ? 'Il vient de la vidéo : il vous a déjà vu, parlez-lui comme à quelqu\'un qui vous connaît.' : '', rep.qualif && (rep.qualif.statut === 'agence' || rep.qualif.statut === 'seul') ? 'Bien déjà en vente : demander depuis quand, le prix affiché, le nombre de visites et d\'offres, puis proposer le second avis sur place.' : '', 'Proposer la visite d\'estimation, offerte, sous 48 heures.',
        rep.prix_ideal && res.fourchette && rep.prix_ideal > res.haut ? `Son prix en tête dépasse le haut de la fourchette de ${euros(rep.prix_ideal - res.haut)} : en parler.` : '',
        !res.fourchette && res.raison !== 'calcul' ? 'Pas de chiffre envoyé : annoncer que la valeur se donne après la visite.' : ''],
      liens: secours ? ['Cette demande n\'existe que dans l\'e-mail reçu, la base du site ne répondait pas.'] : [`Dossier : ${admin}`, 'Estimation complète en PDF : dans le dossier, et dans le second e-mail reçu.'],
    }),
  } : null;
  if (secours) lignes.unshift(LIGNE_SECOURS);
  const html = gabarit(`${rep.commune || 'Nouvelle estimation'} — ${nom}`, `
<tr><td style="padding:4px 24px 12px;">${bouton(tel, 'Appeler ' + (c.prenom || ''), true, lieu)}${bouton('mailto:' + c.email + '?subject=' + encodeURIComponent('Votre estimation ' + ref), 'Répondre', false, lieu)}</td></tr>
<tr><td style="padding:0 24px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45;">
${lignes.map(([k, v]) => `<tr><td style="padding:7px 12px 7px 0;color:#6B655C;border-bottom:1px solid #ECE8E0;vertical-align:top;width:38%;">${esc(k)}</td><td style="padding:7px 0;border-bottom:1px solid #ECE8E0;">${esc(v)}</td></tr>`).join('')}
</table></td></tr>
<tr><td style="padding:12px 24px 8px;font-size:13px;color:#6B655C;">Référence ${esc(ref)}${secours ? '' : ` · <a href="${esc(admin)}" style="color:#8A6614;">ouvrir la demande dans l'espace agence</a>`}</td></tr>`, lieu);
  const text = `Nouvelle estimation ${ref}\n\n${lignes.map(([k, v]) => `${k} : ${v}`).join('\n')}\n\nAppeler : ${c.telephone}${secours ? '' : `\nAdmin : ${admin}`}`;
  const bilan = { quand: maintenant(), destinataires: 0, partis: 0, voies: [], erreurs: [] };
  for (const to of destinatairesAlerte(env)) {
    const detail = {};
    const ics = rappel ? invitation({ uid: `estimation-${ref}@shawez-immo.com`, titre: rappel.titre, description: rappel.description, lieu: rep.adresse || '', debut: quand.debut, fin: quand.fin, organisateur: env.MAIL_FROM || 'estimation@shawez-immo.com', destinataire: to }) : null;
    const ok = await envoyer(env, { to, subject: `${suspect ? '[à vérifier] ' : ''}${sujetAlerte(rep, c)}`, text, html, replyTo: c.email, agenda: ics }, detail);
    bilan.destinataires++;
    if (ok) { bilan.partis++; if (!bilan.voies.includes(detail.voie)) bilan.voies.push(detail.voie); }
    else bilan.erreurs.push(sansAdresses([detail.resend, detail.email, detail.mailer, detail.raison].filter(Boolean).join(' · ')).slice(0, 300));
  }
  await noterAlerte(env, bilan);
  return bilan.partis;
}

const prefixeCampagne = (rep) => { const k = campagneDe(rep && rep.attribution && rep.attribution.origine); return k ? (qualifie(rep) ? '[PUB ★ sérieux] ' : '[pub, non qualifié] ') : ''; };
const sujetAlerte = (rep, c) => `${prefixeCampagne(rep)}Estimation ${rep.commune || ''} — ${[c.civilite, c.prenom, c.nom].filter(Boolean).join(' ')} — ${c.telephone}`;

/* L'estimation complète en PDF, pour l'agence : un second message, quelques secondes après l'alerte et sous le même
   sujet (même fil dans la boîte). Il dit aussi si le client a reçu la sienne. Rend le nombre de messages partis. */
async function notifierPdf(env, request, dem, rep, c, res, { pieces = [], pdf = null, mailClient = null } = {}) {
  if (!mailPossible(env) || (!pieces.length && !pdf)) return 0;
  const nom = [c.civilite, c.prenom, c.nom].filter(Boolean).join(' ');
  const admin = new URL('/admin/?q=' + encodeURIComponent(dem.reference), request.url).toString();
  const lignes = [
    ['Estimation complète', pieces.length ? 'PDF joint à ce message, rangé dans le dossier et dans l\'espace du vendeur' : 'PDF rangé dans le dossier et dans l\'espace du vendeur, à ouvrir par le bouton ci-dessous'],
    ['Fourchette', res.fourchette ? `${euros(res.bas)} – ${euros(res.haut)}` : 'Pas de fourchette automatique'],
    ['E-mail au client', mailClient === 'envoye' ? (pieces.length ? 'Parti, avec le PDF' : 'Parti, avec le lien vers son PDF') : 'Pas parti : le site ne peut pas encore écrire à cette adresse'],
  ];
  const html = gabarit(`Estimation complète — ${nom}`, `
${pieces.length || !pdf ? '' : `<tr><td style="padding:4px 24px 8px;">${bouton(pdf, 'Ouvrir le PDF', true, dem.source)}</td></tr>`}
<tr><td style="padding:4px 24px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45;">
${lignes.map(([k, v]) => `<tr><td style="padding:7px 12px 7px 0;color:#6B655C;border-bottom:1px solid #ECE8E0;vertical-align:top;width:38%;">${esc(k)}</td><td style="padding:7px 0;border-bottom:1px solid #ECE8E0;">${esc(v)}</td></tr>`).join('')}
</table></td></tr>
<tr><td style="padding:12px 24px 8px;font-size:13px;color:#6B655C;">Référence ${esc(dem.reference)} · <a href="${esc(admin)}" style="color:#8A6614;">ouvrir la demande dans l'espace agence</a></td></tr>`, dem.source);
  const text = `Estimation complète ${dem.reference}\n\n${lignes.map(([k, v]) => `${k} : ${v}`).join('\n')}${pieces.length || !pdf ? '' : `\n\nLe PDF : ${pdf}`}\n\nAdmin : ${admin}`;
  let partis = 0;
  for (const to of destinatairesAlerte(env)) {
    if (await envoyer(env, { to, subject: sujetAlerte(rep, c), text, html, replyTo: c.email, pieces })) partis++;
  }
  return partis;
}

const sansAdresses = (t) => String(t || '').replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, '(adresse)');
async function noterAlerte(env, bilan) {
  try {
    await (await db(env)).prepare("INSERT INTO reglages (cle, valeur) VALUES ('alerte', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1").bind(JSON.stringify(bilan)).run();
  } catch (e) { console.log('bilan alerte', e && e.message); }
}

/* E-mail immédiat au client : sa fourchette, les ventes utilisées, la suite, le lien vers son espace. */
async function mailResultat(env, request, compte, ref, rep, c, res, lieu, { pieces = [], pdf = null, relais = false, visite = null } = {}) {
  const lien = relais ? '' : await lienConnexion(env, request, compte.id);
  const espace = `${new URL(request.url).origin}/mon-espace/`;
  const bien = rep.type === 'maison' ? 'votre maison' : rep.type === 'appartement' ? 'votre appartement' : 'votre bien';
  // Écrit comme Shawez parle à un vendeur : des phrases courtes, pas de parenthèses, rien d'administratif.
  let sujet, lignes, joint;
  if (res.fourchette) {
    sujet = `Votre estimation : ${euros(res.bas)} – ${euros(res.haut)}`;
    lignes = [
      `Je suis parti de ${res.comparables} ventes réelles autour de chez vous, dans un rayon de ${rayonLibelle(res.rayon)}. Ce sont les prix signés chez le notaire et publiés par l'État${res.donnees_du ? ', à jour de ' + moisFr(res.donnees_du) : ''}.`,
      'C\'est une fourchette indicative, à confirmer par une visite. Le calcul ne voit ni la lumière ni l\'état du bien, et c\'est souvent là que le prix se joue.',
    ];
    joint = pieces.length ? 'Tout le détail est dans le PDF joint, avec les ventes une par une et ce qu\'il vous reste une fois les honoraires déduits.'
      : 'Tout le détail est dans votre estimation complète en PDF, avec les ventes une par une et ce qu\'il vous reste une fois les honoraires déduits.';
  } else {
    sujet = 'Votre demande d\'estimation est bien arrivée';
    lignes = [res.raison === 'type' ? 'Ce type de bien ne se calcule pas en ligne. Je regarde votre dossier moi-même et je vous rappelle au plus vite.'
      : res.raison === 'sans_dvf' ? 'Dans votre secteur, l\'État ne publie pas les prix des ventes, alors je ne vous donne pas un chiffre au hasard. J\'étudie votre bien moi-même et je vous rappelle au plus vite.'
        : res.raison === 'donnees_indisponibles' || res.raison === 'donnees_absentes' ? 'Les ventes de votre commune n\'ont pas pu être lues aujourd\'hui. Je reprends le calcul moi-même et je vous rappelle au plus vite avec une première fourchette.'
          : 'Il n\'y a pas eu assez de ventes comparables autour de chez vous pour un chiffre fiable, alors je ne vous en donne pas au hasard. J\'étudie votre bien moi-même et je vous rappelle au plus vite.'];
    joint = pieces.length ? 'Le récapitulatif de votre demande est dans le PDF joint, avec la suite étape par étape.'
      : 'Le récapitulatif de votre demande est prêt en PDF, avec la suite étape par étape.';
  }
  // sans pièce jointe possible, le PDF s'ouvre par un lien : la phrase le dit, le lien la suit
  const parLien = !pieces.length && !!pdf;
  if (pieces.length || parLien) lignes.splice(1, 0, joint);
  const enTexte = (l) => (parLien && l === joint ? `${l} ${res.fourchette ? 'Elle' : 'Il'} s'ouvre ici :\n${pdf}` : l);
  const ouverture = res.fourchette ? `Voici la première estimation de ${bien}, ${rep.adresse}.` : `J'ai bien reçu votre demande pour ${bien}, ${rep.adresse}.`;
  const prix = res.fourchette ? `${euros(res.bas)} – ${euros(res.haut)}` : '';
  const suiteSeule = res.fourchette
    ? 'Je vous appelle pour en parler. Si vous le souhaitez, je passe voir le bien, c\'est offert et sans engagement, puis je vous remets un avis de valeur détaillé, par écrit.'
    : 'Si vous le souhaitez, je passe voir le bien, c\'est offert et sans engagement, puis je vous remets un avis de valeur détaillé, par écrit.';
  // le créneau de la visite se choisit d'un toucher, sans rien retaper (page /visite/ du dossier)
  const suite = visite ? `${suiteSeule}\n\nPour choisir tout de suite le moment de la visite :\n${visite}` : suiteSeule;
  // Le même texte, sans lien vers l'espace (sans e-mail du site, le client n'y recevrait pas son lien de connexion) :
  // gardé au journal quand le site ne peut pas écrire à cette adresse, pour qu'il parte tel quel depuis la boîte de
  // l'agence (aucune phrase à réécrire, aucun chiffre à recopier).
  if (relais) {
    return {
      a: c.email, sujet,
      texte: `Bonjour ${c.prenom},\n\n${ouverture}\n\n${prix ? `${prix}\nSoit environ ${euros(res.prix_m2)} le m².\n\n` : ''}${lignes.map(enTexte).join('\n\n')}\n\n${suite}\n\nRéférence ${ref}\n\nShawez\n07 67 57 92 28`,
    };
  }
  return envoyer(env, {
    to: c.email,
    subject: sujet,
    replyTo: 'shawez@gravelin-immo.com',
    pieces,
    text: `Bonjour ${c.prenom},\n\n${ouverture}\n\n${prix ? `${prix}\nSoit environ ${euros(res.prix_m2)} le m².\n\n` : ''}${lignes.map(enTexte).join('\n\n')}\n\n${suite}\n\nVotre espace, avec l'estimation, l'avancement et vos documents :\n${lien}\nCe lien est valable 30 minutes. Passé ce délai, demandez-en un nouveau sur ${espace}\n\nRéférence ${ref}\n\n${SIGNATURE}`,
    html: gabarit(res.fourchette ? 'Votre estimation' : 'Votre demande est bien arrivée',
      paragraphe(`Bonjour ${esc(c.prenom)},<br>${esc(ouverture)}`)
      + (prix ? `<tr><td style="padding:4px 24px 0;font-size:28px;line-height:1.2;font-weight:bold;">${esc(prix)}</td></tr>` + paragraphe(`Soit environ ${esc(euros(res.prix_m2))} le m².`) : '')
      + lignes.map((l) => paragraphe(l === joint ? `<b>${esc(l)}</b>` : esc(l)) + (parLien && l === joint ? `<tr><td style="padding:0 24px 8px;">${bouton(pdf, 'Ouvrir mon estimation complète', true, lieu)}</td></tr>` : '')).join('') + paragraphe(esc(suiteSeule))
      + `<tr><td style="padding:0 24px 8px;">${visite ? bouton(visite, 'Choisir mon créneau de visite', true, lieu) : ''}${bouton(lien, 'Ouvrir mon espace', !visite, lieu)}${bouton('tel:+33767579228', 'Appeler Shawez', false, lieu)}</td></tr>`
      + paragraphe(`<span style="font-size:14px;color:#6B655C;">Le bouton « Ouvrir mon espace » est valable 30 minutes. Passé ce délai, demandez un nouveau lien sur <a href="${esc(espace)}" style="color:inherit;">la page Mon espace</a>. Référence ${esc(ref)}.</span><br><br>${SIGNATURE_HTML}`), lieu),
  });
}

/* =====================================================================================================
   SYSTÈME PARFAIT — étape 2 : les 10 statuts, la visite d'estimation réservable, l'avis de valeur
   ===================================================================================================== */

const avant = (statut, repere) => {
  const i = PARCOURS.indexOf(statut);
  return i === -1 || i < PARCOURS.indexOf(repere);       // « pause » et « close » comptent comme avant : le dossier reprend
};

/* Journal d'un dossier : tout ce qui s'y passe, avec la date (c'est lui qui mesure les promesses). */
async function journal(base, demandeId, type, par, detail, de = null, vers = null) {
  await base.prepare('INSERT INTO evenements (demande_id, type, de, vers, detail, par, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(demandeId, type, de, vers, detail ? JSON.stringify(detail) : null, par, maintenant()).run();
}

async function effacerSuivi(base, ids) {
  for (const id of ids) {
    await base.batch([
      base.prepare('DELETE FROM evenements WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM visites WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM avis WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM comptes_rendus WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM offres WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM notaires WHERE demande_id = ?1').bind(id),
      base.prepare('DELETE FROM courriers WHERE demande_id = ?1').bind(id),
    ]);
  }
}

/* La visite en cours de chaque demande (la dernière créée). ids = null : toutes. */
async function visitesDe(base, ids) {
  const m = new Map();
  if (ids && !ids.length) return m;
  const r = ids && ids.length <= 90
    ? await base.prepare(`SELECT * FROM visites WHERE demande_id IN (${ids.map((_, i) => `?${i + 1}`).join(',')}) ORDER BY id`).bind(...ids).all()
    : await base.prepare('SELECT * FROM visites ORDER BY id').all();
  for (const v of r.results) m.set(v.demande_id, v);
  return m;
}

/* Date à laquelle chaque statut a été atteint pour la première fois (frise du vendeur). */
async function datesStatuts(base, ids) {
  const m = new Map();
  if (!ids.length) return m;
  const r = ids.length <= 90
    ? await base.prepare(`SELECT demande_id, vers, MIN(cree_le) AS le FROM evenements WHERE type = 'statut' AND demande_id IN (${ids.map((_, i) => `?${i + 1}`).join(',')}) GROUP BY demande_id, vers`).bind(...ids).all()
    : await base.prepare("SELECT demande_id, vers, MIN(cree_le) AS le FROM evenements WHERE type = 'statut' GROUP BY demande_id, vers").all();
  for (const e of r.results) { if (!m.has(e.demande_id)) m.set(e.demande_id, {}); m.get(e.demande_id)[e.vers] = e.le; }
  return m;
}

async function dernieresTraces(base) {
  const r = await base.prepare('SELECT e.demande_id, e.type, e.vers, e.par, e.cree_le FROM evenements e JOIN (SELECT demande_id, MAX(id) AS m FROM evenements GROUP BY demande_id) x ON x.m = e.id').all();
  return new Map(r.results.map((e) => [e.demande_id, { type: e.type, vers: e.vers, par: e.par, le: e.cree_le }]));
}

const visitePublique = (v) => (v && v.etat !== 'annulee' ? { etat: v.etat, creneaux: lireCreneaux(v), debut: v.debut || null, duree: v.duree, demandee_le: v.demandee_le || null, fixee_le: v.fixee_le || null } : null);

/* Ce que le vendeur voit de l'avancement : la frise des 10 étapes, la prochaine étape, sa visite. */
function suiviVendeur(d, visite, dates = {}, offres = {}) {
  const v = visitePublique(visite);
  return {
    parcours: frise(d.statut, { ...dates, recue: d.cree_le }),
    suite: suiteVendeur(d, visite, 'Shawez', offres),
    visite: v,
    // il peut choisir (ou déplacer) son créneau tant que l'avis de valeur n'est pas parti
    visite_possible: ['recue', 'appele', 'visite'].includes(d.statut),
  };
}

/* Ce que l'agence voit d'une demande. */
function vueAgence(d, visite, offres = {}) {
  const v = visitePublique(visite);
  const c = lireJson(d.contact);
  return {
    ...demandePublique(d, STATUTS), site: siteDe(d.source), notes: d.notes, rappel_le: d.rappel_le || '', raison: d.raison || '',
    suspect: !!d.suspect, en_attente: !!d.en_attente, statut_le: d.statut_le || null,
    action: prochaineAction(d, visite, new Date(), offres),
    visite: v && { ...v, agenda: v.debut ? lienAgenda({
      debut: v.debut, duree: v.duree, titre: `Visite d'estimation avec ${[c.civilite, c.prenom, c.nom].filter(Boolean).join(' ')}`.trim(),
      lieu: d.adresse || '', details: `${c.telephone || ''} · ${c.email || ''} · réf. ${d.reference}`,
    }) : null },
  };
}

/* ---------------------- Changement de statut : base, journal, e-mail au vendeur ---------------------- */

async function changerStatut(ctx, demande, vers, { par = 'agence', prevenir = true, raison } = {}) {
  const { env } = ctx;
  const base = await db(env);
  const de = demande.statut;
  const t = maintenant();
  const r = await base.prepare('UPDATE demandes SET statut = ?1, maj_le = ?2, statut_le = ?2 WHERE id = ?3 RETURNING *').bind(vers, t, demande.id).first();
  if (!r) throw new Erreur(404, 'introuvable');
  if (de !== vers) await journal(base, r.id, 'statut', par, raison ? { raison } : null, de, vers);
  r._mail = 'non';
  let visiteEnCours = false;
  if (de !== vers && prevenir && vers === 'appele') { const v = (await visitesDe(base, [r.id])).get(r.id); visiteEnCours = !!v && v.etat !== 'annulee'; }
  const contenu = de !== vers && prevenir ? mailStatut(vers, { bien: nomDuBien(r), visiteEnCours }) : null;
  if (contenu) r._mail = await annoncer(ctx, r, contenu, 'statut:' + vers);
  return r;
}

const nomDuBien = (d) => (d.type === 'maison' ? 'votre maison' : d.type === 'appartement' ? 'votre appartement' : 'votre bien');

/* E-mail court au vendeur, signé Shawez Ali, avec un lien qui ouvre son espace (7 jours, une seule fois).
   Rend « envoye » si un envoi est possible vers cette adresse (il part en tâche de fond), « differe » entre 21 h et 8 h
   (l'e-mail est gardé et part à 8 h : jamais d'e-mail le soir tard ni la nuit), sinon « indisponible ».
   Le journal garde la trace de ce qui est parti — ou non, et pourquoi.
   controle : { visite: <début> } pour un e-mail gardé qui n'a plus lieu d'être si la visite a bougé entre-temps. */
async function annoncer(ctx, demande, contenu, motif, controle = null) {
  const { env, request } = ctx;
  const base = await db(env);
  const compte = demande.compte_id ? await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(demande.compte_id).first() : null;
  const possible = !!compte && !demande.suspect && peutEcrire(env, compte.email);
  if (!possible) {
    await journal(base, demande.id, 'mail', 'systeme', { motif, sujet: contenu.sujet, envoye: false, raison: !compte ? 'sans_compte' : demande.suspect ? 'suspect' : adresseDeTest(compte.email) ? 'adresse_de_test' : 'email_clients_ferme' });
    return 'indisponible';
  }
  const origine = new URL(request.url).origin;
  if (motif === 'rappel_visite') {
    // Ne jamais différer un rappel « demain ». Attendre le vrai résultat du transport.
    if (!controle?.rappel || calme(ctx)) return 'indisponible';
    return await expedier(env, demande, compte, contenu, motif, origine, controle.rappel) ? 'envoye' : 'indisponible';
  }
  if (calme(ctx)) {
    await base.prepare('INSERT INTO courriers (demande_id, motif, contenu, origine, cree_le) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(demande.id, motif, JSON.stringify({ ...contenu, controle }), origine, maintenant()).run();
    await journal(base, demande.id, 'mail', 'systeme', { motif, sujet: contenu.sujet, envoye: false, raison: 'heures_calmes' });
    return 'differe';
  }
  ctx.waitUntil(expedier(env, demande, compte, contenu, motif, origine).catch((e) => console.log('annonce', e && e.message)));
  return 'envoye';
}

async function expedier(env, demande, compte, contenu, motif, origine, rappel = null) {
  const base = await db(env);
  const lieu = siteDe(demande.source);
  const jetonSuivi = await nouveauJeton(env, compte.id, 'suivi', 7 * 24 * 3600, { garder: true });
  const lien = `${origine}/mon-espace/?lien=${jetonSuivi}`;
  const bonjour = `Bonjour ${compte.prenom || ''}`.trim() + ',';
  const text = `${bonjour}\n\n${contenu.paragraphes.join('\n\n')}${contenu.plan ? `\nPlan d'accès : ${AGENCE.plan}` : ''}\n\n${contenu.bouton} :\n${lien}\n(lien valable 7 jours ; ensuite, demandez-en un nouveau sur ${origine}/mon-espace/)\n\n${SIGNATURE}`;
  const html = gabarit(contenu.titre,
    paragraphe(`${esc(bonjour)}<br>${contenu.paragraphes.map(esc).join('<br><br>')}${contenu.plan ? ` <a href="${esc(AGENCE.plan)}" style="color:inherit;">Plan d'accès</a>.` : ''}`)
    + `<tr><td style="padding:0 24px 8px;">${bouton(lien, contenu.bouton, true, lieu)}${bouton('tel:+33767579228', 'Appeler Shawez', false, lieu)}</td></tr>`
    + paragraphe(`<span style="font-size:14px;color:#6B655C;">Ce bouton est valable 7 jours. Référence ${esc(demande.reference)}.</span><br><br>${SIGNATURE_HTML}`), lieu);
  const detail = {};
  let cleUnique = '';
  if (rappel) {
    // Si l’agence a déplacé, annulé ou réattribué la visite pendant la préparation, ne pas envoyer.
    const valide = await base.prepare(`SELECT v.id FROM visites v JOIN demandes d ON d.id=v.demande_id
      JOIN comptes c ON c.id=d.compte_id
      WHERE v.id=?1 AND v.etat='fixee' AND v.debut=?2 AND v.fixee_le IS ?3 AND v.rappel_le IS NOT NULL
      AND d.id=?4 AND d.statut='visite' AND NOT d.suspect AND c.id=?5 AND c.email=?6
      AND NOT EXISTS (SELECT 1 FROM visites WHERE demande_id=d.id AND id>v.id)`)
      .bind(rappel.id, rappel.debut, rappel.fixee_le, demande.id, compte.id, compte.email).first();
    if (!valide) return false;
    cleUnique = `rappel-visite-${demande.id}-${Date.parse(rappel.debut)}`;
  }
  const ok = await envoyer(env, { to: compte.email, subject: contenu.sujet, replyTo: 'shawez@gravelin-immo.com', text, html }, detail, cleUnique);
  await journal(base, demande.id, 'mail', 'systeme', { motif, sujet: contenu.sujet, envoye: ok, voie: detail.voie || null,
    ...(rappel ? { debut: rappel.debut, raison: detail.raison || null } : {}) });
  return ok;
}

/* L'heure qui compte pour les heures calmes. Tests locaux (variable HORLOGE_TEST) : l'heure est donnée par la requête
   (en-tête X-Horloge-Test ou ?maintenant=) ; sans heure donnée, jamais d'heures calmes. */
function horloge(ctx) {
  if (String(ctx.env.HORLOGE_TEST || '') !== '1') return new Date();
  const brut = ctx.request.headers.get('X-Horloge-Test') || new URL(ctx.request.url).searchParams.get('maintenant') || '';
  const d = new Date(brut);
  return brut && !Number.isNaN(d.getTime()) ? d : null;
}
const calme = (ctx) => { const h = horloge(ctx); return !!h && heuresCalmes(h); };

/* Les e-mails gardés pendant les heures calmes partent à partir de 8 h, une seule fois chacun. */
async function courriersDus(ctx, now = new Date()) {
  if (heuresCalmes(now)) return 0;
  const { env } = ctx;
  const base = await db(env);
  const r = await base.prepare(SQL_COURRIERS_DUS).all();
  let n = 0;
  for (const c of r.results) {
    // on réserve l'envoi avant de le faire : deux passages en même temps n'en font qu'un
    const pris = await base.prepare('UPDATE courriers SET envoye_le = ?1 WHERE id = ?2 AND envoye_le IS NULL RETURNING id').bind(maintenant(), c.id).first();
    if (!pris) continue;
    // Un ancien rappel différé pourrait annoncer « demain » le jour même ou doubler le réveil.
    if (c.motif === 'rappel_visite') {
      await journal(base, c.demande_id, 'mail', 'systeme', { motif: c.motif, envoye: false, raison: 'perime' });
      continue;
    }
    const dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(c.demande_id).first();
    const compte = dem && dem.compte_id ? await base.prepare('SELECT * FROM comptes WHERE id = ?1').bind(dem.compte_id).first() : null;
    const contenu = lireJson(c.contenu);
    const ref = `courrier-${c.id}`;
    if (!dem || !compte || !peutEcrire(env, compte.email)) { enOmbre(ctx, base, 'courrier_vendeur', ref, dem, contenu, 'ne_part_pas', 'indisponible'); continue; }
    if (contenu.controle && contenu.controle.visite) {
      const v = (await visitesDe(base, [dem.id])).get(dem.id);
      if (!v || v.etat !== 'fixee' || v.debut !== contenu.controle.visite) {
        await journal(base, dem.id, 'mail', 'systeme', { motif: c.motif, sujet: contenu.sujet, envoye: false, raison: 'perime' });
        enOmbre(ctx, base, 'courrier_vendeur', ref, dem, contenu, 'ne_part_pas', 'perime');
        continue;
      }
    }
    enOmbre(ctx, base, 'courrier_vendeur', ref, dem, contenu, 'part');
    if (await expedier(env, dem, compte, contenu, c.motif, c.origine)) n++;
  }
  if (Math.random() < 0.05) await base.prepare(SQL_COURRIERS_NETTOYAGE).bind(new Date(now.getTime() - 30 * 86400000).toISOString()).run();
  return n;
}

/* ---------------------- Visite d'estimation ---------------------- */

async function creneauxDispo({ request, env }) {
  await limiter(env, 'cre:' + ip(request), 240, 3600);
  let rdv = null, base = null;
  try { base = await db(env); rdv = await reglage(base, 'rdv_url'); } catch (e) { /* base absente : les créneaux restent proposables */ }
  const { jours, agenda } = await creneauxLibres(base, new Date());
  return json(200, { duree: DUREE_VISITE, jours, rdv_url: rdv, agenda }, { 'Cache-Control': 'no-store' });
}

/* ---------------------- Rendez-vous en 2 clics (sans estimation) ----------------------
   Le visiteur choisit un créneau libre (1er clic), donne prénom, téléphone et adresse du bien, confirme (2e clic).
   La demande arrive dans /admin/ comme les autres (statut « Nouvelle », visite demandée sur ce créneau, à confirmer
   d'un clic), avec l'alerte à l'agence. Essais : prénom « TEST… » ou e-mail en @test.invalid → aucune alerte. */
const REF = () => `R-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
const essai = (contact) => adresseDeTest(contact.email) || /^test\b/i.test(contact.prenom || '');

async function rdvExpress(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 4000);
  await limiter(env, 'rdv:' + ip(request), 8, 3600);
  const robot = antiRobot(d);
  if (d.consentement !== true) throw new Erreur(400, 'champs', { champ: 'consentement' });
  const contact = {
    civilite: '',
    prenom: texte(d.prenom, 80, { requis: true, nom: 'prenom' }),
    nom: texte(d.nom, 80, { nom: 'nom' }),
    email: d.email ? lireEmail(d.email) : '',
    telephone: telephone(d.telephone),
  };
  // visite d'un bien à vendre (fiche /biens/<réf>/) : pas d'adresse à demander, c'est celle du bien
  const bien = typeof d.bien === 'string' && /^[A-Za-z0-9-]{1,20}$/.test(d.bien) ? d.bien : '';
  const bienTitre = bien ? texte(d.bien_titre, 160, { nom: 'bien_titre' }) : '';
  const adresse = bien ? `Visite du bien réf. ${bien}${bienTitre ? ' — ' + bienTitre : ''}` : texte(d.adresse, 200, { requis: true, nom: 'adresse' });
  if (adresse.length < 3) throw new Erreur(400, 'champs', { champ: 'adresse' });
  const message = texte(d.message, 500, { nom: 'message' });
  const base = await db(env);
  const now = new Date();
  const creneau = typeof d.creneau === 'string' ? d.creneau : '';
  // le créneau doit être encore libre (un autre visiteur, ou l'agenda, a pu le prendre depuis l'affichage)
  const { jours } = await creneauxLibres(base, now);
  if (!creneauValide(creneau, now) || !jours.some((j) => j.heures.some((h) => h.debut === creneau))) throw new Erreur(409, 'creneau_pris');

  const cle = typeof d.cle === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(d.cle) ? d.cle : null;
  if (cle) {
    const deja = await base.prepare('SELECT reference FROM demandes WHERE cle = ?1').bind(cle).first();
    if (deja) return json(200, { reference: deja.reference, creneau, rejoue: true });
  }
  const lieu = site(request, env, d);
  const ref = REF();
  const t = maintenant();
  const rep = { type: 'autre', autre_type: bien ? 'visite_bien' : 'rdv', formulaire: d.depuis && /^[a-z0-9-]{1,30}$/.test(d.depuis) ? 'rdv-' + d.depuis : 'rdv', creneau, message };
  if (bien) { rep.bien = bien; if (bienTitre) rep.bien_titre = bienTitre; }
  const originePage = await originePublique(env, d.attribution?.origine);
  if (originePage) rep.attribution = { origine: originePage };
  const notes = bien
    ? `Visite du bien réf. ${bien} demandée en ligne (2 clics) par un acquéreur : confirmer le créneau et appeler.`
    : 'Rendez-vous pris en ligne (2 clics), sans estimation : confirmer le créneau et appeler.';
  const dem = await base.prepare(
    `INSERT INTO demandes (reference, compte_id, source, type, adresse, code_postal, commune, reponses, contact, cree_le, suspect, notes, cle)
     VALUES (?1, NULL, ?2, 'autre', ?3, '', '', ?4, ?5, ?6, ?7, ?8, ?9) RETURNING *`
  ).bind(ref, lieu, adresse, JSON.stringify(rep), JSON.stringify(contact), t, robot ? 1 : 0, notes, cle).first();
  await base.prepare("INSERT INTO visites (demande_id, etat, creneaux, duree, message, demandee_le, cree_le) VALUES (?1, 'demandee', ?2, ?3, ?4, ?5, ?5)")
    .bind(dem.id, JSON.stringify([creneau]), DUREE_VISITE, message, t).run();
  await journal(base, dem.id, 'rdv_en_ligne', 'client', { creneau, depuis: rep.formulaire }).catch(() => {});
  await journal(base, dem.id, 'visite_demandee', 'client', { creneaux: [creneau], deplacee: false }).catch(() => {});

  if (bien && !robot && !essai(contact)) await compterBien(base, bien, 'rdv').catch(() => {});
  if (!robot && !essai(contact)) ctx.waitUntil(alerteVisite(env, request, dem, contact, [creneau], message, false).catch((e) => console.log('alerte rdv', e && e.message)));
  return json(201, { reference: ref, creneau, quand: quandFr(creneau) });
}

/* ---------------------- Mesures par bien (sans cookie, sans adresse IP gardée) ----------------------
   Un compteur par jour, par bien et par geste : vue de la fiche, clic « Visiter ce bien », vidéo regardée (son activé
   ou vidéo ouverte), WhatsApp, appel ; « rdv » = visite réservée en 2 clics (compté par /rdv). Rien d'autre n'est noté :
   ni qui, ni d'où. Les essais (?test dans l'adresse de la page) ne comptent pas : le navigateur n'envoie rien. */
const GESTES_BIEN = ['vue', 'visiter', 'video', 'whatsapp', 'appel'];
async function compterBien(base, ref, evt) {
  const jour = paris(new Date()).date;
  await base.prepare('INSERT INTO mesures_biens (jour, ref, evt, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT(jour, ref, evt) DO UPDATE SET n = n + 1')
    .bind(jour, ref, evt).run();
}

async function mesureBien({ request, env }) {
  const d = await corps(request, 300);
  const ref = typeof d.ref === 'string' && /^[A-Za-z0-9-]{1,20}$/.test(d.ref) ? d.ref : null;
  if (!ref || !GESTES_BIEN.includes(d.evt)) throw new Erreur(400, 'champs', { champ: ref ? 'evt' : 'ref' });
  await limiter(env, 'mes:' + ip(request), 120, 3600);
  await compterBien(await db(env), ref, d.evt);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

async function adminMesuresBiens({ request, env }) {
  await exigerAdmin(request, env);
  const url = new URL(request.url);
  const jours = Math.min(365, Math.max(1, Number(url.searchParams.get('jours')) || 30));
  const depuis = paris(new Date(Date.now() - (jours - 1) * 86400000)).date;
  const r = await (await db(env)).prepare('SELECT ref, evt, SUM(n) AS n FROM mesures_biens WHERE jour >= ?1 GROUP BY ref, evt').bind(depuis).all();
  const par = new Map();
  for (const l of r.results || []) {
    const x = par.get(l.ref) || { ref: l.ref, vue: 0, visiter: 0, video: 0, whatsapp: 0, appel: 0, rdv: 0 };
    x[l.evt] = Number(l.n) || 0;
    par.set(l.ref, x);
  }
  const biens = [...par.values()].sort((a, b) => b.rdv - a.rdv || b.visiter - a.visiter || b.vue - a.vue);
  return json(200, { jours, depuis, biens }, { 'Cache-Control': 'no-store' });
}

/* Le vendeur propose jusqu'à trois créneaux : l'agence est prévenue et confirme. */
async function visiteDemander(ctx) {
  const { request, env } = ctx;
  const c = await compteSession(request, env);
  if (!c) throw new Erreur(401, 'connexion');
  const d = await corps(request, 3000);
  await limiter(env, 'vis:' + c.id, 12, 3600);
  const id = entier(d.demande, 1, 1e12, { requis: true, nom: 'demande' });
  const base = await db(env);
  const dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1 AND compte_id = ?2 AND en_attente = 0').bind(id, c.id).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  if (!['recue', 'appele', 'visite'].includes(dem.statut)) throw new Erreur(409, 'visite_close');
  const ancienne = (await visitesDe(base, [id])).get(id);

  // page de réservation Google Agenda ouverte par le vendeur : on le note seulement (l'agenda fait foi)
  if (d.agenda === true) {
    await journal(base, id, 'visite_agenda', 'client', null);
    return json(200, { ok: true });
  }

  const now = new Date();
  if (!Array.isArray(d.creneaux)) throw new Erreur(400, 'champs', { champ: 'creneaux' });
  const liste = [...new Set(d.creneaux)].filter((x) => creneauValide(x, now)).sort();
  if (!liste.length || liste.length !== new Set(d.creneaux).size || liste.length > 3) throw new Erreur(400, 'champs', { champ: 'creneaux' });
  const message = texte(d.message, 500, { nom: 'message' });
  const fixee = ancienne && ancienne.etat === 'fixee' && new Date(ancienne.debut).getTime() > now.getTime();
  if (fixee && d.deplacer !== true) throw new Erreur(409, 'visite_fixee');

  const t = maintenant();
  const v = ancienne && ancienne.etat !== 'annulee'
    ? await base.prepare("UPDATE visites SET etat = 'demandee', creneaux = ?1, debut = NULL, message = ?2, demandee_le = ?3, fixee_le = NULL, rappel_le = NULL, maj_le = ?3 WHERE id = ?4 RETURNING *")
      .bind(JSON.stringify(liste), message, t, ancienne.id).first()
    : await base.prepare("INSERT INTO visites (demande_id, etat, creneaux, duree, message, demandee_le, cree_le) VALUES (?1, 'demandee', ?2, ?3, ?4, ?5, ?5) RETURNING *")
      .bind(id, JSON.stringify(liste), DUREE_VISITE, message, t).first();
  await journal(base, id, 'visite_demandee', 'client', { creneaux: liste, deplacee: !!fixee });

  const contact = lireJson(dem.contact);
  if (!adresseDeTest(contact.email)) ctx.waitUntil(alerteVisite(env, request, dem, contact, liste, message, !!fixee).catch((e) => console.log('alerte visite', e && e.message)));
  return json(201, { ...suiviVendeur(dem, v, {}), parcours: undefined });
}

/* Alerte à l'agence : le vendeur demande une visite. */
async function alerteVisite(env, request, dem, c, liste, message, deplacee) {
  if (!mailPossible(env)) return;
  const lieu = siteDe(dem.source);
  const nom = [c.civilite, c.prenom, c.nom].filter(Boolean).join(' ');
  const admin = new URL('/admin/?q=' + encodeURIComponent(dem.reference), request.url).toString();
  const tel = 'tel:' + String(c.telephone || '').replace(/[^\d+]/g, '');
  const titre = deplacee ? 'Visite à déplacer' : 'Visite demandée';
  const text = `${titre} — ${nom} — ${dem.adresse || dem.commune || ''}\n\nCréneaux proposés :\n${liste.map((x) => '- ' + quandFr(x)).join('\n')}${message ? `\n\nMessage : ${message}` : ''}\n\nConfirmer d'un clic : ${admin}\nAppeler : ${c.telephone || ''}`;
  const html = gabarit(`${titre} — ${nom}`,
    paragraphe(`${esc(dem.adresse || dem.commune || '')}<br><b>Créneaux proposés :</b><br>${liste.map((x) => esc(quandFr(x))).join('<br>')}${message ? `<br><br>« ${esc(message)} »` : ''}`)
    + `<tr><td style="padding:0 24px 12px;">${bouton(admin, 'Confirmer un créneau', true, lieu)}${bouton(tel, 'Appeler ' + (c.prenom || ''), false, lieu)}</td></tr>`
    + `<tr><td style="padding:4px 24px 8px;font-size:13px;color:#6B655C;">Référence ${esc(dem.reference)} · promesse : confirmer dans l'heure, visite sous 48 h.</td></tr>`, lieu);
  for (const to of destinatairesAlerte(env)) {
    await envoyer(env, { to, subject: `${titre} : ${liste.map(quandCourt).join(' / ')} — ${nom} — ${c.telephone || ''}`, text, html, replyTo: c.email });
  }
}

/* L'agence fixe la visite (un des créneaux proposés, ou une autre date convenue au téléphone), ou l'annule. */
async function adminVisite(ctx) {
  const { request, env } = ctx;
  await exigerAdmin(request, env);
  const d = await corps(request, 2000);
  const id = entier(d.demande, 1, 1e12, { requis: true, nom: 'demande' });
  const base = await db(env);
  let dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(id).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  const ancienne = (await visitesDe(base, [id])).get(id);
  const t = maintenant();

  if (d.annuler === true) {
    if (!ancienne || ancienne.etat === 'annulee') throw new Erreur(404, 'introuvable');
    await base.prepare("UPDATE visites SET etat = 'annulee', maj_le = ?1 WHERE id = ?2").bind(t, ancienne.id).run();
    await journal(base, id, 'visite_annulee', 'agence', ancienne.debut ? { debut: ancienne.debut } : null);
    return json(200, { demande: vueAgence(dem, null, (await etatOffres(base, id)).get(id)), mail: 'non' });
  }

  let debut = null;
  if (typeof d.debut === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(d.debut)) debut = new Date(d.debut);
  else if (typeof d.debut_local === 'string') {
    const m = d.debut_local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);       // heure de Paris, telle que saisie
    if (m) {
      debut = deParis(+m[1], +m[2], +m[3], +m[4], +m[5]);
      const p = paris(debut);     // une date qui n'existe pas (le 45 du mois, 99 h) ne retombe pas sur ce qui a été saisi
      if (p.a !== +m[1] || p.m !== +m[2] || p.j !== +m[3] || p.h !== +m[4] || p.min !== +m[5]) debut = null;
    }
  }
  const maintenantMs = Date.now();
  if (!debut || Number.isNaN(debut.getTime()) || debut.getTime() < maintenantMs - 30 * 86400000 || debut.getTime() > maintenantMs + 200 * 86400000) throw new Erreur(400, 'champs', { champ: 'debut' });
  // Ne pas empêcher la correction de l'historique ou une annulation.
  if (debut.getTime() >= maintenantMs && [0,6].includes(paris(debut).jour)) {
    throw new Erreur(400, 'champs', { champ: 'debut' });
  }
  const iso = debut.toISOString();
  const deplacee = !!(ancienne && ancienne.etat === 'fixee' && ancienne.debut && ancienne.debut !== iso);
  const v = ancienne && ancienne.etat !== 'annulee'
    ? await base.prepare("UPDATE visites SET etat = 'fixee', debut = ?1, fixee_le = ?2, rappel_le = CASE WHEN debut = ?1 THEN rappel_le ELSE NULL END, maj_le = ?2 WHERE id = ?3 RETURNING *").bind(iso, t, ancienne.id).first()
    : await base.prepare("INSERT INTO visites (demande_id, etat, creneaux, debut, duree, fixee_le, cree_le) VALUES (?1, 'fixee', '[]', ?2, ?3, ?4, ?4) RETURNING *").bind(id, iso, DUREE_VISITE, t).first();
  await journal(base, id, 'visite_fixee', 'agence', { debut: iso, deplacee, demandee_le: (ancienne && ancienne.demandee_le) || null });
  // le dossier passe à « Visite prévue » ; l'e-mail de confirmation tient lieu d'annonce
  if (avant(dem.statut, 'visite')) dem = await changerStatut(ctx, dem, 'visite', { prevenir: false });
  let mail = 'non';
  if (d.prevenir !== false && debut.getTime() > maintenantMs) mail = await annoncer(ctx, dem, mailVisite('confirmation', { debut: iso, adresse: dem.adresse, deplacee }), 'visite_fixee', { visite: iso });
  return json(200, { demande: vueAgence(dem, v, (await etatOffres(base, id)).get(id)), mail });
}

/* ---------------------- Tâches à heure fixe ---------------------- */
async function rappelsVisite(ctx) {
  const { request, env } = ctx;
  const u = new URL(request.url);
  // Marqueur de la tâche locale, pas un secret. L'appelant ne choisit ni heure, ni visite, ni destinataire.
  if (u.origin !== 'https://shawez-immo.com' || request.headers.get('X-Rappel-Visite') !== '1') {
    throw new Erreur(403, 'origine');
  }
  const test = String(env.HORLOGE_TEST || '') === '1';
  if (!test && (u.search || request.headers.has('X-Horloge-Test'))) throw new Erreur(400, 'champs');
  const now = horloge(ctx);
  if (!now) throw new Erreur(400, 'champs');
  const { h, min } = paris(now);
  // Le réveil du Mac doit distinguer un canal absent d'un contrôle réussi.
  // Ne renvoyer ni nombre de visites ni coordonnées.
  if (!mailClients(env)) return json(200, { ok: true, email_clients: false });
  if (h >= 18 && h < 21 && (min === 7 || min === 8)) {
    await limiter(env, 'rappels-visite:' + ip(request), 6, 60);
    await rappels(ctx, now, true);
  }
  return json(200, { ok: true, email_clients: true });
}

// Un seul créneau de rappel par dossier et jour de Paris. L'insertion conditionnelle est atomique
// dans D1. Elle précède l'envoi et survit à la recréation de la visite ou à une réponse perdue.
// Une trace d'envoi ancien incertaine doit être vérifiée humainement, jamais rejouée automatiquement.
async function reserverRappel(base, v, now, jour, demain, apres) {
  const prise = await base.prepare(`INSERT INTO evenements (demande_id, type, detail, par, cree_le)
    SELECT v.demande_id, 'rappel_reserve', json_object('debut', v.debut), 'systeme', ?1
    FROM visites v JOIN demandes d ON d.id=v.demande_id
    WHERE v.id=?2 AND v.debut=?3 AND v.fixee_le IS ?4 AND v.etat='fixee' AND v.rappel_le IS NULL
      AND d.id=?5 AND d.statut='visite'
      AND NOT EXISTS (SELECT 1 FROM visites WHERE demande_id=d.id AND id>v.id)
      AND NOT EXISTS (SELECT 1 FROM evenements e WHERE e.demande_id=d.id
        AND ((e.type IN ('rappel_reserve','rappel_visite') AND
             ((e.cree_le>=?6 AND e.cree_le<?7) OR
              (json_extract(e.detail,'$.debut')>=?7 AND json_extract(e.detail,'$.debut')<?8)))
          OR (e.type='mail' AND e.cree_le>=?6 AND e.cree_le<?7
              AND json_extract(e.detail,'$.motif')='rappel_visite')))
      AND NOT EXISTS (SELECT 1 FROM courriers WHERE demande_id=d.id AND motif='rappel_visite'
        AND ((cree_le>=?6 AND cree_le<?7) OR (envoye_le>=?6 AND envoye_le<?7)))
      AND NOT EXISTS (SELECT 1 FROM visites WHERE demande_id=d.id AND rappel_le>=?6 AND rappel_le<?7)
    RETURNING id`).bind(now.toISOString(), v.id, v.debut, v.fixee_le, v.demande_id, jour, demain, apres).first();
  if (!prise) return false;
  return !!(await base.prepare(`UPDATE visites SET rappel_le=?1
    WHERE id=?2 AND debut=?3 AND fixee_le IS ?4 AND etat='fixee' AND rappel_le IS NULL RETURNING id`)
    .bind(now.toISOString(), v.id, v.debut, v.fixee_le).first());
}

async function rappels(ctx, now = new Date(), dedie = false) {
  const { env } = ctx;
  // Sans transport vendeur, ne pas consommer la réservation du jour.
  // Ce contrôle s'applique aussi aux passages automatiques du site.
  if (!mailClients(env)) return 0;
  const p = paris(now);
  if (p.h < 18 || p.h >= 21) return 0;
  const base = await db(env);
  const jour = deParis(p.a, p.m, p.j).toISOString();
  const demain = deParis(p.a, p.m, p.j + 1).toISOString();
  const apres = deParis(p.a, p.m, p.j + 2).toISOString();
  const r = await base.prepare("SELECT * FROM visites WHERE etat = 'fixee' AND rappel_le IS NULL AND debut >= ?1 AND debut < ?2").bind(demain, apres).all();
  let n = 0;
  for (const v of r.results) {
    if (!await reserverRappel(base, v, now, jour, demain, apres)) continue;
    const dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(v.demande_id).first();
    if (!dem || dem.statut !== 'visite') continue;
    const contenu = mailVisite('rappel', { debut: v.debut, adresse: dem.adresse });
    if (v.fixee_le && now.getTime() - Date.parse(v.fixee_le) < 3 * 3600000) {
      await journal(base, dem.id, 'rappel_visite', 'systeme', { envoye: false, raison: 'confirmation_recente' });
      if (!dedie) enOmbre(ctx, base, 'rappel_visite', refVisite(v), dem, contenu, 'ne_part_pas', 'confirmation_recente');
      continue;
    }
    const etat = await annoncer(ctx, dem, contenu, 'rappel_visite', { rappel: v });
    if (!dedie) enOmbre(ctx, base, 'rappel_visite', refVisite(v), dem, contenu, etat === 'envoye' ? 'part' : 'ne_part_pas', etat === 'envoye' ? null : 'indisponible');
    await journal(base, dem.id, 'rappel_visite', 'systeme', { envoye: etat === 'envoye', debut: v.debut });
    if (etat === 'envoye') n++;
  }
  return n;
}

/* Discussions de la bulle (/api/chat), durées écrites dans la page de confidentialité : six mois sans coordonnées, trois ans
   quand le visiteur a laissé un numéro ou un e-mail. */
async function discussionsFinies(base, now) {
  const ilYA = (mois) => { const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - mois); return d.toISOString(); };
  const finies = 'FROM chat_sessions WHERE maj < ?1 OR (maj < ?2 AND notifie = 0)';
  try {
    const n = await base.prepare(`SELECT COUNT(*) AS n ${finies}`).bind(ilYA(36), ilYA(6)).first('n');
    if (n) await base.batch([base.prepare(`DELETE FROM chat_fil WHERE session IN (SELECT session ${finies})`).bind(ilYA(36), ilYA(6)),
      base.prepare(`DELETE ${finies}`).bind(ilYA(36), ilYA(6))]);
    return n;
  } catch (e) { return 0; }      // personne n'a encore écrit dans la bulle : pas de table
}

async function taches(ctx) {
  await limiter(ctx.env, 'taches:' + ip(ctx.request), 60, 3600);
  // tests locaux seulement (variable HORLOGE_TEST) : l'heure peut être donnée, pour vérifier le rappel de la veille
  const faux = String(ctx.env.HORLOGE_TEST || '') === '1' ? new Date(new URL(ctx.request.url).searchParams.get('maintenant') || '') : null;
  const now = faux && !Number.isNaN(faux.getTime()) ? faux : new Date();
  return json(200, { ok: true, rappels: await rappels(ctx, now), courriers: await courriersDus(ctx, now), suites: await suitesDues(ctx, 3, now),
    discussions: await discussionsFinies(await db(ctx.env), now) });
}

/* B03 d'AIMMO, en ombre : la même question posée au socle AIMMO, en tâche de fond. L'envoi du site ne l'attend jamais
   et ne change en rien selon sa réponse ; les deux décisions sont rangées sans donnée personnelle (_lib/socle.js). */
// une visite déplacée garde sa ligne : la date entre dans la référence, sinon le socle verrait un doublon de sujet
const refVisite = (v) => `visite-${v.id}-${Math.floor(Date.parse(v.debut) / 60000)}`;
function enOmbre(ctx, base, automation, ref, demande, contenu, site, siteRaison = null) {
  if (!socleConfigure(ctx.env) || typeof ctx.waitUntil !== 'function') return;
  const tache = (async () => {
    const compte = demande && demande.compte_id ? await base.prepare('SELECT email FROM comptes WHERE id = ?1').bind(demande.compte_id).first() : null;
    await ombre(ctx.env, base, { automation, ref, email: compte && compte.email, contenu, site, siteRaison });
  })().catch((e) => console.log('ombre', e && e.name));
  try { ctx.waitUntil(tache); } catch (e) { /* hors requête : la tâche finit d'elle-même */ }
}

async function adminOmbre({ request, env }) {
  await exigerAdmin(request, env);
  const jours = entier(new URL(request.url).searchParams.get('jours'), 1, 90, { nom: 'jours' }) || 7;
  return json(200, await rapportOmbre(env, await db(env), { jours }));
}

let dernierPassage = 0;
function tachesAuPassage(ctx) {
  const t = Date.now();
  if (t - dernierPassage < 10 * 60000) return;
  dernierPassage = t;
  if (String(ctx.env.HORLOGE_TEST || '') === '1') return;      // tests locaux : les tâches ne passent que sur demande
  const h = paris(new Date(t)).h;
  if (h >= 18 && h < 21) ctx.waitUntil(rappels(ctx).catch((e) => console.log('taches', e && e.message)));
  if (h >= 8 && h < 21) ctx.waitUntil(courriersDus(ctx).catch((e) => console.log('courriers', e && e.message)));
  ctx.waitUntil(suitesDues(ctx, 1).catch((e) => console.log('suites', e && e.message)));
}

/* ---------------------- Avis de valeur ----------------------
   L'agence prépare le brouillon dans /admin/ : les ventes comparables réelles viennent de DVF, la fourchette proposée
   est celle de l'estimation quand il y avait au moins 5 ventes ; sinon elle reste vide et Shawez la saisit lui-même.
   Le PDF est fabriqué ici, avec le même gabarit que l'estimation en ligne (POST /admin/avis/pdf), gardé comme brouillon,
   puis validé en un clic. */

/* Les trois points proposés par défaut reprennent ce que le site promet déjà aux vendeurs (page « Vendre à Dijon ») ;
   Shawez les adapte à chaque bien. */
const STRATEGIE = [
  { titre: 'Le prix juste, dès le départ', texte: 'Un prix d\'affichage fondé sur les ventes réelles du secteur et sur la visite. Les trois premières semaines décident : c\'est là qu\'une annonce est la plus regardée.' },
  { titre: 'Un film, pas une simple annonce', texte: 'Film de visite, photos professionnelles, plans et visite virtuelle, puis diffusion sur les grands portails et les réseaux : les acheteurs arrivent en ayant déjà vu le bien.' },
  { titre: 'Vous savez où en est votre vente', texte: 'Un seul interlocuteur du premier appel à la signature, un compte rendu après chaque visite, et votre espace en ligne pour suivre chaque étape.' },
];

function lireContenuAvis(c) {
  if (!c || typeof c !== 'object') throw new Erreur(400, 'champs', { champ: 'contenu' });
  const lignes = (v, nom) => {
    const l = Array.isArray(v) ? v : String(v || '').split(/\r?\n/);
    const propres = l.map((x) => texte(String(x == null ? '' : x).replace(/^\s*[-•–]\s*/, ''), 240, { nom })).filter(Boolean);
    if (propres.length > 8) throw new Erreur(400, 'champs', { champ: nom });
    return propres;
  };
  const strat = (Array.isArray(c.strategie) ? c.strategie : []).slice(0, 3).map((x) => ({ titre: texte(x && x.titre, 90, { nom: 'strategie' }), texte: texte(x && x.texte, 600, { nom: 'strategie' }) })).filter((x) => x.titre || x.texte);
  const r = {
    notes: texte(c.notes, 4000, { nom: 'notes' }),
    atouts: lignes(c.atouts, 'atouts'),
    vigilance: lignes(c.vigilance, 'vigilance'),
    strategie: strat,
    prix_bas: entier(c.prix_bas, 1000, 100000000, { nom: 'prix_bas' }),
    prix_haut: entier(c.prix_haut, 1000, 100000000, { nom: 'prix_haut' }),
    // le prix de marché, entre les deux (facultatif) : c'est l'agent qui le donne, il n'est jamais déduit des deux autres
    prix_marche: entier(c.prix_marche, 1000, 100000000, { nom: 'prix_marche' }),
    date_visite: texte(c.date_visite, 10, { nom: 'date_visite' }),
    // ventes citées dans le PDF, choisies par l'agent parmi les ventes proposées (absent : le choix par défaut)
    ventes: Array.isArray(c.ventes) ? c.ventes.slice(0, 12).map((x) => texte(x, 200, { nom: 'ventes' })).filter(Boolean) : null,
  };
  if (r.date_visite && (!/^\d{4}-\d{2}-\d{2}$/.test(r.date_visite) || Number.isNaN(Date.parse(r.date_visite)))) throw new Erreur(400, 'champs', { champ: 'date_visite' });
  if (r.prix_bas != null && r.prix_haut != null && r.prix_haut < r.prix_bas) throw new Erreur(400, 'champs', { champ: 'prix_haut' });
  if (r.prix_marche != null && ((r.prix_bas != null && r.prix_marche < r.prix_bas) || (r.prix_haut != null && r.prix_marche > r.prix_haut))) throw new Erreur(400, 'champs', { champ: 'prix_marche' });
  return r;
}

const ATOUTS_LIB = { ascenseur: 'Ascenseur', balcon: 'Balcon', terrasse: 'Terrasse', cave: 'Cave', gardien: 'Gardien', parking: 'Place de parking', parking_box: 'Garage ou box', plain_pied: 'Plain-pied', piscine: 'Piscine', garage: 'Garage' };

/* Tout ce qu'il faut pour écrire l'avis de valeur d'une demande. */
async function dossierAvis(env, request, dem) {
  const base = await db(env);
  const q = lireJson(dem.reponses);
  const c = lireJson(dem.contact);
  const a = await base.prepare('SELECT * FROM avis WHERE demande_id = ?1').bind(dem.id).first();
  const visite = (await visitesDe(base, [dem.id])).get(dem.id);
  const contenu = a ? lireJson(a.contenu) : {};
  const comp = await ventesComparables(env, request.url, q, { choix: contenu.ventes });
  const fichier = a && a.fichier_id ? await base.prepare('SELECT * FROM fichiers WHERE id = ?1').bind(a.fichier_id).first() : null;
  const dateVisite = visite && visite.etat === 'fixee' && visite.debut ? paris(new Date(visite.debut)).date : '';
  return {
    demande: dem.id, reference: dem.reference, site: siteDe(dem.source), statut: dem.statut,
    avis: a ? { prepare_le: a.prepare_le, valide_le: a.valide_le, maj_le: a.maj_le, fichier: fichier ? fichierPublic(fichier) : null } : null,
    contenu: {
      notes: contenu.notes || '', atouts: contenu.atouts || [], vigilance: contenu.vigilance || [],
      strategie: contenu.strategie && contenu.strategie.length ? contenu.strategie : STRATEGIE,
      // jamais de prix inventé : la fourchette de l'estimation n'est proposée que si elle reposait sur assez de ventes
      prix_bas: contenu.prix_bas ?? (comp.assez && dem.prix_bas ? dem.prix_bas : null),
      prix_haut: contenu.prix_haut ?? (comp.assez && dem.prix_haut ? dem.prix_haut : null),
      prix_marche: contenu.prix_marche ?? null,
      date_visite: contenu.date_visite || dateVisite,
    },
    donnees: {
      client: { civilite: c.civilite || '', prenom: c.prenom || '', nom: c.nom || '' },
      bien: {
        type: q.type === 'autre' ? 'autre' : q.type, type_libelle: typeLibelle(q), adresse: dem.adresse || '', commune: dem.commune || '', code_postal: dem.code_postal || '',
        surface: q.surface ?? null, pieces: q.pieces ?? null, chambres: q.chambres ?? null,
        etage: q.type === 'appartement' ? q.etage ?? null : null, etages_immeuble: q.type === 'appartement' ? q.etages_immeuble ?? null : null,
        terrain: q.type === 'maison' ? q.terrain ?? null : null, niveaux: q.type === 'maison' ? q.niveaux ?? null : null,
        epoque: q.epoque && q.epoque !== 'nsp' ? LIBELLES.epoque[q.epoque] : '', etat: LIBELLES.etat[q.etat] || '',
        atouts: Object.keys(ATOUTS_LIB).filter((k) => q[k]).map((k) => ATOUTS_LIB[k]),
      },
      estimation: dem.prix_bas ? { prix_bas: dem.prix_bas, prix_haut: dem.prix_haut, prix_m2: dem.prix_m2, faite_le: dem.cree_le } : null,
      marche: comp.marche, ventes: comp.ventes, candidats: comp.candidats, assez_de_ventes: comp.assez, raison: comp.raison || null,
      conseiller: { nom: 'Shawez Ali', role: 'Agent immobilier', tel: '07 67 57 92 28', email: 'shawez@gravelin-immo.com', agence: AGENCE.nom, adresse: AGENCE.adresse, site: siteDe(dem.source) === 'gravelin' ? 'gravelin-immo.com' : 'shawez-immo.com' },
    },
  };
}

async function demandeAdmin(request, env, id) {
  await exigerAdmin(request, env);
  const dem = await (await db(env)).prepare('SELECT * FROM demandes WHERE id = ?1').bind(entier(id, 1, 1e12, { requis: true, nom: 'demande' })).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  return dem;
}

async function adminAvisLire({ request, env }) {
  const dem = await demandeAdmin(request, env, new URL(request.url).searchParams.get('demande'));
  return json(200, await dossierAvis(env, request, dem));
}

async function adminAvisEnregistrer({ request, env }) {
  const d = await corps(request, 30000);
  const dem = await demandeAdmin(request, env, d.demande);
  const contenu = lireContenuAvis(d.contenu);
  const base = await db(env);
  const t = maintenant();
  const comp = await ventesComparables(env, request.url, lireJson(dem.reponses), { choix: contenu.ventes });
  const deja = await base.prepare('SELECT demande_id FROM avis WHERE demande_id = ?1').bind(dem.id).first();
  await base.prepare(
    `INSERT INTO avis (demande_id, contenu, ventes, prepare_le, maj_le) VALUES (?1, ?2, ?3, ?4, ?4)
     ON CONFLICT(demande_id) DO UPDATE SET contenu = ?2, ventes = ?3, maj_le = ?4`
  ).bind(dem.id, JSON.stringify(contenu), JSON.stringify({ ventes: comp.ventes, marche: comp.marche, assez: comp.assez }), t).run();
  if (!deja) await journal(base, dem.id, 'avis_prepare', 'agence', null);
  return json(200, await dossierAvis(env, request, dem));
}

/* Le PDF de l'avis de valeur, fabriqué ici avec le gabarit unique : le même que l'estimation en ligne, pour que tous les
   documents remis à un vendeur se ressemblent (functions/_lib/pdf-estimation.js). Il part du brouillon enregistré :
   notes de visite, points forts, points à pondérer, ventes choisies, prix décidés par l'agent, stratégie. Il remplace le
   brouillon précédent ; le vendeur ne le voit qu'après validation. */
async function adminAvisPdf({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const d = await corps(request, 1000);
  const dem = await demandeAdmin(request, env, d.demande);
  const base = await db(env);
  if (!(await base.prepare('SELECT demande_id FROM avis WHERE demande_id = ?1').bind(dem.id).first())) throw new Erreur(409, 'avis_absent');
  const dossier = await dossierAvis(env, request, dem);
  const c = dossier.contenu, b = dossier.donnees.bien, q = lireJson(dem.reponses);
  // jamais d'avis de valeur sans fourchette décidée par l'agent
  if (!c.prix_bas || !c.prix_haut) throw new Erreur(400, 'champs', { champ: 'prix_bas' });
  const { octets } = await ecrirePdf(await gabaritPdf(env, request), {
    vue: await vueAdresse(env, q), liens: { rdv: lienVisite(request, {}) }, contenu: { ...CONTENU_PDF, acheteurs: null },
    genre: 'avis', reference: dem.reference, date: paris(new Date()).date, fabrique_le: maintenant(),
    client: dossier.donnees.client,
    bien: {
      ...b, autre_type: q.type === 'autre' ? q.autre_type || 'autre' : '', epoque: String(b.epoque || '').replace(' – ', ' à '), notes: c.notes,
      lignes: c.date_visite ? [['Visite du', jourFr(c.date_visite)]] : [],
    },
    prix: { presentation: c.prix_haut, marche: c.prix_marche || null, plancher: c.prix_bas },
    marche: dossier.donnees.marche || {}, ventes: (dossier.donnees.ventes || []).map((v) => ({ ...v, source: 'DVF' })),
    forces: c.atouts, reserves: c.vigilance, strategie: c.strategie,
    avis_google: await avisGoogle(env, request),
  });
  for (const f of (await fichiersDe(env, [dem.id])).filter((x) => x.role === 'brouillon')) await supprimerFichier(env, f);
  const nom = `Avis de valeur - ${dem.adresse || dem.reference}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 100) + '.pdf';
  const f = await ranger(env, octets, { demandeId: dem.id, compteId: moiAdmin.id, role: 'brouillon', par: 'agence', pdfSeul: true, nom });
  await base.prepare('UPDATE avis SET fichier_id = ?1, maj_le = ?2 WHERE demande_id = ?3').bind(f.id, maintenant(), dem.id).run();
  return json(201, { fichier: fichierPublic(f) });
}

/* Un PDF fait ailleurs, déposé comme brouillon : gardé avec les fichiers de la demande, sous le rôle « brouillon » (le
   vendeur ne le voit pas). */
async function adminAvisBrouillon({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const dem = await demandeAdmin(request, env, new URL(request.url).searchParams.get('demande'));
  const base = await db(env);
  const a = await base.prepare('SELECT * FROM avis WHERE demande_id = ?1').bind(dem.id).first();
  if (!a) throw new Erreur(409, 'avis_absent');
  for (const f of (await fichiersDe(env, [dem.id])).filter((x) => x.role === 'brouillon')) await supprimerFichier(env, f);
  const f = await deposer(env, request, { demandeId: dem.id, compteId: moiAdmin.id, role: 'brouillon', par: 'agence', pdfSeul: true });
  await base.prepare('UPDATE avis SET fichier_id = ?1, maj_le = ?2 WHERE demande_id = ?3').bind(f.id, maintenant(), dem.id).run();
  return json(201, { fichier: fichierPublic(f) });
}

/* Validation en un clic : le brouillon devient l'avis de valeur, visible dans l'espace du vendeur ;
   statut « Avis de valeur envoyé », e-mail au vendeur, journal (et donc Google Sheet au prochain passage). */
async function adminAvisValider(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 1000);
  let dem = await demandeAdmin(request, env, d.demande);
  const base = await db(env);
  const a = await base.prepare('SELECT * FROM avis WHERE demande_id = ?1').bind(dem.id).first();
  const contenu = a ? lireJson(a.contenu) : {};
  const f = a && a.fichier_id ? await base.prepare("SELECT * FROM fichiers WHERE id = ?1 AND demande_id = ?2 AND role = 'brouillon'").bind(a.fichier_id, dem.id).first() : null;
  if (!f) throw new Erreur(409, 'avis_absent');
  // jamais d'avis de valeur sans fourchette décidée par l'agent
  if (!contenu.prix_bas || !contenu.prix_haut) throw new Erreur(400, 'champs', { champ: 'prix_bas' });
  const t = maintenant();
  for (const ancien of (await fichiersDe(env, [dem.id])).filter((x) => x.role === 'avis')) await supprimerFichier(env, ancien);
  await base.batch([
    base.prepare("UPDATE fichiers SET role = 'avis', cree_le = ?1 WHERE id = ?2").bind(t, f.id),
    base.prepare('UPDATE avis SET valide_le = ?1, maj_le = ?1 WHERE demande_id = ?2').bind(t, dem.id),
  ]);
  const visite = (await visitesDe(base, [dem.id])).get(dem.id);
  await journal(base, dem.id, 'avis_envoye', 'agence', { fichier: f.id, prix_bas: contenu.prix_bas, prix_haut: contenu.prix_haut, visite: (visite && visite.debut) || null });
  let mail = 'non';
  if (avant(dem.statut, 'avis')) { dem = await changerStatut(ctx, dem, 'avis', { prevenir: d.prevenir !== false }); mail = dem._mail; }
  else if (d.prevenir !== false) mail = await annoncer(ctx, dem, mailStatut('avis', {}), 'avis_envoye');
  return json(200, { demande: vueAgence(dem, visite, (await etatOffres(base, dem.id)).get(dem.id)), fichier: fichierPublic({ ...f, role: 'avis', cree_le: t }), mail });
}

async function adminJournal({ request, env }) {
  const dem = await demandeAdmin(request, env, new URL(request.url).searchParams.get('demande'));
  const r = await (await db(env)).prepare('SELECT id, type, de, vers, detail, par, cree_le FROM evenements WHERE demande_id = ?1 ORDER BY id DESC LIMIT 200').bind(dem.id).all();
  const lignes = r.results.map((e) => ({ ...e, detail: e.detail ? lireJson(e.detail) : null }));
  // une demande faite en ligne commence par « Estimation reçue » ; un dossier ouvert par l'agence, par son ouverture
  if (!lignes.some((e) => e.type === 'ouverture')) lignes.push({ id: 0, type: 'statut', de: null, vers: 'recue', detail: null, par: 'client', cree_le: dem.cree_le });
  return json(200, { journal: lignes });
}

/* Réglages de l'agence. rdv_url : la page de réservation Google Agenda (« Planning de rendez-vous »), si elle existe ;
   l'espace du vendeur la propose alors à la place des trois créneaux. */
async function adminReglages({ request, env }) {
  const moiAdmin = await exigerAdmin(request, env);
  const d = await corps(request, 2000);
  const base = await db(env);
  // l'adresse iCal est secrète : seul le fait qu'elle change est noté
  await noterAgence(env, moiAdmin, 'reglages', { agenda: d.agenda_ics != null ? (d.agenda_ics ? 'relie' : 'delie') : undefined, rdv_url: d.rdv_url != null ? (d.rdv_url ? 'change' : 'retire') : undefined });
  if (d.agenda_ics != null) {
    const u = texte(d.agenda_ics, 600, { nom: 'agenda_ics' });
    if (u) {
      if (!adresseIcsValide(u)) throw new Erreur(400, 'champs', { champ: 'agenda_ics' });
      await base.prepare("INSERT INTO reglages (cle, valeur) VALUES ('agenda_ics', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1").bind(u).run();
    } else await base.prepare("DELETE FROM reglages WHERE cle = 'agenda_ics'").run();
  }
  if (d.rdv_url != null) {
    const u = texte(d.rdv_url, 400, { nom: 'rdv_url' });
    if (u) {
      let ok = false;
      try { const x = new URL(u); ok = x.protocol === 'https:' && ['calendar.app.google', 'calendar.google.com'].includes(x.hostname); } catch (e) { ok = false; }
      if (!ok) throw new Erreur(400, 'champs', { champ: 'rdv_url' });
      await base.prepare("INSERT INTO reglages (cle, valeur) VALUES ('rdv_url', ?1) ON CONFLICT(cle) DO UPDATE SET valeur = ?1").bind(u).run();
    } else await base.prepare("DELETE FROM reglages WHERE cle = 'rdv_url'").run();
  }
  return json(200, { rdv_url: await reglage(base, 'rdv_url'), agenda: (await creneauxLibres(base, new Date())).agenda });
}

/* =====================================================================================================
   SYSTÈME PARFAIT — étape 3 : après le mandat (comptes rendus de visite, offres, documents, notaire)
   Tout se saisit dans /admin/, dossier par dossier ; le vendeur le retrouve dans /mon-espace/.
   Les documents sont les fichiers du dossier (rôle « document », nature notée dans « libelle »).
   ===================================================================================================== */

function lireJour(v, nom, { requis = false } = {}) {
  const j = texte(v, 10, { requis, nom });
  if (!j) return '';
  const d = new Date(j + 'T12:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(j) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== j) throw new Erreur(400, 'champs', { champ: nom });
  return j;
}

const crPublic = (c) => ({ id: c.id, visite_le: c.visite_le, texte: c.texte, publie: !!c.publie, publie_le: c.publie_le || null, cree_le: c.cree_le });
const offrePublique = (o) => ({ id: o.id, montant: o.montant, recue_le: o.recue_le, conditions: o.conditions || '', statut: o.statut, statut_libelle: OFFRES[o.statut] || o.statut, decidee_le: o.decidee_le || null });
function notairePublic(n) {
  const e = n ? lireJson(n.etapes) : {};
  return {
    nom: (n && n.nom) || '', coordonnees: (n && n.coordonnees) || '',
    etapes: ETAPES_NOTAIRE.map(([cle, libelle]) => ({ cle, libelle, fait: !!(e[cle] && e[cle].fait), le: (e[cle] && e[cle].le) || '' })),
  };
}

/* Comptes rendus, offres et notaire d'une liste de dossiers (les plus récents d'abord). */
async function suiteDe(base, ids) {
  const m = new Map(ids.map((id) => [id, { comptes_rendus: [], offres: [], notaire: null }]));
  if (!ids.length) return m;
  const dans = ids.length <= 90 ? ` WHERE demande_id IN (${ids.map((_, i) => `?${i + 1}`).join(',')})` : '';
  const lire = async (table, ordre) => { const q = base.prepare(`SELECT * FROM ${table}${dans} ORDER BY ${ordre}`); return (await (dans ? q.bind(...ids) : q).all()).results; };
  for (const c of await lire('comptes_rendus', 'visite_le DESC, id DESC')) { const x = m.get(c.demande_id); if (x) x.comptes_rendus.push(c); }
  for (const o of await lire('offres', 'recue_le DESC, id DESC')) { const x = m.get(o.demande_id); if (x) x.offres.push(o); }
  for (const n of await lire('notaires', 'demande_id')) { const x = m.get(n.demande_id); if (x) x.notaire = n; }
  return m;
}

/* Où en sont les offres d'un dossier : celle à présenter (la plus récente « à l'étude ») et s'il y en a une acceptée. */
function etatOffre(offres) {
  const etude = (offres || []).filter((o) => o.statut === 'etude').sort((a, b) => b.id - a.id)[0] || null;
  return { offre: etude, acceptee: (offres || []).some((o) => o.statut === 'acceptee') };
}
/* Le même état pour tous les dossiers (ou un seul) : Map demande → { offre, acceptee }. */
async function etatOffres(base, id = null) {
  const q = id ? base.prepare("SELECT * FROM offres WHERE demande_id = ?1 AND statut IN ('etude', 'acceptee')").bind(id)
    : base.prepare("SELECT * FROM offres WHERE statut IN ('etude', 'acceptee')");
  const par = new Map();
  for (const o of (await q.all()).results) { if (!par.has(o.demande_id)) par.set(o.demande_id, []); par.get(o.demande_id).push(o); }
  return new Map([...par].map(([k, l]) => [k, etatOffre(l)]));
}

/* Ce que le vendeur voit : les comptes rendus publiés, toutes les offres, le notaire dès qu'il y a quelque chose à en dire. */
function suiteVendeurPublique(s) {
  const n = s.notaire ? notairePublic(s.notaire) : null;
  return {
    comptes_rendus: s.comptes_rendus.filter((c) => c.publie).map((c) => ({ id: c.id, visite_le: c.visite_le, texte: c.texte, publie_le: c.publie_le })),
    offres: s.offres.map(offrePublique),
    notaire: n && (n.nom || n.coordonnees || n.etapes.some((e) => e.fait || e.le)) ? n : null,
  };
}

async function vueDossier(base, dem) {
  return vueAgence(dem, (await visitesDe(base, [dem.id])).get(dem.id), (await etatOffres(base, dem.id)).get(dem.id));
}

async function adminSuite({ request, env }) {
  const dem = await demandeAdmin(request, env, new URL(request.url).searchParams.get('demande'));
  const s = (await suiteDe(await db(env), [dem.id])).get(dem.id);
  return json(200, {
    demande: dem.id, comptes_rendus: s.comptes_rendus.map(crPublic), offres: s.offres.map(offrePublique), notaire: notairePublic(s.notaire),
    statuts_offre: OFFRES, documents: DOCUMENTS, aujourdhui: paris(new Date()).date,
  });
}

/* L'entrée (compte rendu ou offre) à modifier, avec son dossier ; ou le dossier d'une nouvelle entrée. */
async function entree(base, table, d) {
  let ligne = null;
  if (d.id != null) {
    ligne = await base.prepare(`SELECT * FROM ${table} WHERE id = ?1`).bind(entier(d.id, 1, 1e12, { requis: true, nom: 'id' })).first();
    if (!ligne) throw new Erreur(404, 'introuvable');
  }
  const dem = await base.prepare('SELECT * FROM demandes WHERE id = ?1').bind(ligne ? ligne.demande_id : entier(d.demande, 1, 1e12, { requis: true, nom: 'demande' })).first();
  if (!dem) throw new Erreur(404, 'introuvable');
  return { ligne, dem };
}

/* Compte rendu de visite (promesse 6 : le soir même). Brouillon tant qu'il n'est pas publié ; la première publication
   prévient le vendeur par e-mail et, si l'annonce venait d'être mise en ligne, fait passer le dossier à « Visites en cours ». */
async function adminCompteRendu(ctx) {
  const { request, env } = ctx;
  await exigerAdmin(request, env);
  const d = await corps(request, 12000);
  const base = await db(env);
  let { ligne: cr, dem } = await entree(base, 'comptes_rendus', d);
  if (d.supprimer === true) {
    if (!cr) throw new Erreur(404, 'introuvable');
    await base.prepare('DELETE FROM comptes_rendus WHERE id = ?1').bind(cr.id).run();
    await journal(base, dem.id, 'cr_supprime', 'agence', { cr: cr.id, visite_le: cr.visite_le });
    return json(200, { ok: true });
  }
  const t = maintenant();
  const aujourdhui = paris(horloge(ctx) || new Date()).date;
  const visiteLe = d.visite_le != null || !cr ? lireJour(d.visite_le, 'visite_le', { requis: true }) : cr.visite_le;
  if (visiteLe > aujourdhui) throw new Erreur(400, 'champs', { champ: 'visite_le' });         // un compte rendu vient après la visite
  const txt = d.texte != null || !cr ? texte(d.texte, 3000, { requis: true, nom: 'texte' }) : cr.texte;
  const publie = d.publie != null ? d.publie === true : !!(cr && cr.publie);
  const premiere = publie && !(cr && cr.publie_le);
  const nouveau = !cr;
  cr = cr
    ? await base.prepare('UPDATE comptes_rendus SET visite_le = ?1, texte = ?2, publie = ?3, publie_le = COALESCE(publie_le, ?4), maj_le = ?5 WHERE id = ?6 RETURNING *').bind(visiteLe, txt, publie ? 1 : 0, premiere ? t : null, t, cr.id).first()
    : await base.prepare('INSERT INTO comptes_rendus (demande_id, visite_le, texte, publie, publie_le, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING *').bind(dem.id, visiteLe, txt, publie ? 1 : 0, premiere ? t : null, t).first();
  let mail = 'non';
  if (premiere) {
    await journal(base, dem.id, 'cr_publie', 'agence', { cr: cr.id, visite_le: visiteLe, soir_meme: visiteLe === aujourdhui });
    if (dem.statut === 'annonce') dem = await changerStatut(ctx, dem, 'visites', { prevenir: false });
    // gardé pour le matin (heures calmes), l'e-mail ne dit pas « aujourd'hui »
    if (d.prevenir !== false) mail = await annoncer(ctx, dem, mailCompteRendu(visiteLe, calme(ctx) ? '' : aujourdhui), 'compte_rendu');
  }
  return json(nouveau ? 201 : 200, { compte_rendu: crPublic(cr), demande: await vueDossier(base, dem), mail });
}

/* Offre reçue : montant, date, conditions, où elle en est. Une offre sur un dossier sous mandat le fait passer à
   « Offre reçue » (e-mail d'annonce) ; le vendeur la voit tout de suite dans son espace. */
async function adminOffre(ctx) {
  const { request, env } = ctx;
  await exigerAdmin(request, env);
  const d = await corps(request, 6000);
  const base = await db(env);
  let { ligne: o, dem } = await entree(base, 'offres', d);
  if (d.supprimer === true) {
    if (!o) throw new Erreur(404, 'introuvable');
    await base.prepare('DELETE FROM offres WHERE id = ?1').bind(o.id).run();
    await journal(base, dem.id, 'offre_supprimee', 'agence', { offre: o.id, montant: o.montant });
    return json(200, { ok: true, demande: await vueDossier(base, dem) });
  }
  const t = maintenant();
  const aujourdhui = paris(horloge(ctx) || new Date()).date;
  const montant = d.montant != null || !o ? entier(d.montant, 1000, 100000000, { requis: true, nom: 'montant' }) : o.montant;
  const recueLe = d.recue_le != null && d.recue_le !== '' ? lireJour(d.recue_le, 'recue_le') : o ? o.recue_le : aujourdhui;
  if (recueLe > aujourdhui) throw new Erreur(400, 'champs', { champ: 'recue_le' });
  const conditions = d.conditions != null || !o ? texte(d.conditions, 1500, { nom: 'conditions' }) : o.conditions;
  const statut = d.statut != null && d.statut !== '' ? choix(d.statut, Object.keys(OFFRES), { requis: true, nom: 'statut' }) : o ? o.statut : 'etude';
  const decideeLe = statut === 'etude' ? null : (o && o.statut === statut && o.decidee_le) || t;
  let mail = 'non';
  if (o) {
    const ancien = o.statut;
    o = await base.prepare('UPDATE offres SET montant = ?1, recue_le = ?2, conditions = ?3, statut = ?4, decidee_le = ?5, maj_le = ?6 WHERE id = ?7 RETURNING *').bind(montant, recueLe, conditions, statut, decideeLe, t, o.id).first();
    if (ancien !== statut) await journal(base, dem.id, 'offre_statut', 'agence', { offre: o.id, montant, statut });
    return json(200, { offre: offrePublique(o), demande: await vueDossier(base, dem), mail });
  }
  const premiere = !(await base.prepare('SELECT id FROM offres WHERE demande_id = ?1 LIMIT 1').bind(dem.id).first());
  o = await base.prepare('INSERT INTO offres (demande_id, montant, recue_le, conditions, statut, decidee_le, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) RETURNING *').bind(dem.id, montant, recueLe, conditions, statut, decideeLe, t).first();
  await journal(base, dem.id, 'offre_recue', 'agence', { offre: o.id, montant, recue_le: recueLe });
  if (['mandat', 'annonce', 'visites'].includes(dem.statut)) { dem = await changerStatut(ctx, dem, 'offre', { prevenir: d.prevenir !== false }); mail = dem._mail; }
  else if (d.prevenir !== false && !SORTIES.includes(dem.statut)) mail = await annoncer(ctx, dem, mailOffre(nomDuBien(dem), premiere), 'offre');
  return json(201, { offre: offrePublique(o), demande: await vueDossier(base, dem), mail });
}

/* Notaire : son nom, ses coordonnées, les étapes entre le compromis et l'acte. Une étape passée, ou la date de
   signature fixée, s'annonce au vendeur par un e-mail court. */
async function adminNotaire(ctx) {
  const { request, env } = ctx;
  const d = await corps(request, 6000);
  const dem = await demandeAdmin(request, env, d.demande);
  const base = await db(env);
  const nom = texte(d.nom, 120, { nom: 'nom_notaire' });
  const coordonnees = texte(d.coordonnees, 300, { nom: 'coordonnees' });
  const brut = d.etapes && typeof d.etapes === 'object' && !Array.isArray(d.etapes) ? d.etapes : {};
  const etapes = {};
  for (const [cle] of ETAPES_NOTAIRE) {
    const e = brut[cle] && typeof brut[cle] === 'object' ? brut[cle] : {};
    const le = lireJour(e.le, 'etapes');
    if (e.fait === true || le) etapes[cle] = { fait: e.fait === true, le };
  }
  const ancien = await base.prepare('SELECT * FROM notaires WHERE demande_id = ?1').bind(dem.id).first();
  const avantE = ancien ? lireJson(ancien.etapes) : {};
  const faites = ETAPES_NOTAIRE.filter(([cle]) => etapes[cle] && etapes[cle].fait && !(avantE[cle] && avantE[cle].fait)).map(([, libelle]) => libelle);
  // la date de signature de l'acte vient d'être fixée (ou a changé), et elle est à venir
  const rdv = etapes.rdv && !etapes.rdv.fait && etapes.rdv.le && etapes.rdv.le !== ((avantE.rdv && avantE.rdv.le) || '') && etapes.rdv.le >= paris(new Date()).date ? etapes.rdv.le : '';
  const change = !ancien || ancien.nom !== nom || ancien.coordonnees !== coordonnees || JSON.stringify(avantE) !== JSON.stringify(etapes);
  const n = await base.prepare(
    `INSERT INTO notaires (demande_id, nom, coordonnees, etapes, maj_le) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(demande_id) DO UPDATE SET nom = ?2, coordonnees = ?3, etapes = ?4, maj_le = ?5 RETURNING *`
  ).bind(dem.id, nom, coordonnees, JSON.stringify(etapes), maintenant()).first();
  if (change) await journal(base, dem.id, 'notaire', 'agence', { nom, faites, rdv: rdv || null });
  let mail = 'non';
  if ((faites.length || rdv) && d.prevenir !== false) mail = await annoncer(ctx, dem, mailNotaire(faites, rdv), 'notaire');
  return json(200, { notaire: notairePublic(n), mail });
}

/* =====================================================================================================
   SYSTÈME PARFAIT — étape 4 : la mesure des 7 promesses (/admin/promesses/)
   Tout se calcule sur ce que les dossiers et leur journal contiennent déjà ; rien n'est écrit ici.
   Les règles sont dans _lib/promesses.js. Les essais (adresses de test, comptes de l'agence, robots probables)
   ne comptent jamais.
   ===================================================================================================== */

async function mesuresPromesses(ctx) {
  const { env } = ctx;
  const now = horloge(ctx) || new Date();
  const base = await db(env);
  const tout = async (sql, ...a) => (await base.prepare(sql).bind(...a).all()).results;
  // le journal des 90 derniers jours suffit à juger 30 jours (une visite d'il y a un mois répond à une demande plus ancienne)
  const depuis = new Date(now.getTime() - 90 * 86400000).toISOString();
  const donnees = {
    demandes: await tout('SELECT id, reference, contact, commune, cree_le, statut, statut_le, suspect, prix_bas FROM demandes ORDER BY id DESC LIMIT 5000'),
    evenements: await tout('SELECT id, demande_id, type, de, vers, detail, cree_le FROM evenements WHERE cree_le >= ?1 ORDER BY id LIMIT 50000', depuis),
    visites: await tout('SELECT demande_id, etat, debut FROM visites ORDER BY id'),
    comptes_rendus: await tout('SELECT demande_id, visite_le, publie_le FROM comptes_rendus WHERE visite_le >= ?1', depuis.slice(0, 10)),
    fichiers: await tout("SELECT demande_id, role, libelle FROM fichiers WHERE role IN ('avis', 'document') AND depose_par = 'agence'"),
    notaires: await tout('SELECT demande_id, nom FROM notaires'),
  };
  const agence = admins(env);
  const essai = (d) => { const e = String(lireJson(d.contact).email || '').toLowerCase(); return adresseDeTest(e) || agence.includes(e); };
  const dossiers = new Map(donnees.demandes.map((d) => {
    const c = lireJson(d.contact);
    return [d.id, { reference: d.reference, vendeur: [c.prenom, c.nom].filter(Boolean).join(' '), commune: d.commune || '' }];
  }));
  return { now, mesures: mesurer(donnees, now, essai), dossiers };
}

async function adminPromesses(ctx) {
  await exigerAdmin(ctx.request, ctx.env);
  const { now, mesures, dossiers } = await mesuresPromesses(ctx);
  return json(200, {
    calcule_le: now.toISOString(), periodes: PERIODES, email_clients: mailClients(ctx.env),
    promesses: tableau(mesures, now).map((p) => ({
      n: p.n, cle: p.cle, titre: p.titre, regle: p.regle, periodes: p.periodes,
      // le délai d'un compte rendu est déjà dans son détail (« publié le lendemain »)
      a_regarder: p.a_regarder.slice(0, 60).map((m) => ({ debut: m.debut, date: m.date, resultat: m.resultat, detail: m.detail, delai_txt: p.unite === 'j' ? '' : delaiFr(m.delai, p.unite), ...dossiers.get(m.demande) })),
    })),
  });
}

/* Les mêmes chiffres pour le Google Sheet (onglet « Promesses », =IMPORTDATA) et pour le contrôle du soir : sept lignes,
   aucun nom, aucune adresse. Protégé par la clé du flux. */
async function fluxPromesses(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  await limiter(env, 'flux:' + ip(request), 120, 3600);
  if (!(await cleValide(env, url.searchParams.get('cle')))) throw new Erreur(403, 'interdit');
  const { now, mesures } = await mesuresPromesses(ctx);
  const quand = now.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const colonnes = (j) => [`tenues (${j} j)`, `ratées (${j} j)`, `en cours (${j} j)`, `délai médian (${j} j)`];
  const lignes = [['n°', 'promesse', ...PERIODES.flatMap(colonnes), 'calculé le']];
  for (const p of tableau(mesures, now)) lignes.push([p.n, p.titre, ...PERIODES.flatMap((j) => { const b = p.periodes[j]; return [b.tenue, b.ratee, b.en_cours, b.mediane_txt]; }), quand]);
  return new Response(csv(lignes, ','), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}

const RESULTATS_FR = { tenue: 'tenue', ratee: 'ratée', en_cours: 'en cours', hors: 'hors mesure' };
const UNITES_FR = { min: 'minutes', h: 'heures', j: 'jours' };

async function adminPromessesCsv(ctx) {
  await exigerAdmin(ctx.request, ctx.env);
  const jours = new URL(ctx.request.url).searchParams.get('jours') === '7' ? 7 : 30;
  const { now, mesures, dossiers } = await mesuresPromesses(ctx);
  const debut = now.getTime() - jours * 86400000;
  const quand = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const lignes = [['n°', 'promesse', 'résultat', 'délai', 'unité', 'délai en clair', 'depuis le', 'référence', 'vendeur', 'commune', 'détail']];
  for (const m of mesures.filter((x) => Date.parse(x.debut) >= debut).sort((a, b) => a.p - b.p || Date.parse(b.debut) - Date.parse(a.debut))) {
    const p = PROMESSES[m.p - 1];
    const d = dossiers.get(m.demande) || {};
    lignes.push([m.p, p.titre, RESULTATS_FR[m.resultat], m.delai == null ? '' : String(m.delai).replace('.', ','), m.delai == null ? '' : UNITES_FR[p.unite] || '', delaiFr(m.delai, p.unite), m.date == null ? quand(m.debut) : jourFr(m.date), d.reference, d.vendeur, d.commune, m.detail]);
  }
  return new Response('\uFEFF' + csv(lignes, ';'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
      'Content-Disposition': `attachment; filename="promesses-${jours}-jours-${paris(now).date}.csv"`,
    },
  });
}

