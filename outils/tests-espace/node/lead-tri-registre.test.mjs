import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {sha256} from '../../../functions/_lib/base.js';
import {onRequest} from '../../../functions/api/lead-tri.js';

const schemaRegistre = `CREATE TABLE envois (
  jeton TEXT PRIMARY KEY, canal TEXT NOT NULL, dest_h TEXT NOT NULL, motif TEXT NOT NULL,
  corps_h TEXT NOT NULL, agent TEXT NOT NULL, etat TEXT NOT NULL DEFAULT 'reserve', preuve TEXT,
  jour TEXT NOT NULL DEFAULT CURRENT_DATE, cree TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (etat NOT IN ('envoye','non_envoye') OR length(coalesce(preuve,''))>0)
);
CREATE UNIQUE INDEX envoi_motif ON envois(canal,dest_h,motif) WHERE etat<>'non_envoye';
CREATE UNIQUE INDEX envoi_texte ON envois(canal,dest_h,corps_h) WHERE etat<>'non_envoye' AND substr(motif,1,8)<>'reponse:';
CREATE UNIQUE INDEX envoi_jour ON envois(canal,dest_h,jour) WHERE etat<>'non_envoye' AND substr(motif,1,8)<>'reponse:';
CREATE UNIQUE INDEX envoi_ouvert ON envois(canal,dest_h) WHERE etat IN ('reserve','a_verifier');`;

function d1(sql) {
  return {prepare(requete) {
    let args = [];
    return {
      bind(...valeurs) { args = valeurs; return this; },
      async first() { return sql.prepare(requete).get(...args) || null; },
      async run() { return {meta: {changes: Number(sql.prepare(requete).run(...args).changes)}}; },
    };
  }};
}

async function fixture(t) {
  t.mock.timers.enable({apis: ['Date'], now: new Date('2026-07-13T10:00:00Z')});
  const agenda = new DatabaseSync(':memory:'), registre = new DatabaseSync(':memory:');
  t.after(() => { agenda.close(); registre.close(); });
  registre.exec(schemaRegistre);
  agenda.exec(`CREATE TABLE leads_tri (
    id TEXT PRIMARY KEY, recu TEXT, de TEXT, categorie TEXT, serieux INTEGER, bien_ref TEXT, telephone TEXT,
    decision TEXT, raison TEXT, origine TEXT, entree INTEGER, sortie INTEGER, cout REAL, jour TEXT, cree TEXT)`);
  const email = 'prospect@example.invalid', id = '18aa7740c06e6321';
  const ajouterLead = (reference, de = email, decision = 'envoyer') => {
    agenda.prepare('INSERT INTO leads_tri (id,de,decision,raison) VALUES (?,?,?,?)').run(reference, de, decision, 'ok');
  };
  ajouterLead(id);
  const env = {DB: d1(agenda), REGISTRE_ENVOIS: d1(registre), MANYCHAT_TOKEN: 'synthetic-only', LEAD_MODE: 'live',
    REGLE9_LEAD_ADRESSES: '["exclu@example.invalid"]', REGLE9_LEAD_NOMS:'["Personne Exclue"]'};
  const appel = async (charge, variables = {}, token = env.MANYCHAT_TOKEN) => {
    const request = new Request('https://site.example.invalid/api/lead-tri', {method: 'POST',
      headers: {'Content-Type':'application/json', 'X-Boss-Token': token}, body: JSON.stringify(charge)});
    const r = await onRequest({request, env: {...env, ...variables}});
    return {statut:r.status, contenu:await r.json()};
  };
  const jeton = crypto.randomUUID();
  const reserve = {action:'reserve_envoi', id, jeton, dest_h:await sha256(email), corps_h:await sha256('Texte fictif.')};
  const fin = {action:'finalise_envoi', id, jeton, etat:'envoye', id_envoye:'18bb7840c06e6322'};
  return {appel, ajouterLead, reserve, fin, registre, agenda};
}

test('deux appels concurrents n’obtiennent qu’un accord, même avec deux jetons', async t => {
  const f = await fixture(t);
  const r = await Promise.all([f.appel(f.reserve), f.appel({...f.reserve,jeton:crypto.randomUUID()})]);
  assert.deepEqual(r.map(x=>x.statut).sort(), [200,409]);
  assert.equal(r.filter(x=>x.contenu.reserve===true).length, 1);
  assert.equal((await f.appel(f.reserve)).statut, 409);
  const ligne = f.registre.prepare('SELECT canal,dest_h,corps_h,motif,etat FROM envois').get();
  assert.deepEqual({...ligne}, {canal:'email',dest_h:f.reserve.dest_h,corps_h:f.reserve.corps_h,motif:`reponse:${f.reserve.id}`,etat:'reserve'});
});

test('la finalisation est rejouable, ne permet pas de rétrograder un envoi et garde son destinataire', async t => {
  const f = await fixture(t);
  assert.equal((await f.appel(f.reserve)).statut, 200);
  assert.equal((await f.appel({...f.fin,id:'un-autre-id'})).statut, 409);
  const envoi = await f.appel(f.fin);
  assert.deepEqual(envoi, {statut:200,contenu:{ok:true,etat:'envoye'}});
  assert.deepEqual(await f.appel(f.fin), envoi);
  assert.equal((await f.appel({...f.fin,id_envoye:'un-autre-id'})).statut,409);
  assert.equal((await f.appel({...f.fin,etat:'non_envoye',id_envoye:undefined})).statut,409);
  assert.equal((await f.appel({...f.reserve,jeton:crypto.randomUUID()})).statut,409);
  assert.equal(f.registre.prepare('SELECT preuve FROM envois').get().preuve, f.fin.id_envoye);
  const autre = 'autre-message-gmail';
  f.ajouterLead(autre);
  assert.equal((await f.appel({...f.reserve,id:autre,jeton:crypto.randomUUID()})).statut,200);
});

test('une issue incertaine garde le verrou partagé jusqu’à preuve d’envoi', async t => {
  const f = await fixture(t);
  await f.appel(f.reserve);
  const incertain = {...f.fin,etat:'a_verifier',id_envoye:undefined};
  assert.equal((await f.appel(incertain)).statut,200);
  assert.equal((await f.appel(incertain)).statut,200);
  const autre = 'autre-message-gmail';
  f.ajouterLead(autre);
  assert.equal((await f.appel({...f.reserve,id:autre,jeton:crypto.randomUUID()})).statut,409);
  assert.equal((await f.appel(f.fin)).statut,200);
});

test('le script tient compte des réservations des autres agents sans pouvoir les finaliser', async t => {
  const f = await fixture(t);
  f.registre.prepare(`INSERT INTO envois (jeton,canal,dest_h,motif,corps_h,agent)
    VALUES (?,?,?,?,?,?)`).run(f.reserve.jeton,'email',f.reserve.dest_h,`reponse:${f.reserve.id}`,f.reserve.corps_h,'autre-agent');
  assert.equal((await f.appel(f.fin)).statut,409);
  assert.equal((await f.appel({...f.reserve,jeton:crypto.randomUUID()})).statut,409);
  assert.equal(f.registre.prepare('SELECT etat FROM envois').get().etat,'reserve');
});

test('une confirmation reste possible hors créneau et en mode test', async t => {
  const f = await fixture(t);
  assert.equal((await f.appel(f.reserve)).statut,200);
  t.mock.timers.setTime(new Date('2026-07-13T22:00:00Z').getTime());
  assert.equal((await f.appel({...f.reserve,jeton:crypto.randomUUID()})).statut,409);
  assert.equal((await f.appel(f.fin,{LEAD_MODE:'test'})).statut,200);
});

test('un arrêt avant appel autorise une nouvelle réservation sans renvoyer via le même jeton', async t => {
  const f = await fixture(t);
  await f.appel(f.reserve);
  const arret = {...f.fin,etat:'non_envoye',id_envoye:undefined};
  assert.equal((await f.appel(arret)).statut,200);
  assert.equal((await f.appel(arret)).statut,200);
  assert.equal((await f.appel(f.reserve)).statut,409);
  assert.equal((await f.appel({...f.reserve,jeton:crypto.randomUUID()})).statut,200);
});

test('authentification, champs, provenance de la décision et état du registre contrôlés', async t => {
  const f = await fixture(t);
  assert.equal((await f.appel(f.reserve,{},'incorrect')).statut,401);
  for (const champs of [{id:'client@example.invalid'}, {jeton:'jeton-non-uuid'}, {dest_h:'a'.repeat(63)}, {corps_h:'A'.repeat(64)}]) {
    assert.equal((await f.appel({...f.reserve,...champs})).statut,400);
  }
  assert.equal((await f.appel({...f.fin,id_envoye:f.fin.id})).statut,400);
  assert.equal((await f.appel(f.reserve,{LEAD_MODE:'test'})).statut,409);
  assert.equal((await f.appel({...f.reserve,dest_h:'e'.repeat(64)})).statut,409);
  assert.equal((await f.appel({...f.reserve,id:'id-inconnu'})).statut,409);
  assert.equal((await f.appel(f.reserve,{REGISTRE_ENVOIS:undefined})).statut,503);
  assert.equal((await f.appel(f.reserve,{REGISTRE_ENVOIS:{prepare(){throw new Error('D1-simule');}}})).statut,503);
  assert.equal(f.registre.prepare('SELECT COUNT(*) AS n FROM envois').get().n,0);
});

test('le script peut toujours confirmer un libellé et la réservation ne rouvre pas un lead déjà traité', async t => {
  const f = await fixture(t);
  assert.equal((await f.appel({action:'confirme',id:f.reserve.id,applique:'rien'},{REGISTRE_ENVOIS:undefined})).statut,200);
  assert.equal((await f.appel(f.reserve)).statut,409);
  assert.equal(f.agenda.prepare('SELECT raison FROM leads_tri').get().raison,'applique:rien');
});
