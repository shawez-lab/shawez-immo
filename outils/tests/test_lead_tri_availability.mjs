// Node >= 18; repository usage: node --test outils/tests/test_lead_tri_availability.mjs
// Local snapshot: LEAD_TRI_SOURCE_ROOT=/path/to/proposed node --test test_lead_tri_availability.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Local source only; the extra export exists solely in this temporary test copy.
const here = dirname(fileURLToPath(import.meta.url));
const source = process.env.LEAD_TRI_SOURCE_ROOT || join(here, '..', '..');
const temp = await mkdtemp(join(tmpdir(), 'lead-tri-availability-'));
for (const rel of ['functions/api/lead-tri.js', 'functions/_lib/modele.js', 'functions/_lib/exclusions-privees.js', 'functions/_lib/base.js', 'functions/_lib/agenda.js', 'functions/_lib/suivi.js', 'functions/_lib/reponse-lead.js']) {
  const target = join(temp, rel);
  await mkdir(dirname(target), { recursive: true });
  let code = await readFile(join(resolve(source), rel), 'utf8');
  if (rel === 'functions/api/lead-tri.js') code += '\nexport { annoncesCompactes as fixtureCatalogue };\n';
  await writeFile(target, code);
}
await writeFile(join(temp, 'package.json'), '{"type":"module"}\n');
const { fixtureCatalogue } = await import(pathToFileURL(join(temp, 'functions/api/lead-tri.js')));
const originalFetch = globalThis.fetch;
let networkAttempts = 0;
globalThis.fetch = async () => { networkAttempts++; throw new Error('Network disabled by fixture'); };

test('Only explicitly available listings reach the model context and price index', async () => {
  try {
    // Entirely synthetic. A and B intentionally have the same property data:
    // the fix must preserve distinct references, without commercial deduplication.
    const property = {
      commune: 'Ville Fictive', chemin: '/vente/zone/appartement/test',
      prix: 123000,
      caracteristiques: { nbpiecees: '2', surf_carrez: '40 m²', prix_honoraires_inclus: '123 000 €' },
    };
    const annonces = {
      'SYN-A': { ...property, status: 'en vente' },
      'SYN-B': { ...property, status: 'en vente' },
      'SYN-REMOVED': { ...property, status: 'retirée' },
      'SYN-OFFER': { ...property, status: 'sous offre' },
      'SYN-CONTRACT': { ...property, status: 'sous compromis' },
      'SYN-SOLD': { ...property, status: 'vendue' },
      'SYN-MISSING': { ...property },
      'SYN-NULL': { ...property, status: null },
      'SYN-UNKNOWN': { ...property, status: 'à vérifier' },
      'SYN-CASE': { ...property, status: 'En Vente' },
      'SYN-SPACES': { ...property, status: ' en vente ' },
    };
    let assetCalls = 0;
    const env = { ASSETS: { fetch: async url => {
      assetCalls++;
      assert.equal(String(url), 'https://fixture.invalid/annonces.json');
      return new Response(JSON.stringify({ annonces }), { headers: { 'Content-Type': 'application/json' } });
    } } };
    const result = await fixtureCatalogue(env, new Request('https://fixture.invalid/api/lead-tri'));
    assert.deepEqual(Object.keys(result.index), ['SYN-A', 'SYN-B']);
    assert.deepEqual(result.liste.split('\n').map(line => line.split(' | ')[0]), ['SYN-A', 'SYN-B']);
    for (const ref of ['SYN-A', 'SYN-B']) assert.deepEqual(result.index[ref], { prix: '123 000 €', commune: 'Ville Fictive' });
    assert.equal(assetCalls, 1);
    assert.equal(networkAttempts, 0);
  } finally {
    globalThis.fetch = originalFetch;
    await rm(temp, { recursive: true, force: true });
  }
});
