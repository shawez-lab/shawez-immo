import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {bienCite,budgetDuTexte,chercheLocation,estEnRecherche,estUneReponse,montantsCites,sejourCite,suiteSejour, achatSejour,veutAcheter,veutVendre} from '../../../functions/_lib/bien-cite.js';

// Le vrai registre des vidéos, et un catalogue figé : les phrases viennent de messages reçus entre octobre et
// décembre 2026, sans nom, pseudo ni numéro.
const registre = JSON.parse(readFileSync(new URL('../../../videos-biens.json', import.meta.url), 'utf8'));
const bien = (type, commune, prix, pieces, status = 'en vente') => ({type, commune, prix, pieces, status});
const catalogue = () => ({
  438: bien('Château', 'Vandenesse-en-Auxois', 1600000, 20),
  441: bien('Maison', 'Plombières-lès-Dijon', 429500, 6),
  446: bien('Appartement', 'Dijon', 115000, 2),
  461: bien('Studio', 'Dijon', 129000, 1),
  463: bien('Immeuble', 'Dijon', 392000, 3),
  469: bien('Maison', 'Neuilly-Crimolois', 235000, 5),
  483: bien('Loft', 'Dijon', 178500, 3),
  509: bien('Propriété', 'Couchey', 360000, 7),
  510: bien('Appartement', 'Dijon', 149000, 3),
  513: bien('Studio', 'Dijon', 129000, 1),
  516: bien('Studio', 'Dijon', 54900, 1),
  519: bien('Appartement', 'Dijon', 119000, 4),
  520: bien('Appartement', 'Chevigny-Saint-Sauveur', 159000, 3, 'retirée'),
  525: bien('Maison', 'Neuilly-Crimolois', 399000, 6),
  527: bien('Immeuble', 'Beaune', 2500000, 14),
  529: bien('Appartement', 'Chenôve', 125000, 4, 'retirée'),
  530: bien('Maison', 'Bligny-sur-Ouche', 249000, 5),
  535: bien('Maison', 'Dijon', 450000, 5),
  543: bien('Appartement', 'Dijon', 329900, 3),
  544: bien('Studio', 'Dijon', 79500, 1),
  545: bien('Studio', 'Dijon', 79500, 1),
  '544-545': bien('Appartement', 'Dijon', 159000, 2),
  5430963: bien('Terrain à bâtir', 'Bligny-sur-Ouche', 70500, 0),
  501: bien('Maison', 'Dijon', 139000, 3, 'sous offre'),
});
const lire = (texte, annonces = catalogue()) => bienCite(texte, registre, annonces);
// Le bien auquel mène une clé, alias suivis
const cible = (cle) => {
  if (!cle) return null;
  if (cle.startsWith('ref:')) return cle.slice(4);
  const entree = registre.motscles[Object.keys(registre.motscles).find(k => k === cle.slice(4))];
  const finale = entree.meme ? registre.motscles[entree.meme] : entree;
  return finale.ref || finale.manuel.ref;
};

for (const [texte, attendu, precis] of [
  ['Puis je avoir le dossier du restaurant svp?', 'restaurant-541', false],
  ["Bonjour je suis intéressé pour la vente du restaurant svp j'aimerais avoir plus d'informations. Cordialement", 'restaurant-541', false],
  ['Bonjour, pouvez vous m en dire plus sur le restaurant... Merci', 'restaurant-541', false],
  ["Bonjour J'ai vu la vidéo du restaurant à Dijon est-ce possible d'en savoir un peu plus", 'restaurant-541', false],
  ['Pour le restaurant à Dijon à 49000€', 'restaurant-541', true],
  ["Bonjour, j'aimerai avoir des infos suite à la publication de la vente du fond de commerce le 100do. Merci", 'restaurant-541', true],
  ['RESTAURANT', 'restaurant-541', true],
  ['le resto de Chenôve', 'restaurant-515', true],
  ['Bonjour, des infos sur le tacos svp', 'restaurant-482', true],
  ['je viens de voir votre vidéo sur le studio Dijon Centre à 54900€ pour un investissement locatif', '516', true],
  ['Le studio a 54900 n est plus en vente ?', '516', true],
  ['Maison de montchapet', '535', true],
  ['MAISON', '535', true],
  ['le T2 de Montchapet', '446', true],
  ["l'appartement avec vue sur Notre-Dame", 'notre-dame', true],
  ['T3 à 329 900 €', 'notre-dame', true],
  ['159 000 €', '544-545', true],
  ['les deux studios à 79 500 €', '544-545', true],
  ['Bonjour, le T4 des Bourroches est toujours dispo ?', '519', true],
  ['CHÂTEAU svp', '438', true],
  ['la maison de Plombières', '441', true],
  ['je cherche maison a vendre à Couchey', '509', true],
  ["Bonjour, le terrain de Bligny c'est combien ?", '5430963', true],
  ['combien le tabac', 'tabac-521', true],
  ['1,8 million en caisse ?', 'tabac-521', true],
]) {
  test(`Bien reconnu, « ${texte.slice(0, 60)} »`, () => {
    const r = lire(texte);
    assert.equal(cible(r?.cle), attendu);
    assert.equal(r.precis, precis);
  });
}

for (const texte of ['Je pense sa vaut bien ds les 400 000', 'Vraiment max 600 jai envie de vivre a coter aussi',
  'Ca roule t vous ?', 'Jai rien a vendre au pire des cas je reprendrai la maison des darons', "Non j'ai personne pour ton restaurant",
  'Je suis a chevigny jv pas te mentir', "je suis architecte d'intérieur", "Ca m'intéresse", 'Bonjour', 'mon restaurant est fermé ce soir',
  'is it still available?', 'un studio avec balcons, ça existe ?', '']) {
  test(`Aucun bien cité, « ${texte.slice(0, 60)} »`, () => {
    // Un type seul peut mener à une liste, jamais à un bien précis choisi au hasard.
    const r = lire(texte);
    if (/studio/.test(texte)) assert.ok(r.choix); else assert.equal(r, null);
  });
}
test('Un mot courant dans une phrase demande confirmation', () => {
  assert.deepEqual(lire('une maison avec un grand jardin'), {cle: 'mot:maison', precis: false});
});

// Le bien demandé n'existe pas là-bas : le dire, sans proposer un bien d'une autre ville.
for (const [texte, type, commune] of [
  ['Bonjour, un appartement à Bligny-lès-Beaune ?', 'appartement', 'Bligny-lès-Beaune'],
  ['je cherche une maison à Talant', 'maison', 'Talant'],
  ['une maison à Fontaine-lès-Dijon ?', 'maison', 'Fontaine-lès-Dijon'],
  ['maison à Chenôve', 'maison', 'Chenôve'],
  ['Oui un duplex sur Dijon', 'duplex', 'Dijon'],
  ['un T6 à Dijon ?', 'T6', 'Dijon'],
  ['un T3 à Quetigny', 'T3', 'Quetigny'],
  ['un immeuble à Chalon', 'immeuble', 'Chalon-sur-Saône'],
  ['je cherche un appartement chenove limitrophe', 'appartement', 'Chenôve'],
  ['Je cherche le bien de Chenôve', 'appartement', 'Chenôve'],
]) {
  test(`Rien à vendre là-bas, « ${texte} »`, () => assert.deepEqual(lire(texte), {indisponible: {type, commune, recherche: true}, precis: true}));
}
test('Deux villes citées : Dijon répond quand l’autre n’a rien', () => {
  assert.equal(lire('un T4 sur Dijon ou Talant').cle, 'ref:519');
  assert.equal(lire('la maison de Neuilly, à côté de Dijon, à moins de 300 000').cle, 'ref:469');
});

test('Plusieurs biens possibles : ils sont cités avec leur prix du jour', () => {
  assert.equal(lire('je veux bien voir le studio').choix, 'des studios à Dijon à 54 900 €, 79 500 € et 129 000 €');
  assert.equal(lire('la maison de Neuilly est encore à vendre ?').choix, 'des maisons à Neuilly-Crimolois à 235 000 € et 399 000 €');
  assert.equal(lire('MONTCHAPET').choix, 'un deux-pièces à 115 000 € et une maison avec quatre chambres à 450 000 €');
  assert.equal(lire('le studio à 129 000 €').choix, 'deux studios à Dijon à 129 000 € chacun');
  const commerces = lire('le fonds de commerce est à combien ?');
  assert.match(commerces.choix, /restaurant .*49 000 €.*tabac-presse à 181 000 €/);
  assert.equal(commerces.lien, 'https://shawez-immo.com/fonds-de-commerce-a-vendre-dijon/');
  assert.equal(cible(lire('https://shawez-immo.com/biens/541-fonds-de-commerce-dijon/ il est toujours à vendre ?').cle), 'restaurant-541');
});
test('Deux biens au même prix, vendus aussi ensemble', () => {
  assert.deepEqual(lire('le studio à 79 500 €'), {choix: 'deux studios à Dijon à 79 500 € chacun', precis: true, lot: 'ref:544-545'});
  assert.equal(cible(lire('les deux studios à 79 500 €').cle), '544-545');
  assert.equal(lire('les studios à 79 500 €').cle, 'ref:544-545');
});
test('Une maison avec piscine n’est pas la maison de Montchapet', () => {
  const annonces = {...catalogue(), '349A': bien('Maison', 'Bèze', null, 8)};
  for (const texte of ['PISCINE', 'la grande maison avec piscine']) {
    assert.equal(lire(texte, annonces).choix, 'une grande maison avec piscine à Corcelles-les-Monts à 990 000 € et une maison avec piscine à Bèze');
    assert.equal(cible(lire(texte).cle), 'corcelles');
  }
  assert.deepEqual(lire('une maison avec piscine à Beaune').indisponible, {type: 'maison', commune: 'Beaune', recherche: true});
});
test('Rien à Dijon : les environs comptent seulement s’ils sont demandés', () => {
  assert.deepEqual(lire('un terrain à Dijon').indisponible, {type: 'terrain', commune: 'Dijon', recherche: true});
  assert.equal(lire('un terrain autour de Dijon').cle, 'ref:5430963');
});
test('Un T3 est un appartement, jamais un immeuble de trois lots', () => {
  assert.equal(lire('Bonjour je cherche un T3 à Dijon').choix, 'des T3 à Dijon à 149 000 € et 329 900 €');
});

test('Un budget départage, sans jamais le dépasser', () => {
  const r = lire('Budget jusqu a 550000€ Secteur montchapet Victor Hugo fontaine les Dijon');
  assert.deepEqual(r, {cle: 'ref:535', precis: false, autre: 'un deux-pièces à 115 000 €'});
  assert.equal(lire('maison à Neuilly moins de 300 000').cle, 'ref:469');
  assert.equal(budgetDuTexte('Bonjour Vous avez la même chose à moins de 600 000€ ?'), 600000);
  assert.equal(budgetDuTexte('Il est à 159 000 € ?'), 0);
});

test('Le catalogue du jour décide : bien parti, sous offre, prix changé', () => {
  const annonces = catalogue();
  annonces[535].status = 'retirée';
  assert.equal(lire('une maison à Montchapet, elle a combien de chambres ?', annonces).cle, 'mot:maison+montchapet');
  assert.equal(lire('MONTCHAPET', annonces).cle, 'ref:446');
  annonces[516].prix = 49900;
  assert.equal(lire('le studio à 54 900 €', annonces)?.cle, undefined);
  assert.equal(lire('le studio à 49 900 €', annonces).cle, 'ref:516');
  annonces[543].status = 'sous compromis';
  assert.deepEqual(lire('T3 à 329 900 €', annonces), {cle: 'ref:543', precis: true});
  assert.deepEqual(lire('la maison à 450 000 €', annonces), {indisponible: {type: 'Maison', commune: 'Dijon'}, precis: true});
});
test('Registre ou catalogue vide : aucune erreur, aucun bien', () => {
  for (const [r, a] of [[null, null], [{}, {}], [{motscles: {}}, undefined]]) assert.equal(bienCite('la maison à Dijon', r, a), null);
  assert.equal(bienCite('CHÂTEAU', registre, {}).cle, 'mot:chateau');
});

for (const texte of ['J ai plusieurs commerce à vendre', 'Je vends mon loft à Dijon', 'je veux vendre', 'Estimation', 'VENDRE svp',
  'combien vaut ma maison ?', "j'aimerais une estimation", 'je voudrais faire estimer notre appartement', "J'ai une maison à Chenôve à vendre"]) {
  test(`Vendeur reconnu, « ${texte} »`, () => assert.equal(veutVendre(texte), true));
}
for (const texte of ['Le studio a 54900 n est plus en vente ?', 'plus t info sur le studio a vendre ?', 'je cherche maison a vendre à Couchey',
  'Vous vendez toujours la maison ?', 'Jai rien a vendre au pire des cas je reprendrai la maison des darons', "J'ai des questions sur la maison à vendre",
  'je suis intéressé pour la vente du restaurant', 'Vazi envoi']) {
  test(`Pas un vendeur, « ${texte.slice(0, 60)} »`, () => assert.equal(veutVendre(texte), false));
}
test('Le bien du vendeur n’est jamais confondu avec une annonce', () => {
  for (const texte of ['Je vends mon loft à Dijon', 'combien vaut ma maison ?', 'notre maison à Dijon']) assert.equal(lire(texte), null);
  // Il vend pour acheter une maison précise : c'est elle qu'il faut lui présenter.
  const texte = "je dois vendre mon appartement avant d'acheter la maison de Montchapet";
  assert.equal(cible(lire(texte).cle), '535');
  assert.ok(veutVendre(texte) && veutAcheter(texte));
});

test('Location et investissement ne se confondent pas', () => {
  for (const texte of ['En location escuse moi', 'je cherche un appartement à louer']) assert.equal(chercheLocation(texte), true);
  for (const texte of ['un studio pour investissement locatif', 'je veux acheter pour louer', 'quel rendement en location saisonnière ?']) {
    assert.equal(chercheLocation(texte), false);
  }
});
test('Une recherche se distingue d’une question sur un bien vu en vidéo', () => {
  assert.equal(estEnRecherche('je cherche une maison à Dijon'), true);
  assert.equal(estEnRecherche('Budget jusqu a 550000€'), true);
  assert.equal(estEnRecherche('Bonjour, pouvez vous m en dire plus sur le restaurant'), false);
});

test('Montants : écritures courantes, jamais une surface, une année ou « T3 » collé', () => {
  assert.deepEqual(montantsCites('54900€ ou 54 900 € ou 54.900'), [54900]);
  assert.deepEqual(montantsCites('T3 159 000 €'), [159000]);
  assert.deepEqual(montantsCites('450k, 1,6 million'), [450000, 1600000]);
  assert.deepEqual(montantsCites('80 m² depuis 2014, loyer 900 €'), []);
  assert.equal(montantsCites('181 000 € le fonds seul, ou 286 000 € avec les murs')[0], 181000);
});

// Shawez avait écrit le premier : ces messages lui répondent, ils ne demandent rien.
for (const texte of ['Bonsoir, désolée de cette réponse tardive. Nous n’avons pas du tout entamé de dossier pour notre projet.',
  'Bonjour, merci à vous pour votre message. J’ai regardé l’emplacement et malheureusement ça ne m’intéresse pas.',
  'Bonjour merci pour vos infos mais apres etude du dossier je ne donnetais pas suite', 'Merci fro', 'Merci 😉', 'Cest fait', 'Coucou 👋 c’est fait 😉🤞',
  'C’est tout bon c’est fait !', 'Hello ! Merci pour ton message. On est en projet appart', 'Merci je passe mon tour pour cette visite',
  'Salut Shawez Non j\'ai personne pour ton restaurant.', 'Bonjour désolé je vois seulement votre message', '❤️❤️❤️']) {
  test(`Réponse à un message de Shawez, « ${texte.slice(0, 50)} »`, () => assert.equal(estUneReponse(texte), true));
}
test('Une première demande n’est jamais prise pour une réponse', () => {
  for (const texte of ['Bonjour, je veux bien voir le studio 🔥', 'Oui ça m’intéresse', 'Merci de m\'envoyer les infos sur la maison', 'CHÂTEAU merci', 'Merci CHÂTEAU',
    'Bonjour, quel est le prix ? Merci d\'avance pour votre retour', 'C\'est tout à fait ce que je cherche, vous avez le prix ?', 'La vente c\'est fait ?',
    'Bonjour désolé de vous déranger, la maison est toujours à vendre ?', 'Vous n\'êtes plus intéressé par ma maison ?', 'bonjour', '[image envoyée sans texte]', '']) {
    assert.equal(estUneReponse(texte), false, texte);
  }
});

// Deux maisons des vidéos se louent pour un séjour, une en pierre et une en Corse. Celle de Corcelles ressemble à la première, elle est à
// vendre et ne se loue jamais.
const sejour = (texte) => { const r = sejourCite(texte, registre, catalogue()); return r ? (r.autre ? 'corcelles' : r.nom ? r.mot + (r.vente ? ' vente' : '') : r.aussi ? 'choix' : 'pierre') : null; };
for (const [attendu, textes] of Object.entries({
  choix: ['RÉSERVER', 'RESERVATION', 'réservation svp', 'Bonjour, comment réserver ?', 'je veux réservé', 'c’est combien la nuit ?', 'Quel est le prix pour un week-end ?', 'la nuit est à combien',
    'C’est possible de louer pour le nouvel an ?', 'dispo pour un anniversaire en mai ?', 'vous louez la maison ?', 'la maison est à louer ?', 'Les Suites Indivio c’est vous ?',
    'On aimerait y dormir un week-end en famille'],
  pierre: ['je cherche un gîte pour 10 personnes', 'réserver le gîte', 'réserver la maison en pierre', 'la maison entre Arnay et Beaune est à quel prix ?', 'le presbytère se loue ?'],
  corcelles: ['Bonjour, je ne vois pas l’annonce de la maison en pierre qui est passé sur Instagram ? Merci', 'le gîte', 'C’est un gîte ?', 'visiter la maison en pierre',
    'réserver la maison avec la cave', 'réserver le gîte de Corcelles', 'le gîte est toujours dispo ?'],
  corse: ['CORSE', 'la Corse', 'réserver la Corse', 'RÉSERVATION maison en Corse', 'la maison en Corse c’est combien ?', 'Bonjour, elle est où exactement cette villa en Corse ?', 'la Maison Capucine',
    'c’est où au Cap Corse ?', 'réserver la maison avec la piscine', 'c’est combien la nuit avec la vue mer ?', 'on part en vacances en Corse cet été, vous avez quelque chose ?',
    'je cherche une location en Corse pour deux semaines en août', 'la maison des Suites Indivio en Corse'],
  'corse vente': ['la maison en Corse est à vendre ?', 'vous vendez la maison Capucine ?', 'je cherche une maison en Corse'],
  null: ['je voudrais réserver un créneau pour visiter', 'je veux réserver une table au restaurant', 'c’est déjà réservé ?', 'il fait combien le séjour ?', 'c’est calme la nuit ?',
    'une maison à Nuits-Saint-Georges', 'quel est le prix à Nuits ?', 'Vous êtes disponible pendant les vacances ?', 'dispo cette semaine ?', 'je cherche une maison à louer à Dijon',
    'la maison à louer à Quetigny', 'réserver le studio', 'la maison de Neuilly', 'je cherche une maison en pierre près de Beaune', 'j’ai un gîte à vendre', 'un gîte à acheter', 'visiter le gîte',
    'je veux acheter une maison et la louer', 'réserver le château pour un mariage', 'aucune réservation ne sera prise par message', 'j’augmente vos réservations en direct',
    'je rentre de Corse lundi, on peut se voir ?', 'je suis en vacances en Corse jusqu’au 5, je reviens vers vous', 'j’habite en Corse mais je cherche sur Dijon', 'j’ai une maison en Corse à vendre',
    'le studio est dispo ? Je suis en Corse', 'merci beaucoup', 'CORCELLES', 'le gîte de Corcelles', 'MAISON', 'je cherche une maison', 'Quel est le prix de la maison ?', ''],
})) {
  test(`Séjour, ${attendu}`, () => { for (const texte of textes) assert.equal(String(sejour(texte)), attendu, texte); });
}
test('Maison de Corcelles vendue, ou registre sans séjour : jamais citée à tort', () => {
  const sansCorcelles = structuredClone(registre);
  sansCorcelles.motscles.corcelles.status = 'vendue';
  assert.deepEqual(Object.keys(sejourCite('le gîte', sansCorcelles, catalogue())), ['lien', 'avec', 'ou']);
  for (const r of [null, {}, {motscles: {}}]) assert.equal(sejourCite('RÉSERVER', r, null), null);
});
test('Sans la maison en Corse au registre : RÉSERVER mène à la maison en pierre', () => {
  const seule = structuredClone(registre);
  delete seule.autres_sejours;
  assert.deepEqual(Object.keys(sejourCite('RÉSERVER', seule, catalogue())), ['lien', 'avec', 'ou']);
  assert.equal(sejourCite('la maison en Corse', seule, catalogue()), null);
});
test('Question sur le séjour, ou tout autre sujet', () => {
  for (const texte of ['en août c’est libre ?', 'du 10 au 17 ?', 'Les chiens sont acceptés ?', 'on serait 8 adultes', 'c’est combien la semaine ?', 'la première !', 'le lien ne marche pas', 'il y a la clim ?']) {
    assert.equal(suiteSejour(texte), true, texte);
  }
  for (const texte of ['trop beau 😍', 'vous avez un studio à Dijon ?', 'je veux vendre ma maison', 'on peut la visiter avant ?', 'et pour acheter dans le coin c’est quel prix ?', 'le restaurant est toujours dispo ?',
    'ça a été vendu ?', 'vous estimez les maisons ?', '']) assert.equal(suiteSejour(texte), false, texte);
});

// Chaque alias et chaque choix du registre mène à un vrai mot, et chaque mot à un bien.
test('Le registre est cohérent', () => {
  for (const [mot, entree] of Object.entries(registre.motscles)) {
    assert.match(mot, /^[a-z0-9 +]+$/, `« ${mot} » : minuscules, sans accent`);
    assert.ok([undefined, 'seul', 'courant'].includes(entree.usage), `usage de « ${mot} »`);
    if (entree.meme) assert.ok(registre.motscles[entree.meme] && !registre.motscles[entree.meme].meme, `alias « ${mot} »`);
    else assert.ok(entree.ref || entree.manuel || entree.choix, `« ${mot} » sans bien`);
    for (const c of entree.choix || []) assert.ok(c.dit && (c.ref || registre.motscles[c.mot]), `choix de « ${mot} »`);
  }
  assert.ok(registre.motscles[registre.sejour.autre]?.manuel, 'la maison qui ressemble à celle du séjour');
  for (const [mot, maison] of Object.entries(registre.autres_sejours)) {
    assert.match(mot, /^[a-z0-9]+$/, `« ${mot} » : un mot, minuscules, sans accent`);
    assert.ok(!registre.motscles[mot], `« ${mot} » mène déjà à un bien à vendre`);
    for (const cle of ['nom', 'ou', 'avec', 'telephone', 'detail', 'places']) assert.ok(maison[cle], `« ${mot} » sans ${cle}`);
    for (const lien of [maison.lien, maison.page]) assert.match(lien, /^https:\/\/www\.les-suites-indivio\.com\//);
  }
  for (const [id, video] of Object.entries(registre.videos)) {
    if (video.meme) assert.ok(registre.motscles[video.meme], `vidéo ${id}`);
  }
});

test('Acheter la maison du séjour : seulement une phrase courte sur cette maison-là', () => {
  for (const t of ['elle est à vendre ?', 'Cette maison est en vente ?', 'is it for sale?', 'Can I buy this house?']) assert.equal(achatSejour(t), true, t);
  for (const t of ['je veux acheter à Dijon', 'je vends ma maison', 'tu as un studio à vendre ? elle est belle', 'elle est belle', 'le restaurant, elle le vend ?']) assert.equal(achatSejour(t), false, t);
});
