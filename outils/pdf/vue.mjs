/* La vue du ciel d'une adresse, en fichiers : pour l'exemple du gabarit et pour vérifier la lecture des deux services.

     node outils/pdf/vue.mjs <latitude> <longitude> <maison|appartement|autre> <terrain en m² ou 0> <dossier>

   Écrit <dossier>/vue-du-ciel.jpg (la photo aérienne) et <dossier>/vue-du-ciel.json (taille, repère de l'adresse,
   parcelle). Même module que le site : functions/_lib/vue-du-ciel.js. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { vueDuCiel, cadre, adressePhoto, adresseParcelle, largeurAuSol } from '../../functions/_lib/vue-du-ciel.js';

const [lat, lon, type = 'appartement', terrain = '0', dossier = '.'] = process.argv.slice(2);
if (!lat || !lon) { console.error('Usage : node outils/pdf/vue.mjs <latitude> <longitude> <type> <terrain> <dossier>'); process.exit(2); }
const bien = { type, terrain: +terrain || null };
console.log('photo    :', adressePhoto(cadre(+lat, +lon, { largeur: largeurAuSol(bien) })));
console.log('parcelle :', adresseParcelle(+lat, +lon));
const t0 = Date.now();
const v = await vueDuCiel(+lat, +lon, bien, { attente: 15000 });
if (!v) { console.error('Pas de photo aérienne pour ce point.'); process.exit(1); }
mkdirSync(dossier, { recursive: true });
writeFileSync(join(dossier, 'vue-du-ciel.jpg'), v.octets);
const { octets, ...reste } = v;
writeFileSync(join(dossier, 'vue-du-ciel.json'), JSON.stringify({ lat: +lat, lon: +lon, bien, ...reste }, null, 1) + '\n');
console.log(`${v.l} x ${v.h}, ${Math.round(octets.length / 1024)} ko, ${Date.now() - t0} ms`, v.parcelle ? `parcelle ${v.parcelle.section} ${v.parcelle.numero}, ${v.parcelle.contenance} m²` : 'sans parcelle');
