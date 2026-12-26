/* Tests node, sans serveur : les règles de base de l'authentification (functions/_lib/base.js) et la politique de
   sécurité des pages privées (functions/_lib/pages-privees.js).
   Lancer depuis outils/tests-espace/ :  node --test node/   (ou npm run test:node) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  email, motDePasse, telephone, texte, hacher, verifierMdp, verifierLeurre, verifierOrigine, estAdmin, admins, jeton, sha256, reglerHachage, Erreur,
} from '../../../functions/_lib/base.js';
import { politique, ENTETES } from '../../../functions/_lib/pages-privees.js';
import { creneaux, creneauValide, jourFerie, paris } from '../../../functions/_lib/suivi.js';
import { lireAbsences, lireEvenements, occupations, retirerOccupes } from '../../../functions/_lib/agenda.js';

reglerHachage({ PBKDF2_ITER: '10000' });

const rejette = (f, champ) => assert.throws(f, (e) => e instanceof Erreur && e.status === 400 && (!champ || (e.extra && e.extra.champ === champ)));

test('e-mail : nettoyé (espaces, majuscules, espaces invisibles) et vérifié', () => {
  assert.equal(email('  Shawez@Gravelin-Immo.com '), 'shawez@gravelin-immo.com');
  assert.equal(email('a​.b@exemple.fr'), 'a.b@exemple.fr');
  rejette(() => email('pas-un-email'), 'email');
  rejette(() => email('a@b'), 'email');
  rejette(() => email('<script>@x.fr'), 'email');
  rejette(() => email(''), 'email');
  rejette(() => email({ a: 1 }), 'email');
});

test('mot de passe : 8 caractères au moins, 200 au plus, espaces de bord retirés', () => {
  assert.equal(motDePasse('  abcdefgh  '), 'abcdefgh');
  rejette(() => motDePasse('court'), 'mot_de_passe');
  rejette(() => motDePasse('x'.repeat(201)), 'mot_de_passe');
  rejette(() => motDePasse(12345678), 'mot_de_passe');
});

test('téléphone et texte : formats tenus, caractères de contrôle retirés', () => {
  assert.equal(telephone('06 12 34 56 78'), '06 12 34 56 78');
  assert.equal(telephone('+33 6 12 34 56 78'), '+33 6 12 34 56 78');
  rejette(() => telephone('abc'), 'telephone');
  rejette(() => telephone('12'), 'telephone');
  assert.equal(texte('a\u0000b\u0007c', 10), 'abc');
  rejette(() => texte('x'.repeat(11), 10));
});

test('empreinte du mot de passe : PBKDF2 salé, jamais le mot de passe en clair', async () => {
  const h = await hacher('Essai-local-2026');
  assert.match(h, /^pbkdf2-sha256\$10000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  assert.ok(!h.includes('Essai-local-2026'));
  assert.notEqual(h, await hacher('Essai-local-2026'), 'deux empreintes du même mot de passe diffèrent (sel)');
  assert.equal(await verifierMdp('Essai-local-2026', h), true);
  assert.equal(await verifierMdp('Essai-local-2026 ', h), true, 'espace ajouté par le clavier du téléphone');
  assert.equal(await verifierMdp('essai-local-2026', h), false);
  assert.equal(await verifierMdp('', h), false);
  assert.equal(await verifierMdp('Essai-local-2026', ''), false, 'compte sans mot de passe : jamais de connexion par mot de passe');
  assert.equal(await verifierLeurre('nimporte'), false);
});

test('jetons : 256 bits, imprévisibles ; seule leur empreinte est gardée', async () => {
  const a = jeton(), b = jeton();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.match(await sha256(a), /^[0-9a-f]{64}$/);
});

test('origine : toute requête qui modifie doit venir du site lui-même', () => {
  const req = (method, origin) => new Request('https://shawez-immo.com/api/espace/connexion', { method, headers: origin ? { Origin: origin } : {} });
  assert.doesNotThrow(() => verifierOrigine(req('GET')));
  assert.doesNotThrow(() => verifierOrigine(req('POST', 'https://shawez-immo.com')));
  for (const o of [null, 'https://ailleurs.example', 'https://shawez-immo.com.ailleurs.example', 'null']) {
    assert.throws(() => verifierOrigine(req('POST', o)), (e) => e.status === 403 && e.code === 'origine');
  }
});

test('agence : il faut l\'e-mail de l\'agence ET une adresse prouvée', () => {
  const env = { ADMIN_EMAILS: 'shawez@gravelin-immo.com, marion@gravelin-immo.com' };
  assert.deepEqual(admins(env), ['shawez@gravelin-immo.com', 'marion@gravelin-immo.com']);
  assert.equal(estAdmin({ email: 'shawez@gravelin-immo.com', verifie: 1 }, env), true);
  assert.equal(estAdmin({ email: 'SHAWEZ@gravelin-immo.com', verifie: 1 }, env), true);
  assert.equal(estAdmin({ email: 'shawez@gravelin-immo.com', verifie: 0 }, env), false, 'compte ouvert par quelqu\'un d\'autre avec l\'adresse de l\'agence');
  assert.equal(estAdmin({ email: 'client@exemple-test.fr', verifie: 1 }, env), false);
  assert.equal(estAdmin(null, env), false);
});

test('pages privées : politique stricte à nonce, aucun service tiers, jamais dans un cadre', () => {
  const p = politique('abc123', new URL('https://shawez-immo.com/admin/'));
  assert.match(p, /script-src 'nonce-abc123' 'strict-dynamic' 'self'/);
  assert.ok(!/unsafe-inline[^;]*;/.test(p.split('style-src')[0]), 'pas de script en ligne sans nonce');
  assert.ok(!p.includes('metricool'));
  assert.match(p, /frame-ancestors 'none'/);
  assert.match(p, /object-src 'none'/);
  assert.match(p, /base-uri 'none'/);
  assert.match(p, /upgrade-insecure-requests/);
  assert.ok(!politique('n', new URL('http://127.0.0.1:8788/admin/')).includes('upgrade-insecure-requests'), 'en local, pas de passage forcé en https');
  assert.equal(ENTETES['Cache-Control'], 'no-store');
  assert.equal(ENTETES['Referrer-Policy'], 'no-referrer');
  assert.equal(ENTETES['X-Frame-Options'], 'DENY');
});

test('/visite/ : son adresse porte la clé du dossier, aucune mesure d\'audience ne la reçoit', () => {
  const racine = new URL('../../../', import.meta.url);
  const page = readFileSync(new URL('visite/index.html', racine), 'utf8');
  // Metricool lit l'adresse entière de la page : la balise n'est posée que si l'adresse n'a aucun paramètre
  const balises = page.match(/<script>[^<]*tracker\.metricool\.com[^<]*<\/script>/g) || [];
  assert.equal(balises.length, 1);
  assert.ok(balises[0].startsWith('<script>if(!location.search){'), 'balise chargée seulement sans paramètre');
  // mesure des annonces : absente de la page ; et le script s'arrête de lui-même s'il est chargé avec la clé d'un dossier
  assert.ok(!page.includes('oai-mesure.js'));
  const source = readFileSync(new URL('assets/oai-mesure.js', racine), 'utf8');
  const charge = (chemin, recherche) => {
    const inseres = [];
    const window = {
      location: { pathname: chemin, search: recherche, hostname: 'shawez-immo.com', href: 'https://shawez-immo.com' + chemin + recherche },
      localStorage: { getItem: (k) => (k === 'oai_mesure' ? 'oui' : null), setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} },
    };
    const document = {
      cookie: '', documentElement: { style: { removeProperty() {} }, classList: { remove() {} } },
      createElement: () => ({}), getElementsByTagName: () => [{ parentNode: { insertBefore: (j) => inseres.push(j.src) } }],
    };
    vm.runInNewContext(source, { window, document, URLSearchParams, URL });
    return inseres;
  };
  assert.equal(charge('/merci/', '').length, 1, 'visiteur qui a accepté, page publique : la mesure est chargée');
  assert.deepEqual(charge('/visite/', '?c=cle-0000-0000-0000-0000&r=E-20261206-ABCDEF'), [], 'jamais avec la clé d\'un dossier');
  assert.deepEqual(charge('/visite/', '?c=cle-0000-0000-0000-0000&r=E-20261206-ABCDEF&h=2026-12-08T09%3A00%3A00.000Z'), []);
  assert.deepEqual(charge('/mon-espace/', ''), []);
});

test('jours fériés : les huit dates fixes et les trois qui suivent Pâques', () => {
  for (const d of ['2026-04-06', '2026-05-14', '2026-05-25', '2027-03-29', '2027-05-06', '2027-05-17', '2027-01-01', '2026-12-25', '2027-07-14']) assert.ok(jourFerie(d), d);
  for (const d of ['2026-12-24', '2026-12-28', '2027-03-28', '2027-03-26', '2027-05-07', '2027-08-16']) assert.ok(!jourFerie(d), d);
});

test('créneaux de visite : 11 h puis 14 h à 18 h, jamais un week-end ni un jour férié, deux heures d\'avance', () => {
  const now = new Date('2026-12-24T14:10:00Z'), jours = creneaux(now, 6);                       // jeudi 24 décembre, 15 h 10 à Paris
  assert.deepEqual(jours.map((j) => j.date), ['2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04']);
  assert.deepEqual(jours[0].heures.map((h) => h.h), ['18 h']);
  assert.deepEqual(jours[1].heures.map((h) => h.h), ['11 h', '14 h', '15 h', '16 h', '17 h', '18 h']);
  for (const j of jours) for (const h of j.heures) assert.ok(creneauValide(h.debut, now), h.debut);
  // Noël, 9 h, 10 h, midi, 13 h, dimanche, demi-heure : refusés, même demandés directement à l'API
  for (const iso of ['2026-12-25T14:00:00.000Z', '2026-12-28T08:00:00.000Z', '2026-12-28T09:00:00.000Z', '2026-12-28T11:00:00.000Z', '2026-12-28T12:00:00.000Z', '2026-12-27T14:00:00.000Z', '2026-12-28T14:30:00.000Z']) assert.ok(!creneauValide(iso, now), iso);
  // l'heure de Paris reste juste après le passage à l'heure d'été
  assert.equal(paris(new Date(creneaux(new Date('2027-03-28T20:00:00Z'), 1)[0].heures[0].debut)).h, 11);
});

test('absences notées dans la base : journées entières, demi-journée, ligne illisible ignorée', () => {
  const now = new Date('2027-02-07T10:00:00Z');
  const reste = (v) => Object.fromEntries(retirerOccupes(creneaux(now, 5), lireAbsences(v), 45).map((j) => [j.date, j.heures.map((h) => h.h)]));
  const r = reste(JSON.stringify([{ du: '2027-02-08', au: '2027-02-09' }, { du: '2027-02-10T13:00', au: '2027-02-10T16:00' }, { du: 'mardi' }, null, { du: '2027-02-12' }]));
  assert.deepEqual(Object.keys(r), ['2027-02-10', '2027-02-11']);
  assert.deepEqual(r['2027-02-10'], ['11 h', '17 h', '18 h']);
  assert.equal(r['2027-02-11'].length, 6);
  for (const v of [null, '', 'pas du JSON', '{}', '[{"du":"2027-02-10","au":"2027-02-08"}]']) assert.equal(Object.keys(reste(v)).length, 5, String(v));
});

test('agenda Google : une série de la semaine type ne bloque rien, un rendez-vous ponctuel ou une occurrence modifiée bloque', () => {
  const evt = (...l) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'];
  const ics = ['BEGIN:VCALENDAR',
    ...evt('DTSTART;TZID=Europe/Paris:20270201T140000', 'DTEND;TZID=Europe/Paris:20270201T190000', 'RRULE:FREQ=DAILY'),
    ...evt('DTSTART;TZID=Europe/Paris:20270208T150000', 'DTEND;TZID=Europe/Paris:20270208T160000', 'RECURRENCE-ID;TZID=Europe/Paris:20270208T140000'),
    ...evt('DTSTART;TZID=Europe/Paris:20270209T110000', 'DTEND;TZID=Europe/Paris:20270209T114500'), 'END:VCALENDAR'].join('\r\n');
  const now = new Date('2027-02-07T10:00:00Z'), occ = occupations(lireEvenements(ics), now.getTime(), now.getTime() + 10 * 86400000);
  const j = Object.fromEntries(retirerOccupes(creneaux(now, 3), occ, 45).map((x) => [x.date, x.heures.map((h) => h.h)]));
  assert.deepEqual(j['2027-02-08'], ['11 h', '17 h', '18 h']);                                  // 15 h–16 h, trajet compris
  assert.deepEqual(j['2027-02-09'], ['14 h', '15 h', '16 h', '17 h', '18 h']);
  assert.equal(j['2027-02-10'].length, 6);
});

test('agenda Google : les titres disent ce qui bouge ; appels, lettres et places gardées ne vident pas la semaine', () => {
  const evt = (uid, jour, de, a, titre, ...plus) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;TZID=Europe/Paris:${jour}T${de}00`, `DTEND;TZID=Europe/Paris:${jour}T${a}00`, `SUMMARY:${titre}`, ...plus, 'END:VEVENT'];
  const ics = ['BEGIN:VCALENDAR',
    ...evt('s1', '20270201', '1115', '1200', '☕ Rencontre du jour : personne qualifiée', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH'),
    // lundi : la rencontre seulement avancée d'une heure reste la semaine type ; les appels ferment 17 h, pas 16 h ni 18 h
    ...evt('s1', '20270208', '1015', '1100', '☕ Rencontre du jour : personne qualifiée', 'RECURRENCE-ID;TZID=Europe/Paris:20270208T111500'),
    ...evt('a1', '20270208', '1700', '1800', '📞 Appels : quatre personnes'),
    ...evt('l1', '20270208', '1400', '1430', '✍️ Écrire les lettres\\, à la main'),
    // mardi : la même rencontre, renommée, est un vrai rendez-vous ; une tâche de dix minutes sans lieu ne compte pas, avec un lieu elle compte
    ...evt('s1', '20270209', '1115', '1200', '⏳ Passer à la boutique, à confirmer', 'RECURRENCE-ID;TZID=Europe/Paris:20270209T111500'),
    ...evt('p1', '20270209', '1500', '1510', '🎁 Acheter le bon cadeau'),
    ...evt('p2', '20270209', '1805', '1815', 'Remise des clés', 'LOCATION:Dijon'),
    // mercredi : les places gardées pour un vendeur restent ouvertes, une place libérée aussi
    ...evt('v1', '20270210', '1445', '1645', '🔒 Vendeurs seulement : estimation ou mandat à signer'),
    ...evt('c1', '20270210', '1115', '1200', '❌ Créneau libéré'), 'END:VCALENDAR'].join('\r\n');
  const now = new Date('2027-02-07T10:00:00Z'), occ = occupations(lireEvenements(ics), now.getTime(), now.getTime() + 10 * 86400000);
  const j = Object.fromEntries(retirerOccupes(creneaux(now, 3), occ, 45).map((x) => [x.date, x.heures.map((h) => h.h)]));
  assert.deepEqual(j['2027-02-08'], ['11 h', '14 h', '15 h', '16 h', '18 h']);
  assert.deepEqual(j['2027-02-09'], ['14 h', '15 h', '16 h']);                                  // 18 h 05 avec un lieu : 17 h et 18 h fermées
  assert.equal(j['2027-02-10'].length, 6);
  assert.ok(occ.every((x) => x.length === 2 && x.every(Number.isFinite)), 'aucun titre ne sort');
});
