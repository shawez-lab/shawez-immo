import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {aLieu,aLieuEn,deLieu,lieuDiscret} from '../../../functions/_lib/lieu.js';
import {bienCite} from '../../../functions/_lib/bien-cite.js';

test('un lieu discret se dit « près de », jamais « à Près de »', () => {
  assert.equal(aLieu('Près de Beaune'), 'près de Beaune');
  assert.equal(aLieuEn('Près de Beaune'), 'near Beaune');
  assert.equal(deLieu('Près de Beaune'), 'près de Beaune');
  assert.equal(lieuDiscret('Près de Beaune'), true);
});

test('une commune ordinaire garde sa préposition', () => {
  assert.equal(aLieu('Talant'), 'à Talant');
  assert.equal(aLieuEn('Dijon'), 'in Dijon');
  assert.equal(deLieu('Ahuy'), 'd’Ahuy');
  assert.equal(deLieu('Talant'), 'de Talant');
  for (const vide of [undefined, null, '', 'Pressigny']) assert.equal(lieuDiscret(vide), false);
});

const registre = JSON.parse(readFileSync(new URL('../../../videos-biens.json', import.meta.url), 'utf8'));
const vrais = JSON.parse(readFileSync(new URL('../../../annonces.json', import.meta.url), 'utf8')).annonces;

test('le château répond à son mot et à qui cherche à Beaune, sans nommer de village', () => {
  const chateau = Object.keys(vrais).find((ref) => vrais[ref].type === 'Château' && lieuDiscret(vrais[ref].commune));
  if (!chateau) return;
  for (const mots of ['CHÂTEAU', 'le château svp', 'un château à Beaune ?', 'le château est dans quel village ?']) {
    const {cle} = bienCite(mots, registre, vrais);
    assert.equal(cle.startsWith('mot:') ? registre.motscles[cle.slice(4)].ref : cle.slice(4), chateau, mots);
  }
  // Deux biens possibles : la question les nomme, et le château se dit « près de Beaune ».
  const dit = JSON.stringify(bienCite('vous avez quoi à vendre à Beaune ?', registre, vrais) || {});
  assert.doesNotMatch(dit, /à Près de/);
});
