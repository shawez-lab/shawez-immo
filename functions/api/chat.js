import { requeteModele } from '../_lib/modele.js';
import { listePrivee } from '../_lib/exclusions-privees.js';
import { lireBiens, listeDesBiens, fichesUtiles, controleBiens, liensPropres, coordonnees } from '../_lib/biens-chat.js';

/* /api/chat — l'assistant du site, visible en bas à droite de shawez-immo.com.

   Widget (/assets/chat/chat.js) → cette fonction → Claude (clé ANTHROPIC_API_KEY) → réponse + qualification.

   Même base D1 que l'espace estimation (binding DB) : la conversation est enregistrée dans chat_fil,
   l'état de la qualification dans chat_sessions, et le coût du jour dans leads_couts, comme /api/lead-tri.

   Entrée  (POST JSON) : { "session": "<32 car.>", "message": "...", "page": "/estimer/" }
   Sortie  (JSON)      : { "reponse": "...", "fin": false, "whatsapp": null|"07 67 57 92 28" }

   Règles de Shawez appliquées ici, et contrôlées après la réponse du modèle :
   - vouvoiement avec le prénom ; jamais « Bonjour » à chaque message d'une conversation déjà commencée ;
   - « offert », jamais « gratuit » ; « agent immobilier », jamais « mandataire » ;
   - aucun prix, aucune surface, aucune adresse inventés ; jamais le nom d'un client. Ce que l'assistant sait des biens
     vient de la liste publiée avec les fiches, et tout chiffre ou lien hors de cette liste est refusé (biens-chat.js) ;
   - l'IA n'est mentionnée que dans la mention légale courte du tout premier message, jamais ensuite ;
   - pas de parenthèses ;
   - règle 9 : certaines personnes ne reçoivent jamais de réponse automatique.

   Le WhatsApp de Shawez n'est donné qu'à un contact sérieux : projet clair, secteur, et budget ou échéance,
   ou une vraie question de prix, de travaux ou de financement. Les curieux sont servis jusqu'au bout sans le déranger.
   Un visiteur qui laisse son numéro ou son mail est toujours transmis à Shawez, même quand le modèle est en panne ou
   que le plafond du jour est atteint.

   POST uniquement : aucun essai public ne peut appeler le modèle en dehors des gardes et plafonds.
*/

import { json, corps, texte, limiter, ip, maintenant, verifierOrigine, Erreur } from '../_lib/base.js';
import { envoyer, destinatairesAlerte, gabarit, paragraphe, esc, mailPossible } from '../_lib/mail.js';

const MODELE = 'claude-sonnet-5-5';
const WHATSAPP = '07 67 57 92 28';
const PLAFOND_JOUR_USD = 0.5;
// Les jetons lus ou mis en cache ne sont pas comptés dans input_tokens.
const PRIX = { input_tokens: 2 / 1e6, cache_creation_input_tokens: 2.5 / 1e6, cache_read_input_tokens: 0.1 / 1e6, output_tokens: 10 / 1e6 };
const MAX_TOURS = 30;                       // messages en 24 heures ; au-delà, l'assistant renvoie vers Shawez et s'arrête
const FIL_GARDE = 12;                       // nombre de messages d'historique envoyés au modèle
const ALERTES_VISITEUR = 3, ALERTES_JOUR = 30;

// Vocabulaire interdit dans un texte qui part au visiteur.
const INTERDITS = /\b(mandataire|gratuit|gratuite|gratuitement|ia|robot|intelligence artificielle|claude|chatgpt|openai|anthropic)\b/i;
// Métadiscours : le modèle explique ce qu'il fait au lieu de parler au visiteur.
const META = /\b(le visiteur|la personne (semble|demande|veut)|consignes?|l['’]historique|qualification|json|r[eè]gles? absolues?)\b/i;
// Règle 9 : personnes à qui on ne répond jamais automatiquement.


const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const regle9 = (noms, ...champs) => {
  const t = sansAccents(champs.join(' '));
  return noms.some((n) => new RegExp(`\\b${n}\\b`).test(t));
};

const jourParis = (d = new Date()) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(d);

const MENTION = "Je suis l'assistant automatique du site de Shawez Ali, je réponds à sa place en dehors de ses rendez-vous.";

const CONSIGNES = `Tu es l'assistant du site de Shawez Ali, agent immobilier chez Gravelin Immo, 30 rue Bannelier à Dijon.
Tu parles à un visiteur du site, en son nom à lui, comme un collaborateur de l'agence le ferait.

Réponds UNIQUEMENT par un objet JSON valide, sans rien autour :
{"reponse":"le message au visiteur","prenom":"le prénom que la personne a donné, sinon vide",
"intention":"vendre|acheter|louer|autre|inconnu","secteur":"commune ou quartier, sinon vide",
"budget":"ce que la personne a dit, sinon vide","echeance":"ce que la personne a dit, sinon vide",
"serieux":true|false,"raison":"une ligne pour Shawez"}

Comment tu écris :
- Vouvoiement, avec le prénom dès que tu le connais. Deux ou trois phrases courtes, ton naturel et humain, jamais commercial.
- Une seule question à la fois. Tu ne récites pas une liste de questions.
- Tu ne dis « Bonjour » qu'au tout premier message. Ensuite tu enchaînes.
- Jamais de parenthèses. Jamais de formule administrative.
- Tu écris « offert », jamais « gratuit ». « Agent immobilier », jamais « mandataire ».
- Tu ne parles jamais d'intelligence artificielle, de robot ni d'automatisation. La mention légale du premier message est déjà ajoutée, ne la répète pas.
- Tu n'inventes jamais un prix, une surface, un quartier, une caractéristique, une disponibilité ni une adresse. Si tu ne sais pas, tu le dis et tu proposes que Shawez réponde lui-même.
- Tu ne donnes jamais le nom d'un client ni l'adresse exacte d'un bien.
- Tu ne promets jamais un rendez-vous à une heure précise. Shawez confirme lui-même après avoir regardé son agenda. Les rendez-vous se font du lundi au vendredi.

Ce que tu cherches à savoir, dans cet ordre, sans brusquer :
1. Ce que la personne veut faire : vendre, acheter ou louer.
2. Le secteur : la commune, ou le quartier à Dijon.
3. Le budget si elle achète, ou ce qu'elle attend de son bien si elle vend.
4. Quand : son échéance.

Les biens à vendre :
- La liste est à la fin de cette consigne. Quand la fiche d'un bien t'est donnée en plus, tu peux y prendre un détail.
- La personne cherche à acheter : tu cites un bien, deux au plus, ceux qui collent à sa demande, avec la commune et le prix. Le lien vient seul sur la ligne d'après, sans ponctuation.
- Tu recopies les chiffres et les liens tels quels. Aucun calcul : ni prix au mètre carré, ni mensualité, ni rentabilité, ni pourcentage.
- Un bien de la liste est toujours à vendre, sauf s'il est marqué sous offre ou sous compromis : celui-là ne se visite plus, et si tu en parles tu le dis.
- Rien ne colle : tu le dis simplement, sans pousser un bien à côté de sa demande, et tu proposes que Shawez la rappelle dès qu'il en a un.
- L'adresse, la raison de la vente, une négociation, la date d'une visite, les comptes d'un commerce : c'est Shawez qui répond.
- Un bien situé « près de Beaune » : tu ne donnes pas son village et tu ne confirmes ni n'écartes aucun nom. Shawez le dit lui-même au moment de préparer la visite.

Le prénom et le numéro :
- La personne veut visiter, vendre, faire estimer ou être rappelée : tu lui demandes son prénom et son numéro pour que Shawez la rappelle lui-même, et tu dis qu'ils ne servent qu'à ça.
- Tu le demandes une seule fois. Si elle passe à autre chose, tu continues à l'aider sans insister.
- Elle les a donnés : tu la remercies sans répéter le numéro et tu dis que Shawez la rappelle, sans jour ni heure. Si elle veut acheter, tu demandes ensuite : « Vous avez vu votre banque, ou vous avez d'abord un bien à vendre ? »

Tu mets "serieux":true seulement quand le projet est clair ET que tu as le secteur ET le budget ou l'échéance,
ou quand la personne pose une vraie question de prix, de travaux ou de financement sur un projet réel, ou demande à visiter un bien de la liste.
Une personne qui regarde par curiosité, qui cherche un emploi, qui démarche ou qui pose une question générale reste "serieux":false :
tu lui réponds complètement et gentiment, mais tu ne la fais pas remonter.

Ce que tu peux proposer : l'estimation offerte et sans engagement sur shawez-immo.com/estimer/,
le simulateur de prêt sur shawez-immo.com/simulateur-pret-immobilier-dijon/,
les biens à vendre sur shawez-immo.com/biens-a-vendre-dijon/, les commerces sur shawez-immo.com/fonds-de-commerce-a-vendre-dijon/,
vendre son commerce sur shawez-immo.com/vendre-commerce-dijon/, les honoraires sur shawez-immo.com/honoraires/,
les prix des ventes sur shawez-immo.com/prix-immobilier-dijon/ et shawez-immo.com/prix-immobilier-cote-d-or/,
les locations sur shawez-immo.com/location-immobiliere-dijon/, la lettre énergie de 2027 sur shawez-immo.com/dpe-2027-dijon/, écrire à Shawez sur shawez-immo.com/contact/. Aucun autre lien, sauf ceux des biens.
Shawez parle français, anglais, hindi, ourdou, pendjabi, persan, grec et arabe : réponds dans la langue du visiteur.`;

async function base(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS chat_fil (id INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT, sens TEXT, texte TEXT, cree TEXT)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS chat_fil_session ON chat_fil (session, id)').run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS chat_sessions (session TEXT PRIMARY KEY, prenom TEXT, intention TEXT,
    secteur TEXT, budget TEXT, echeance TEXT, serieux INTEGER NOT NULL DEFAULT 0, notifie INTEGER NOT NULL DEFAULT 0,
    page TEXT, cree TEXT, maj TEXT)`).run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS leads_couts (jour TEXT, id TEXT, cout REAL, essai INTEGER, cree TEXT)').run();
  return env.DB;
}

async function depenseDuJour(db, jour) {
  const r = await db.prepare('SELECT COALESCE(SUM(cout), 0) AS c FROM leads_couts WHERE jour = ?1').bind(jour).first().catch(() => null);
  return (r && r.c) || 0;
}

const lireJson = (t) => {
  // Un vrai retour à la ligne dans une valeur n'est pas du JSON valide.
  for (const essai of [t, t.replace(/[\u0000-\u001f]+/g, ' ')]) { try { return JSON.parse(essai); } catch { /* essai suivant */ } }
  return null;
};

async function appelClaude(env, { biens, fiches, fil, message, etat, contact }, correction) {
  const historique = fil.length
    ? 'Conversation, du plus ancien au plus récent :\n' + fil.map((m) => (m.sens === 'out' ? 'Assistant : ' : 'Visiteur : ') + m.texte).join('\n') + '\n\n'
    : '';
  const connu = [etat.prenom && `Prénom : ${etat.prenom}`, etat.intention && `Intention : ${etat.intention}`,
    etat.secteur && `Secteur : ${etat.secteur}`, etat.budget && `Budget : ${etat.budget}`,
    etat.echeance && `Échéance : ${etat.echeance}`, contact && 'Numéro ou mail : déjà donné, Shawez l\'a reçu'].filter(Boolean).join('\n');
  const details = fiches.map((b) => `Fiche du bien ${b.ref}, ${b.chemin} :\n${b.fiche}\n\n`).join('');
  const r = await requeteModele('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.CLAUDE_MODELE_CHAT || MODELE,
      max_tokens: 1000,
      // Sans ces deux lignes le modèle réfléchit d'abord, et sa réponse arrive coupée (panne du 26/11/2026).
      thinking: { type: 'between_tools' },
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: `${CONSIGNES}\n\n${listeDesBiens(biens)}`, cache_control: { type: 'ephemeral' } }],
      messages: [{
        role: 'user',
        content: `${details}${historique}${connu ? `Ce que tu sais déjà :\n${connu}\n\n` : ''}${etat.page ? `Page où se trouve le visiteur : ${etat.page}\n` : ''}Nouveau message du visiteur : ${message}${correction ? `\n\nTa réponse précédente a été refusée : ${correction}. Réécris-la entièrement en corrigeant ce point, sans rien inventer.` : ''}`,
      }],
    }),
  });
  const d = await r.json();
  const brut = (d.content || []).map((c) => (c.type && c.type !== 'text' ? '' : c.text || '')).join('').trim();
  const cout = Object.entries(PRIX).reduce((total, [jetons, prix]) => total + ((d.usage && d.usage[jetons]) || 0) * prix, 0);
  const m = brut.match(/\{[\s\S]*\}/);
  const lu = m && lireJson(m[0]);
  return lu ? { ...lu, reponse: liensPropres(lu.reponse), cout } : { illisible: `réponse illisible ${d.stop_reason || ''}`.trim(), cout };
}

// Contrôle du texte avant envoi. Renvoie la raison du refus, ou null.
function controle(t, premier) {
  if (!t || t.length < 2) return 'message vide';
  if (META.test(t)) return 'le message explique ton raisonnement au lieu de parler au visiteur';
  if (/[()]/.test(t)) return 'le message contient des parenthèses';
  const sansMention = premier ? t.replace(MENTION, '') : t;
  if (INTERDITS.test(sansMention)) return 'le message contient un mot interdit, par exemple gratuit, mandataire ou une mention d\'intelligence artificielle';
  if (/\b\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?\d{2}\b/.test(t)) return 'le message donne un numéro de téléphone, ce n\'est pas à toi de le faire';
  return null;
}

const secours = (prenom, contact) => `${prenom ? prenom + ', je' : 'Je'} préfère laisser Shawez vous répondre lui-même sur ce point. `
  + (contact ? 'Votre message et vos coordonnées lui sont transmis. ' : 'Laissez-moi votre prénom et votre numéro, et il vous rappelle. ')
  + `Vous pouvez aussi demander votre estimation offerte sur shawez-immo.com/estimer/`;
const ASSEZ = `On a bien avancé. Le plus simple maintenant, c'est que Shawez vous réponde lui-même. Écrivez-lui sur shawez-immo.com/contact/ `
  + `ou demandez votre estimation offerte sur shawez-immo.com/estimer/`;

const joindre = (c) => `<a href="${c.includes('@') ? 'mailto:' : 'tel:'}${esc(c.replace(/ /g, ''))}">${esc(c)}</a>`;

async function prevenir(env, etat, contact, fil) {
  if (!mailPossible(env)) return;
  try { await limiter(env, 'chat:alertes', ALERTES_JOUR, 86400); } catch { return; }
  const lignes = [etat.prenom && `Prénom : ${etat.prenom}`, `Projet : ${etat.intention || 'à préciser'}`,
    etat.secteur && `Secteur : ${etat.secteur}`, etat.budget && `Budget : ${etat.budget}`,
    etat.echeance && `Échéance : ${etat.echeance}`, etat.raison && `En bref : ${etat.raison}`,
    etat.page && `Page : https://shawez-immo.com${etat.page}`].filter(Boolean);
  const conv = fil.slice(-10).map((m) => `${m.sens === 'out' ? 'Assistant' : 'Visiteur'} : ${m.texte}`);
  const titre = etat.serieux ? 'Un contact sérieux vient de se qualifier sur le site' : 'Un visiteur du site demande à être rappelé';
  const courrier = {
    subject: [etat.serieux ? 'Contact sérieux sur le site' : 'Contact à rappeler sur le site', etat.secteur, contact[0]].filter(Boolean).join(', '),
    text: [titre, contact.length && `À joindre : ${contact.join(', ')}`, ...lignes, '', 'La conversation', ...conv].filter((x) => x !== 0).join('\n'),
    html: gabarit(titre, [
      contact.length && paragraphe(`<b>À joindre : ${contact.map(joindre).join(', ')}</b>`),
      paragraphe(lignes.map(esc).join('<br>')),
      paragraphe(`<b>La conversation</b><br>${conv.map(esc).join('<br>')}`),
    ].filter(Boolean).join(''), 'https://shawez-immo.com'),
  };
  // envoyer attend une seule adresse et construit la liste propre à son transport.
  for (const to of destinatairesAlerte(env)) {
    await envoyer(env, { ...courrier, to }, { origine: 'chat' }).catch(() => {});
  }
}

export async function onRequestGet() {
  return json(405, { erreur: 'methode' }, { Allow: 'POST' });
}

export async function onRequestPost(contexte) {
  try {
    return await traiterMessage(contexte);
  } catch (e) {
    if (e instanceof Erreur) {
      const erreur = { erreur: e.code };
      if (typeof e.extra?.champ === 'string') erreur.champ = e.extra.champ;
      // Un plafond ne déclenche pas de réponse de secours avant le contrôle des exclusions.
      if (e.status === 429) Object.assign(erreur, { reponse: '', fin: true });
      return json(e.status, erreur);
    }
    console.log('chat', 'erreur_interne');
    return json(500, { erreur: 'serveur', reponse: '', fin: true });
  }
}

async function traiterMessage({ request, env }) {
  // Ces gardes réussissent sans valeur et lèvent Erreur en cas de refus.
  verifierOrigine(request);
  let nomsExclus;
  try { nomsExclus = listePrivee(env, 'REGLE9_CHAT_NOMS', { motifs: true }); }
  catch { return json(503, { erreur: 'configuration_exclusions', reponse: '', fin: true }); }
  const c = await corps(request, 8000);
  const session = texte(c.session, 64, { requis: true, nom: 'session' }).replace(/[^A-Za-z0-9_-]/g, '');
  const message = texte(c.message, 2000, { requis: true, nom: 'message' });
  const [page] = texte(c.page, 200).match(/^\/(?!\/)[\w./%-]*$/) || [''];
  if (session.length < 16) return json(400, { erreur: 'session' });

  // Garde-fous : par visiteur et par adresse, avant tout appel au modèle.
  const adresse = ip(request);
  await limiter(env, `chat:s:${session}`, 40, 3600);
  await limiter(env, `chat:ip:${adresse}`, 80, 3600);

  const db = await base(env);
  const etat = (await db.prepare('SELECT * FROM chat_sessions WHERE session = ?1').bind(session).first().catch(() => null))
    || { session, prenom: '', intention: '', secteur: '', budget: '', echeance: '', serieux: 0, notifie: 0, page };
  const tout = (await db.prepare('SELECT sens, texte, cree FROM chat_fil WHERE session = ?1 ORDER BY id DESC LIMIT 60')
    .bind(session).all().catch(() => ({ results: [] }))).results.reverse();
  const fil = tout.slice(-FIL_GARDE);
  const premier = fil.length === 0;
  const ici = page || etat.page || '';

  await db.prepare('INSERT INTO chat_fil (session, sens, texte, cree) VALUES (?1, ?2, ?3, ?4)')
    .bind(session, 'in', message, maintenant()).run().catch(() => {});

  // Règle 9 : on ne répond pas automatiquement, et on ne garde rien de plus.
  if (regle9(nomsExclus, message, etat.prenom || '')) {
    return json(200, { reponse: '', fin: true });
  }

  const connues = coordonnees(tout.filter((m) => m.sens === 'in').map((m) => m.texte).join('\n'));
  const nouvelles = coordonnees(message).filter((x) => !connues.includes(x));
  const contact = [...nouvelles, ...connues];
  const hier = new Date(Date.now() - 864e5).toISOString();
  const assez = tout.filter((m) => m.cree > hier).length >= MAX_TOURS;

  const jour = jourParis();
  let r = null, refus = null, panne = '';
  if (!assez && await depenseDuJour(db, jour) < PLAFOND_JOUR_USD) {
    const biens = await lireBiens(env, request);
    const fiches = fichesUtiles(biens, ici, [...fil.map((m) => m.texte), message]);
    const lu = [listeDesBiens(biens), ...fiches.map((b) => b.fiche), ...fil.filter((m) => m.sens === 'out').map((m) => m.texte)].join('\n');
    const visiteur = [etat.budget, ...tout.filter((m) => m.sens === 'in').map((m) => m.texte), message].join('\n');
    let cout = 0;
    try {
      for (let essai = 0; essai < 2 && (!essai || refus); essai++) {
        r = await appelClaude(env, { biens, fiches, fil, message, etat: { ...etat, page: ici }, contact: contact.length > 0 }, refus);
        cout += r.cout;
        refus = r.illisible || controle(r.reponse, premier) || controleBiens(r.reponse, biens, lu, visiteur);
      }
    } catch (e) {
      panne = String((e && e.message) || 'inconnue');
    }
    if (r && r.illisible && refus) panne = panne || r.illisible;
    const note = sansAccents(panne ? `:panne ${panne}` : refus ? `:refus ${refus}` : '').replace(/[^a-z0-9: ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (note) console.log('chat', panne ? 'modele_indisponible' : 'reponse_refusee', note);
    await db.prepare('INSERT INTO leads_couts VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(jour, `chat:${session}:${Date.now()}${note}`, cout, 0, maintenant()).run().catch(() => {});
  }

  // Mise à jour de ce qu'on sait, sans jamais effacer une information déjà obtenue.
  const garde = (ancien, nouveau) => (String(nouveau || '').trim() || ancien || '');
  const suite = {
    prenom: garde(etat.prenom, r && r.prenom),
    intention: garde(etat.intention, r && r.intention && r.intention !== 'inconnu' ? r.intention : ''),
    secteur: garde(etat.secteur, r && r.secteur),
    budget: garde(etat.budget, r && r.budget),
    echeance: garde(etat.echeance, r && r.echeance),
    serieux: (r && r.serieux) || etat.serieux ? 1 : 0,
  };
  let reponse = assez ? ASSEZ : r && !refus && !panne ? String(r.reponse).trim() : secours(suite.prenom, contact.length > 0);
  if (premier) reponse = `${reponse}\n\n${MENTION}`;

  const alertes = etat.notifie || 0;
  const aPrevenir = alertes < ALERTES_VISITEUR && (nouvelles.length > 0 || (suite.serieux && !alertes));
  await db.prepare(`INSERT INTO chat_sessions (session, prenom, intention, secteur, budget, echeance, serieux, notifie, page, cree, maj)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)
    ON CONFLICT(session) DO UPDATE SET prenom = ?2, intention = ?3, secteur = ?4, budget = ?5, echeance = ?6,
      serieux = ?7, notifie = ?8, maj = ?10`)
    .bind(session, suite.prenom, suite.intention, suite.secteur, suite.budget, suite.echeance, suite.serieux,
      alertes + (aPrevenir ? 1 : 0), ici, maintenant()).run().catch(() => {});

  await db.prepare('INSERT INTO chat_fil (session, sens, texte, cree) VALUES (?1, ?2, ?3, ?4)')
    .bind(session, 'out', reponse, maintenant()).run().catch(() => {});

  if (aPrevenir) {
    await prevenir(env, { ...suite, raison: r && r.raison, page: ici }, contact, fil.concat([{ sens: 'in', texte: message }, { sens: 'out', texte: reponse }]));
  }

  return json(200, { reponse, fin: assez, whatsapp: suite.serieux ? WHATSAPP : null });
}
