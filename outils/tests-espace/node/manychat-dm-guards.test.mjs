import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequest} from '../../../functions/api/manychat-dm.js';

// Même SQL que D1, en mémoire. Toutes les pannes sont injectées localement :
// aucun accès à Cloudflare, ManyChat, un compte client ou une API de modèle.
function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  t.mock.method(console, 'log', () => {});
  const f = {sql, fault: null, modelReply: null, modelCalls: 0};
  t.mock.method(globalThis, 'fetch', async url => {
    f.modelCalls++;
    assert.equal(String(url), 'https://api.anthropic.com/v1/messages');
    assert.notEqual(f.modelReply, null, 'Aucun appel réseau attendu');
    return Response.json({content: [{type: 'text', text: f.modelReply}], usage: {input_tokens: 1, output_tokens: 1}});
  });
  const DB = {prepare(query) {
    let args = [];
    const execute = (method, work) => {
      const failure = f.fault?.({query, args, method});
      if (failure?.error) throw failure.error;
      if (failure && Object.hasOwn(failure, 'value')) return failure.value;
      return work();
    };
    return {
      bind(...values) { args = values; return this; },
      async run() { return execute('run', () => {
        const result = sql.prepare(query).run(...args);
        return {success: true, meta: {changes: Number(result.changes)}};
      }); },
      async first() { return execute('first', () => sql.prepare(query).get(...args) || null); },
      async all() { return execute('all', () => ({results: sql.prepare(query).all(...args)})); },
    };
  }};
  f.env = {DB, MANYCHAT_TOKEN: 'synthetic-token', DM_MODE: 'live',
    REGLE9_IG_BASE: '["excluded-fixture"]', DM_COMPTES_TEST: '["test-fixture"]',
    ASSETS: {async fetch() { return Response.json({videos: {}, motscles: {}, annonces: {}}); }}};
  f.call = async (data = {}, env = {}, token = f.env.MANYCHAT_TOKEN) => {
    const response = await onRequest({env: {...f.env, ...env}, request: new Request('https://site.example.invalid/api/manychat-dm', {
      method: 'POST', headers: {'X-Boss-Token': token, 'Content-Type': 'application/json'},
      body: JSON.stringify({source: 'reel_tous', post: 'mot:infos', comment: "Demande d'informations sur un reel",
        contact_id: 'fixture-contact', ig_username: 'fixture-person', first_name: 'Test', event_id: 'fixture-event', ...data}),
    })});
    return {status: response.status, body: await response.json()};
  };
  f.seedResponses = n => {
    sql.exec('CREATE TABLE dm_fil (id INTEGER PRIMARY KEY AUTOINCREMENT, contact TEXT, sens TEXT, texte TEXT, cle TEXT, cree TEXT)');
    for (let i = 0; i < n; i++) sql.prepare('INSERT INTO dm_fil(contact,sens,texte,cle,cree) VALUES(?,?,?,?,?)')
      .run('fixture-contact', 'out', 'Réponse précédente', '', new Date().toISOString());
  };
  return f;
}

function blocked(result, stage) {
  assert.equal(result.status, 200);
  assert.equal(result.body.envoyer, 'non');
  assert.equal(typeof result.body.envoyer, 'string');
  assert.equal(result.body.message, '');
  assert.equal(result.body.fiche_url, '');
  assert.equal(result.body.content, undefined);
  assert.equal(result.body.raison, 'attente_d1');
  assert.equal(result.body.origine, 'attente_d1');
  assert.equal(result.body.a_reprendre, true);
  if (stage) assert.equal(result.body.etape, stage);
  assert.equal(result.body.envoyer === 'oui', false, 'La condition ManyChat doit rester une égalité stricte à oui');
}
const unavailable = () => ({error: new Error('SYNTHETIC-D1-FAILURE')});

for (const action of [undefined, 'garde']) {
  test(`base absente : ${action || 'réponse'} reste muet`, async t => {
    const f = fixture(t); blocked(await f.call({action}, {DB: undefined}), 'base_absente');
    assert.equal(f.modelCalls, 0);
  });
  test(`lecture STOP échouée : ${action || 'réponse'} reste muet`, async t => {
    const f = fixture(t); f.fault = x => /SELECT 1 FROM dm_stop/.test(x.query) ? unavailable() : null;
    blocked(await f.call({action}), 'lecture_stop'); assert.equal(f.modelCalls, 0);
  });
}

for (const failure of ['exception', 'ligne absente', 'compteur inconnu']) {
  test(`compteur ${failure} : jamais converti en zéro`, async t => {
    const f = fixture(t);
    f.fault = x => /SELECT COUNT\(\*\) AS n FROM dm_fil/.test(x.query)
      ? failure === 'exception' ? unavailable() : {value: failure === 'ligne absente' ? null : {n: null}} : null;
    blocked(await f.call(), 'lecture_compteur'); assert.equal(f.modelCalls, 0);
  });
}

test('historique illisible : pas de redémarrage de conversation', async t => {
  const f = fixture(t); f.fault = x => /SELECT sens, texte, cle, cree FROM dm_fil/.test(x.query) ? unavailable() : null;
  blocked(await f.call(), 'lecture_fil');
});
test('antidoublon illisible : pas de réponse par défaut', async t => {
  const f = fixture(t); f.fault = x => /SELECT 1 FROM dm_instagram/.test(x.query) ? unavailable() : null;
  blocked(await f.call(), 'lecture_doublon');
});
test('identité de comptage absente : pas de réponse non comptabilisée', async t => {
  const f = fixture(t); blocked(await f.call({contact_id: ''}), 'identite_contact_absente');
});

for (const route of ['générique', 'conversation']) {
  for (const table of ['dm_instagram', 'dm_fil']) {
    test(`${route} : écriture ${table} échouée interdit la sortie`, async t => {
      const f = fixture(t);
      f.fault = x => x.method === 'run' && x.query.startsWith(table === 'dm_fil' ? 'INSERT INTO dm_fil' : 'INSERT OR IGNORE INTO dm_instagram')
        && (table !== 'dm_fil' || x.args[1] === 'out') ? unavailable() : null;
      const data = route === 'conversation' ? {source: 'dm', post: 'dm', comment: 'Je recherche un appartement'} : {};
      blocked(await f.call(data), table === 'dm_fil' ? 'ecriture_fil' : 'ecriture_journal');
      assert.equal(f.modelCalls, 0);
      if (table === 'dm_fil') {
        // La trace déjà conservée reste une réservation : une reprise ne doit pas doubler la réponse.
        f.fault = null;
        const retry = await f.call(data);
        assert.equal(retry.body.envoyer, 'non'); assert.equal(retry.body.raison, 'doublon');
        assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 0);
      }
    });
  }
}
test('échec explicite D1 success:false : pas de message', async t => {
  const f = fixture(t); f.fault = x => x.query.startsWith('INSERT OR IGNORE INTO dm_instagram') ? {value: {success: false}} : null;
  blocked(await f.call(), 'ecriture_journal');
});
test('écriture sans accusé de résultat : pas de message', async t => {
  const f = fixture(t); f.fault = x => x.query.startsWith('INSERT OR IGNORE INTO dm_instagram') ? {value: null} : null;
  blocked(await f.call(), 'ecriture_journal');
});
for (const result of [null, {success: false}]) {
  test(`initialisation D1 non confirmée (${JSON.stringify(result)}) : garde muette`, async t => {
    const f = fixture(t); assert.equal((await f.call({action: 'garde'})).body.envoyer, 'oui');
    f.fault = x => /^CREATE TABLE/.test(x.query) ? {value: result} : null;
    blocked(await f.call({action: 'garde'}), 'initialisation');
  });
}
for (const relay of [false, true]) {
  test(`écriture STOP échouée : ${relay ? 'relais' : 'opposition'} reste muet`, async t => {
    const f = fixture(t); if (relay) f.seedResponses(2);
    f.fault = x => x.query.startsWith('INSERT OR IGNORE INTO dm_stop') ? unavailable() : null;
    blocked(await f.call(relay ? {} : {comment: 'STOP'}), 'ecriture_stop');
  });
}
test('une erreur de journal dans HORS_SUJET ne devient pas un secours envoyable', async t => {
  const f = fixture(t); f.modelReply = 'HORS_SUJET'; let failed = false;
  f.fault = x => {
    if (!failed && x.query.startsWith('INSERT INTO dm_fil')) { failed = true; return unavailable(); }
    return null;
  };
  blocked(await f.call({source: 'dm', post: 'dm', comment: 'Question personnelle'}, {ANTHROPIC_API_KEY: 'synthetic-key'}), 'ecriture_fil');
  assert.equal(f.modelCalls, 1); assert.equal(failed, true);
});

test('vrai compteur zéro : réponse générique tracée sans bien inventé', async t => {
  const f = fixture(t); const result = await f.call();
  assert.equal(result.body.envoyer, 'oui'); assert.equal(result.body.origine, 'preciser');
  assert.equal(result.body.bien_ref, ''); assert.ok(result.body.message);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM dm_instagram').get().n, 1);
  assert.equal(f.modelCalls, 0);
});

test('deux traitements simultanés du même commentaire ne donnent qu’une sortie', async t => {
  const f = fixture(t);
  const resultats = await Promise.all([f.call(), f.call()]);
  assert.deepEqual(resultats.map(r => r.body.envoyer).sort(), ['non', 'oui']);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
});

test('un même message ne déclenche pas deux relais vers Shawez', async t => {
  const f = fixture(t);
  f.seedResponses(2);
  const data = {source: 'dm', post: 'dm', comment: 'Je recherche un appartement'};
  const resultats = await Promise.all([f.call(data), f.call(data)]);
  assert.deepEqual(resultats.map(r => r.body.envoyer).sort(), ['non', 'oui']);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 3);
});

test('deux messages directs distincts gardent une réponse chacun', async t => {
  const f = fixture(t);
  const data = {source: 'dm', post: 'dm', comment: 'Je recherche un appartement'};
  const premier = await f.call(data);
  const second = await f.call({...data, event_id: 'fixture-event-distinct'});
  assert.equal(premier.body.envoyer, 'oui');
  assert.equal(second.body.envoyer, 'oui');
});

test('une réservation de sortie indisponible ne donne pas d’ordre d’envoi', async t => {
  const f = fixture(t);
  f.fault = x => x.query.startsWith('INSERT OR IGNORE INTO dm_sorties') ? unavailable() : null;
  blocked(await f.call(), 'reservation_sortie');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 0);
});
test('STOP réel reste prioritaire et mémorisé', async t => {
  const f = fixture(t);
  assert.equal((await f.call({comment: 'STOP'})).body.raison, 'stop');
  const result = await f.call(); assert.equal(result.body.envoyer, 'non'); assert.equal(result.body.raison, 'stop');
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM dm_stop').get().n, 2);
});
test('deux réponses puis un relais et arrêt : politique existante conservée', async t => {
  const f = fixture(t); f.seedResponses(2);
  const result = await f.call(); assert.equal(result.body.envoyer, 'oui'); assert.equal(result.body.origine, 'relais_shawez');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 3);
  assert.equal((await f.call()).body.envoyer, 'non');
});
test('conversation déjà au-delà du plafond : arrêt sans relais supplémentaire', async t => {
  const f = fixture(t); f.seedResponses(3);
  const result = await f.call(); assert.equal(result.body.envoyer, 'non'); assert.equal(result.body.raison, 'relais_shawez');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 3);
});
test('authentification, exclusions et mode test inchangés', async t => {
  const f = fixture(t);
  assert.equal((await f.call({}, {DB: undefined}, 'incorrect')).status, 401);
  assert.equal((await f.call({ig_username: 'excluded-fixture'}, {DB: undefined})).body.raison, 'regle9');
  assert.equal((await f.call({}, {REGLE9_IG_BASE: undefined})).body.raison, 'configuration_exclusions');
  assert.equal((await f.call({}, {DM_MODE: 'test'})).body.raison, 'mode_test');
  assert.equal((await f.call({ig_username: 'test-fixture'}, {DM_MODE: 'test'})).body.envoyer, 'oui');
});
test('diagnostic GET synthétique sans DB conservé, sans envoi externe', async t => {
  const f = fixture(t);
  const response = await onRequest({env: {...f.env, DB: undefined}, request: new Request('https://site.example.invalid/api/manychat-dm?test=1&intention=vendre', {headers: {'X-Boss-Token': f.env.MANYCHAT_TOKEN}})});
  const result = await response.json(); assert.equal(response.status, 200); assert.equal(result.envoyer, 'oui');
  assert.ok(result.message); assert.equal(f.modelCalls, 0);
});
