/* Première réponse par mail à une demande : les garanties tenues par le code (functions/_lib/reponse-lead.js) et le parcours
   complet de /api/lead-tri avec un modèle simulé. Tout est inventé ici, aucun appel réseau, rien n'est envoyé. */
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {controle, disponibilites, estLocation, nettoyer, phraseProprietaire, texteDisponibilites, SIGNATURE} from '../../../functions/_lib/reponse-lead.js';
import {creneaux} from '../../../functions/_lib/suivi.js';
import {onRequest} from '../../../functions/api/lead-tri.js';

const LUNDI = new Date('2027-02-08T09:00:00Z');                     // 10 h à Paris
const SANS_AGENDA = () => disponibilites({jours: creneaux(LUNDI, 6), agenda: 'non'}, LUNDI);
const AVEC_AGENDA = () => disponibilites({jours: creneaux(LUNDI, 6), agenda: 'relie'}, LUNDI);
const QUESTION = "Vous avez vu votre banque, ou vous avez d'abord un bien à vendre ?";
const signe = (t) => `${t}\n\n${SIGNATURE}`;

test('signature nue, tirets longs et parenthèses retirés sans changer le sens', () => {
  assert.equal(nettoyer('Bonjour Lucie,\n\nOui (réf. 700), il est libre — à partir de mars.\n\nCordialement,\nShawez Ali — agent immobilier, Gravelin Immo, Dijon — 07 67 57 92 28'),
    signe('Bonjour Lucie,\n\nOui, réf. 700, il est libre, à partir de mars.'));
  assert.equal(nettoyer('Bonjour,\n\nÇa marche (mardi).\n\nShawez\n07 67 57 92 28'), signe('Bonjour,\n\nÇa marche, mardi.'));
  assert.equal(nettoyer('Bonjour,\n\nJe travaille chez Gravelin Immo depuis un moment, on se voit mardi et je vous explique tout ça sur place, tranquillement.'),
    signe('Bonjour,\n\nJe travaille chez Gravelin Immo depuis un moment, on se voit mardi et je vous explique tout ça sur place, tranquillement.'));
  assert.equal(nettoyer('Bonjour,\n\nMardi, ça marche.\n\nBien cordialement\nShawez Ali\nAgent immobilier, Gravelin Immo\nTél. : 07 67 57 92 28'), signe('Bonjour,\n\nMardi, ça marche.'));
  assert.equal(nettoyer(''), '');
});

test('jours à proposer : jamais le jour même, le jour et le moment sans agenda, l\'heure exacte s\'il est relié', () => {
  const a = SANS_AGENDA(), b = AVEC_AGENDA();
  assert.equal(a.defaut, "mardi 9 février dans l'après-midi");
  assert.equal(b.defaut, 'mardi 9 février à 17 h');
  assert.ok(!a.jours.some((j) => j.texte === 'lundi 8 février'));
  assert.match(texteDisponibilites(a), /sans jamais donner d'heure/);
  assert.doesNotMatch(texteDisponibilites(a), /\d h\b/);
  assert.match(texteDisponibilites(b), /mercredi 10 février : 11 h, 14 h/);
  assert.equal(disponibilites({jours: [], agenda: 'non'}, LUNDI), null);
  assert.match(texteDisponibilites(null), /Ne propose aucun jour/);
});

test('contrôle : chaque défaut est refusé, une bonne réponse passe', () => {
  const dispo = SANS_AGENDA(), avec = (corps, o = {}) => controle({objet: 'Re: Demande', corps: signe(corps)}, {prix: '190 000 €', dispo, jourAttendu: true, ...o});
  const bonne = `Bonjour Lucie,\n\nOui, il est toujours à vendre, à 190 000 €. Je peux vous le montrer mardi 9 février dans l'après-midi.\n\n${QUESTION}`;
  assert.equal(avec(bonne), null);
  assert.equal(avec(`Bonjour,\n\nLe samedi je ne fais pas de visite, mais mardi 9 février dans l'après-midi ça marche.\n\n${QUESTION}`), null);
  for (const [corps, raison] of [
    [`Je peux vous le montrer samedi, ou mardi 9 février.\n\n${QUESTION}`, 'weekend'],
    [`Je peux vous le montrer lundi 8 février.\n\n${QUESTION}`, 'jour'],
    [`Je peux vous le montrer mardi 16 février.\n\n${QUESTION}`, 'jour'],
    [`Je peux vous le montrer mardi 9 février à 15 h.\n\n${QUESTION}`, 'heure'],
    [`On peut le voir ensemble quand vous voulez.\n\n${QUESTION}`, 'sans_jour'],
    ['Mardi 9 février, ça vous va ? Vous avez vu votre banque ?', 'questions'],
    [`Il est à 185 000 €. Mardi 9 février ?`, 'montant'],
    ['Je vous propose ceci : mardi 9 février.', 'deux_points'],
    ["N'hésitez pas à venir mardi 9 février.", 'formule'],
    ['Je reviens vers vous mardi 9 février.', 'promesse'],
    ['On se retrouve au 12 rue des Exemples mardi 9 février.', 'adresse'],
    ['La visite est gratuite mardi 9 février.', 'vocabulaire'],
    ['Un bien rare, à voir mardi 9 février.', 'qualificatif'],
  ]) assert.equal(avec(corps), raison, corps);
  const relie = {dispo: AVEC_AGENDA()};
  assert.equal(avec(`Je peux vous le montrer mardi 9 février à 17 h.\n\n${QUESTION}`, relie), null);
  assert.equal(avec(`Je peux vous le montrer mardi 9 février à 12 h.\n\n${QUESTION}`, relie), 'heure');
  assert.equal(avec(`Je peux vous le montrer mardi 9 février à 17 h 30.\n\n${QUESTION}`, relie), 'heure');
});

test('location : reconnue au texte du portail, un achat locatif reste un achat', () => {
  assert.ok(estLocation({objet: 'Un locataire est intéressé par un de vos biens', corps: ''}));
  assert.ok(estLocation({objet: 'Demande', corps: 'Locataire intéressé'}));
  assert.ok(!estLocation({objet: 'Un acquéreur est intéressé par un de vos biens', corps: 'Acquéreur intéressé. 119 000 €. Appartement loué, le locataire est en place.'}));
  assert.ok(estLocation({objet: 'Appartement T3', corps: 'Loyer 650 €/mois CC'}));
  assert.ok(!estLocation({objet: 'Demande de visite', corps: 'Quel est le loyer actuel ? Je cherche un investissement locatif.'}));
});

function d1(sql) {
  return {prepare(requete) {
    let args = [];
    return {
      bind(...v) { args = v; return this; },
      async first() { return sql.prepare(requete).get(...args) || null; },
      async all() { return {results: sql.prepare(requete).all(...args)}; },
      async run() { return {meta: {changes: Number(sql.prepare(requete).run(...args).changes)}}; },
    };
  }};
}

/* Un passage du script Gmail : le mail reçu, et ce que le modèle simulé répond à chaque appel. */
async function passage(t, {mail = {}, modele = [], base = new DatabaseSync(':memory:'), maintenant = LUNDI, reglages = {}}) {
  t.mock.timers.reset();
  t.mock.timers.enable({apis: ['Date'], now: maintenant});
  base.exec('CREATE TABLE IF NOT EXISTS reglages (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)');
  for (const [cle, valeur] of Object.entries(reglages)) base.prepare('INSERT OR REPLACE INTO reglages VALUES (?,?)').run(cle, valeur);
  const demandes = [];
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    assert.equal(String(url), 'https://api.anthropic.com/v1/messages');
    demandes.push(JSON.parse(o.body));
    const r = modele[demandes.length - 1];
    assert.ok(r, 'un appel de trop au modèle');
    return Response.json({content: [{type: 'text', text: JSON.stringify(r)}], usage: {input_tokens: 1000, output_tokens: 200}});
  });
  const annonce = (status) => ({status, commune: 'Ville Fictive', chemin: '/vente/1-ville/appartement/t2', caracteristiques: {prix_honoraires_inclus: '190 000 €'}});
  const env = {
    DB: d1(base), MANYCHAT_TOKEN: 'synthetic-only', ANTHROPIC_API_KEY: 'synthetic-only', LEAD_MODE: 'live',
    REGLE9_LEAD_ADRESSES: '["exclu@example.invalid"]', REGLE9_LEAD_NOMS: '["Personne Exclue"]',
    ASSETS: {fetch: async () => Response.json({annonces: {700: annonce('en vente'), 701: annonce('en vente'), 702: annonce('retirée')}})},
  };
  const r = await onRequest({env, request: new Request('https://site.example.invalid/api/lead-tri', {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-Boss-Token': env.MANYCHAT_TOKEN},
    body: JSON.stringify({id: 'message-1', de: 'lucie@example.invalid', nom_expediteur: 'Lucie Exemple', objet: 'Demande', corps: 'Bonjour, est-il toujours disponible ?', ...mail}),
  })});
  return {r: await r.json(), demandes, base};
}
const analyse = (corps, o = {}) => ({categorie: 'acheteur', location: false, serieux: true, prenom: 'Lucie', bien_ref: '700', ref_citee: '700', reponse: corps ? {objet: 'Re: Demande', corps} : null, notification: 'Lucie, réf. 700', ...o});
const BONNE = `Bonjour Lucie,\n\nOui, il est toujours à vendre. Je peux vous le montrer mardi 9 février dans l'après-midi.\n\n${QUESTION}`;

test('demande sur un bien en vente : une réponse signée, avec un jour pris dans les créneaux libres', async t => {
  const {r, demandes} = await passage(t, {modele: [analyse(BONNE)]});
  assert.equal(r.decision, 'envoyer'); assert.equal(demandes.length, 1);
  assert.equal(r.reponse.corps, signe(BONNE));
  const texte = demandes[0].messages[0].content;
  assert.match(texte, /À proposer par défaut : mardi 9 février dans l'après-midi/);
  assert.match(texte, /ne se visitent plus : 702/);
});

test('absences notées dans la base : le modèle ne les voit jamais comme un jour libre', async t => {
  const {demandes} = await passage(t, {modele: [analyse(BONNE.replace('mardi 9', 'jeudi 11'))], reglages: {absences: '[{"du":"2027-02-09","au":"2027-02-10"}]'}});
  assert.match(demandes[0].messages[0].content, /par défaut : jeudi 11 février/);
  assert.doesNotMatch(demandes[0].messages[0].content, /mardi 9 février|mercredi 10 février/);
});

test('un samedi proposé est réécrit une fois ; deux refus de suite : rien ne part', async t => {
  const samedi = analyse(`Bonjour Lucie,\n\nOn peut se voir samedi.\n\n${QUESTION}`);
  const a = await passage(t, {modele: [samedi, analyse(BONNE)]});
  assert.equal(a.r.decision, 'envoyer'); assert.equal(a.demandes.length, 2); assert.equal(a.r.reponse.corps, signe(BONNE));
  assert.match(a.demandes[1].messages[0].content, /propose le samedi ou le dimanche/);
  const b = await passage(t, {modele: [samedi, samedi]});
  assert.equal(b.r.decision, 'brouillon'); assert.equal(b.r.raison_decision, 'controle_weekend'); assert.equal(b.demandes.length, 2);
});

test('location, référence inconnue, référence gardée par l\'agence : à rappeler, aucune réponse toute seule', async t => {
  for (const [modele, raison, reglages] of [
    [analyse(BONNE, {location: true}), 'location', {}],
    [analyse(BONNE, {bien_ref: '', ref_citee: '999'}), 'reference_inconnue', {}],
    [analyse(BONNE, {bien_ref: '701', ref_citee: '701'}), 'reference_a_la_main', {lead_refs_a_la_main: '["701"]'}],
  ]) {
    const {r, demandes} = await passage(t, {modele: [modele], reglages});
    assert.equal(r.decision, 'rappel', raison); assert.equal(r.raison_decision, raison); assert.equal(r.reponse, null); assert.equal(demandes.length, 1);
    assert.equal(r.notification, 'Lucie, réf. 700');
  }
  const portail = await passage(t, {mail: {objet: 'Locataire intéressé'}, modele: [analyse(BONNE)]});
  assert.equal(portail.r.raison_decision, 'location'); assert.equal(portail.r.reponse, null);
});

test('SeLoger signale un acheteur déjà propriétaire : à rappeler avec son nom probable, sans modèle ni réponse', async t => {
  const signal = {id: 'signal-1', de: '', nom_expediteur: 'My SeLoger Pro', objet: "Mandat potentiel auprès d'un acquéreur", corps: "Un acquéreur a mentionné être actuellement propriétaire.\nNe passez pas à côté d'un potentiel mandat"};
  const {base} = await passage(t, {mail: {recu: '2027-02-06T08:00:00.000Z', id: 'ancien'}, modele: [analyse(BONNE, {prenom: 'Ancienne'})]});
  await passage(t, {base, mail: {recu: '2027-02-08T08:30:00.000Z'}, modele: [analyse(BONNE, {nom: 'Exemple'})]});
  const demain = new Date('2027-02-09T09:00:00Z'), recu = '2027-02-09T08:50:00.000Z';
  const {r, demandes} = await passage(t, {base, maintenant: demain, mail: {...signal, recu}});
  assert.equal(demandes.length, 0); assert.equal(r.decision, 'rappel'); assert.equal(r.raison_decision, 'acheteur_proprietaire');
  assert.equal(r.categorie, 'vendeur'); assert.equal(r.reponse, null); assert.equal(r.cout, 0);
  assert.equal(r.notification, "SeLoger signale un acheteur déjà propriétaire, sans doute Lucie Exemple, réf. 700. Lui demander s'il vend.");
  assert.deepEqual({...base.prepare("SELECT categorie, decision, origine FROM leads_tri WHERE id = 'signal-1'").get()}, {categorie: 'vendeur', decision: 'rappel', origine: 'seloger'});
  const seul = await passage(t, {maintenant: demain, mail: {...signal, recu}});
  assert.match(seul.r.notification, /aucune demande notée/);
  // Une publicité de SeLoger qui parle de mandats reste une publicité
  const pub = await passage(t, {mail: {...signal, id: 'pub-1', corps: 'Gagnez plus de mandats avec notre offre.'}, modele: [{categorie: 'spam'}]});
  assert.equal(pub.r.decision, 'rien');
});

test('deux acheteurs possibles : les deux noms, sans choisir', () => {
  assert.equal(phraseProprietaire([{prenom: 'Lucie', nom: 'Exemple', bien_ref: '700'}, {prenom: 'Paul', ref_citee: '701'}]),
    "SeLoger signale un acheteur déjà propriétaire, peut-être Lucie Exemple, réf. 700 ou Paul, réf. 701. Lui demander s'il vend.");
});

test('bien retiré : la réponse part sans proposer de visite', async t => {
  const corps = `Bonjour Lucie,\n\nMerci pour votre message, il n'est plus disponible à la visite pour le moment. On peut parler de votre recherche, j'ai peut-être autre chose.\n\n${QUESTION}`;
  const {r} = await passage(t, {modele: [analyse(corps, {bien_ref: '', ref_citee: '702'})]});
  assert.equal(r.decision, 'envoyer'); assert.equal(r.hors_catalogue, true);
});

test('réponse gardée pour le lendemain : réécrite si le jour proposé est passé, reprise telle quelle sinon', async t => {
  const soir = new Date('2027-02-08T20:30:00Z'), a = await passage(t, {maintenant: soir, modele: [analyse(BONNE.replace('mardi 9', 'mercredi 10'))]});
  assert.equal(a.r.decision, 'attente');
  const matin = await passage(t, {base: a.base, maintenant: new Date('2027-02-09T08:00:00Z'), modele: []});
  assert.equal(matin.r.decision, 'envoyer'); assert.equal(matin.r.reprise, true); assert.equal(matin.demandes.length, 0);
  const tard = await passage(t, {base: a.base, maintenant: new Date('2027-02-10T08:00:00Z'), modele: [analyse(BONNE.replace('mardi 9', 'jeudi 11'))]});
  assert.equal(tard.demandes.length, 1); assert.match(tard.r.reponse.corps, /jeudi 11 février/);
});
