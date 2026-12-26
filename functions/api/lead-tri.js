import { requeteModele } from '../_lib/modele.js';
import { listePrivee } from '../_lib/exclusions-privees.js';
import { sha256 } from '../_lib/base.js';
import { creneauxLibres, reglage } from '../_lib/agenda.js';
import { controle, disponibilites, estAcheteurProprietaire, estLocation, nettoyer, phraseProprietaire, texteDisponibilites, CORRECTIONS } from '../_lib/reponse-lead.js';

/* /api/lead-tri — Étape 2 du cahier des charges API : tri et première réponse des leads (mails de portails, formulaires).

   Appelé par le script Gmail (Apps Script) du compte shawez@gravelin-immo.com, jamais par le public.
   Auth : en-tête X-Boss-Token = env.MANYCHAT_TOKEN (même secret que /api/manychat-dm).

   POST JSON : { id (Message-ID Gmail du MESSAGE, pas du fil), de (adresse du prospect : Reply-To ou adresse extraite, jamais
   la notification de la plateforme), nom_expediteur, objet, corps (texte brut), recu (ISO), source?, essai? (true = rien journalisé) }
   Reprise : un message en « attente », ou dont l'analyse a échoué / a buté sur le plafond, est retraité au passage suivant.
   Réponse : {
     categorie : acheteur | vendeur | info | professionnel | spam,
     serieux : true/false, raison, nom, prenom, telephone, email, bien_ref, question,
     reponse : { objet, corps } | null,
     decision : envoyer | brouillon | attente | rien,  (+ raison_decision)
     notification : une ligne pour Shawez, origine, cout
   }
   Le script Gmail applique la décision : « envoyer » → envoi ; « brouillon » → état « En attente »
   (mode_serveur_non_live, sans création de brouillon Gmail) ; « attente » → libellé,
   envoi au prochain créneau (lun-sam 8 h-20 h) ; « rappel » → prospect sans e-mail fiable : notification « à rappeler » ;
   « rien » → libellé seulement. Puis il CONFIRME : POST {action:'confirme', id, applique:'brouillon|envoye|attente|rappel|rien'}.
   Juste avant Gmail, le script prend une réservation : POST {action:'reserve_envoi', id, jeton, dest_h, corps_h}.
   Après Gmail, POST {action:'finalise_envoi', id, jeton, etat, id_envoye?}. Une confirmation perdue ne permet pas de renvoyer.
   Tant que ce n'est pas confirmé, un nouvel appel reprend la réponse conservée si le catalogue la permet encore.
   Un bien retiré ou un prix devenu incohérent impose une nouvelle analyse ; aucune réponse confirmée n'est reprise.

   Ce que le code garantit, quel que soit le texte du modèle (_lib/reponse-lead.js) : signature nue, jour pris dans les créneaux
   libres du site, une seule question, aucun montant ni adresse inventés. Une réponse refusée est réécrite une fois, pas plus.
   Pas de réponse automatique, « à rappeler » à la place : une location (le catalogue ne contient que les biens à vendre), une
   référence inconnue du catalogue, et les références que l'agence garde pour elle (réglage « lead_refs_a_la_main »).

   Mode : tant que env.LEAD_MODE !== 'live', la décision n'est jamais « envoyer » (brouillon à la place).
   GET ?test=1 → essai sur un faux mail d'acheteur, sans rien écrire dans la base.
*/

const MODELE = 'claude-sonnet-5-5';
const PLAFOND_JOUR_USD = 0.5;
const PRIX_ENTREE = 2 / 1e6, PRIX_SORTIE = 10 / 1e6;
const AGENT_REGISTRE = 'tri-leads-apps-script';
const ID_GMAIL = /^[A-Za-z0-9_-]{1,160}$/;
const JETON_ENVOI = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMPREINTE = /^[0-9a-f]{64}$/;

// Règle 9 : personnes à ne jamais contacter (noms et adresses connues), et dossiers de Marion.



const json = (status, obj) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

function egal(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const propre = (v, n) => String(v || '').replace(/\u0000/g, '').trim().slice(0, n);
const sansAccents = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function regle9(exclusions, ...champs) {
  const t = sansAccents(champs.join(' '));
  if (exclusions.adresses.some(a => t.includes(sansAccents(a).trim()))) return true;
  return exclusions.noms.some(n => new RegExp(`\\b${sansAccents(n)}\\b`).test(t));
}

// Créneau d'envoi : lundi-samedi, 8 h-20 h, heure de Paris
function heureParis(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(d).map(x => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, semaine: p.weekday, heure: Number(p.hour) };
}
function creneauOuvert(d = new Date()) {
  const { semaine, heure } = heureParis(d);
  return !/^dim/i.test(semaine) && heure >= 8 && heure < 20;
}

async function annoncesCompactes(env, request) {
  try {
    const r = await env.ASSETS.fetch(new URL('/annonces.json', request.url));
    if (!r.ok) return { liste: '', index: {}, fermes: [], lisible: false };
    const a = (await r.json()).annonces;
    if (!a || typeof a !== 'object' || Array.isArray(a)) return { liste: '', index: {}, fermes: [], lisible: false };
    const index = {};
    const fermes = Object.entries(a).filter(([, x]) => /^(retirée|vendue?|sous (offre|compromis))$/.test(x.status || '')).map(([ref]) => ref);
    const lignes = Object.entries(a).filter(([, x]) => x.status === 'en vente').map(([ref, x]) => {
      const c = x.caracteristiques || {};
      const prix = c.prix_honoraires_inclus || (x.prix ? `${Number(x.prix).toLocaleString('fr-FR')} €` : '');
      index[ref] = { prix, commune: x.commune || '' };
      const type = (x.chemin || '').split('/')[3] || '';
      return `${ref} | ${type} ${c.nbpiecees ? c.nbpiecees + ' p.' : ''} | ${x.commune || ''} | ${c.surf_carrez || c.surf_habitable || ''} | ${prix}`;
    });
    return { liste: lignes.join('\n').slice(0, 12000), index, fermes, lisible: true };
  } catch (e) { console.log('lead-tri annonces', e.message); return { liste: '', index: {}, fermes: [], lisible: false }; }
}

const CONSIGNES = `Tu tries les demandes reçues par Shawez Ali, agent immobilier chez Gravelin Immo à Dijon (30 rue Bannelier),
et tu écris la première réponse par mail, en son nom, comme lui l'écrirait.

Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour :
{"categorie":"acheteur|vendeur|info|professionnel|spam","location":true|false,"serieux":true|false,"raison":"une ligne",
 "prenom":"","nom":"","telephone":"","email":"","bien_ref":"référence de la liste ou vide","ref_citee":"référence ou nom cité dans le mail, ou vide","question":"ce que la personne demande, en une ligne",
 "reponse":{"objet":"","corps":""} ou null,"notification":"une ligne pour Shawez : prénom, bien, ce qu'il veut, téléphone"}

Règles de tri :
- acheteur : demande sur un bien en vente ou une recherche d'achat ; vendeur : veut vendre ou faire estimer ; info : autre question
  d'un particulier ; professionnel : notaire, banque, diagnostiqueur, autre agence, fournisseur ; spam : publicité, démarchage.
- location = true si la personne veut louer le bien pour elle : loyer, prix par mois, charges comprises, « Locataire intéressé »,
  dossier de locataire. Quelqu'un qui achète un bien déjà loué, ou qui le louera ensuite, est un acheteur : location = false.
- serieux = true si la personne donne un téléphone, une disponibilité, un projet daté ou une question précise.
- Ne recopie que ce qui est écrit dans le mail : un champ absent reste vide. Ne devine jamais un téléphone ou un nom.
- bien_ref : la référence de la liste qui correspond au bien demandé. Si le mail cite une référence (« réf. 498 ») ou un nom
  de commerce absent de la liste, mets-la dans "ref_citee" et laisse bien_ref vide. Recopie les noms propres EXACTEMENT
  (nom du commerce, de la rue, de la personne), sans jamais les modifier.
- Une demande sur un local, un fonds de commerce ou sa disponibilité est « acheteur », pas « info ».

Règles de la réponse (TOUJOURS une réponse pour acheteur, vendeur, info, même si le mail ne donne qu'un téléphone ;
null seulement pour professionnel, spam et location) :
- Vouvoiement. Une ligne de bonjour avec le prénom s'il est donné, sinon « Bonjour Madame Durand » si la civilité est écrite, sinon
  « Bonjour » tout court. Puis trois ou quatre phrases courtes, de longueurs différentes, comme un message tapé vite sur un
  téléphone. On entre dans le sujet dès la deuxième ligne. Aucune formule toute faite, aucun compliment, aucun superlatif.
- Aucune parenthèse, aucun tiret, aucun deux-points, aucune liste, aucune énumération de trois choses, rien en gras.
- D'abord la réponse à la question exacte de la personne, avec un détail vrai tiré de la liste des biens (commune, surface, nombre de
  pièces ou prix tel qu'affiché). Ne redis pas ce qu'elle sait déjà. Si l'information manque, dis en une demi-phrase que vous en
  parlerez sur place.
- Ensuite le rendez-vous, proposé tout de suite. Acheteur sur un bien de la liste : la visite, à un jour pris dans « Mes
  disponibilités ». Vendeur : tu passes voir le bien, l'estimation est offerte, à un jour pris dans la même liste. Recopie le jour, son
  numéro et le moment tels qu'ils sont écrits. Si la personne a donné ses propres disponibilités, choisis dans la liste celle qui
  colle ; sinon prends la proposition par défaut. N'écris jamais un autre jour ni une autre heure que ceux de la liste. Shawez ne travaille
  ni le samedi ni le dimanche : si on lui demande un de ces jours, dis-le en quelques mots et propose un jour de la liste.
- Puis UNE seule question dans tout le message, la dernière phrase.
  Acheteur : « Vous avez vu votre banque, ou vous avez d'abord un bien à vendre ? », mot pour mot. Si son mail répond déjà à cette
  question, demande plutôt si le jour proposé lui va.
  Vendeur : « C'est pour vendre bientôt, ou juste pour avoir une idée du prix ? ». Si son mail le dit déjà, demande plutôt si le jour
  proposé lui va.
- Bien qui ne se visite plus : remercie, dis qu'il n'est plus disponible à la visite pour le moment, propose de parler de sa
  recherche pour lui montrer autre chose, et pose la question de l'acheteur. Aucun jour de visite, aucun document.
- Pas d'excuses, pas de promesse (« je reviens vers vous », « je vérifie et je vous dis »).
- Vendeur : jamais de prix ni de fourchette. Jamais l'adresse exacte d'un bien. Jamais le nom d'un autre client.
- Un bien noté « Près de Beaune » se dit « près de Beaune », sans nommer le village, même si le mail le cite.
- Interdits : « mandataire », « gratuit », « IA », « robot », « automatique », « Claude », « n'hésitez pas ». Dis « agent immobilier », « offert ».
- Ne signe pas : le prénom et le numéro sont ajoutés après.
- Objet : « Re: » + l'objet reçu.

Le ton voulu, sur une demande inventée : « Bonjour Lucie,

Oui, l'appartement de Chevigny est toujours à vendre. Le samedi je ne fais pas de visite, mais je peux vous le montrer mardi 9 mars
dans l'après-midi.

Vous avez vu votre banque, ou vous avez d'abord un bien à vendre ? »`;

/* contexte : { biens, fermes, dispo } ; refus : { reponse, raison } pour un second et dernier essai. */
async function analyser(env, mail, { biens, fermes, dispo }, refus = null) {
  if (!env.ANTHROPIC_API_KEY) throw new Error('cle absente');
  const r = await requeteModele('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.CLAUDE_MODELE_LEADS || MODELE,
      max_tokens: 1500,
      thinking: { type: 'between_tools' },
      output_config: { effort: 'low' },
      system: CONSIGNES,
      messages: [{
        role: 'user',
        content: `Biens en vente (référence | type | commune | surface | prix affiché) :\n${biens || '(liste indisponible)'}\n\n` +
          `Références qui ne se visitent plus : ${fermes.join(', ') || 'aucune'}\n\n${texteDisponibilites(dispo)}\n\n` +
          `Mail reçu\nDe : ${mail.nom_expediteur} <${mail.de}>\nObjet : ${mail.objet}\nSource : ${mail.source || 'inconnue'}\n\n${mail.corps}` +
          (refus ? `\n\nUn premier texte a été refusé, parce qu'${CORRECTIONS[refus.raison] || 'il ne respecte pas les règles'} :\n« ${refus.reponse.corps} »\nRéécris-le en corrigeant ce défaut, et redonne le JSON complet.` : ''),
      }],
    }),
  });
  const d = await r.json();
  const brut = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
  const debut = brut.indexOf('{'), fin = brut.lastIndexOf('}');
  let res = null;
  try { res = JSON.parse(brut.slice(debut, fin + 1)); } catch (e) { /* traité plus bas */ }
  return { res, usage: d.usage || null, stop: d.stop_reason || null };
}

async function journal(env) {
  if (!env.DB) return null;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS leads_tri (
    id TEXT PRIMARY KEY, recu TEXT, de TEXT, categorie TEXT, serieux INTEGER, bien_ref TEXT, telephone TEXT,
    decision TEXT, raison TEXT, origine TEXT, entree INTEGER, sortie INTEGER, cout REAL, jour TEXT, cree TEXT)`).run();
  // Réponse conservée jusqu'à confirmation par le script Gmail (aucune demande perdue, aucun nouvel appel facturé)
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS leads_reponses (id TEXT PRIMARY KEY, resultat TEXT, cree TEXT)').run();
  // Coûts des essais, comptés à part (jamais mélangés au journal des vrais leads)
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS leads_essais (jour TEXT, cout REAL, cree TEXT)').run();
  // Journal des coûts en ajout seul (plafond du jour, alerte mensuelle) : jamais modifié ni remplacé
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS leads_couts (jour TEXT, id TEXT, cout REAL, essai INTEGER, cree TEXT)').run();
  return env.DB;
}

/* Les acheteurs qui ont écrit dans les 48 heures avant ce mail. */
async function acheteursProches(base, recu) {
  const lu = Date.parse(recu), fin = Number.isNaN(lu) ? Date.now() : lu;
  const { results } = await base.prepare(`SELECT r.resultat FROM leads_tri t JOIN leads_reponses r ON r.id = t.id
      WHERE t.categorie = 'acheteur' AND t.recu >= ?1 AND t.recu < ?2 ORDER BY t.recu DESC LIMIT 4`)
    .bind(new Date(fin - 48 * 3600000).toISOString(), new Date(fin).toISOString()).all();
  return (results || []).map((x) => JSON.parse(x.resultat));
}

/* Une liste JSON de textes rangée dans un réglage ; vide si elle manque ou ne se lit pas. */
function lireListe(valeur) {
  try { const l = JSON.parse(valeur || '[]'); return Array.isArray(l) ? l.map(String) : []; } catch (e) { return []; }
}

const formatValide = (valeur, expression) => typeof valeur === 'string' && expression.test(valeur);

async function registreEnvoi(env, c, exclusions) {
  if (!formatValide(c.id, ID_GMAIL) || !formatValide(c.jeton, JETON_ENVOI)) {
    return json(400, { error: 'champs' });
  }
  const registre = env.REGISTRE_ENVOIS;
  if (!registre) return json(503, { error: 'registre_indisponible' });
  const jeton = c.jeton.toLowerCase(), motif = `reponse:${c.id}`;

  try {
    if (c.action === 'reserve_envoi') {
      if (!formatValide(c.dest_h, EMPREINTE) || !formatValide(c.corps_h, EMPREINTE)) {
        return json(400, { error: 'champs' });
      }
      if (env.LEAD_MODE !== 'live' || !creneauOuvert()) return json(409, { error: 'envoi_non_autorise' });
      if (!env.DB) return json(503, { error: 'registre_indisponible' });
      const lead = await env.DB.prepare('SELECT de, decision, raison FROM leads_tri WHERE id = ?1').bind(c.id).first();
      if (!lead || !['envoyer', 'attente'].includes(lead.decision) || String(lead.raison || '').startsWith('applique:')
          || !lead.de || regle9(exclusions, lead.de) || await sha256(lead.de.trim().toLowerCase()) !== c.dest_h) {
        return json(409, { error: 'envoi_non_autorise' });
      }
      const ligne = await registre.prepare(`INSERT INTO envois (jeton, canal, dest_h, motif, corps_h, agent)
        VALUES (?1, 'email', ?2, ?3, ?4, ?5) ON CONFLICT DO NOTHING RETURNING jeton, etat`)
        .bind(jeton, c.dest_h, motif, c.corps_h, AGENT_REGISTRE).first();
      if (ligne === null) return json(409, { error: 'reservation_refusee' });
      if (ligne?.jeton !== jeton || ligne.etat !== 'reserve') return json(503, { error: 'registre_indisponible' });
      return json(200, { reserve: true, jeton, etat: ligne.etat });
    }

    const etat = c.etat;
    if (!['envoye', 'a_verifier', 'non_envoye'].includes(etat)
        || (etat === 'envoye' ? !formatValide(c.id_envoye, ID_GMAIL) || c.id_envoye === c.id : c.id_envoye !== undefined)) {
      return json(400, { error: 'champs' });
    }
    const preuve = etat === 'envoye' ? c.id_envoye : etat === 'a_verifier' ? 'issue_gmail_inconnue' : 'avant_appel_gmail';
    const ligne = await registre.prepare(`UPDATE envois SET etat = ?4, preuve = ?5
      WHERE jeton = ?1 AND canal = 'email' AND motif = ?2 AND agent = ?3
        AND (etat = 'reserve' OR (etat = 'a_verifier' AND ?4 = 'envoye')) RETURNING etat`)
      .bind(jeton, motif, AGENT_REGISTRE, etat, preuve).first();
    if (ligne?.etat === etat) return json(200, { ok: true, etat });
    if (ligne !== null) return json(503, { error: 'registre_indisponible' });

    // Rejouer l'accusé, jamais l'envoi, si la première confirmation HTTP s'est perdue.
    const precedent = await registre.prepare(`SELECT etat, preuve FROM envois
      WHERE jeton = ?1 AND canal = 'email' AND motif = ?2 AND agent = ?3`).bind(jeton, motif, AGENT_REGISTRE).first();
    if (precedent?.etat === etat && precedent.preuve === preuve) return json(200, { ok: true, etat });
    return json(409, { error: 'finalisation_refusee' });
  } catch {
    return json(503, { error: 'registre_indisponible' });
  }
}

export async function onRequest({ request, env }) {
  try {
    if (!egal(request.headers.get('X-Boss-Token') || '', env.MANYCHAT_TOKEN || '')) return json(401, { error: 'acces' });

    let exclusions;
    try {
      exclusions = {
        adresses: listePrivee(env, 'REGLE9_LEAD_ADRESSES'),
        noms: listePrivee(env, 'REGLE9_LEAD_NOMS', { motifs: true }),
      };
    } catch {
      return json(503, { error: 'configuration_exclusions', decision: 'rien', reponse: null, notification: '' });
    }


    let mail, test = false;
    if (request.method === 'GET') {
      const u = new URL(request.url);
      if (!u.searchParams.get('test')) return json(200, { ready: !!env.ANTHROPIC_API_KEY, mode: env.LEAD_MODE === 'live' ? 'live' : 'test', creneau: creneauOuvert() });
      test = true;
      mail = {
        id: `test-${Date.now()}`, de: 'lucie.test@example.com', nom_expediteur: 'Lucie Martin', source: 'Leboncoin',
        objet: 'Demande sur votre annonce appartement Chevigny-Saint-Sauveur',
        corps: u.searchParams.get('c') || "Bonjour, l'appartement de Chevigny est-il toujours disponible ? Je suis intéressée pour une visite samedi. Mon numéro : 06 00 00 00 00. Lucie",
        recu: new Date().toISOString(),
      };
    } else if (request.method === 'POST') {
      const c = await request.json().catch(() => ({}));
      if (c.action === 'reserve_envoi' || c.action === 'finalise_envoi') return registreEnvoi(env, c, exclusions);
      if (c.action === 'confirme') {
        // Le script confirme que la décision a bien été appliquée dans Gmail (brouillon créé, envoyé, libellé posé…)
        const id = propre(c.id, 200), applique = propre(c.applique, 30);
        if (!id || !applique) return json(400, { error: 'champs' });
        const b = await journal(env);
        // « attente » n'est qu'un libellé provisoire : le message reste repris au prochain créneau
        const raison = applique === 'attente' ? 'attente_libellee' : `applique:${applique}`;
        const r = await b.prepare('UPDATE leads_tri SET raison = ?2 WHERE id = ?1').bind(id, raison).run();
        return json(200, { ok: true, modifie: (r.meta && r.meta.changes) || 0 });
      }
      mail = {
        id: propre(c.id, 200), de: propre(c.de, 200).toLowerCase(), nom_expediteur: propre(c.nom_expediteur, 120),
        objet: propre(c.objet, 300), corps: propre(c.corps, 8000), recu: propre(c.recu, 40), source: propre(c.source, 60),
      };
      if (!mail.id || !mail.corps) return json(400, { error: 'champs' });
      // Essai : analyse complète mais rien n'est journalisé (l'id réel n'est pas « consommé »)
      if (c.essai === true) test = true;
    } else return json(405, { error: 'methode' });

    const base = await journal(env).catch(e => { console.log('lead-tri journal', e.message); return null; });
    const { jour } = heureParis();
    // Une réponse conservée reste soumise aux exclusions actuelles.
    const exclu = regle9(exclusions, mail.de, mail.nom_expediteur, mail.corps.slice(-400));
    let catalogue = null;
    // Sans base, pas de calendrier : la réponse ne propose alors aucun jour
    const dispo = base && !exclu ? await creneauxLibres(base, new Date()).then((c) => disponibilites(c)).catch(() => null) : null;
    if (base && !test) {
      // Déjà confirmé par le script (applique:…) ou décision « rien » → doublon.
      // Analysé mais pas confirmé → reprise sans appel facturé si le catalogue reste cohérent ; créneau réévalué.
      // Échec d'analyse ou plafond → nouvelle analyse.
      const deja = await base.prepare('SELECT decision, raison FROM leads_tri WHERE id = ?1').bind(mail.id).first();
      if (deja) {
        const confirme = String(deja.raison || '').startsWith('applique:');
        if (confirme || deja.decision === 'rien') return json(200, { decision: 'rien', raison_decision: 'doublon', decision_initiale: deja.decision, categorie: null, reponse: null });
        if (!exclu && !['analyse_impossible', 'plafond'].includes(deja.raison)) {
          const g = await base.prepare('SELECT resultat FROM leads_reponses WHERE id = ?1').bind(mail.id).first();
          if (g && g.resultat) {
            const r = JSON.parse(g.resultat);
            let reprendre = true;
            const reference = propre(r.bien_ref || r.ref_citee, 80);
            if (['attente', 'envoyer'].includes(r.decision) && reference) {
              catalogue = await annoncesCompactes(env, request);
              // Une panne de lecture ne signifie pas que le bien a été retiré : attendre sans envoyer.
              if (!catalogue.lisible) return json(200, { ...r, decision: 'attente', raison_decision: 'catalogue_indisponible', reponse: null, reprise: true, cout: 0 });
              const bien = catalogue.index[reference];
              // Refaire seulement l'analyse de ce message si disponibilité ou prix cité ont changé.
              // … ou si le jour proposé n'est plus libre.
              reprendre = (r.bien_ref ? !!bien : !bien) && !controle(r.reponse, { prix: bien ? bien.prix : '', dispo });
            }
            if (reprendre) {
              const ouvert = creneauOuvert();
              if (r.decision === 'attente' && ouvert) { r.decision = 'envoyer'; r.raison_decision = 'reprise_creneau'; }
              if (r.decision === 'envoyer' && env.LEAD_MODE !== 'live') { r.decision = 'brouillon'; r.raison_decision = 'mode_test'; }
              else if (r.decision === 'envoyer' && !ouvert) { r.decision = 'attente'; r.raison_decision = 'hors_creneau'; }
              return json(200, { ...r, reprise: true, cout: 0 });
            }
          }
        }
      }
    }

    // Règle 9 avant tout appel
    if (exclu) {
      if (base && !test) await base.prepare('INSERT OR IGNORE INTO leads_tri (id, recu, de, decision, raison, origine, cout, jour, cree) VALUES (?1,?2,?3,?4,?5,?6,0,?7,?8)')
        .bind(mail.id, mail.recu, mail.de, 'rien', 'regle9', 'regle9', jour, new Date().toISOString()).run();
      return json(200, { decision: 'rien', raison_decision: 'regle9', categorie: null, reponse: null, notification: '' });
    }

    let depense = 0;
    if (base) {
      const r = await base.prepare('SELECT COALESCE(SUM(cout), 0) AS c FROM leads_couts WHERE jour = ?1').bind(jour).first();
      depense = (r && r.c) || 0;
    }
    if (depense >= PLAFOND_JOUR_USD) {
      if (base && !test) await base.prepare(`INSERT INTO leads_tri (id, recu, de, decision, raison, origine, cout, jour, cree) VALUES (?1,?2,?3,?4,?5,?6,0,?7,?8)
          ON CONFLICT(id) DO UPDATE SET decision = excluded.decision, raison = excluded.raison`)
        .bind(mail.id, mail.recu, mail.de, 'brouillon', 'plafond', 'plafond', jour, new Date().toISOString()).run().catch(() => {});
      return json(200, { decision: 'brouillon', raison_decision: 'plafond', categorie: null, reponse: null,
        notification: `Nouveau mail de ${mail.nom_expediteur || mail.de} : « ${mail.objet} » (plafond du jour atteint, à traiter à la main)` });
    }

    const { liste, index, fermes } = catalogue || await annoncesCompactes(env, request);
    const contexte = { biens: liste, fermes, dispo };
    const verifier = (x) => {
      const ref = x.bien_ref && index[x.bien_ref] ? x.bien_ref : '';
      return controle(x.reponse, { prix: ref ? index[ref].prix : '', dispo, jourAttendu: x.categorie === 'vendeur' || (x.categorie === 'acheteur' && !!ref) });
    };
    const lireAnalyse = async (refus) => {
      const a = await analyser(env, mail, contexte, refus);
      usage = { input_tokens: ((usage && usage.input_tokens) || 0) + ((a.usage && a.usage.input_tokens) || 0), output_tokens: ((usage && usage.output_tokens) || 0) + ((a.usage && a.usage.output_tokens) || 0) };
      if (a.res && a.res.reponse && a.res.reponse.corps) a.res.reponse.corps = nettoyer(a.res.reponse.corps);
      return a.res;
    };
    let res = null, usage = null, origine = 'claude';
    const proprietaire = estAcheteurProprietaire(mail);
    if (proprietaire) {
      const proches = base ? await acheteursProches(base, mail.recu).catch((e) => { console.log('lead-tri acheteurs', e.message); return []; }) : [];
      origine = 'seloger';
      res = { categorie: 'vendeur', serieux: true, raison: 'acheteur déjà propriétaire', notification: phraseProprietaire(proches) };
    } else try {
      res = await lireAnalyse();
      if (!res || !res.categorie) origine = 'secours_json';
      else {
        if (estLocation(mail)) res.location = true;
        const raison = res.location === true || ['professionnel', 'spam'].includes(res.categorie) ? null : verifier(res);
        if (raison) {
          const second = await lireAnalyse({ reponse: res.reponse, raison }).catch((e) => { console.log('lead-tri second essai', e.message); return null; });
          if (second && second.categorie === res.categorie && second.reponse && !verifier(second)) res = { ...second, location: res.location };
        }
      }
    } catch (e) {
      console.log('lead-tri claude', e.message);
      origine = ('secours_api:' + String(e.message || '').replace(/sk-[\w-]+/g, '***')).slice(0, 160);
    }
    const cout = usage ? (usage.input_tokens || 0) * PRIX_ENTREE + (usage.output_tokens || 0) * PRIX_SORTIE : 0;

    let decision, raisonDecision;
    const ref = res && res.bien_ref && index[res.bien_ref] ? res.bien_ref : '';
    const refCitee = res ? propre(res.ref_citee, 80) : '';
    const emailFiable = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail.de || '');
    const aLaMain = base ? lireListe(await reglage(base, 'lead_refs_a_la_main')) : [];
    if (!res || !res.categorie) { decision = 'brouillon'; raisonDecision = 'analyse_impossible'; }
    else if (proprietaire) { decision = 'rappel'; raisonDecision = 'acheteur_proprietaire'; }
    else if (['professionnel', 'spam'].includes(res.categorie)) { decision = 'rien'; raisonDecision = res.categorie; }
    // Trois cas où une réponse toute seule dirait une chose fausse, ou répondrait à la place d'un autre : une personne s'en charge
    else if (res.location === true) { decision = 'rappel'; raisonDecision = 'location'; res.reponse = null; }
    else if ([ref, refCitee].some((x) => x && aLaMain.includes(x))) { decision = 'rappel'; raisonDecision = 'reference_a_la_main'; res.reponse = null; }
    else if (res.categorie === 'acheteur' && refCitee && !ref && !fermes.includes(refCitee)) { decision = 'rappel'; raisonDecision = 'reference_inconnue'; res.reponse = null; }
    else if (!res.reponse || !emailFiable) {
      // Prospect joignable seulement par téléphone (ou sans réponse rédigée) : jamais perdu, il part en « à rappeler »
      decision = 'rappel'; raisonDecision = emailFiable ? 'sans_reponse' : 'sans_email';
    }
    else {
      const refus = verifier(res);
      if (refus) { decision = 'brouillon'; raisonDecision = `controle_${refus}`; }
      else if (env.LEAD_MODE !== 'live') { decision = 'brouillon'; raisonDecision = 'mode_test'; }
      else if (!creneauOuvert()) { decision = 'attente'; raisonDecision = 'hors_creneau'; }
      else { decision = 'envoyer'; raisonDecision = 'ok'; }
    }

    if (base && cout) {
      await base.prepare('INSERT INTO leads_couts VALUES (?1, ?2, ?3, ?4, ?5)').bind(jour, mail.id, cout, test ? 1 : 0, new Date().toISOString()).run().catch(() => {});
    }
    if (base && test && cout) {
      await base.prepare('INSERT INTO leads_essais VALUES (?1, ?2, ?3)').bind(jour, cout, new Date().toISOString()).run().catch(() => {});
    }
    if (base && !test) {
      await base.prepare(`INSERT INTO leads_tri VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)
        ON CONFLICT(id) DO UPDATE SET categorie = excluded.categorie, serieux = excluded.serieux, bien_ref = excluded.bien_ref,
          telephone = excluded.telephone, decision = excluded.decision, raison = excluded.raison, origine = excluded.origine,
          entree = entree + excluded.entree, sortie = sortie + excluded.sortie, cout = cout + excluded.cout`)
        .bind(mail.id, mail.recu, mail.de, res ? res.categorie || '' : '', res && res.serieux ? 1 : 0, ref, res ? propre(res.telephone, 30) : '',
          decision, raisonDecision, origine, usage ? usage.input_tokens || 0 : 0, usage ? usage.output_tokens || 0 : 0, cout, jour, new Date().toISOString())
        .run().catch(e => console.log('lead-tri insert', e.message));
    }

    const resultat = {
      categorie: res ? res.categorie : null, serieux: !!(res && res.serieux), raison: res ? res.raison || '' : '',
      prenom: res ? res.prenom || '' : '', nom: res ? res.nom || '' : '', telephone: res ? res.telephone || '' : '',
      email: res ? res.email || mail.de : mail.de, bien_ref: ref, ref_citee: refCitee,
      hors_catalogue: !!(refCitee && !ref), question: res ? res.question || '' : '',
      reponse: res && res.reponse ? res.reponse : null,
      decision, raison_decision: raisonDecision,
      notification: res && res.notification ? res.notification : `Nouveau mail de ${mail.nom_expediteur || mail.de} : « ${mail.objet} »`,
      origine, cout: Math.round(cout * 1e5) / 1e5, depense_jour: Math.round((depense + cout) * 1e4) / 1e4,
    };
    if (base && !test && res && res.categorie) {
      await base.prepare('INSERT OR REPLACE INTO leads_reponses VALUES (?1, ?2, ?3)')
        .bind(mail.id, JSON.stringify(resultat), new Date().toISOString()).run().catch(e => console.log('lead-tri reponse', e.message));
    }
    return json(200, resultat);
  } catch (e) {
    console.log('lead-tri', e && e.stack);
    return json(500, { error: 'serveur' });
  }
}
