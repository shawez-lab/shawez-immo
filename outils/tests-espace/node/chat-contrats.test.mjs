/* Contrats réels de base.js : succès sans valeur, erreurs typées.
   SQLite en mémoire imite uniquement D1 ; modèle et transport mail sont simulés.
   Aucun appel réseau ni identifiant réel, aucune production. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequestPost, onRequestGet } from '../../../functions/api/chat.js';
import { SCHEMA, SCHEMA_SP, Erreur, verifierOrigine, limiter } from '../../../functions/_lib/base.js';
import { controleBiens, coordonnees, fichesUtiles, liensPropres, listeDesBiens } from '../../../functions/_lib/biens-chat.js';

const ORIGIN = 'https://site.example.invalid';
const SESSION = 'a'.repeat(32);
const TEXT = 'Je souhaite comprendre les étapes pour vendre mon logement.';
const MODEL_ANSWER = { reponse: 'Dans quel secteur se trouve votre logement ?', intention: 'vendre', secteur: '', budget: '', echeance: '', serieux: false, raison: 'Projet à préciser' };

// « answer » : une réponse, un texte brut, ou une suite de réponses données dans l'ordre.
function fixture(t, answer = MODEL_ANSWER, usage = { input_tokens: 10, output_tokens: 10 }) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(SCHEMA); sqlite.exec(SCHEMA_SP);
  const values = list => list.map(value => value === undefined ? null : typeof value === 'boolean' ? Number(value) : value);
  const statement = (sql, args = []) => ({
    bind: (...bound) => statement(sql, bound),
    async first(column) { const row = sqlite.prepare(sql).get(...values(args)); return row ? column ? row[column] : { ...row } : null; },
    async all() { return { results: sqlite.prepare(sql).all(...values(args)).map(row => ({ ...row })) }; },
    async run() { sqlite.prepare(sql).run(...values(args)); return { success: true }; },
  });
  const model = [], mails = [], logs = [];
  const env = {
    DB: { prepare: statement, async batch(statements) { for (const item of statements) await item.run(); return []; } },
    REGLE9_CHAT_NOMS: JSON.stringify(['visiteurexclufictif']),
    ANTHROPIC_API_KEY: 'local-synthetic-key', NOTIFY_EMAILS: 'agency@example.invalid',
    MAILER: { async fetch(url, options) { mails.push(JSON.parse(options.body)); return new Response('{"id":"local-only"}', { status: 200 }); } },
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), 'https://api.anthropic.com/v1/messages', 'aucun autre service ne doit être appelé');
    model.push(JSON.parse(options.body));
    const rendu = Array.isArray(answer) ? answer[Math.min(model.length, answer.length) - 1] : answer;
    return Response.json({ content: [{ type: 'text', text: typeof rendu === 'string' ? rendu : JSON.stringify(rendu) }], usage, stop_reason: typeof rendu === 'string' ? 'max_tokens' : 'end_turn' });
  });
  t.mock.method(console, 'log', (...args) => { logs.push(args.join(' ')); });
  t.mock.method(console, 'error', (...args) => { logs.push(args.join(' ')); });
  t.after(() => sqlite.close());
  return { env, sqlite, model, mails, logs };
}

function request({ body = { session: SESSION, message: TEXT, page: '/' }, origin = ORIGIN, contentType = 'application/json', raw, ip = '192.0.2.1' } = {}) {
  const headers = { 'Content-Type': contentType, 'CF-Connecting-IP': ip };
  if (origin !== null) headers.Origin = origin;
  return new Request(`${ORIGIN}/api/chat`, { method: 'POST', headers, body: raw === undefined ? JSON.stringify(body) : raw });
}
async function call(f, options) {
  const response = await onRequestPost({ env: f.env, request: request(options) });
  assert.match(response.headers.get('content-type'), /^application\/json/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return { status: response.status, data: await response.json() };
}
const count = (f, table) => f.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

// Pas de mocks pour verifierOrigine, limiter, corps, texte, json, envoyer ou gabarit.
test('les gardes réelles réussissent sans valeur, puis limiter lève Erreur 429', async t => {
  const f = fixture(t);
  assert.equal(verifierOrigine(request()), undefined);
  assert.equal(await limiter(f.env, 'contrat-direct', 1, 3600), undefined);
  await assert.rejects(limiter(f.env, 'contrat-direct', 1, 3600), error => error instanceof Erreur && error.status === 429);
  assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
});

test('POST de même origine atteint le modèle simulé, persiste le fil et comptabilise le coût', async t => {
  const f = fixture(t);
  const r = await call(f);
  assert.equal(r.status, 200); assert.equal(r.data.fin, false);
  assert.match(r.data.reponse, /Dans quel secteur/);
  assert.equal(f.model.length, 1); assert.equal(f.mails.length, 0);
  assert.equal(count(f, 'chat_fil'), 2); assert.equal(count(f, 'chat_sessions'), 1);
  assert.equal(count(f, 'leads_couts'), 1);
  assert.ok(f.sqlite.prepare('SELECT cout FROM leads_couts').get().cout > 0);
  assert.deepEqual(f.sqlite.prepare('SELECT n FROM limites ORDER BY cle').all().map(row => row.n), [1, 1]);
});

for (const origin of [null, 'https://foreign.example.invalid']) {
  test(`origine ${origin === null ? 'absente' : 'étrangère'} : JSON403 sans effet`, async t => {
    const f = fixture(t); const r = await call(f, { origin });
    assert.equal(r.status, 403); assert.equal(r.data.erreur, 'origine');
    assert.equal(count(f, 'limites'), 0); assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
  });
}

for (const [label, options, status, code, field] of [
  ['type', { contentType: 'text/plain' }, 415, 'format'],
  ['JSON', { raw: '{' }, 400, 'json'],
  ['tableau', { raw: '[]' }, 400, 'json'],
  ['taille', { raw: 'x'.repeat(8001) }, 413, 'taille'],
  ['session absente', { body: { message: TEXT } }, 400, 'champs', 'session'],
  ['session courte', { body: { session: 'short', message: TEXT } }, 400, 'session'],
  ['message objet', { body: { session: SESSION, message: {} } }, 400, 'champs', 'message'],
  ['message long', { body: { session: SESSION, message: 'x'.repeat(2001) } }, 400, 'champs', 'message'],
]) {
  test(`validation ${label} : statut et JSON explicites, sans effet`, async t => {
    const f = fixture(t); const r = await call(f, options);
    assert.equal(r.status, status); assert.equal(r.data.erreur, code);
    if (field) assert.equal(r.data.champ, field);
    assert.equal(count(f, 'limites'), 0); assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
  });
}

test('configuration manquante : fermé sans modèle ni mail', async t => {
  const f = fixture(t); delete f.env.REGLE9_CHAT_NOMS;
  const r = await call(f);
  assert.deepEqual(r, { status: 503, data: { erreur: 'configuration_exclusions', reponse: '', fin: true } });
  assert.equal(count(f, 'limites'), 0); assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
});

test('D1 absente : Erreur 503 sérialisée', async t => {
  const f = fixture(t); delete f.env.DB;
  const r = await call(f);
  assert.equal(r.status, 503); assert.equal(r.data.erreur, 'base_absente');
  assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
});

test('le 40e message par session est accepté, le 41e est un JSON429 sans modèle/mail', async t => {
  const f = fixture(t);
  f.sqlite.prepare('INSERT INTO limites (cle,n,fin) VALUES (?,?,?)').run(`chat:s:${SESSION}`, 39, Math.floor(Date.now()/1000) + 3600);
  assert.equal((await call(f)).status, 200, 'message 40');
  const r = await call(f);
  assert.deepEqual(r, { status: 429, data: { erreur: 'trop_de_demandes', reponse: '', fin: true } });
  assert.equal(f.model.length, 1); assert.equal(f.mails.length, 0); assert.equal(count(f, 'chat_fil'), 2);
});

test('80 messages par IP acceptés, même avec des sessions différentes ; 81e refusé', async t => {
  const f = fixture(t);
  for (let i = 0; i < 80; i++) {
    const r = await call(f, { body: { session: i.toString(16).padStart(32, '0'), message: TEXT } });
    assert.equal(r.status, 200, `message IP ${i + 1}`);
  }
  const r = await call(f, { body: { session: 'f'.repeat(32), message: TEXT } });
  assert.equal(r.status, 429); assert.equal(r.data.erreur, 'trop_de_demandes');
  assert.equal(r.data.reponse, ''); assert.equal(r.data.fin, true);
  assert.equal(f.model.length, 80); assert.equal(f.mails.length, 0);
});

test('plafond journalier 0,50 USD : aucun nouvel appel modèle', async t => {
  const f = fixture(t); await call(f);
  const day = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  f.sqlite.prepare('INSERT INTO leads_couts VALUES (?, ?, ?, ?, ?)').run(day, 'local-cap', 0.5, 0, new Date().toISOString());
  const r = await call(f);
  assert.equal(r.status, 200); assert.equal(r.data.whatsapp, null);
  assert.equal(f.model.length, 1); assert.equal(f.mails.length, 0);
});

test('règle 9 : aucune réponse, aucun appel modèle ni mail', async t => {
  const f = fixture(t); const r = await call(f, { body: { session: SESSION, message: 'VisiteurExcluFictif souhaite vendre.' } });
  assert.deepEqual(r, { status: 200, data: { reponse: '', fin: true } });
  assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
  assert.equal(f.sqlite.prepare("SELECT COUNT(*) n FROM chat_fil WHERE sens='out'").get().n, 0);
});

test('une limite déjà atteinte reste sans réponse automatique pour une personne exclue', async t => {
  const f = fixture(t);
  f.sqlite.prepare('INSERT INTO limites (cle,n,fin) VALUES (?,?,?)').run(`chat:s:${SESSION}`, 40, Math.floor(Date.now()/1000) + 3600);
  const r = await call(f, { body: { session: SESSION, message: 'VisiteurExcluFictif souhaite vendre.' } });
  assert.equal(r.status, 429); assert.equal(r.data.reponse, ''); assert.equal(r.data.fin, true);
  assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
});

test('qualification sérieuse : le module mail réel appelle une seule fois le transport simulé', async t => {
  const f = fixture(t, { ...MODEL_ANSWER, secteur: 'Ville fictive', echeance: 'Au printemps', serieux: true });
  await call(f); await call(f);
  assert.equal(f.mails.length, 1); assert.match(f.mails[0].subject, /Contact sérieux/);
  assert.equal(f.mails[0].to, 'agency@example.invalid');
  assert.equal(f.sqlite.prepare('SELECT notifie FROM chat_sessions').get().notifie, 1);
});

test('exception interne : JSON500 générique, aucun détail sensible dans réponse ni logs', async t => {
  const f = fixture(t); const privateDetail = 'PRIVATE-DATABASE-DIAGNOSTIC';
  f.env.DB.prepare = () => { throw new Error(privateDetail); };
  const r = await call(f);
  assert.deepEqual(r, { status: 500, data: { erreur: 'serveur', reponse: '', fin: true } });
  assert.ok(!JSON.stringify(r).includes(privateDetail)); assert.ok(!f.logs.join('\n').includes(privateDetail));
  assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
});

test('exception modèle : secours existant conservé, diagnostic sensible non journalisé', async t => {
  const f = fixture(t); const privateDetail = 'PRIVATE-PROVIDER-DIAGNOSTIC';
  t.mock.method(globalThis, 'fetch', async () => { throw new Error(privateDetail); });
  const r = await call(f);
  assert.equal(r.status, 200); assert.match(r.data.reponse, /préfère laisser Shawez/);
  assert.ok(!JSON.stringify(r).includes(privateDetail)); assert.ok(!f.logs.join('\n').includes(privateDetail));
});

for (const suffix of ['', '?test=1']) {
  test(`GET${suffix} : 405 sans appel modèle, base ou mail`, async t => {
    const f = fixture(t);
    const env = new Proxy({}, { get() { throw new Error('GET must not access bindings'); } });
    const response = await onRequestGet({ request: new Request(`${ORIGIN}/api/chat${suffix}`), env });
    assert.equal(response.status, 405); assert.equal(response.headers.get('allow'), 'POST');
    assert.deepEqual(await response.json(), { erreur: 'methode' });
    assert.equal(f.model.length, 0); assert.equal(f.mails.length, 0);
  });
}

// Le caller transmet une adresse scalaire : mail.js produit alors la liste plate attendue par Resend.
for (const partialFailure of [false, true]) {
  test(`plusieurs destinataires Resend : payload plat, sans répétition${partialFailure ? ' même après échec partiel' : ''}`, async t => {
    const f = fixture(t, { ...MODEL_ANSWER, secteur: 'Ville fictive', echeance: 'Au printemps', serieux: true });
    const destinations = ['agency-one@example.invalid', 'agency-two@example.invalid'];
    f.env.NOTIFY_EMAILS = destinations.join(',');
    f.env.RESEND_API_KEY = 'local-synthetic-mail-key';
    f.env.RESEND_API_URL = 'https://mail.example.invalid/emails';
    delete f.env.MAILER;
    const payloads = [];
    const modelFetch = globalThis.fetch;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (String(url) !== f.env.RESEND_API_URL) return modelFetch(url, options);
      payloads.push(JSON.parse(options.body));
      if (partialFailure && payloads.length === 2) return new Response('synthetic refusal', { status: 500 });
      return Response.json({ id: 'local-accepted' });
    });
    assert.equal((await call(f)).status, 200);
    assert.deepEqual(payloads.map(payload => payload.to), destinations.map(address => [address]));
    assert.ok(payloads.every(payload => payload.to.every(address => typeof address === 'string')));
    assert.equal((await call(f)).status, 200);
    assert.equal(payloads.length, 2, 'aucun destinataire déjà contacté ne reçoit une nouvelle alerte');
  });
}

for(const agency of [false,true])test(`401 Anthropic : chat${agency?'-agence':''} conserve le secours et journalise la cause`,async t=>{
 const f=fixture(t);let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{type:'authentication_error',message:'invalid x-api-key'}},{status:401});});
 const handler=agency?(await import('../../../functions/api/chat-agence.js')).onRequestPost:onRequestPost;
 const response=await handler({env:f.env,request:request()});const data=await response.json();
 assert.equal(response.status,200);assert.match(data.reponse,/préfère laisser/);assert.equal(calls,1);assert.equal(f.mails.length,0);
 assert.match(f.logs.join('\n'),/401.*authentication error.*invalid x api key/);
 assert.match(f.sqlite.prepare('SELECT id FROM leads_couts').get().id,/panne claude 401/);
});

/* ---- Les biens à vendre, le numéro du visiteur ---- */
const BIENS = [
  { ref: '11', chemin: '/biens/11-chateau-villetest/', etat: 'en vente', prix: 1600000, fiche: 'Un colombier et un étang.',
    ligne: '- Château 18 pièces, 520 m² à Villetest. 1 600 000 €. Réf. 11. terrain de 15,88 hectares. shawez-immo.com/biens/11-chateau-villetest/' },
  { ref: '12', chemin: '/biens/12-appartement-villetest/', etat: 'sous offre', prix: 139000, fiche: 'Une cave.',
    ligne: '- Appartement 3 pièces, 53,62 m² à Villetest. 139 000 €, sous offre. Réf. 12. shawez-immo.com/biens/12-appartement-villetest/' },
];
const LISTE = listeDesBiens(BIENS);
const LIEN = 'shawez-immo.com/biens/11-chateau-villetest/';
const avecBiens = (f, biens = BIENS) => { f.env.ASSETS = { fetch: async (url) => { assert.equal(new URL(url).pathname, '/assets/chat/biens.json'); return Response.json({ biens }); } }; return f; };
const dit = (reponse, plus = {}) => ({ ...MODEL_ANSWER, intention: 'acheter', ...plus, reponse });
const envoi = (message, page = '/') => ({ body: { session: SESSION, message, page } });

test('le modèle reçoit la liste des biens mise en cache, et ne réfléchit pas avant de répondre', async t => {
  const f = avecBiens(fixture(t, dit(`Oui, un château de 520 m² à Villetest, à 1 600 000 €.\n${LIEN}`)));
  const r = await call(f, envoi('Vous avez un château ?'));
  assert.ok(r.data.reponse.startsWith(`Oui, un château de 520 m² à Villetest, à 1 600 000 €.\n${LIEN}\n`));
  assert.equal(f.model.length, 1);
  const [{ system, thinking, output_config: sortie, max_tokens: max }] = f.model;
  assert.ok(system[0].text.endsWith(LISTE)); assert.deepEqual(system[0].cache_control, { type: 'ephemeral' });
  assert.deepEqual([thinking, sortie], [{ type: 'between_tools' }, { effort: 'low' }]); assert.ok(max >= 1000);
});

test('la fiche entière part pour le bien de la page et pour celui déjà cité, sinon non', async t => {
  const f = avecBiens(fixture(t, dit(`Un château à 1 600 000 €.\n${LIEN}`)));
  await call(f, envoi('Bonjour'));
  assert.doesNotMatch(f.model[0].messages[0].content, /colombier/);
  await call(f, envoi('Il y a un étang ?'));
  assert.match(f.model[1].messages[0].content, /colombier/, 'cité au message précédent');
  await call(f, envoi('Et celui-ci ?', '/biens/12-appartement-villetest/'));
  assert.match(f.model[2].messages[0].content, /Fiche du bien 12[^]*Une cave[^]*colombier/);
});

test('un prix inventé est refusé avec sa raison, la deuxième réponse part et les deux coûts comptent', async t => {
  const f = avecBiens(fixture(t, [dit(`Il est à 1 450 000 €.\n${LIEN}`), dit(`Il est à 1 600 000 €.\n${LIEN}`)]));
  const r = await call(f, envoi('Le prix du château ?'));
  assert.match(r.data.reponse, /1 600 000 €/); assert.doesNotMatch(r.data.reponse, /1 450 000/);
  assert.match(f.model[1].messages[0].content, /refusée : « 1 450 000 € »/);
  const { cout, id } = f.sqlite.prepare('SELECT cout, id FROM leads_couts').get();
  assert.ok(Math.abs(cout - 2 * (10 * 2e-6 + 10 * 10e-6)) < 1e-12); assert.doesNotMatch(id, /refus|panne/);
});

test('deux réponses refusées : secours qui demande le numéro, et une trace du refus', async t => {
  const f = avecBiens(fixture(t, dit('Il est à 1 450 000 €.')));
  const r = await call(f, envoi('Le prix du château ?'));
  assert.match(r.data.reponse, /préfère laisser Shawez.*votre prénom et votre numéro/);
  assert.equal(f.model.length, 2); assert.match(f.sqlite.prepare('SELECT id FROM leads_couts').get().id, /:refus 1 450 000/);
});

test('réponse coupée : un deuxième essai, puis le secours et la panne notée', async t => {
  const coupee = '{"reponse":"Oui, un ch';
  const f = avecBiens(fixture(t, [coupee, dit('Oui, un château.')]));
  assert.match((await call(f, envoi('Un château ?'))).data.reponse, /^Oui, un château\./);
  const g = avecBiens(fixture(t, coupee));
  assert.match((await call(g, envoi('Un château ?'))).data.reponse, /préfère laisser Shawez/);
  assert.equal(g.model.length, 2); assert.match(g.sqlite.prepare('SELECT id FROM leads_couts').get().id, /:panne reponse illisible max tokens/);
});

test('un vrai retour à la ligne dans le JSON reste lisible', async t => {
  const f = avecBiens(fixture(t, `{"reponse":"Le voici.\n${LIEN}","prenom":"","serieux":false}`));
  assert.match((await call(f, envoi('Un château ?'))).data.reponse, new RegExp(`^Le voici. ${LIEN}`));
  assert.equal(f.model.length, 1);
});

test('fichier des biens en panne : la discussion continue sans citer de bien', async t => {
  const f = fixture(t, dit('Vous cherchez dans quel secteur ?'));
  f.env.ASSETS = { fetch: async () => new Response('<html>', { status: 404 }) };
  assert.match((await call(f, envoi('Un château ?'))).data.reponse, /dans quel secteur/);
  assert.match(f.model[0].system[0].text, /tu n'en cites aucun/);
});

test('le coût compte aussi les jetons mis en cache et relus', async t => {
  const f = avecBiens(fixture(t, dit('Bonjour.'), { input_tokens: 100, cache_creation_input_tokens: 6000, cache_read_input_tokens: 6000, output_tokens: 100 }));
  await call(f, envoi('Bonjour'));
  assert.ok(Math.abs(f.sqlite.prepare('SELECT cout FROM leads_couts').get().cout - (0.0002 + 0.015 + 0.0006 + 0.001)) < 1e-9);
});

test('un numéro laissé part à Shawez une seule fois, un numéro corrigé repart, trois alertes au plus', async t => {
  const f = avecBiens(fixture(t, dit('Merci Alix, Shawez vous rappelle lui-même.', { prenom: 'Alix', secteur: 'Villetest', raison: 'Veut visiter le château' })));
  await call(f, envoi('Je veux visiter, Alix, 06 12 34 56 78', '/biens/11-chateau-villetest/'));
  assert.equal(f.mails.length, 1);
  const [{ subject, html, text }] = f.mails;
  assert.equal(subject, 'Contact à rappeler sur le site, Villetest, 06 12 34 56 78');
  assert.match(html, /href="tel:0612345678">06 12 34 56 78</); assert.doesNotMatch(html, /<\/tr>,<tr/, 'aucune virgule entre deux blocs');
  assert.match(text, /À joindre : 06 12 34 56 78[^]*Prénom : Alix[^]*En bref : Veut visiter le château[^]*Page : https:\/\/shawez-immo.com\/biens\/11-chateau-villetest\/[^]*Visiteur : Je veux visiter/);
  assert.equal(f.sqlite.prepare('SELECT prenom FROM chat_sessions').get().prenom, 'Alix');
  await call(f, envoi('Au 06.12.34.56.78, le soir'));
  assert.equal(f.mails.length, 1, 'même numéro écrit autrement');
  assert.match(f.model[1].messages[0].content, /Numéro ou mail : déjà donné/);
  await call(f, envoi('Pardon, c\'est le 06 12 34 56 79')); await call(f, envoi('ou alix@exemple.test'));
  assert.equal(f.mails.length, 3);
  await call(f, envoi('ou 03 80 00 00 00'));
  assert.equal(f.mails.length, 3); assert.equal(f.sqlite.prepare('SELECT notifie FROM chat_sessions').get().notifie, 3);
});

test('un numéro laissé pendant une panne ou au-dessus du plafond arrive quand même', async t => {
  const f = avecBiens(fixture(t));
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('réseau'); });
  const r = await call(f, envoi('Rappelez-moi au +33 6 12 34 56 78'));
  assert.equal(f.mails.length, 1); assert.match(f.mails[0].subject, /06 12 34 56 78/);
  assert.match(r.data.reponse, /Votre message et vos coordonnées lui sont transmis/); assert.equal(r.data.whatsapp, null);
  const day = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  f.sqlite.prepare('INSERT INTO leads_couts VALUES (?, ?, ?, ?, ?)').run(day, 'local-cap', 0.5, 0, new Date().toISOString());
  await call(f, { body: { session: 'b'.repeat(32), message: 'Mon numéro : 0612345670', page: '/' } });
  assert.equal(f.mails.length, 2); assert.equal(f.model.length, 0);
});

test('une page qui n\'est pas un chemin du site n\'arrive ni au modèle ni dans le mail', async t => {
  const f = avecBiens(fixture(t, dit('Merci.')));
  await call(f, envoi('Au 06 12 34 56 78', '.exemple.com/piege')); await call(f, envoi('Au 06 12 34 56 79', '//exemple.com'));
  assert.doesNotMatch(JSON.stringify([f.model, f.mails]), /exemple\.com/); assert.equal(f.mails.length, 2);
});

test('trente messages dans la journée ferment la discussion, ceux d\'avant ne comptent pas', async t => {
  const f = avecBiens(fixture(t, dit('Oui.')));
  await call(f, envoi('Bonjour'));
  const ecrire = f.sqlite.prepare('INSERT INTO chat_fil (session, sens, texte, cree) VALUES (?, ?, ?, ?)');
  for (let i = 0; i < 40; i++) ecrire.run(SESSION, i % 2 ? 'out' : 'in', 'ancien', '2026-01-01T10:00:00.000Z');
  assert.equal((await call(f, envoi('Encore'))).data.fin, false);
  for (let i = 0; i < 30; i++) ecrire.run(SESSION, i % 2 ? 'out' : 'in', 'du jour', new Date().toISOString());
  const r = await call(f, envoi('Et encore, au 06 12 34 56 78'));
  assert.equal(r.data.fin, true); assert.match(r.data.reponse, /shawez-immo\.com\/contact\//);
  assert.equal(f.model.length, 2); assert.equal(f.mails.length, 1);
});

for (const [cas, reponse, visiteur, refus] of [
  ['prix, surface et hectares de la liste', `Château de 520 m² sur 15,88 hectares, 1 600 000 €. ${LIEN}`, '', null],
  ['arrondis', 'Environ 16 hectares, un T3 de 54 m².', '', null],
  ['anglais', `A château, €1,600,000. https://${LIEN}`, '', null],
  ['1,6 million', "Il est à 1,6 million d'euros.", '', null],
  ['chiffres persans', 'قیمت ۱۶۰۰۰۰۰ یورو', '', null],
  ['chiffres persans faux', 'قیمت ۱۷۰۰۰۰۰ یورو', '', /1700000/],
  ['budget repris', 'Avec 300 000 €, regardons.', 'budget 300k', null],
  ['surface du visiteur', 'Votre maison de 120 m² est à Talant ?', 'maison 120m2 à talant', null],
  ['mail du visiteur', 'Je note alix@exemple.test', 'Alix@exemple.test', null],
  ['phrase anglaise sans surface', 'The 2 are sold together.', '', null],
  ['prix au mètre carré', 'Soit 3 076 €/m².', '', /3 076 €/],
  ['surface fausse', 'Il fait 480 m².', '', /480 m²/],
  ['taux', 'Un taux de 3,2 %.', '', /pourcentage/],
  ['prix d\'un autre bien', `Il est à 139 000 €. ${LIEN}`, '', /prix du bien 11/],
  ['sous offre non dit', 'À 139 000 €. shawez-immo.com/biens/12-appartement-villetest/', '', /sous offre/],
  ['sous offre dit', 'Il est déjà sous offre. shawez-immo.com/biens/12-appartement-villetest/', '', null],
  ['lien inventé', 'shawez-immo.com/biens/99-maison/', '', /n'existe pas/],
  ['autre site', 'Voyez www.exemple.com/annonce', '', /n'existe pas/],
  ['mail inventé', 'Écrivez à agence@exemple.test', '', /adresse mail/],
]) {
  test(`contrôle des biens : ${cas}`, () => {
    const r = controleBiens(reponse, BIENS, LISTE, visiteur);
    if (refus) assert.match(String(r), refus); else assert.equal(r, null);
  });
}

test('un lien ne garde pas la ponctuation qui le suit', () => {
  assert.equal(liensPropres(`Voici ${LIEN}. Et ${LIEN} !`), `Voici ${LIEN} Et ${LIEN} !`);
});

test('numéros et mails reconnus, prix, dates et références ignorés', () => {
  for (const n of ['06 12 34 56 78', '0612345678', '06.12.34.56.78', '06-12-34-56-78', '+33 6 12 34 56 78', '+33(0)612345678', '0033612345678', '6 12 34 56 78', '٠٦١٢٣٤٥٦٧٨']) {
    assert.deepEqual(coordonnees(`Mon numéro ${n} merci`), ['06 12 34 56 78'], n);
  }
  assert.deepEqual(coordonnees('+41 79 123 45 67 ou Alix@Exemple.test'), ['+41791234567', 'alix@exemple.test']);
  for (const n of ['1 600 000 €', '650 000 000', 'le 05 01 2027 à 10 h', 'réf. 5430963', '21000 Dijon', 'né en 1961', '450 000 euros']) assert.deepEqual(coordonnees(n), [], n);
});

test('vraie liste publiée : chaque bien passe son propre contrôle et sa page est reconnue', () => {
  const { biens } = JSON.parse(readFileSync(new URL('../../../assets/chat/biens.json', import.meta.url), 'utf8'));
  const liste = listeDesBiens(biens);
  assert.ok(biens.length > 10);
  for (const b of biens) {
    assert.equal(controleBiens(b.ligne, biens, liste, ''), null, b.ref);
    assert.deepEqual(coordonnees(`${b.ligne}\n${b.fiche}`), [], b.ref);
    if (b.fiche) assert.equal(fichesUtiles(biens, b.chemin, [])[0].ref, b.ref);
  }
  const chateau = biens.find((b) => b.chemin.includes('chateau-saint-gervais'));
  if (chateau) assert.equal(fichesUtiles(biens, '/en/chateau-saint-gervais-en-valliere/', [])[0], chateau);
});
