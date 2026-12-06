#!/usr/bin/env node
/* Fabrique une estimation ou un avis de valeur en PDF avec le gabarit du site (le même fichier, au point près).

     node outils/pdf/estimation.mjs donnees.json sortie.pdf
     (--forcer : fabriquer un avis de valeur même s'il lui manque des comparables ou un prix)

   « donnees.json » : voir outils/pdf/LISEZ-MOI.md et les deux exemples (exemple-estimation.json, exemple-avis.json).
   Les photos d'un avis de valeur sont des fichiers JPEG, donnés par leur chemin : "photos": [{ "fichier": "salon.jpg", "legende": "Le séjour" }].
   La vue du ciel de la couverture se donne de deux façons : "vue": { "lat": 47.32, "lon": 5.03 } (lue auprès de l'IGN au
   moment de fabriquer le PDF), ou "vue": { "fichier": "vue-du-ciel.jpg", "donnees": "vue-du-ciel.json" } (les deux fichiers
   écrits par outils/pdf/vue.mjs). */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrirGabarit, ecrirePdf, REPERE_VUE } from '../../functions/_lib/pdf-estimation.js';
import { vueDuCiel } from '../../functions/_lib/vue-du-ciel.js';
import { CONTENU_PDF } from '../../functions/_lib/pdf-contenu.js';

const ici = dirname(fileURLToPath(import.meta.url));
const [entree, sortie] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const forcer = process.argv.includes('--forcer');
if (!entree || !sortie) { console.error('Usage : node outils/pdf/estimation.mjs donnees.json sortie.pdf [--forcer]'); process.exit(2); }

const donnees = JSON.parse(await readFile(entree, 'utf8'));
/* Règle de Shawez pour un avis de valeur : au moins 5 biens vendus, au moins 4 biens en vente, et les trois prix.
   Un avis incomplet n'est pas fabriqué, sauf avec --forcer quand le marché ne donne vraiment pas plus (à lui dire). */
if (donnees.genre === 'avis') {
  const manque = [];
  const vendus = (donnees.ventes || []).length, enVente = (donnees.en_vente || []).length, p = donnees.prix || {};
  if (vendus < 5) manque.push(`${vendus} bien${vendus > 1 ? 's' : ''} vendu${vendus > 1 ? 's' : ''} sur 5`);
  if (enVente < 4) manque.push(`${enVente} bien${enVente > 1 ? 's' : ''} en vente sur 4`);
  if (!(p.presentation > 0 && p.marche > 0 && p.plancher > 0)) manque.push('les trois prix (présentation, marché, plancher)');
  else if (!(p.presentation >= p.marche && p.marche >= p.plancher)) manque.push('des prix dans l\'ordre (présentation ≥ marché ≥ plancher)');
  if (manque.length && !forcer) {
    console.error(`Avis de valeur incomplet : ${manque.join(', ')}. Complète les données, ou relance avec --forcer si le marché ne donne vraiment pas plus.`);
    process.exit(1);
  }
  if (manque.length) console.error(`Attention, avis fabriqué malgré : ${manque.join(', ')}.`);
}
const dossier = dirname(resolve(entree));
donnees.photos = await Promise.all((donnees.photos || []).map(async (p) => ({ ...p, octets: new Uint8Array(await readFile(resolve(dossier, p.fichier))) })));
if (donnees.vue && donnees.vue.fichier) {
  const meta = donnees.vue.donnees ? JSON.parse(await readFile(resolve(dossier, donnees.vue.donnees), 'utf8')) : {};
  donnees.vue = { ...meta, octets: new Uint8Array(await readFile(resolve(dossier, donnees.vue.fichier))) };
} else if (donnees.vue && donnees.vue.lat && donnees.vue.lon) {
  donnees.vue = await vueDuCiel(donnees.vue.lat, donnees.vue.lon, donnees.bien || {}, { ax: REPERE_VUE[0], ay: REPERE_VUE[1], attente: 15000 }).catch(() => null);
  if (!donnees.vue) console.error('Vue du ciel introuvable : la couverture reste sans photo aérienne.');
}
// le contenu propre à Shawez (avis de sa fiche Google, message filmé, garantie) : le même que sur le site, sauf mention contraire
donnees.contenu = { ...CONTENU_PDF, acheteurs: null, ...(donnees.contenu || {}) };
const gabarit = ouvrirGabarit(new Uint8Array(await readFile(resolve(ici, '../../assets/pdf/gabarit.bin'))));
const t0 = performance.now();
const { octets, pages } = await ecrirePdf(gabarit, donnees);
const duree = performance.now() - t0;
await writeFile(sortie, octets);
console.log(`${sortie} : ${pages} pages, ${Math.round(octets.length / 1024)} ko, écrit en ${duree.toFixed(1)} ms`);
