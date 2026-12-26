/* La base du site refuse (quota du jour atteint, panne) : aucune demande de client n'est perdue. Elle part par e-mail et la
   page ne dit « reçue » que si l'e-mail est parti. Tout est inventé ici : aucun réseau, aucun envoi, aucune donnée réelle. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest as formulaire } from '../../../functions/api/lead.js';
import { onRequest as espace } from '../../../functions/api/espace/[[route]].js';
import { viderPlafondSecours } from '../../../functions/_lib/secours.js';
import { SCHEMA, SCHEMA_SP } from '../../../functions/_lib/base.js';

const RACINE = new URL('../../../', import.meta.url);
const QUOTA = 'D1_ERROR: Your account has exceeded D1\'s free tier daily row read limit';
beforeEach(() => viderPlafondSecours());

/* refuse(sql) dit si la base refuse cette requête ; par défaut, toutes. */
function decor(t, { refuse = () => true, mail = true, base = true } = {}) {
  const mails = [];
  const reponse = (sql, valeur) => { if (refuse(sql)) throw new Error(QUOTA); return valeur; };
  const requete = (sql) => ({
    bind: () => requete(sql),
    async first() { return reponse(sql, /limites/.test(sql) ? { n: 1 } : null); },
    async all() { return reponse(sql, { results: [{ cle: 'schema', valeur: 'essai' }] }); },
    async run() { return reponse(sql, { success: true }); },
  });
  const env = {
    HORLOGE_TEST: '1', NOTIFY_EMAILS: 'agence@example.invalid',
    ASSETS: { async fetch(u) {
      try { return new Response(readFileSync(new URL('.' + new URL(String(u.url || u)).pathname, RACINE))); }
      catch { return new Response('', { status: 404 }); }
    } },
    ...(base ? { DB: { prepare: requete, async batch() { throw new Error(QUOTA); } } } : {}),
    MAILER: { async fetch(url, o) {
      if (!mail) return new Response('refus', { status: 500 });
      mails.push(JSON.parse(o.body)); return Response.json({ id: 'memoire' });
    } },
  };
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Aucun réseau réel dans ces essais'); });
  t.mock.method(console, 'log', () => {});
  return { env, mails };
}
async function appeler(f, route, chemin, corps, adresse = '192.0.2.7') {
  const attente = [];
  const request = new Request('https://shawez-immo.com/api/' + chemin, { method: 'POST', body: JSON.stringify(corps),
    headers: { 'Content-Type': 'application/json', Origin: 'https://shawez-immo.com', 'CF-Connecting-IP': adresse } });
  const r = await route({ request, env: f.env, params: { route: chemin.split('/').slice(1) }, waitUntil: (p) => attente.push(p) });
  await Promise.allSettled(attente);
  return { status: r.status, data: await r.json() };
}
const RAPPEL = { type: 'Maison', commune: 'Is-sur-Tille', prenom: 'Lina', nom: 'Essai', email: 'lina@example.invalid', telephone: '0600000000', message: 'Je pars en mars', consent_notice: true };
const ESTIMATION = {
  reponses: { type: 'appartement', adresse: '30 Rue Bannelier 21000 Dijon', code_postal: '21000', commune: 'Dijon', lat: 47.32396, lon: 5.03633, delai: 'asap', surface: 60, pieces: 3, chambres: 2, epoque: 'nsp', etat: 'bon', etage: 1, etages_immeuble: 4 },
  consentement: true, duree: 60000, site: 'shawez', contact: { civilite: 'M.', prenom: 'Paul', nom: 'Essai', email: 'paul@example.invalid', telephone: '0600000000' },
};
const REFERENCE = /^E-\d{8}-[A-F0-9]{6}$/;

test('formulaire : base fermée, la demande arrive entière par e-mail et la page peut dire « reçue »', async (t) => {
  const f = decor(t), r = await appeler(f, formulaire, 'lead', RAPPEL);
  assert.equal(r.status, 202); assert.match(r.data.reference, REFERENCE);
  assert.equal(f.mails.length, 1);
  const m = f.mails[0];
  assert.equal(m.to, 'agence@example.invalid'); assert.equal(m.replyTo, 'lina@example.invalid');
  for (const attendu of ['Lina Essai', 'lina@example.invalid', 'Is-sur-Tille', 'Je pars en mars', r.data.reference, "n'existe que dans ce message"]) assert.ok(m.text.includes(attendu), attendu);
  assert.match(m.text, /6 ?00 ?00 ?00 ?00/);
  assert.doesNotMatch(m.text + m.html, /\/admin\//);          // le dossier n'existe pas : aucun lien vers lui
});

test('formulaire : la lecture passe, seul l’enregistrement refuse ; ou aucune base du tout', async (t) => {
  const f = decor(t, { refuse: (sql) => /INSERT INTO demandes/.test(sql) }), r = await appeler(f, formulaire, 'lead', RAPPEL);
  assert.equal(r.status, 202); assert.equal(f.mails.length, 1);
  const g = decor(t, { base: false }), s = await appeler(g, formulaire, 'lead', RAPPEL, '192.0.2.8');
  assert.equal(s.status, 202); assert.equal(g.mails.length, 1);
});

test('formulaire : ni base ni e-mail, la page ne dit jamais « reçue »', async (t) => {
  const r = await appeler(decor(t, { mail: false }), formulaire, 'lead', RAPPEL);
  assert.equal(r.status, 500); assert.equal(r.data.reference, undefined);
});

test('formulaire : une demande de visite garde le bien, un robot possible est signalé, un essai ne part pas', async (t) => {
  const f = decor(t);
  await appeler(f, formulaire, 'lead', { ...RAPPEL, formulaire: 'visite-bien', bien_ref: '700', bien_titre: 'T3 essai', bien_url: 'https://shawez-immo.com/biens/essai/' });
  assert.match(f.mails[0].subject, /^Visite réf\. 700/); assert.match(f.mails[0].text, /Réf\. 700/);
  await appeler(f, formulaire, 'lead', { ...RAPPEL, website: 'http://spam.invalid' });
  assert.match(f.mails[1].subject, /^\[à vérifier\] /);
  const r = await appeler(f, formulaire, 'lead', { ...RAPPEL, email: 'essai@test.invalid' });
  assert.equal(r.status, 500); assert.equal(f.mails.length, 2);
});

test('formulaire : un refus voulu reste un refus, et un robot ne remplit pas la boîte', async (t) => {
  const f = decor(t);
  assert.equal((await appeler(f, formulaire, 'lead', { ...RAPPEL, consent_notice: false })).status, 400);
  assert.equal((await appeler(f, formulaire, 'lead', { ...RAPPEL, email: 'pas une adresse' })).status, 400);
  assert.equal(f.mails.length, 0);
  const etats = [];
  for (let i = 0; i < 5; i++) etats.push((await appeler(f, formulaire, 'lead', RAPPEL)).status);
  assert.deepEqual(etats, [202, 202, 202, 429, 429]); assert.equal(f.mails.length, 3);
  assert.equal((await appeler(f, formulaire, 'lead', RAPPEL, '198.51.100.4')).status, 202);   // un autre client passe toujours
});

test('estimateur : base fermée, le client voit sa fourchette et Shawez reçoit la demande avec le rappel d’agenda', async (t) => {
  const f = decor(t), r = await appeler(f, espace, 'espace/estimation', ESTIMATION);
  assert.equal(r.status, 201); assert.match(r.data.reference, REFERENCE);
  assert.equal(r.data.resultat.fourchette, true); assert.ok(r.data.resultat.bas > 50000 && r.data.resultat.haut > r.data.resultat.bas);
  assert.equal(r.data.demande_id, null); assert.equal(r.data.compte, null);
  assert.deepEqual(r.data.espace, { connecte: false, nouveau: false, existant: false, en_attente: false, lien: 'indisponible', mot_de_passe: false });
  assert.equal(f.mails.length, 1);
  const m = f.mails[0], tout = m.text + m.html + (m.agenda || '');
  for (const attendu of ['Paul Essai', 'paul@example.invalid', "n'existe que dans ce message"]) assert.ok(m.text.includes(attendu), attendu);
  assert.ok(m.agenda && /BEGIN:VEVENT/.test(m.agenda));
  assert.doesNotMatch(tout, /\/admin\//); assert.doesNotMatch(tout, /second message|second e-mail/);
});

test('estimateur : ni base ni e-mail, erreur honnête ; consentement absent ou client connecté inconnu, rien ne part', async (t) => {
  assert.equal((await appeler(decor(t, { mail: false }), espace, 'espace/estimation', ESTIMATION)).status, 500);
  const f = decor(t);
  assert.notEqual((await appeler(f, espace, 'espace/estimation', { ...ESTIMATION, consentement: false })).status, 201);
  assert.notEqual((await appeler(f, espace, 'espace/estimation', { ...ESTIMATION, contact: { telephone: '0600000000' } })).status, 201);
  assert.equal(f.mails.length, 0);
});

test('base ouverte : le filet ne change rien, la demande est enregistrée et le client a son espace', async (t) => {
  const f = decor(t), sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(SCHEMA); sqlite.exec(SCHEMA_SP);
  const valeurs = (l) => l.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));
  const requete = (sql, args = []) => ({
    bind: (...b) => requete(sql, b),
    async first() { const l = sqlite.prepare(sql).get(...valeurs(args)); return l ? { ...l } : null; },
    async all() { return { results: sqlite.prepare(sql).all(...valeurs(args)).map((l) => ({ ...l })) }; },
    async run() { const m = sqlite.prepare(sql).run(...valeurs(args)); return { success: true, meta: { last_row_id: Number(m.lastInsertRowid), changes: Number(m.changes) } }; },
  });
  f.env.DB = { prepare: requete, async batch(l) { const r = []; for (const x of l) r.push(await x.run()); return r; } };
  const r = await appeler(f, espace, 'espace/estimation', ESTIMATION);
  assert.equal(r.status, 201); assert.ok(r.data.demande_id); assert.equal(r.data.compte.email, 'paul@example.invalid');
  assert.equal(r.data.espace.nouveau, true);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM demandes WHERE reference = ?').get(r.data.reference).n, 1);
  assert.equal(f.mails.length, 1); assert.match(f.mails[0].text, /\/admin\//); assert.doesNotMatch(f.mails[0].text, /que dans ce message/);
});
