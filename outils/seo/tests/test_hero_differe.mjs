import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../hero_pick.js', import.meta.url), 'utf8');
const accueil = fs.readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

test('accueil : le premier écran rend une image prioritaire et aucun lecteur vidéo', () => {
  const hero = accueil.match(/<section\b(?=[^>]*\bid="hero")[^>]*>([\s\S]*?)<\/section>/i)?.[1];
  assert.ok(hero, 'La section principale est absente du HTML initial');
  assert.doesNotMatch(hero, /<(?:video|source|iframe)\b/i);
  const image = hero.match(/<img\b[^>]*>/i)?.[0];
  assert.ok(image, 'Le premier écran ne contient pas d’image');
  assert.match(image, /\bsrc="\/assets\/maison\/shawez-ali-agent-immobilier-dijon-signature\.webp"/);
  assert.match(image, /srcset="[^"]*shawez-ali-agent-immobilier-dijon-signature-480-[0-9a-f]{8}\.webp 480w/);
  assert.doesNotMatch(image, /shawez-ali-(?:720|1250)\.webp/);
  assert.match(image, /\bwidth="[1-9]\d*"/);
  assert.match(image, /\bheight="[1-9]\d*"/);
  assert.match(image, /\balt="[^"]+"/);
  assert.match(image, /\bfetchpriority="high"/);
  assert.doesNotMatch(image, /\bloading="lazy"/);
});

test('accueil : le premier écran garde les deux parcours, l’adresse en ligne et l’avis de valeur', () => {
  const hero = accueil.match(/<section\b(?=[^>]*\bid="hero")[^>]*>([\s\S]*?)<\/section>/i)?.[1];
  const titre = hero.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.match(titre, /agent immobilier/i);
  assert.match(titre, /Dijon/);
  // Parcours en ligne : l'adresse part vers /estimer/, qui sait aussi lire ?adresse= sans JavaScript.
  const formulaire = hero.match(/<form\b[^>]*>[\s\S]*?<\/form>/i)?.[0];
  assert.ok(formulaire, 'Le premier écran ne contient pas le champ d’adresse');
  assert.match(formulaire, /<form\b[^>]*\baction="\/estimer\/#ee-form"[^>]*\bmethod="get"/);
  assert.match(formulaire, /<label for="([^"]+)">[^<]+<\/label>[\s\S]*<input\b[^>]*\bid="\1"[^>]*\bname="adresse"/);
  assert.match(formulaire, /<button type="submit">Estimer mon bien<\/button>/);
  // Les adresses sont proposées pendant la frappe : le champ annonce sa liste, vide et masquée tant qu'on n'a rien écrit.
  const liste = formulaire.match(/<input\b[^>]*\brole="combobox"[^>]*\baria-controls="([^"]+)"/)?.[1];
  assert.ok(liste, 'Le champ d’adresse n’annonce pas sa liste de propositions');
  assert.match(formulaire, new RegExp('<ul\\b[^>]*\\bid="' + liste + '"[^>]*\\brole="listbox"[^>]*\\bhidden></ul>'));
  // Parcours humain : la demande d'avis de valeur garde son adresse et sa provenance.
  assert.match(hero, /href="\/estimation-immobiliere-dijon\/\?origine=%2F#formulaire">Demander mon avis de valeur\b/);
  // L'adresse saisie ne passe pas dans l'URL quand le navigateur a une mémoire d'onglet.
  assert.match(accueil, /sessionStorage\.setItem\('se-adresse'/);
  const estimer = fs.readFileSync(new URL('../../../estimer/index.html', import.meta.url), 'utf8');
  assert.match(estimer, /sessionStorage\.getItem\('se-adresse'\)/);
  assert.match(estimer, /sessionStorage\.removeItem\('se-adresse'\)/);
  // L'adresse choisie dans la liste voyage avec ses coordonnées : /estimer/ la reprend sans la redemander.
  assert.match(accueil, /sessionStorage\.setItem\('se-adresse-choix'/);
  assert.match(estimer, /sessionStorage\.getItem\('se-adresse-choix'\)/);
  assert.match(estimer, /sessionStorage\.removeItem\('se-adresse-choix'\)/);
  assert.match(estimer, /<form\b[^>]*\bid="ee-form"/);
});

test('estimation en ligne : une nouvelle adresse passe avant le brouillon gardé', () => {
  const page = fs.readFileSync(new URL('../../../estimer/index.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../../espace/estimer.js', import.meta.url), 'utf8');
  for (const texte of [page, script]) {
    // L'adresse reçue est lue et effacée avant la reprise du brouillon, qui ne la masque donc jamais.
    const lecture = texte.indexOf("sessionStorage.getItem('se-adresse')");
    const effacement = texte.indexOf('EE.mem.effacer(CLE_MEM)', lecture);
    const reprise = texte.indexOf('var repris=restaurer();', lecture);
    assert.ok(lecture > 0 && effacement > lecture && reprise > effacement);
    // Une adresse déjà choisie sur l'accueil n'est reprise qu'après ce tri, et seulement si elle est complète.
    const choix = texte.indexOf('choisir(choix);', reprise);
    assert.ok(choix > reprise);
    assert.match(texte.slice(lecture, reprise), /choix\.label!==venue\|\|typeof choix\.lat!=='number'\|\|typeof choix\.lon!=='number'/);
    // Le service d'adresses de l'IGN passe en premier : l'ancienne adresse de l'API a été retirée début 2026.
    assert.match(texte, /var SOURCES=\['https:\/\/data\.geopf\.fr\/geocodage\/search','https:\/\/api-adresse\.data\.gouv\.fr\/search\/'\];/);
  }
  const fonctions = script.match(/^  function motsAdresse\(t\)\{.*\}\n  function memeAdresse\(a,b\)\{.*\}$/m)?.[0];
  assert.ok(fonctions, 'Comparaison des adresses introuvable');
  assert.ok(page.includes(fonctions), 'La page /estimer/ ne porte pas la même comparaison que sa source');
  const contexte = {}; vm.createContext(contexte); vm.runInContext(fonctions + ';this.memeAdresse=memeAdresse;', contexte);
  const meme = contexte.memeAdresse;
  // Même bien, écrit autrement : on reprend le brouillon.
  assert.equal(meme('1 rue de l’exemple dijon', '1 Rue de l’Exemple 21000 Dijon'), true);
  assert.equal(meme('  1 RUE DE L’EXEMPLE, Dijon ', '1 rue de l’exemple dijon'), true);
  assert.equal(meme('3 allée des Érables Talant', '3 Allee des Erables 21240 Talant'), true);
  assert.equal(meme('12 bis rue des fleurs dijon', '12 Bis Rue des Fleurs 21000 Dijon'), true);
  // Autre bien, ou brouillon sans adresse : on repart d'une estimation neuve.
  // « 12 » et « 12 bis » sont deux biens ; dans le doute, l'adresse que le visiteur vient d'écrire l'emporte.
  assert.equal(meme('12 rue des fleurs dijon', '12 bis Rue des Fleurs 21000 Dijon'), false);
  assert.equal(meme('12 bis rue des fleurs dijon', '12 Rue des Fleurs 21000 Dijon'), false);
  assert.equal(meme('12 rue des fleurs', '12 Rue des Fleurs 21000 Dijon'), false);
  assert.equal(meme('2 rue de l’exemple dijon', '1 Rue de l’Exemple 21000 Dijon'), false);
  assert.equal(meme('1 rue de l’exemple beaune', '1 Rue de l’Exemple 21000 Dijon'), false);
  assert.equal(meme('1 rue de l’exemple dijon', ''), false);
  assert.equal(meme('', '1 Rue de l’Exemple 21000 Dijon'), false);
});

/* Faux navigateur pour le champ d'adresse de l'accueil : un formulaire, sa liste, la mémoire de l'onglet et le réseau. */
function champAdresse({reponse, memoire = true} = {}) {
  const script = accueil.match(/<script id="accueil-js">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'Script de l’accueil introuvable');
  const ecoute = (o) => { o.ev = {}; o.addEventListener = (n, f) => { (o.ev[n] ||= []).push(f); };
    o.emettre = (n, e = {}) => { e.preventDefault = () => { e.empeche = true; }; (o.ev[n] || []).forEach((f) => f.call(o, e)); return e; }; return o; };
  const ul = ecoute({id: 'acc-sugg-1', hidden: true, style: {}, children: [], scrollTop: 0, html: '',
    set innerHTML(h) { this.html = h; this.children = [...h.matchAll(/<li role="option" id="([^"]+)" aria-selected="false" data-k="(\d+)">/g)]
      .map((m) => ({id: m[1], attrs: {'data-k': m[2]}, setAttribute(a, v) { this.attrs[a] = v; }, getAttribute(a) { return this.attrs[a]; }, closest() { return this; }})); },
    get innerHTML() { return this.html; }, getBoundingClientRect() { return {top: 0, bottom: 0, height: 0}; }});
  const champ = ecoute({value: '', attrs: {}, setAttribute(a, v) { this.attrs[a] = v; }, removeAttribute(a) { delete this.attrs[a]; }});
  const form = ecoute({elements: {adresse: champ}, envois: 0, querySelector: (s) => (s === '.acc-sugg' ? ul : null), submit() { this.envois++; },
    getBoundingClientRect() { return {top: 0}; }});
  const garde = new Map(), appels = [], minuteries = [], classes = new Set(), liens = [];
  const sessionStorage = memoire
    ? {setItem: (k, v) => { garde.set(k, String(v)); }, getItem: (k) => garde.get(k) ?? null, removeItem: (k) => { garde.delete(k); }}
    : {setItem() { throw new Error('mémoire indisponible'); }, getItem() { throw new Error('mémoire indisponible'); }, removeItem() { throw new Error('mémoire indisponible'); }};
  const contexte = {sessionStorage, location: {href: '/'},
    document: {activeElement: champ, head: {appendChild(e) { liens.push(e); }}, createElement: () => ({}), getElementById: () => null,
      documentElement: {classList: {add: (c) => { classes.add(c); }, remove: (c) => { classes.delete(c); }}},
      querySelectorAll: (s) => (s === 'form[data-adresse]' ? [form] : [])},
    setTimeout: (f) => { minuteries.push(f); return minuteries.length; }, clearTimeout: (id) => { if (id) minuteries[id - 1] = null; },
    fetch: (url) => { appels.push(url); const r = reponse(url); return r ? Promise.resolve({ok: true, json: () => Promise.resolve(r)}) : Promise.reject(new Error('service muet')); }};
  contexte.window = contexte;
  vm.createContext(contexte); vm.runInContext(script, contexte);
  const ecrire = async (texte) => { champ.value = texte; champ.emettre('input');
    minuteries.splice(0).forEach((f) => f && f()); await new Promise((suite) => setImmediate(suite)); await new Promise((suite) => setImmediate(suite)); };
  return {ul, champ, form, garde, appels, contexte, ecrire, classes, liens, minuteries};
}
const adresse = (label, name, type, lon, lat) => ({type: 'Feature', geometry: {type: 'Point', coordinates: [lon, lat]},
  properties: {label, name, type, postcode: '21000', city: 'Dijon', citycode: '21231', context: '21, Côte-d\'Or, Bourgogne-Franche-Comté'}});
const DEUX = {features: [adresse('1 Rue de l’Exemple 21000 Dijon', '1 Rue de l’Exemple', 'housenumber', 5.04, 47.32),
  adresse('1 Rue de l’Exemplaire 21000 Dijon', '1 Rue de l’Exemplaire', 'housenumber', 5.05, 47.33)]};

test('accueil : les adresses sont proposées pendant la frappe, et celle qu’on choisit part avec ses coordonnées', async () => {
  const p = champAdresse({reponse: () => DEUX});
  // Dès que le champ est touché : la connexion au service d'adresses se prépare, la barre du bas s'efface sur téléphone.
  p.champ.emettre('focus');
  assert.deepEqual(p.liens.map((l) => [l.rel, l.href]), [['preconnect', 'https://data.geopf.fr']]);
  assert.ok(p.classes.has('acc-saisie'));
  await p.ecrire('1 ');
  assert.equal(p.appels.length, 0, 'Aucune recherche avant trois caractères');
  assert.equal(p.ul.hidden, true);
  await p.ecrire('1 rue de l’exem');
  assert.equal(p.appels.length, 1);
  assert.match(p.appels[0], /^https:\/\/data\.geopf\.fr\/geocodage\/search\?q=1%20rue%20de%20l%E2%80%99exem&limit=5&autocomplete=1&lat=47\.32&lon=5\.04$/);
  assert.equal(p.ul.hidden, false);
  assert.equal(p.champ.attrs['aria-expanded'], 'true');
  assert.equal(p.ul.children.length, 2);
  assert.match(p.ul.html, /<b>1 Rue de l’Exemple<\/b><span>21000 Dijon, Côte-d&#39;Or<\/span>/);
  // Clavier : la flèche du bas désigne la première proposition, Entrée la retient.
  p.champ.emettre('keydown', {key: 'ArrowDown'});
  assert.equal(p.champ.attrs['aria-activedescendant'], 'acc-sugg-1-0');
  // La souris désigne la même ligne que le clavier : une seule est en surbrillance.
  p.ul.emettre('mousemove', {target: p.ul.children[1]});
  assert.deepEqual(p.ul.children.map((li) => li.attrs['aria-selected']), ['false', 'true']);
  assert.equal(p.champ.attrs['aria-activedescendant'], 'acc-sugg-1-1');
  p.ul.emettre('click', {target: p.ul.children[1]});
  assert.equal(p.garde.get('se-adresse'), '1 Rue de l’Exemplaire 21000 Dijon');
  assert.deepEqual(JSON.parse(p.garde.get('se-adresse-choix')), {label: '1 Rue de l’Exemplaire 21000 Dijon', name: '1 Rue de l’Exemplaire',
    city: 'Dijon', postcode: '21000', citycode: '21231', context: '21, Côte-d\'Or, Bourgogne-Franche-Comté', type: 'housenumber', lon: 5.05, lat: 47.33});
  assert.equal(p.contexte.location.href, '/estimer/#ee-form');
  assert.equal(p.ul.hidden, true);
  // En quittant le champ, la barre du bas revient.
  p.champ.emettre('blur'); p.minuteries.splice(0).forEach((f) => f && f());
  assert.equal(p.classes.has('acc-saisie'), false);
});

test('accueil : si le premier service d’adresses ne répond pas, le second prend le relais', async () => {
  const p = champAdresse({reponse: (url) => (url.startsWith('https://data.geopf.fr/') ? null : DEUX)});
  await p.ecrire('1 rue de l’exemple');
  assert.equal(p.appels.length, 2);
  assert.match(p.appels[1], /^https:\/\/api-adresse\.data\.gouv\.fr\/search\/\?q=/);
  assert.equal(p.ul.children.length, 2);
  // Aucun service ne répond : pas de liste, et le bouton envoie quand même le texte écrit.
  const muet = champAdresse({reponse: () => null});
  await muet.ecrire('1 rue de l’exemple');
  assert.equal(muet.ul.hidden, true);
  const envoi = muet.form.emettre('submit');
  assert.equal(envoi.empeche, true);
  assert.equal(muet.garde.get('se-adresse'), '1 rue de l’exemple');
  assert.equal(muet.garde.has('se-adresse-choix'), false);
});

test('accueil : le bouton sans choix ne retient une proposition que si elle est seule ou écrite en entier', async () => {
  // Plusieurs propositions, aucune n'est exactement le texte écrit : le texte part tel quel, /estimer/ proposera la liste.
  let p = champAdresse({reponse: () => DEUX});
  await p.ecrire('1 rue de l’exem');
  assert.equal(p.form.emettre('submit').empeche, true);
  assert.equal(p.garde.get('se-adresse'), '1 rue de l’exem');
  assert.equal(p.garde.has('se-adresse-choix'), false);
  // Le texte écrit est exactement une des propositions (casse, accents et code postal mis à part) : elle est retenue.
  p = champAdresse({reponse: () => DEUX});
  await p.ecrire('1 rue de l’exemplaire dijon');
  p.form.emettre('submit');
  assert.equal(p.garde.get('se-adresse'), '1 Rue de l’Exemplaire 21000 Dijon');
  assert.equal(JSON.parse(p.garde.get('se-adresse-choix')).lat, 47.33);
  // Une seule proposition : elle est retenue.
  p = champAdresse({reponse: () => ({features: [DEUX.features[0]]})});
  await p.ecrire('1 rue de l’ex');
  p.form.emettre('submit');
  assert.equal(JSON.parse(p.garde.get('se-adresse-choix')).label, '1 Rue de l’Exemple 21000 Dijon');
  // Le texte a changé depuis la dernière réponse : on ne retient rien sur une liste périmée.
  p = champAdresse({reponse: () => ({features: [DEUX.features[0]]})});
  await p.ecrire('1 rue de l’ex');
  p.champ.value = '7 avenue du Drapeau';
  p.form.emettre('submit');
  assert.equal(p.garde.get('se-adresse'), '7 avenue du Drapeau');
  assert.equal(p.garde.has('se-adresse-choix'), false);
});

test('accueil : sans mémoire d’onglet, l’adresse part par l’envoi classique du formulaire', async () => {
  const p = champAdresse({reponse: () => DEUX, memoire: false});
  await p.ecrire('1 rue de l’exem');
  // Bouton : rien n'est empêché, le navigateur envoie ?adresse= à /estimer/.
  assert.notEqual(p.form.emettre('submit').empeche, true);
  // Choix dans la liste : le champ prend l'adresse complète, puis le formulaire s'envoie.
  p.ul.emettre('click', {target: p.ul.children[0]});
  assert.equal(p.champ.value, '1 Rue de l’Exemple 21000 Dijon');
  assert.equal(p.form.envois, 1);
  assert.equal(p.contexte.location.href, '/');
});

function navigateur({complete=false, desktop=false, saveData=false, reduced=false}={}) {
  const frames=[], events={}, attrs={}, loads=[];
  const sources=['m','d'].map(kind=>({
    attrs:{'data-for':kind,'data-src':kind==='m'?'/hero.mp4':'/film-equipe-bg.mp4','data-src-lent':'/hero-720.mp4'},
    getAttribute(k){return this.attrs[k];},removeAttribute(k){delete this.attrs[k];}
  }));
  const video={attrs:{'data-poster-m':'/hero-poster.webp','data-poster-d':'/film-equipe-bg-poster.webp'},
    getAttribute(k){return this.attrs[k];},setAttribute(k,v){this.attrs[k]=v;},pause(){},load(){loads.push('load');}};
  const context={heroV:video,heroMQ:{matches:desktop},AUTOPLAY:!reduced,PERF:reduced?'accessible':'auto',
    navigator:{connection:{saveData,effectiveType:'4g'}},document:{readyState:complete?'complete':'loading'},
    window:{addEventListener(n,f){events[n]=f;}},requestAnimationFrame(f){frames.push(f);},
    $$(selector,v){assert.equal(selector,'source');assert.equal(v,video);return sources;},kickVideos(){}};
  vm.createContext(context);vm.runInContext(source,context);
  return {context,video,sources,frames,events,loads};
}

test('mobile : aucune source ni lecture avant load et deux frames',()=>{
  const b=navigateur();b.context.heroPick();b.context.heroPick();
  assert.equal(b.frames.length,0);assert.equal(b.loads.length,0);
  assert.ok(b.sources.every(s=>!s.src));
  b.context.document.readyState='complete';b.events.load();
  b.frames.shift()();assert.equal(b.loads.length,0);
  b.frames.shift()();assert.deepEqual(b.loads,['load']);
  assert.equal(b.sources[0].src,'/hero.mp4');assert.equal(b.sources[1].src,undefined);
  assert.equal(b.video.preload,'metadata');
  b.context.heroPick();assert.equal(b.loads.length,1);
});

test('bureau déjà chargé : attend aussi les deux frames',()=>{
  const b=navigateur({complete:true,desktop:true});b.context.heroPick();
  assert.equal(b.loads.length,0);b.frames.shift()();b.frames.shift()();
  assert.equal(b.sources[1].src,'/film-equipe-bg.mp4');assert.equal(b.sources[0].src,undefined);
});

for(const option of ['saveData','reduced'])test(option+' : affiche seule, sans chargement',()=>{
  const b=navigateur({complete:true,[option]:true});b.context.heroPick();
  assert.equal(b.frames.length,0);assert.equal(b.loads.length,0);assert.ok(b.sources.every(s=>!s.src));
});
