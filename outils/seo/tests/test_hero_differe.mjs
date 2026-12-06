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
  assert.match(image, /\bsrc="\/assets\/shawez-ali-costume-rose-detoure-760\.webp"/);
  assert.match(image, /\bwidth="[1-9]\d*"/);
  assert.match(image, /\bheight="[1-9]\d*"/);
  assert.match(image, /\balt="[^"]+"/);
  assert.match(image, /\bfetchpriority="high"/);
  assert.doesNotMatch(image, /\bloading="lazy"/);
});

test('accueil : le premier écran garde les deux parcours, l’adresse en ligne et l’avis de valeur', () => {
  const hero = accueil.match(/<section\b(?=[^>]*\bid="hero")[^>]*>([\s\S]*?)<\/section>/i)?.[1];
  const titre = hero.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.match(titre, /agent immobilier/);
  assert.match(titre, /Dijon/);
  // Parcours en ligne : l'adresse part vers /estimer/, qui sait aussi lire ?adresse= sans JavaScript.
  const formulaire = hero.match(/<form\b[^>]*>[\s\S]*?<\/form>/i)?.[0];
  assert.ok(formulaire, 'Le premier écran ne contient pas le champ d’adresse');
  assert.match(formulaire, /<form\b[^>]*\baction="\/estimer\/#ee-form"[^>]*\bmethod="get"/);
  assert.match(formulaire, /<label for="([^"]+)">[^<]+<\/label>[\s\S]*<input\b[^>]*\bid="\1"[^>]*\bname="adresse"/);
  assert.match(formulaire, /<button type="submit">Estimer mon bien<\/button>/);
  // Parcours humain : la demande d'avis de valeur garde son adresse et sa provenance.
  assert.match(hero, /href="\/estimation-immobiliere-dijon\/\?origine=%2F#formulaire">Demander mon avis de valeur\b/);
  // L'adresse saisie ne passe pas dans l'URL quand le navigateur a une mémoire d'onglet.
  assert.match(accueil, /sessionStorage\.setItem\('se-adresse'/);
  const estimer = fs.readFileSync(new URL('../../../estimer/index.html', import.meta.url), 'utf8');
  assert.match(estimer, /sessionStorage\.getItem\('se-adresse'\)/);
  assert.match(estimer, /sessionStorage\.removeItem\('se-adresse'\)/);
  assert.match(estimer, /<form\b[^>]*\bid="ee-form"/);
});

test('estimation en ligne : une nouvelle adresse passe avant le brouillon gardé', () => {
  const page = fs.readFileSync(new URL('../../../estimer/index.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../../espace/estimer.js', import.meta.url), 'utf8');
  for (const texte of [page, script]) {
    // L'adresse reçue est lue et effacée avant la reprise du brouillon, qui ne la masque donc jamais.
    const lecture = texte.indexOf("sessionStorage.getItem('se-adresse')");
    const effacement = texte.indexOf('EE.mem.effacer(CLE_MEM)', lecture);
    const reprise = texte.indexOf('if(!restaurer()){', lecture);
    assert.ok(lecture > 0 && effacement > lecture && reprise > effacement);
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
