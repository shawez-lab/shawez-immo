// Node >= 18. All identities, stored replies and authentication values are fixtures.
// Repository usage: node --test outils/tests/test_lead_tri_guards.mjs
// Local snapshot: LEAD_TRI_SOURCE_ROOT=/path/to/proposed node --test test_lead_tri_guards.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = process.env.LEAD_TRI_SOURCE_ROOT || join(here, '..', '..');
const OPEN = '2026-12-02T10:00:00Z'; // Wednesday, 11:00 in Paris.
const CLOSED = '2026-12-02T20:00:00Z'; // Wednesday, 21:00 in Paris.
const ADDRESS = 'held@example.invalid';
const RealDate = globalThis.Date;

function database({ cached = true, decision = 'attente', confirmed = false, reply } = {}) {
  const tri = cached ? { decision, raison: confirmed ? 'applique:envoye' : (decision === 'attente' ? 'attente_libellee' : 'ok') } : null;
  const result = {
    categorie: 'acheteur', email: ADDRESS, bien_ref: 'FIXTURE',
    reponse: { objet: 'Re: Demande fictive', corps: reply || 'Bonjour. Quel moment vous convient pour en parler ?' },
    decision, raison_decision: decision === 'attente' ? 'hors_creneau' : 'ok', cout: 0.1,
  };
  const state = { tri, result: cached ? result : null };
  return {
    state,
    prepare(sql) {
      let values = [];
      const stmt = {
        bind(...args) { values = args; return stmt; },
        async first() {
          if (sql.startsWith('SELECT decision, raison FROM leads_tri')) return state.tri;
          if (sql.startsWith('SELECT resultat FROM leads_reponses')) return state.result ? { resultat: JSON.stringify(state.result) } : null;
          if (sql.startsWith('SELECT COALESCE(SUM(cout)')) return { c: 0 };
          throw new Error(`Unexpected fixture read: ${sql}`);
        },
        async run() {
          if (sql.startsWith('CREATE TABLE')) return { meta: { changes: 0 } };
          if (sql.startsWith('INSERT OR IGNORE INTO leads_tri')) {
            if (!state.tri) state.tri = { decision: values[3], raison: values[4] };
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO leads_tri VALUES')) return { meta: { changes: 1 } };
          throw new Error(`Unexpected fixture write: ${sql}`);
        },
      };
      return stmt;
    },
  };
}

test('lead-tri guards, entirely offline', { concurrency: false }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'lead-tri-offline-'));
  for (const rel of ['functions/api/lead-tri.js', 'functions/_lib/modele.js', 'functions/_lib/exclusions-privees.js', 'functions/_lib/base.js', 'functions/_lib/agenda.js', 'functions/_lib/suivi.js', 'functions/_lib/reponse-lead.js']) {
    await mkdir(dirname(join(dir, rel)), { recursive: true });
    await copyFile(join(source, rel), join(dir, rel));
  }
  await writeFile(join(dir, 'package.json'), '{"type":"module"}\n');
  const originalFetch = globalThis.fetch;
  let calls = 0;
  const denyNetwork = async () => { calls++; throw new Error('Network disabled by offline fixture'); };
  globalThis.fetch = denyNetwork;
  t.after(async () => {
    globalThis.Date = RealDate;
    globalThis.fetch = originalFetch;
    await rm(dir, { recursive: true, force: true });
  });
  const { onRequest } = await import(pathToFileURL(join(dir, 'functions/api/lead-tri.js')).href);

  const cases = [
    { name: 'waiting reply respects a newly excluded address', address: ADDRESS, expected: 'rien', reason: 'regle9' },
    { name: 'waiting reply respects a newly excluded name', sender: 'Interdit Fictif', expected: 'rien', reason: 'regle9' },
    { name: 'unsent send decision waits again outside the time window', decision: 'envoyer', now: CLOSED, expected: 'attente', reason: 'hors_creneau' },
    { name: 'literal excluded addresses tolerate case and surrounding whitespace', cached: false, address: '  HELD@EXAMPLE.INVALID  ', expected: 'rien', reason: 'regle9' },
    { name: 'allowed waiting reply resumes once the time window is open', expected: 'envoyer', reason: 'reprise_creneau' },
    { name: 'allowed waiting reply remains waiting outside the time window', now: CLOSED, expected: 'attente', reason: 'hors_creneau' },
    { name: 'non-live mode still produces a draft on resume', mode: 'test', expected: 'brouillon', reason: 'mode_test' },
    { name: 'confirmed decision keeps the existing duplicate response', confirmed: true, address: ADDRESS, expected: 'rien', reason: 'doublon' },
    { name: 'missing exclusion configuration still fails closed', invalid: true, status: 503, expected: 'rien', error: 'configuration_exclusions' },
    { name: 'allowed unconfirmed send decision remains send during the time window', decision: 'envoyer', expected: 'envoyer', reason: 'ok' },
    { name: 'withdrawn listing invalidates only its unconfirmed cached reply', listingStatus: 'retirée', expected: 'brouillon', reason: 'analyse_impossible', reanalyse: true },
    { name: 'changed quoted price invalidates the unconfirmed cached reply', reply: 'Le prix est de 200 000 €. Quel moment vous convient ?', expected: 'brouillon', reason: 'analyse_impossible', reanalyse: true },
    { name: 'unreadable catalogue holds the reply without claiming withdrawal', catalogueUnavailable: true, expected: 'attente', reason: 'catalogue_indisponible' },
  ];
  for (const c of cases) await t.test(c.name, async () => {
    const now = RealDate.parse(c.now || OPEN);
    globalThis.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [now])); }
      static now() { return now; }
    };
    calls = 0;
    let assetCalls = 0;
    const env = {
      MANYCHAT_TOKEN: 'fixture-only-not-a-secret', LEAD_MODE: c.mode || 'live',
      REGLE9_LEAD_ADRESSES: c.invalid ? '' : JSON.stringify([c.address || 'blocked@example.invalid']),
      REGLE9_LEAD_NOMS: JSON.stringify(['Interdit Fictif']),
      DB: database(c), ASSETS: { fetch: async url => {
        assetCalls++;
        assert.equal(String(url), 'https://fixture.invalid/annonces.json');
        if (c.catalogueUnavailable) return new Response('', { status: 503 });
        return new Response(JSON.stringify({ annonces: { FIXTURE: {
          status: c.listingStatus || 'en vente', commune: 'Ville Fictive',
          caracteristiques: { prix_honoraires_inclus: '190 000 €' },
        } } }), { headers: { 'Content-Type': 'application/json' } });
      } },
      // Deliberately no model API key or other real credential.
    };
    const request = new Request('https://fixture.invalid/api/lead-tri', {
      method: 'POST', headers: { 'X-Boss-Token': env.MANYCHAT_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'fixture-message', de: ADDRESS, nom_expediteur: c.sender || 'Client Fictif', objet: 'Demande fictive', corps: 'Bonjour, je souhaite discuter de ma recherche.', recu: OPEN }),
    });
    const response = await onRequest({ request, env });
    const result = await response.json();
    assert.equal(response.status, c.status || 200);
    assert.equal(result.decision, c.expected);
    if (c.reason) assert.equal(result.raison_decision, c.reason);
    if (c.error) assert.equal(result.error, c.error);
    if (c.expected === 'rien' || c.catalogueUnavailable) assert.equal(result.reponse, null);
    if (c.reanalyse) {
      // No model key: falling through to the existing analysis path yields a draft, never the stale reply.
      assert.equal(result.reprise, undefined);
      assert.equal(result.reponse, null);
    }
    else if (c.expected === 'rien') assert.equal(assetCalls, 0);
    else { assert.equal(result.reprise, true); assert.equal(result.cout, 0); }
    if (c.expected !== 'rien') assert.equal(assetCalls, 1);
    assert.equal(calls, 0, 'No model call or network request is allowed in these fixtures');
  });
});
