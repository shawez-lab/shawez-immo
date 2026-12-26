import {test} from 'node:test';
import {readFileSync} from 'node:fs';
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
const REPRISE = {source: 'dm', post: 'dm', comment: 'Oui, 14 h me va', event_id: ''};
const arreter = (f, motif, cle = 'c:fixture-contact') => {
  f.sql.exec('CREATE TABLE IF NOT EXISTS dm_stop (cle TEXT PRIMARY KEY, motif TEXT, cree TEXT)');
  f.sql.prepare('INSERT OR REPLACE INTO dm_stop VALUES (?,?,?)').run(cle, motif, new Date().toISOString());
};
const recus = f => f.sql.prepare("SELECT texte FROM dm_fil WHERE contact='fixture-contact' AND sens='in' ORDER BY id").all().map(x => x.texte);
test('repris par Shawez : rien ne part, et la suite de la personne reste visible, une seule fois', async t => {
  const f = fixture(t); arreter(f, 'relais_shawez');
  for (let i = 0; i < 2; i++) {
    const {body} = await f.call(REPRISE);
    assert.equal(body.envoyer, 'non'); assert.equal(body.raison, 'stop'); assert.equal(body.a_reprendre, true);
  }
  assert.deepEqual(recus(f), ['[@fixture-person, repris par Shawez, lire la vraie discussion] Oui, 14 h me va']);
  await f.call({...REPRISE, comment: 'Plutôt 15 h ?'});
  assert.equal(recus(f).length, 2); assert.equal(f.modelCalls, 0);
});
test('partenaire connu par son seul pseudo : sa réponse est gardée aussi', async t => {
  const f = fixture(t); arreter(f, 'partenaire_collab', 'i:fixture-person');
  assert.equal((await f.call(REPRISE)).body.raison, 'stop');
  assert.equal(recus(f).length, 1);
});
test('après un arrêt demandé, le message est gardé avec l’interdiction d’écrire', async t => {
  const f = fixture(t);
  await f.call({...REPRISE, comment: 'Stop'}); await f.call({...REPRISE, comment: 'Finalement je veux vendre'});
  assert.deepEqual(recus(f), ["[@fixture-person, a demandé l'arrêt des messages, ne rien envoyer] Stop",
    "[@fixture-person, a demandé l'arrêt des messages, ne rien envoyer] Finalement je veux vendre"]);
});
test('un commentaire public d’une personne reprise est gardé et dit d’où il vient', async t => {
  const f = fixture(t); arreter(f, 'relais_shawez');
  assert.equal((await f.call({comment: 'VISITE'})).body.raison, 'stop');
  assert.deepEqual(recus(f), ['[@fixture-person, repris par Shawez, lire la vraie discussion] [commentaire sous une vidéo] VISITE']);
});
test('le garde-fou sans modèle garde aussi la trace', async t => {
  const f = fixture(t); arreter(f, 'relais_shawez');
  assert.equal((await f.call({action: 'garde', source: 'story', comment: 'Je suis partant'})).body.raison, 'stop');
  assert.equal(recus(f).length, 1);
});
test('vocal ou photo d’une personne reprise, sans pseudo : on sait qu’elle a écrit', async t => {
  const f = fixture(t); arreter(f, 'relais_shawez');
  assert.equal((await f.call({...REPRISE, comment: '', ig_username: ''})).body.raison, 'stop');
  await f.call({...REPRISE, comment: 'https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1&signature=abc', ig_username: ''});
  assert.deepEqual(recus(f), ['[repris par Shawez, lire la vraie discussion] [message sans texte]',
    '[repris par Shawez, lire la vraie discussion] [image envoyée sans texte]']);
});
test('discussion privée de Shawez : rien n’est gardé, rien ne part', async t => {
  const f = fixture(t); arreter(f, 'prive'); arreter(f, 'relais_shawez', 'i:fixture-person');
  assert.equal((await f.call(REPRISE)).body.raison, 'stop');
  assert.deepEqual(recus(f), []);
});
test('trace impossible à écrire : la fonction reste muette', async t => {
  const f = fixture(t); arreter(f, 'relais_shawez');
  f.fault = x => /^INSERT INTO dm_fil/.test(x.query) ? unavailable() : null;
  const {body} = await f.call(REPRISE);
  assert.equal(body.envoyer, 'non'); assert.equal(body.raison, 'stop');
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

// Appels directs du gestionnaire avec des annonces synthétiques et un registre
// lu sur disque. ASSETS et fetch sont simulés par la fixture, sans envoi.
const registreFichier = JSON.parse(readFileSync(new URL('../../../videos-biens.json', import.meta.url), 'utf8'));
const reels519 = ['Dej6eibNLq9', 'Del8q6GtmLp', 'DegjteDts7n'];
function catalogue(t) {
  const f = fixture(t);
  const registre = structuredClone(registreFichier);
  const actif = {type: 'Appartement', commune: 'Dijon', status: 'en vente', prix: 119000,
    caracteristiques: {prix_honoraires_inclus: '119 000 €'}};
  const annonces = {519: actif, 512: {...actif, status: 'retirée'}};
  // Les espions de fixture modifient f.modelCalls. Garder la même instance pour observer les appels.
  const jeu = Object.assign(f, {registre, annonces});
  jeu.env.ASSETS = {async fetch(url) {
    if (url.pathname === '/videos-biens.json') return Response.json(registre);
    if (url.pathname === '/annonces.json') return jeu.erreurFlux
      ? new Response(null, {status: 503}) : Response.json({annonces});
    throw new Error('Chemin inattendu');
  }};
  return jeu;
}

for (const post of reels519) {
  test('519 lit le prix publié et suit sa modification pour ' + post, async t => {
    const f = catalogue(t);
    assert.deepEqual(f.registre.videos[post], {ref: '519'});
    const pub = {post: 'https://www.instagram.com/reel/' + post + '/', comment: 'Quel est le prix ?'};
    const lire = async (id, prix) => {
      const {body} = await f.call({...pub, contact_id: id, event_id: id});
      assert.equal(body.bien_ref, '519');
      assert.equal(body.fiche_url, 'https://shawez-immo.com/biens/519-appartement-dijon/');
      assert.ok(body.message.includes(prix));
      assert.equal(f.modelCalls, 0);
    };
    await lire('premier', '119 000 €');
    f.annonces[519].prix = 111000;
    f.annonces[519].caracteristiques = {prix_vente: '111 000 €'};
    await lire('second', '111 000 €');
  });
}

async function verifierIndisponibilite(f, data = {}) {
  const {status, body} = await f.call({post: 'DdzDuf0uxln', comment: 'Quel est le prix ?', ...data},
    {ANTHROPIC_API_KEY: 'synthetic-key'});
  assert.equal(status, 200);
  assert.equal(body.envoyer, 'non');
  assert.equal(body.raison, 'bien_indisponible');
  assert.equal(body.message, '');
  assert.equal(body.fiche_url, '');
  assert.equal(body.content, undefined);
  assert.equal(f.modelCalls, 0);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 0);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM dm_sorties').get().n, 0);
}

for (const [cas, data] of Object.entries({
  direct: {},
  muet: {comment: ''},
  lien: {post: 'https://www.instagram.com/reel/DdzDuf0uxln/'},
  budget: {comment: 'Deux balcons pour un budget de 200 000 euros'},
})) {
  test('512 retirée sans offre de remplacement, ' + cas, t => verifierIndisponibilite(catalogue(t), data));
}

// Un bien parti, mais la personne a écrit, ou commenté le mot-clé du bien : on le lui dit franchement,
// sans prix, sans dossier et sans autre bien. Le silence faisait perdre l'acheteur (constat du 25/12/2026).
function verifierFranchise(f, {status, body}, phrase, {reprendre = true} = {}) {
  assert.equal(status, 200);
  assert.equal(body.envoyer, 'oui');
  assert.match(body.message, phrase);
  assert.match(body.message, /en ce moment\.\nTu cherches quoi exactement \?/);
  assert.equal(body.bien_ref, '');
  assert.equal(body.fiche_url, 'https://shawez-immo.com/biens-a-vendre-dijon/');
  assert.doesNotMatch(JSON.stringify(body), /€|\/dossier\/|\.pdf/);
  assert.equal(body.a_reprendre, reprendre || undefined);
  assert.equal(f.modelCalls, 0);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
}
test('512 retirée, ville citée en privé : réponse franche, sans offre de remplacement', async t => {
  const f = catalogue(t);
  f.annonces[512].commune = 'Chenôve';
  verifierFranchise(f, await f.call({source: 'dm', post: 'dm', comment: 'Je cherche le bien de Chenôve'}), /Je n’ai pas d’appartement à Chenôve/);
});

for (const [cas, entree] of Object.entries({
  numero: {manuel: {ref: 512}},
  statut: {manuel: {ref: 'ancien-lot', statut: 'retirée'}},
  slug: {manuel: {ref: '512-appartement-chenove'}},
  alias: {manuel: {ref: 'ancien-t4', lien: 'https://shawez-immo.com/biens/512-appartement-chenove/?source=film'}},
  relatif: {manuel: {lien: '/biens/512-appartement-chenove/'}},
  mixte: {ref: '512', manuel: {prix: '1 €'}},
  conflit: {ref: '519', manuel: {lien: '/biens/512-appartement-chenove/'}},
  inverse: {ref: '512', manuel: {lien: '/biens/519-appartement-dijon/'}},
  ancienne: {manuel: {ref: 'MANDAT', lien: '/biens/mandat-appartement-dijon/'}},
})) {
  test('Les champs manuels ne réactivent pas une annonce, ' + cas, async t => {
    const f = catalogue(t);
    f.annonces.Mandat = f.annonces[512];
    f.registre.videos.ancien = entree;
    await verifierIndisponibilite(f, {post: 'ancien'});
  });
}

test('Mot-clé associé à une annonce retirée, Reel absent du registre', async t => {
  const f = catalogue(t);
  f.registre.motscles.exemple = {ref: '519'};
  f.annonces[519].status = 'retirée';
  await verifierIndisponibilite(f, {post: 'inconnu', comment: 'Exemple'});
});
for (const cas of ['absente', 'statut absent', 'flux indisponible']) {
  test('Aucun prix de secours en cas de fiche ' + cas, async t => {
    const f = catalogue(t);
    if (cas === 'absente') delete f.annonces[519];
    else if (cas === 'statut absent') delete f.annonces[519].status;
    else f.erreurFlux = true;
    await verifierIndisponibilite(f, {post: reels519[0]});
  });
}
test('Offre manuelle hors catalogue avec lien général inchangée', async t => {
  const f = catalogue(t);
  const lien = 'https://shawez-immo.com/biens-a-vendre-dijon/';
  f.registre.videos.horsCatalogue = {manuel: {ref: 'hors-catalogue', lien, type: 'Local', commune: 'Dijon'}};
  f.erreurFlux = true;
  const {body} = await f.call({post: 'horsCatalogue', comment: 'Quelle est la surface ?'});
  assert.equal(body.bien_ref, 'hors-catalogue');
  assert.equal(body.fiche_url, lien);
  assert.equal(f.modelCalls, 0);
});

test('Reel identifié retiré, même si son mot-clé désigne un bien disponible', async t => {
  const f = catalogue(t);
  f.env.DB.batch = async items => Promise.all(items.map(item => item.run()));
  f.sql.exec('CREATE TABLE reels_registre (id TEXT PRIMARY KEY, url TEXT, mot_cle TEXT)');
  const id = '123456789012345';
  f.sql.prepare('INSERT INTO reels_registre VALUES (?,?,?)')
    .run(id, 'https://www.instagram.com/reel/DdzDuf0uxln/', 'balcons');
  await verifierIndisponibilite(f, {source: 'reel_identifie', action: 'test_entree', media_id: id,
    contact_id: 'codex-test-abcdefghijklmnop', ig_username: '__test_attribution__'});
});

test('Le STOP prévaut sur le contrôle de disponibilité', async t => {
  const f = catalogue(t);
  const {body} = await f.call({post: 'DdzDuf0uxln', comment: 'STOP'});
  assert.equal(body.envoyer, 'non');
  assert.equal(body.raison, 'stop');
  assert.equal(f.modelCalls, 0);
});

test('La présentation indépendante de Corcelles conserve son lien général', async t => {
  const f = catalogue(t);
  const {body} = await f.call({post: 'mot:corcelles', comment: 'Quelle est la surface ?'});
  assert.equal(body.bien_ref, 'corcelles');
  assert.equal(body.fiche_url, 'https://shawez-immo.com/biens-a-vendre-dijon/');
  assert.equal(f.modelCalls, 0);
});
test('Un statut de retrait reste prioritaire sur la présentation indépendante', async t => {
  const f = catalogue(t);
  f.registre.motscles.corcelles.manuel.statut = 'retirée';
  verifierFranchise(f, await f.call({source: 'reel', post: 'mot:corcelles'}, {ANTHROPIC_API_KEY: 'synthetic-key'}),
    /La grande maison avec piscine de Corcelles-les-Monts n’est pas disponible/, {reprendre: false});
});

// VISITE sur les Reels Notre-Dame du 15 décembre 2026. Identifiants relevés dans mesure.json,
// indépendants du registre testé pour détecter la disparition ou la mauvaise affectation d'un Reel.
const LIEN_ND = 'https://shawez-immo.com/dossier/appartement-vue-notre-dame-dijon/';
const PDF_ND = LIEN_ND + 'appartement-vue-notre-dame-dijon.pdf';
const REELS_ND = [
  'Dg-0wm3tXIJ', 'Dg-1NZhtiSU', 'Dg-1tubtaWM', 'Dg-2pGotsml',
  'Dg-3S4ot48s', 'Dg-4C5otgTD', 'Dg-4bWxN4ou', 'Dg-40dDNadM',
  'Dg-5NiYt7zA', 'Dg-5oGQt7je', 'Dg-6AnEtaei', 'Dg-9N_2N7Wy',
];
const VISITE_ND = {source: 'reel', post: 'mot:notredame', comment: 'VISITE', event_id: 'ev-reel'};
const GENERAL = {source: 'reel_tous', post: 'mot:infos', comment: "Demande d'informations sur un reel", event_id: 'ev-gen'};

function visite(t) {
  const f = catalogue(t);
  const campagne = f.registre.dossiers_visite['notre-dame'];
  campagne.depuis = '2000-01-01';
  campagne.jusqu_au = '2099-12-31';
  // Toute tentative d'appel au modèle incrémente le compteur du simulacre local, même en cas de secours.
  f.env.ANTHROPIC_API_KEY = 'synthetic-key';
  return f;
}

function verifierPDF(f, {status, body}, anglais = false) {
  assert.equal(status, 200);
  assert.equal(f.modelCalls, 0);
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.bien_ref, 'notre-dame');
  assert.equal(body.fiche_url, PDF_ND);
  assert.equal(body.content.type, 'instagram');
  assert.equal(body.content.messages.length, 1);
  const [bloc] = body.content.messages;
  assert.equal(bloc.type, 'text');
  assert.equal(bloc.text, body.message);
  assert.deepEqual(bloc.buttons.map(b => [b.type, b.url]), [['url', PDF_ND], ['url', LIEN_ND]]);
  assert.match(bloc.text, anglais ? /\b(days?|dates?)\b/i : /\b(jours?|dates?)\b/i);
  assert.match(bloc.text, anglais ? /\b(times?|hours?|timeslots?)\b/i : /\b(heures?|horaires?|créneaux?)\b/i);
}

function verifierPrecision(f, {status, body}) {
  assert.equal(status, 200);
  assert.equal(f.modelCalls, 0);
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.origine, 'preciser');
  assert.equal(body.bien_ref, '');
  // Un champ vide ouvrait une page d'erreur my.many.chat (16 au 21/12/2026).
  assert.equal(body.fiche_url, 'https://shawez-immo.com/biens-a-vendre-dijon/');
  assert.match(body.message, /vid[ée]o|reel/i);
  assert.doesNotMatch(body.message, /renvoyer la vid/i);
  assert.doesNotMatch(body.message, /notre[ -]?dame|329\s*900|119\s*000|https?:\/\//i);
  assert.equal(body.content.messages.length, 1);
  assert.equal(body.content.messages[0].text, body.message);
  assert.ok(body.content.messages[0].buttons.every(b => /^https:\/\//.test(b.url)));
}

for (const post of REELS_ND) {
  for (const [mode, data] of [
    ['VISITE', {post, comment: 'VISITE'}],
    ['commentaire générique', {post: 'https://www.instagram.com/reel/' + post + '/', comment: GENERAL.comment}],
  ]) {
    test(`Notre-Dame ${post} avec ${mode} donne le PDF puis la vidéo`, async t => {
      const f = visite(t);
      verifierPDF(f, await f.call({source: 'reel', ...data}), post === 'Dg-4C5otgTD');
    });
  }
}

for (const [cas, data] of Object.entries({
  'mot ciblé et VISITE': VISITE_ND,
  'mot ciblé et commentaire générique': {...VISITE_ND, comment: GENERAL.comment},
  'Reel connu sans texte': {...VISITE_ND, post: REELS_ND[0], comment: ''},
  'message privé explicite': {source: 'dm', post: 'dm', comment: 'visite Notre-Dame'},
})) {
  test(`Notre-Dame, ${cas} donne le PDF sans modèle`, async t => {
    const f = visite(t);
    verifierPDF(f, await f.call(data));
  });
}

for (const [cas, jusqu_au, post, attendu, absent] of [
  ['avant le jour fixé', '2099-12-31', 'mot:notredame', /mardi 5 janvier, entre 14 h 45 et 16 h 15\. Quelle heure/, /Quels jours/],
  ['le jour fixé passé', '2000-01-01', 'mot:notredame', /Quels jours et à quelles heures/, /janvier/],
  ['avant le jour fixé, en anglais', '2099-12-31', 'Dg-4C5otgTD', /Tuesday 5 January, between 2:45 and 4:15 pm/, /Which days|janvier/],
]) {
  test('Visites groupées, ' + cas, async t => {
    const f = visite(t);
    f.registre.dossiers_visite['notre-dame'].visites.jusqu_au = jusqu_au;
    const reponse = await f.call({...VISITE_ND, post});
    verifierPDF(f, reponse, post === 'Dg-4C5otgTD');
    assert.match(reponse.body.message, attendu);
    assert.doesNotMatch(reponse.body.message, absent);
    assert.ok(reponse.body.message.length <= 640);
  });
}
test('Sans jour fixé dans le registre, la question habituelle reste', async t => {
  const f = visite(t);
  delete f.registre.dossiers_visite['notre-dame'].visites;
  const reponse = await f.call(VISITE_ND);
  verifierPDF(f, reponse);
  assert.match(reponse.body.message, /Quels jours et à quelles heures/);
});

for (const [cas, data] of Object.entries({
  'mot:infos générique': GENERAL,
  'commentaire vide': {...GENERAL, comment: ''},
  'VISITE seul': {...GENERAL, comment: 'VISITE'},
  'Reel inconnu': {source: 'reel', post: 'reel-inconnu', comment: 'VISITE'},
  'message privé sans cible': {source: 'dm', post: 'dm', comment: 'VISITE'},
})) {
  test(`Origine inconnue, ${cas} demande la vidéo sans fournir de bien`, async t => {
    const f = visite(t);
    verifierPrecision(f, await f.call(data));
  });
}

for (const [etat, fin] of [['actif', '2099-01-01'], ['expiré', '2001-01-01']]) {
  test(`Un ancien dossier du moment ${etat} ne suffit jamais à attribuer un commentaire`, async t => {
    const f = visite(t);
    f.registre.dossier_du_moment = {mot: 'notredame', libelle: 'Notre-Dame', depuis: '2000-01-01', jusqu_au: fin};
    verifierPrecision(f, await f.call(GENERAL));
  });
}

test('VISITE en privé ne reprend pas un bien discuté dans les dernières 24 heures', async t => {
  const f = visite(t);
  f.seedResponses(1);
  f.sql.prepare('UPDATE dm_fil SET cle = ?').run('mot:notredame');
  verifierPrecision(f, await f.call({source: 'dm', post: 'dm', comment: 'VISITE'}));
});

test('Le déclencheur général retardé se tait après le PDF envoyé par le Reel', async t => {
  const f = visite(t);
  verifierPDF(f, await f.call(VISITE_ND));
  const {body} = await f.call(GENERAL);
  assert.equal(body.envoyer, 'non');
  assert.equal(body.fiche_url, '');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
  assert.equal(f.modelCalls, 0);
});

test('Une première demande de précision ne bloque pas ensuite le PDF du Reel identifié', async t => {
  const f = visite(t);
  verifierPrecision(f, await f.call(GENERAL));
  verifierPDF(f, await f.call(VISITE_ND));
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 2);
});

test('Deux déclencheurs concurrents pour le même contact et le même bien donnent un seul PDF', async t => {
  const f = visite(t);
  const sorties = await Promise.all([
    f.call(VISITE_ND),
    f.call({...VISITE_ND, post: REELS_ND[0], event_id: 'ev-par-id'}),
  ]);
  assert.deepEqual(sorties.map(r => r.body.envoyer).sort(), ['non', 'oui']);
  verifierPDF(f, sorties.find(r => r.body.envoyer === 'oui'));
  assert.equal(sorties.find(r => r.body.envoyer === 'non').body.fiche_url, '');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
});

test('VISITE sur un autre bien ne fournit jamais le PDF de Notre-Dame', async t => {
  const f = catalogue(t);
  const {body} = await f.call({...VISITE_ND, post: reels519[0]});
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.bien_ref, '519');
  assert.equal(body.fiche_url, 'https://shawez-immo.com/biens/519-appartement-dijon/');
  assert.doesNotMatch(JSON.stringify(body.content), /notre[ -]?dame/i);
});

test('VISITE sur un Reel retiré reste sans dossier de remplacement', async t => {
  await verifierIndisponibilite(visite(t), {...VISITE_ND, post: 'DdzDuf0uxln'});
});

test('Le retrait de Notre-Dame interdit le PDF du mot ciblé', async t => {
  const f = visite(t);
  f.registre.motscles.notredame.manuel.statut = 'retirée';
  verifierFranchise(f, await f.call(VISITE_ND), /vue sur Notre-Dame de Dijon n’est pas disponible/, {reprendre: false});
});

test('STOP sur le Reel Notre-Dame reste prioritaire et interdit aussi la demande suivante', async t => {
  const f = visite(t);
  for (const data of [{...VISITE_ND, post: REELS_ND[0], comment: 'STOP', event_id: 'ev-stop'}, VISITE_ND]) {
    const {body} = await f.call(data);
    assert.equal(body.envoyer, 'non');
    assert.equal(body.raison, 'stop');
    assert.equal(body.fiche_url, '');
  }
  assert.equal(f.modelCalls, 0);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 0);
});

test('Une précision Notre-Dame après une demande sans cible fournit le bon PDF', async t => {
  const f = visite(t);
  const dm = {post:'dm', source:'dm', comment:'VISITE'};
  verifierPrecision(f, await f.call(dm));
  const result = await f.call({...dm, comment:'Notre-Dame', event_id:'suite'});
  verifierPDF(f, result);
  assert.doesNotMatch(result.body.message, /Bonjour|@shawez_immo/);
});

for (const [motif, patch] of Object.entries({
  'campagne expirée': {jusqu_au:'2000-01-01'},
  'campagne à venir': {depuis:'2098-01-01'},
  'lien étranger': {pdf:'https://example.invalid/dossier/a/a.pdf'},
  'dossier différent': {pdf:'https://shawez-immo.com/dossier/autre/autre.pdf'},
  'lien privé': {pdf:PDF_ND + '?token=exemple'},
  'aucune vidéo': {video:''},
  'fiche différente': {fiche:'https://shawez-immo.com/dossier/autre/'},
})) {
  test('Pas de PDF de remplacement, ' + motif, async t => {
    const f = visite(t);
    Object.assign(f.registre.dossiers_visite['notre-dame'], patch);
    await verifierIndisponibilite(f, VISITE_ND);
  });
}

test('Le déclencheur avec un media_id validé peut renvoyer le PDF en mode test sans envoi', async t => {
  const f = visite(t);
  f.env.DB.batch = async items => Promise.all(items.map(item => item.run()));
  f.sql.exec('CREATE TABLE reels_registre (id TEXT PRIMARY KEY, url TEXT, mot_cle TEXT)');
  const id = '123456789012345';
  f.sql.prepare('INSERT INTO reels_registre VALUES (?,?,?)')
    .run(id, 'https://www.instagram.com/reel/' + REELS_ND[0] + '/', 'VISITE');
  const {body} = await f.call({source:'reel_identifie', action:'test_entree', media_id:id,
    contact_id:'codex-test-abcdefghijklmnop', ig_username:'__test_attribution__'});
  assert.equal(body.envoyer, 'non');
  assert.equal(body.test_reponse, true);
  assert.equal(body.fiche_url, PDF_ND);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM dm_fil').get().n, 0);
});

test('Le mot anglais VISIT sur le Reel anglais ne déclenche pas la fiche de Beaune', async t => {
  const f = visite(t);
  verifierPDF(f, await f.call({...VISITE_ND, post:'Dg-4C5otgTD', comment:'Visit'}), true);
});

test('Un échec de réservation pour le bien interdit le PDF', async t => {
  const f = visite(t);
  let i = 0;
  f.fault = x => x.query.startsWith('INSERT OR IGNORE INTO dm_sorties') && ++i === 2 ? unavailable() : null;
  blocked(await f.call(VISITE_ND), 'reservation_visite');
});

test('Une seconde demande sur une autre publication du même bien ne renvoie pas le PDF', async t => {
  const f = visite(t);
  verifierPDF(f, await f.call({...VISITE_ND, comment:'Visite 🙌'}));
  const {body} = await f.call({...VISITE_ND, post:REELS_ND[1], event_id:'autre-reel'});
  assert.equal(body.envoyer, 'non');
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n, 1);
});

const MAISON_525 = 'DgZpcd4t7f_';
const PDF_525 = 'https://shawez-immo.com/dossier/525-maison-neuilly-crimolois/525-maison-neuilly-crimolois.pdf';
function visiteMaison(t) {
  const f = visite(t);
  const campagne = f.registre.dossiers_visite['525'];
  campagne.depuis = '2000-01-01';
  f.annonces['525'] = {type:'Maison', commune:'Neuilly-Crimolois', status:'en vente',
    caracteristiques:{prix_vente:'399 000 €'}};
  return f;
}

for (const post of ['mot:neuilly', MAISON_525]) {
  test('Le dossier de Neuilly est distinct de Notre-Dame sur ' + post, async t => {
    const f = visiteMaison(t);
    verifierPDF(f, await f.call(VISITE_ND));
    const {body} = await f.call({...VISITE_ND, post, event_id:'autre-bien'});
    assert.equal(body.envoyer, 'oui');
    assert.equal(body.fiche_url, PDF_525);
    assert.equal(body.bien_ref, '525');
    assert.match(body.message, /Neuilly-Crimolois/);
    assert.doesNotMatch(body.message, /Notre-Dame|Bonjour|@shawez_immo/);
    assert.deepEqual(body.content.messages[0].buttons.map(b => b.url),
      [PDF_525,'https://shawez-immo.com/videos/525-maison-neuilly-crimolois/']);
    assert.equal(f.modelCalls, 0);
  });
}
for (const [motif, patch] of Object.entries({
  'prix modifié': {caracteristiques: {prix_vente:'395 000 €'}},
  'prix manquant': {caracteristiques:{}},
  'sous compromis': {status:'sous compromis'},
  'retirée': {status:'retirée'},
})) {
  test('Le PDF de Neuilly reste bloqué si ' + motif, async t => {
    const f = visiteMaison(t);
    Object.assign(f.annonces['525'], patch);
    await verifierIndisponibilite(f, {...VISITE_ND, post:MAISON_525});
  });
}

test('Le lien du Reel renvoyé en privé après une précision ouvre directement son propre dossier', async t => {
  const f = visite(t);
  const dm = {post:'dm', source:'dm', comment:'VISITE'};
  verifierPrecision(f, await f.call(dm));
  const result = await f.call({...dm, comment:'https://www.instagram.com/reel/' + REELS_ND[0] + '/?igsh=test', event_id:'suite-lien'});
  verifierPDF(f, result);
  assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE texte LIKE '%igsh=%'").get().n, 0);
});

test('Le lien complet d’une visite précise le bien dans le premier DM', async t => {
  const f = visiteMaison(t);
  const r = await f.call({post:'dm', source:'dm', comment:'Visite https://instagram.com/reel/' + MAISON_525 + '/'});
  assert.equal(r.body.fiche_url, PDF_525);
  assert.equal(f.modelCalls, 0);
});

test('Sans catalogue, une date de fin reste nécessaire', async t => {
  const f = visite(t);
  const c = f.registre.dossiers_visite['notre-dame'];
  c.suivi_catalogue = true;
  delete c.jusqu_au;
  await verifierIndisponibilite(f, VISITE_ND);
});

// Corps observés dans les flux dédiés et le flux général, avec les identifiants
// vides. Simuler les rappels ManyChat en vieillissant la réservation locale.
const VIDE_GENERAL = {source:'reel_tous', post:'', comment:'', event_id:''};
const vieillir = f => f.sql.exec('UPDATE dm_priorite_ig SET instant=instant-61000');
const nbSorties = f => f.sql.prepare("SELECT COUNT(*) n FROM dm_fil WHERE sens='out'").get().n;
for (const [mot, pdf] of [['notredame',PDF_ND],['neuilly',PDF_525]]) {
  for (const ordre of ['général puis ciblé','ciblé puis général','ensemble','ensemble inversé']) {
    test('Le flux dédié conserve la priorité, ' + mot + ', ' + ordre, async t => {
      const f=visiteMaison(t);
      const cible={...VISITE_ND, post:'mot:'+mot,event_id:''};
      const appels=ordre==='général puis ciblé'||ordre==='ensemble' ? [VIDE_GENERAL,cible] : [cible,VIDE_GENERAL];
      const resultats=ordre.startsWith('ensemble') ? await Promise.all(appels.map(x=>f.call(x))) :
        [await f.call(appels[0]),await f.call(appels[1])];
      vieillir(f);
      resultats.push(await f.call(VIDE_GENERAL));
      const oui=resultats.filter(r=>r.body.envoyer==='oui');
      assert.deepEqual(oui.map(r=>r.body.fiche_url),[pdf]);
      assert.equal(nbSorties(f),1);
      assert.equal(f.modelCalls,0);
    });
  }
}
test('Le général seul attend puis demande le lien une seule fois après le délai', async t=>{
  const f=visite(t);
  const premier=await f.call(VIDE_GENERAL);
  assert.equal(premier.body.envoyer,'plus_tard');
  assert.equal(premier.body.attendre_minutes,1);
  assert.equal(nbSorties(f),0);
  assert.equal((await f.call(VIDE_GENERAL)).body.envoyer,'non');
  vieillir(f);
  const rappels=await Promise.all([f.call(VIDE_GENERAL),f.call(VIDE_GENERAL)]);
  assert.deepEqual(rappels.map(r=>r.body.envoyer).sort(),['non','oui']);
  verifierPrecision(f,rappels.find(r=>r.body.envoyer==='oui'));
  assert.equal(nbSorties(f),1);
  assert.equal((await f.call(VISITE_ND)).body.envoyer,'non');
});
test('Un STOP reçu pendant le délai annule le rappel',async t=>{
  const f=visite(t);
  await f.call(VIDE_GENERAL);
  await f.call({source:'dm',post:'dm',comment:'STOP'});
  vieillir(f);
  assert.equal((await f.call(VIDE_GENERAL)).body.raison,'stop');
  assert.equal(nbSorties(f),0);
});
test('Une panne de réservation ne donne pas une seconde réponse',async t=>{
  const f=visite(t);
  f.fault=x=>x.query.startsWith('INSERT INTO dm_priorite_ig')?unavailable():null;
  blocked(await f.call(VISITE_ND),'priorite_reel');
  blocked(await f.call(VIDE_GENERAL),'priorite_reel');
  assert.equal(nbSorties(f),0);
});

const FICHE_544 = 'https://shawez-immo.com/biens/544-545-appartement-dijon/';
function studios(t) {
  const f = visite(t);
  f.annonces['544-545'] = {ref:'544-545', type:'Appartement', commune:'Dijon', prix:159000, status:'en vente', caracteristiques:{prix_vente:'159 000 €'}};
  return f;
}
for (const [cas, data] of Object.entries({
  'flux du mot sans texte transmis': {source:'reel', post:'mot:moulins', comment:GENERAL.comment},
  'flux du mot et VISITE': {source:'reel', post:'mot:moulins', comment:''},
  'message privé qui nomme le bien': {source:'dm', post:'dm', comment:'visite moulins'},
})) {
  test('Sans PDF dédié, la fiche du bien est le dossier, ' + cas, async t => {
    const f = studios(t);
    const {body} = await f.call(data);
    assert.equal(body.envoyer, 'oui');
    assert.equal(body.bien_ref, '544-545');
    assert.equal(body.fiche_url, FICHE_544);
    assert.equal(body.video_url, FICHE_544);
    assert.match(body.message, /159 000 €/);
    assert.match(body.message, /Quels jours/);
    assert.equal(f.modelCalls, 0);
  });
}
for (const reponse of ['159 000 €', 'celui à 159000', 'les studios rue des Moulins']) {
  test('Après la demande de précision, « ' + reponse + ' » donne le bon dossier', async t => {
    const f = studios(t);
    const dm = {post:'dm', source:'dm', comment:'VISITE'};
    verifierPrecision(f, await f.call(dm));
    const {body} = await f.call({...dm, comment:reponse, event_id:'suite'});
    assert.equal(body.fiche_url, FICHE_544);
    assert.equal(f.modelCalls, 0);
  });
}
test('Un prix partagé par deux biens ne désigne aucun bien au hasard', async t => {
  const f = studios(t);
  f.annonces['999'] = {...f.annonces['544-545'], ref:'999'};
  const dm = {post:'dm', source:'dm', comment:'VISITE'};
  await f.call(dm);
  f.modelReply = 'HORS_SUJET';
  const {body} = await f.call({...dm, comment:'159 000 €', event_id:'suite'});
  assert.notEqual(body.fiche_url, FICHE_544);
});
test('Le bien vendu ne donne plus son dossier', async t => {
  const f = studios(t);
  f.annonces['544-545'].status = 'retirée';
  verifierFranchise(f, await f.call({source:'reel', post:'mot:moulins', comment:GENERAL.comment}),
    /L’appartement de Dijon n’est pas disponible/, {reprendre: false});
});
test('Aucun message ne part avec un bouton sans lien', async t => {
  const f = studios(t);
  f.seedResponses(2);
  const {body} = await f.call({source:'dm', post:'dm', comment:'bonjour'});
  assert.equal(body.envoyer, 'oui');
  assert.match(body.fiche_url, /^https:\/\//);
});

// Vrais messages reçus d'octobre à décembre 2026, sans nom ni numéro. Sans clé d'API, la réponse vient du message de secours.
function vitrine(t) {
  const f = catalogue(t);
  const bien = (type, commune, prix, pieces, status = 'en vente') => ({type, commune, prix, pieces, status,
    caracteristiques: {prix_vente: String(prix).replace(/\B(?=(\d{3})+$)/g, ' ') + ' €', nbpiecees: String(pieces)}});
  Object.assign(f.annonces, {
    446: bien('Appartement', 'Dijon', 115000, 2), 516: bien('Studio', 'Dijon', 54900, 1), 513: bien('Studio', 'Dijon', 129000, 1),
    520: bien('Appartement', 'Chevigny-Saint-Sauveur', 159000, 3, 'retirée'), 529: bien('Appartement', 'Chenôve', 125000, 4, 'retirée'),
    535: bien('Maison', 'Dijon', 450000, 5), 543: bien('Appartement', 'Dijon', 329900, 3), 506: bien('Maison', 'Dijon', 280000, 5, 'sous compromis'),
  });
  return f;
}
const DM = {source: 'dm', post: 'dm'};
const AGENCE = 'https://www.gravelin-immo.com/vente-pro/';
const CENT_DO = 'https://shawez-immo.com/biens/541-fonds-de-commerce-dijon/';   // « page » du registre passe avant l'annonce de l'agence
for (const [comment, ref, phrase, fiche] of [
  ['Puis je avoir le dossier du restaurant svp?', 'restaurant-541', /Tu parles bien du restaurant avec terrasse et deux-pièces à Dijon, à 49 000 € \?/, CENT_DO],
  ['Pour le restaurant à Dijon à 49000€', 'restaurant-541', /Le dossier de ce restaurant avec terrasse et deux-pièces à Dijon, à 49 000 €, est juste en dessous/, CENT_DO],
  ['https://shawez-immo.com/biens/541-fonds-de-commerce-dijon/ il est toujours à vendre ?', 'restaurant-541', /Le dossier de ce restaurant avec terrasse et deux-pièces à Dijon, à 49 000 €, est juste en dessous/, CENT_DO],
  ['Le restaurant de Chenôve est toujours à vendre ?', 'restaurant-515', /restaurant asiatique de 130 places à Chenôve, à 223 000 €/, AGENCE],
  ['je viens de voir votre vidéo sur le studio Dijon Centre à 54900€ pour un investissement locatif', '516', /Le dossier de ce studio à Dijon, à 54 900 €, est juste en dessous/, 'https://shawez-immo.com/biens/516-studio-dijon/'],
  ['Maison de montchapet', '535', /Le dossier de cette maison à Dijon, à 450 000 €/, 'https://shawez-immo.com/biens/535-maison-dijon/'],
  ['je cherche une maison à Dijon', '535', /J'ai une maison à Dijon, à 450 000 €\. Le dossier est juste en dessous\.\nTu cherches quoi exactement \?/, 'https://shawez-immo.com/biens/535-maison-dijon/'],
  ['la maison à 280 000 € est toujours dispo ?', '506', /La maison à Dijon, à 280 000 €, est déjà sous compromis\.\nTu cherches quelque chose dans ce genre \?/, 'https://shawez-immo.com/biens/506-maison-dijon/'],
]) {
  test('Message privé, « ' + comment.slice(0, 50) + ' »', async t => {
    const f = vitrine(t);
    const {body} = await f.call({...DM, comment});
    assert.equal(body.envoyer, 'oui');
    assert.equal(body.bien_ref, ref);
    assert.match(body.message, phrase);
    assert.ok(body.fiche_url.startsWith(fiche));
    assert.doesNotMatch(body.message, /undefined|null|\[object/);
  });
}
test('« Le studio » en désigne plusieurs : ils sont cités, aucun n’est choisi au hasard', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'je veux bien voir le studio'});
  assert.match(body.message, /J'ai des studios à Dijon à 54 900 € et 129 000 € en ce moment\.\nLequel t’intéresse \?/);
  assert.equal(body.bien_ref, '');
});
test('Un vendeur reçoit une estimation, jamais une maison à visiter', async t => {
  for (const comment of ['J ai plusieurs commerce à vendre', 'Je vends mon loft à Dijon']) {
    const f = vitrine(t);
    const {body} = await f.call({...DM, comment});
    assert.match(body.message, /estimation offerte/);
    assert.equal(body.bien_ref, '');
    assert.equal(body.fiche_url, 'https://shawez-immo.com/estimer/');
    assert.equal(body.a_reprendre, true);
    t.mock.restoreAll();
  }
});
test('Un vendeur peut entendre parler de son propre loft, jamais d’un montant', async t => {
  const f = vitrine(t);
  f.modelReply = 'Salut Test 👋 merci pour ton message !\nJe peux passer voir ton loft et te faire une estimation offerte.\nJe t’appelle à quel numéro ?';
  const {body} = await f.call({...DM, comment: 'Je vends mon loft à Dijon'}, {ANTHROPIC_API_KEY: 'synthetic-key'});
  assert.equal(body.origine, 'claude');
  assert.match(body.message, /ton loft/);
  assert.equal(f.modelCalls, 1);
});
test('Qui cherche une location ne reçoit aucun bien à vendre', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'je cherche une maison en location'});
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.bien_ref, '');
  assert.match(body.message, /Pour une location, tu aimerais emménager quand \?/);
  assert.doesNotMatch(body.message, /€/);
});
test('Un bien sans page en ligne : le message ne promet pas de dossier', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'CORCELLES'});
  assert.equal(body.bien_ref, 'corcelles');
  assert.match(body.message, /à 990 000 €, est bien à vendre\.\nTu veux la visiter/);
  assert.doesNotMatch(body.message, /dossier/);
});
test('Le lot des deux studios porte son vrai nom, un seul studio demandé cite les deux', async t => {
  const f = vitrine(t);
  const studio = {...f.annonces[516], prix: 79500, caracteristiques: {prix_vente: '79 500 €'}};
  Object.assign(f.annonces, {544: studio, 545: {...studio}, '544-545': {...studio, type: 'Appartement', prix: 159000, caracteristiques: {prix_vente: '159 000 €'}}});
  const lot = await f.call({...DM, comment: 'les deux studios à 159 000 €'});
  assert.match(lot.body.message, /Le dossier de ce lot de deux studios à Dijon, à 159 000 €/);
  t.mock.restoreAll();
  const g = vitrine(t);
  Object.assign(g.annonces, f.annonces);
  const seul = await g.call({...DM, comment: 'le studio à 79 500 €'});
  assert.match(seul.body.message, /J'ai deux studios à Dijon à 79 500 € chacun en ce moment\.\nLequel t’intéresse \?/);
  assert.equal(seul.body.fiche_url, lot.body.fiche_url);
});
for (const [comment, phrase] of [
  ['je cherche un appartement chenove limitrophe', /Je n’ai pas d’appartement à Chenôve/],
  ['CHEVIGNY', /L’appartement de Chevigny-Saint-Sauveur n’est pas disponible/],
  ['une maison à Talant ?', /Je n’ai pas de maison à Talant/],
  ['un T3 à Quetigny', /Je n’ai pas de T3 à Quetigny/],
]) {
  test('Rien à vendre là-bas, dit franchement, « ' + comment + ' »', async t => {
    const f = vitrine(t);
    verifierFranchise(f, await f.call({...DM, comment}), phrase);
  });
}
test('Un Reel retiré reste muet en public, son mot-clé et un message privé non', async t => {
  await verifierIndisponibilite(vitrine(t), {source: 'reel', post: 'DdzDuf0uxln', comment: ''});
  t.mock.restoreAll();
  const f = vitrine(t);
  verifierFranchise(f, await f.call({source: 'reel', post: 'mot:chevigny'}, {ANTHROPIC_API_KEY: 'synthetic-key'}),
    /L’appartement de Chevigny-Saint-Sauveur n’est pas disponible/, {reprendre: false});
});
test('État du bien inconnu en privé : silence, mais le message reste dans le fil et Shawez est prévenu', async t => {
  const f = vitrine(t);
  f.erreurFlux = true;
  const {body} = await f.call({...DM, comment: 'CHÂTEAU'});
  assert.equal(body.envoyer, 'non');
  assert.equal(body.a_reprendre, true);
  assert.deepEqual({...f.sql.prepare('SELECT sens, texte FROM dm_fil').get()}, {sens: 'in', texte: 'CHÂTEAU'});
});

// « Une fois que j'ai écrit, plus jamais de message automatique. » ManyChat ignore encore le pseudo de qui répond à un premier message de Shawez.
const muette = (f, body) => {
  assert.equal(body.envoyer, 'non');
  assert.equal(body.raison, 'shawez_a_ecrit');
  assert.equal(body.a_reprendre, true);
  assert.equal(f.modelCalls, 0);
};
test('Shawez a écrit le premier : silence, le message est gardé, et le suivant reste muet même avec un pseudo', async t => {
  const f = vitrine(t);
  muette(f, (await f.call({...DM, ig_username: '', comment: 'Oui ça m’intéresse'}, {ANTHROPIC_API_KEY: 'synthetic-key'})).body);
  muette(f, (await f.call({...DM, comment: 'CHÂTEAU', event_id: 'deuxieme'})).body);
  muette(f, (await f.call({...DM, ig_username: '', comment: '', event_id: 'vocal'})).body);
  assert.deepEqual(f.sql.prepare('SELECT sens, texte FROM dm_fil ORDER BY id').all().map(m => `${m.sens} ${m.texte}`),
    ['in Oui ça m’intéresse', 'in CHÂTEAU', 'in [message sans texte]']);
  // Le mot-clé d'une vidéo, en commentaire public, garde sa réponse.
  assert.equal((await f.call({source: 'reel', post: 'mot:montchapet', event_id: 'commentaire'})).body.envoyer, 'oui');
});
test('Pseudo connu, mais les mots répondent à un message de Shawez : silence', async t => {
  const f = vitrine(t);
  muette(f, (await f.call({...DM, comment: 'Bonjour, merci à vous pour votre message. Malheureusement ça ne m’intéresse pas.'}, {ANTHROPIC_API_KEY: 'synthetic-key'})).body);
});
test('Trace de la conversation illisible : silence', async t => {
  const f = vitrine(t);
  f.fault = x => /SELECT 1 AS oui FROM dm_instagram/.test(x.query) ? unavailable() : null;
  blocked(await f.call({...DM, comment: 'CHÂTEAU'}), 'lecture_conversation');
});

const VRAI_REGISTRE = JSON.parse(readFileSync(new URL('../../../videos-biens.json', import.meta.url), 'utf8'));
test('RÉSERVER : le lien du partenaire, une seule fois, jamais le nom du village', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'RÉSERVER'});
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.origine, 'sejour');
  assert.equal(body.fiche_url, VRAI_REGISTRE.sejour.lien);
  assert.ok(body.message.includes(VRAI_REGISTRE.autres_sejours.corse.lien), 'le lien de la maison en Corse');
  assert.ok(body.message.length < 640);
  assert.equal(body.message.match(/\?/g).length, 1);
  const village = VRAI_REGISTRE.sejour.lien.split('-').at(-1);
  assert.ok(!body.message.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(village));
  const suite = await f.call({...DM, comment: 'et pour réserver ?', event_id: 'suite'});
  assert.equal(suite.body.envoyer, 'oui');
  assert.ok(suite.body.message.includes('06 40 85 69 69'));
  assert.equal(f.modelCalls, 0);
});
test('La maison entre Arnay et Beaune, nommée : elle se loue, son lien seulement', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'la maison entre Arnay et Beaune est à quel prix ?'});
  assert.equal(body.fiche_url, VRAI_REGISTRE.sejour.lien);
  assert.match(body.message, /n’est pas à vendre, elle se loue pour un séjour avec Les Suites Indivio/);
  assert.ok(!/corse/i.test(body.message));
});
const CORSE = VRAI_REGISTRE.autres_sejours.corse;
test('RÉSERVATION sous la vidéo de la Corse : le lien de réservation, une fois par personne', async t => {
  const f = vitrine(t);
  const {body} = await f.call({source: 'reel', post: 'mot:corse', comment: 'RÉSERVER', event_id: 'corse-1'});
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.origine, 'sejour');
  assert.equal(body.fiche_url, CORSE.lien);
  assert.deepEqual(body.content.messages[0].buttons.map(b => b.url), [CORSE.lien, CORSE.page]);
  assert.match(body.message, /Pour réserver la maison au Cap Corse, c’est le premier bouton/);
  assert.match(body.message, /Ce sont Les Suites Indivio qui la louent/);
  assert.ok(!/gravelin|à vendre/i.test(body.message));
  const encore = await f.call({source: 'reel', post: 'mot:corse', comment: 'RÉSERVER', event_id: 'corse-2'});
  assert.equal(encore.body.envoyer, 'non');
  assert.equal(f.modelCalls, 0);
});
test('La suite en privé va au partenaire, une seule fois, puis quelqu’un reprend', async t => {
  const f = vitrine(t);
  await f.call({source: 'reel', post: 'mot:corse', comment: 'RÉSERVER', event_id: 'corse-1'});
  const {body} = await f.call({...DM, comment: 'en août c’est libre ?', event_id: 'question'});
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.fiche_url, CORSE.lien);
  assert.match(body.message, /voir avec Les Suites Indivio, au 06 40 85 69 69/);
  assert.equal(f.modelCalls, 0);
  assert.deepEqual(f.sql.prepare("SELECT cle FROM dm_fil WHERE sens = 'out' ORDER BY id").all().map(m => m.cle), ['sejour:corse', 'sejour:suite']);
});
test('La maison en Corse nommée en privé : son lien, et la vérité à qui veut l’acheter', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'la maison en Corse est à vendre ?'});
  assert.equal(body.fiche_url, CORSE.lien);
  assert.match(body.message, /La maison au Cap Corse n’est pas à vendre, elle se loue pour un séjour/);
});
test('« Elle est à vendre ? » après le lien : non, elle se loue, sans déranger le modèle', async t => {
  const f = vitrine(t);
  await f.call({source: 'reel', post: 'mot:corse', comment: 'RÉSERVER', event_id: 'corse-1'});
  const {body} = await f.call({...DM, comment: 'elle est à vendre ?', event_id: 'vente'});
  assert.equal(body.message, 'Elle n’est pas à vendre, elle se loue pour un séjour.\nLes dates libres et les prix sont sur le lien. Pour une question, Les Suites Indivio répondent au 06 40 85 69 69.');
  assert.equal(f.modelCalls, 0);
});
test('La vidéo en anglais : le message, les boutons et le lien en anglais', async t => {
  const f = vitrine(t);
  const anglais = VRAI_REGISTRE.autres_sejours.corsica;
  const {body} = await f.call({source: 'reel', post: 'mot:corsica', comment: 'CORSICA', event_id: 'en-1'});
  assert.equal(body.fiche_url, anglais.lien);
  assert.deepEqual(body.content.messages[0].buttons.map(b => b.caption), ['Pick my dates', 'See the house']);
  assert.match(body.message, /To book the house in Cap Corse, tap the first button below/);
  assert.ok(!/[éèàç]|réserver|maison en/i.test(body.message));
  const vente = await f.call({...DM, comment: 'is it for sale?', event_id: 'en-2'});
  assert.match(vente.body.message, /^It’s not for sale, it’s a holiday rental/);
});
test('Une question en anglais après le lien va au partenaire, en anglais', async t => {
  const f = vitrine(t);
  await f.call({source: 'reel', post: 'mot:corsica', comment: 'CORSICA', event_id: 'en-1'});
  const {body} = await f.call({...DM, comment: 'Hi! Is it free in June?', event_id: 'en-2'});
  assert.match(body.message, /^For that, the easiest is to ask Les Suites Indivio, \+33 6 40 85 69 69/);
});
test('Le mot de la Corse ne passe jamais pour un bien à vendre, et un vrai mot-clé garde sa réponse', async t => {
  const f = vitrine(t);
  const bien = await f.call({source: 'reel', post: 'mot:montchapet', event_id: 'bien'});
  assert.ok(bien.body.bien_ref);
  assert.notEqual(bien.body.origine, 'sejour');
  assert.equal((await f.call({source: 'reel', post: 'mot:corse', comment: 'RÉSERVER', event_id: 'corse'})).body.bien_ref, '');
});
test('« La maison en pierre » : celle à vendre avec son prix, celle qui se loue avec son lien', async t => {
  const f = vitrine(t);
  const {body} = await f.call({...DM, comment: 'je ne vois pas l’annonce de la maison en pierre passée sur Instagram ?'});
  assert.match(body.message, /Celle de Corcelles-les-Monts, près de Dijon, est à vendre à 990 000 €\.\nCelle entre Arnay et Beaune se loue/);
  assert.equal(body.message.match(/\?/g).length, 1);
  assert.ok(body.message.length < 640);
});

function discussion(t, cle) {
  const f = vitrine(t);
  f.seedResponses(1);
  f.sql.prepare('UPDATE dm_fil SET cle = ?').run(cle);
  return f;
}
for (const [comment, ref] of [
  ['la maison a un garage ?', '535'], ['elle a combien de chambres ?', '535'], ['et le restaurant, il est toujours à vendre ?', 'restaurant-541'],
]) {
  test('Conversation sur une maison, puis « ' + comment + ' »', async t => {
    const f = discussion(t, 'ref:535');
    assert.equal((await f.call({...DM, comment})).body.bien_ref, ref);
  });
}
test('Réponse à une story sur le tabac : le chiffre d’affaires est celui du tabac', async t => {
  const f = vitrine(t);
  const {body} = await f.call({source: 'story', post: 'story-tabac', comment: "c'est quoi le chiffre d'affaires ?"});
  assert.equal(body.bien_ref, 'tabac-521');
});

test('Tabac sous engagement de confidentialité : les chiffres d’abord, jamais une date de visite', async t => {
  for (const demande of [{source: 'reel', post: 'mot:tabac'}, {...DM, comment: 'visite tabac'}, {...DM, comment: 'TABAC'}]) {
    const {body} = await vitrine(t).call(demande);
    assert.equal(body.bien_ref, 'tabac-521');
    assert.match(body.message, /1,8 million.*engagement de confidentialité/s);
    assert.doesNotMatch(body.message, /pour une visite/);
    t.mock.restoreAll();
  }
});

// La campagne Notre-Dame suit l'annonce 543 : elle ne s'arrête plus d'elle-même tant que le bien est en vente au même prix.
for (const [cas, annonce, attendu] of [
  ['en vente au même prix', {}, 'pdf'], ['prix changé', {prix: 319900, caracteristiques: {prix_vente: '319 900 €'}}, 'fiche'],
  ['sous compromis', {status: 'sous compromis'}, 'reserve'], ['retirée', {status: 'retirée'}, 'franc'], ['sans statut', {status: ''}, 'silence'],
]) {
  test('Campagne Notre-Dame terminée, annonce ' + cas, async t => {
    const f = visite(t);
    f.annonces[543] = {type: 'Appartement', commune: 'Dijon', prix: 329900, status: 'en vente', caracteristiques: {prix_vente: '329 900 €'}, ...annonce};
    f.registre.dossiers_visite['notre-dame'].jusqu_au = '2001-01-01';
    if (attendu === 'silence') return verifierIndisponibilite(f, VISITE_ND);
    const r = await f.call(VISITE_ND);
    if (attendu === 'pdf') verifierPDF(f, r);
    else if (attendu === 'reserve') {
      assert.match(r.body.message, /L’appartement trois pièces avec vue sur Notre-Dame à Dijon, à 329 900 €, est déjà sous compromis/);
      assert.doesNotMatch(JSON.stringify(r.body), /\.pdf/);
    }
    else if (attendu === 'franc') verifierFranchise(f, r, /n’est pas disponible/, {reprendre: false});
    else {
      assert.equal(r.body.fiche_url, 'https://shawez-immo.com/biens/543-appartement-dijon/');
      assert.match(r.body.message, /319 900 €/);
      assert.doesNotMatch(JSON.stringify(r.body), /329 900|\.pdf/);
    }
  });
}
test('Le rappel d’abonnement garde le « tu » ou le « vous » du message', async t => {
  const f = visite(t);
  assert.match((await f.call(VISITE_ND)).body.message, /abonnez-vous à @shawez_immo/);
  t.mock.restoreAll();
  const g = vitrine(t);
  const {body} = await g.call({source: 'reel', post: 'mot:chevigny'});
  assert.match(body.message, /abonne-toi à @shawez_immo/);
  assert.doesNotMatch(body.message, /vous/);
});

// « Commente PODCAST » : l'automatisation ManyChat envoie post=mot:podcast, sans texte ni vidéo.
const PODCAST = {source:'reel', post:'mot:podcast', comment:'', event_id:''};
const PAGE_PODCAST = 'https://shawez-immo.com/podcast/';
function verifierPodcast(f, {status, body}) {
  assert.equal(status, 200);
  assert.equal(body.envoyer, 'oui');
  assert.equal(body.origine, 'podcast');
  assert.equal(body.bien_ref, '');
  assert.equal(body.fiche_url, PAGE_PODCAST);
  assert.equal(body.content.messages.length, 1);
  const [bloc] = body.content.messages;
  assert.equal(bloc.text, body.message);
  assert.deepEqual(bloc.buttons.map(b => [b.type, b.url]), [['url', PAGE_PODCAST]]);
  assert.doesNotMatch(body.message, /visite|logement|bien|estim|prix|\bvous\b|—/i);
  assert.ok(body.message.length <= 640);
  assert.equal(f.modelCalls, 0);
}
test('PODCAST donne le lien des épisodes, sans modèle ni logement', async t => {
  const f = visite(t);
  const r = await f.call(PODCAST);
  verifierPodcast(f, r);
  assert.match(r.body.message, /^Salut Test !\n/);
  assert.equal(nbSorties(f), 1);
  assert.equal(f.sql.prepare("SELECT origine FROM dm_instagram").get().origine, 'podcast');
});
test('PODCAST sans prénom utilisable garde une phrase juste', async t => {
  const f = visite(t);
  verifierPodcast(f, await f.call({...PODCAST, first_name:'{{first_name}}'}));
  assert.match(f.sql.prepare("SELECT texte FROM dm_fil WHERE sens='out'").get().texte, /^Salut !\n/);
});
test('PODCAST une seule fois par personne, même sous une autre vidéo ou un autre jour', async t => {
  const f = visite(t);
  verifierPodcast(f, await f.call(PODCAST));
  assert.equal((await f.call({...PODCAST, event_id:'autre-video'})).body.raison, 'doublon');
  f.sql.exec("UPDATE dm_instagram SET jour='2026-01-01', cree='2026-01-01T00:00:00.000Z'");
  assert.equal((await f.call({...PODCAST, event_id:'autre-jour'})).body.raison, 'doublon_podcast');
  assert.equal(nbSorties(f), 1);
});
test('Deux PODCAST en même temps donnent un seul message', async t => {
  const f = visite(t);
  const r = await Promise.all([f.call({...PODCAST, event_id:'a'}), f.call({...PODCAST, event_id:'b'})]);
  assert.equal(r.filter(x => x.body.envoyer === 'oui').length, 1);
  assert.equal(nbSorties(f), 1);
});
for (const ordre of ['général puis podcast','podcast puis général','ensemble','ensemble inversé']) {
  test('PODCAST garde la priorité sur le message général, ' + ordre, async t => {
    const f = visite(t);
    const appels = ordre === 'général puis podcast' || ordre === 'ensemble' ? [VIDE_GENERAL, PODCAST] : [PODCAST, VIDE_GENERAL];
    const r = ordre.startsWith('ensemble') ? await Promise.all(appels.map(x => f.call(x))) : [await f.call(appels[0]), await f.call(appels[1])];
    vieillir(f);
    r.push(await f.call(VIDE_GENERAL));
    assert.deepEqual(r.filter(x => x.body.envoyer === 'oui').map(x => x.body.origine), ['podcast']);
    assert.equal(nbSorties(f), 1);
  });
}
test('PODCAST respecte le STOP, les exclusions et la limite de messages', async t => {
  const f = visite(t);
  assert.equal((await f.call({...PODCAST, ig_username:'excluded-fixture'})).body.raison, 'regle9');
  await f.call({source:'dm', post:'dm', comment:'STOP'});
  assert.equal((await f.call(PODCAST)).body.raison, 'stop');
  const g = visite(t); g.seedResponses(2);
  assert.equal((await g.call(PODCAST)).body.origine, 'relais_shawez');
  const h = visite(t); h.seedResponses(3);
  assert.equal((await h.call(PODCAST)).body.envoyer, 'non');
});
test('PODCAST : une panne de réservation ou de journal ne laisse rien partir', async t => {
  for (const debut of ['INSERT OR IGNORE INTO dm_sorties', 'INSERT OR IGNORE INTO dm_instagram', "SELECT 1 FROM dm_instagram WHERE contact=?1 AND origine='podcast'"]) {
    const f = visite(t);
    f.fault = x => x.query.startsWith(debut) ? unavailable() : null;
    blocked(await f.call(PODCAST));
  }
});
