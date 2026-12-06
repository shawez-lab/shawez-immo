/* La vue du ciel d'une adresse, pour la couverture du PDF d'estimation.

   Deux données publiques, lues au moment où le PDF se fabrique :
     - la photo aérienne de l'IGN (BD ORTHO, service d'images de la Géoplateforme, sans clé) ;
     - la parcelle du cadastre qui contient le point de l'adresse (API Carto de l'IGN, sans clé).
   Licence Ouverte 2.0 pour les deux : la source est citée dans le PDF.

   Rien n'est indispensable : sans photo, la couverture reste celle de toujours ; sans parcelle (adresse posée sur la
   rue, parcelle sans rapport avec le terrain décrit), il reste la photo et le repère de l'adresse. Deux lectures en
   parallèle, chacune bornée dans le temps : le PDF n'attend jamais plus de quelques secondes. */

const RAYON = 6378137, RAD = Math.PI / 180;
const PHOTOS = 'https://data.geopf.fr/wms-r/wms';
const CADASTRE = 'https://apicarto.ign.fr/api/cadastre/parcelle';
/* Le service ne détaille pas plus finement (dénominateur d'échelle minimal 1066, soit 0,30 m par point d'image en
   projection de Mercator) : demander plus de points ne donnerait qu'une image plus lourde. */
const FINESSE = 0.30;

export const mercator = (lat, lon) => [RAYON * lon * RAD, RAYON * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))];

/* Largeur de terrain montrée (en mètres au sol) : une maison se cadre selon son terrain, un immeuble plus large. */
export function largeurAuSol(bien = {}) {
  if (bien.type === 'maison') {
    const t = +bien.terrain > 0 ? +bien.terrain : 500;
    return Math.round(Math.max(150, Math.min(420, Math.sqrt(t) * 7)));
  }
  return bien.type === 'appartement' ? 200 : 260;
}

/* Le cadre photographié. L'adresse y est posée en (ax, ay), de 0 à 1 depuis le coin haut gauche. */
export function cadre(lat, lon, { largeur = 190, ratio = 0.474, ax = 0.5, ay = 0.5, points = 1000 } = {}) {
  const k = 1 / Math.cos(lat * RAD), [x, y] = mercator(lat, lon);
  const lm = largeur * k, hm = lm * ratio;
  const l = Math.max(480, Math.min(points, Math.floor(lm / FINESSE)));
  return { minx: x - lm * ax, maxx: x + lm * (1 - ax), miny: y - hm * (1 - ay), maxy: y + hm * ay, l, h: Math.round(l * ratio), ax, ay };
}

export function adressePhoto(c, base) {
  const n = (v) => v.toFixed(2);
  return `${base ? base + '/photo' : PHOTOS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=normal&CRS=EPSG:3857` +
    `&BBOX=${n(c.minx)},${n(c.miny)},${n(c.maxx)},${n(c.maxy)}&WIDTH=${c.l}&HEIGHT=${c.h}&FORMAT=image/jpeg`;
}
export const adresseParcelle = (lat, lon, base) => `${base ? base + '/parcelle' : CADASTRE}?geom=${encodeURIComponent(JSON.stringify({ type: 'Point', coordinates: [+lon.toFixed(6), +lat.toFixed(6)] }))}`;

async function lire(adresse, attente, chercher) {
  const fin = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(attente) : undefined;
  return chercher(adresse, { signal: fin, headers: { 'User-Agent': 'shawez-immo.com (estimation)' } });
}

async function photo(c, attente, chercher, base) {
  const r = await lire(adressePhoto(c, base), attente, chercher);
  if (!r.ok || !/image\/jpe?g/i.test(r.headers.get('content-type') || '')) return null;
  const o = new Uint8Array(await r.arrayBuffer());
  // un vrai JPEG, ni vide ni démesuré
  if (o.length < 4000 || o.length > 700000 || o[0] !== 0xFF || o[1] !== 0xD8) return null;
  return o;
}

/* La parcelle qui contient le point : sa référence, sa surface au cadastre et son contour, en coordonnées de l'image
   (0 à 1 depuis le coin haut gauche). */
export function parcelleDe(geojson, c) {
  const f = geojson && Array.isArray(geojson.features) ? geojson.features[0] : null;
  if (!f || !f.geometry || !f.properties) return null;
  const g = f.geometry, polygones = g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
  const anneaux = [];
  for (const p of polygones) {
    const tour = Array.isArray(p) ? p[0] : null;            // le contour extérieur ; les trous ne se dessinent pas
    if (!Array.isArray(tour) || tour.length < 4) continue;
    const pas = Math.max(1, Math.ceil(tour.length / 160));  // un contour très détaillé est allégé
    const a = [];
    for (let i = 0; i < tour.length; i += pas) {
      const [x, y] = mercator(+tour[i][1], +tour[i][0]);
      a.push([(x - c.minx) / (c.maxx - c.minx), (c.maxy - y) / (c.maxy - c.miny)]);
    }
    if (a.length >= 3 && a.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]))) anneaux.push(a);
  }
  if (!anneaux.length) return null;
  const p = f.properties, tous = anneaux.flat();
  const us = tous.map((q) => q[0]), vs = tous.map((q) => q[1]);
  return {
    section: String(p.section || '').replace(/^0+/, ''), numero: String(p.numero || '').replace(/^0+/, ''),
    contenance: Number.isFinite(+p.contenance) && +p.contenance > 0 ? Math.round(+p.contenance) : null, commune: String(p.nom_com || ''),
    anneaux, etendue: [Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)],
  };
}

async function parcelle(lat, lon, c, attente, chercher, base) {
  const r = await lire(adresseParcelle(lat, lon, base), attente, chercher);
  if (!r.ok) return null;
  return parcelleDe(await r.json(), c);
}

/* Une parcelle qui ne peut pas être celle du bien n'est ni dessinée ni citée : terrain décrit sans rapport avec la
   surface du cadastre (le point de l'adresse est tombé chez le voisin, ou le bien tient sur plusieurs parcelles), ou
   contour plus grand que l'image. */
export function parcelleCredible(p, bien = {}) {
  if (!p) return false;
  if (p.etendue[0] > 1.6 || p.etendue[1] > 1.6) return false;
  const t = bien.type === 'maison' ? +bien.terrain : 0;
  if (t > 0 && p.contenance && (p.contenance < t * 0.3 || p.contenance > t * 3.5)) return false;
  return true;
}

/* { octets, l, h, point: [u, v], parcelle?, source, licence } ou null. « bien » : type et terrain décrits par le vendeur.
   o.base : adresse d'un service de remplacement (tests), qui répond sur <base>/photo et <base>/parcelle. */
export async function vueDuCiel(lat, lon, bien = {}, o = {}) {
  if (!Number.isFinite(+lat) || !Number.isFinite(+lon) || Math.abs(+lat) > 72) return null;
  const chercher = o.chercher || fetch, attente = o.attente || 3500;
  const c = cadre(+lat, +lon, { largeur: o.largeur || largeurAuSol(bien), ratio: o.ratio || 0.474, ax: o.ax == null ? 0.5 : o.ax, ay: o.ay == null ? 0.5 : o.ay });
  const [octets, p] = await Promise.all([
    photo(c, attente, chercher, o.base).catch(() => null),
    parcelle(+lat, +lon, c, attente, chercher, o.base).catch(() => null),
  ]);
  if (!octets) return null;
  return { octets, l: c.l, h: c.h, point: [c.ax, c.ay], parcelle: parcelleCredible(p, bien) ? p : null, source: 'IGN', licence: 'Licence Ouverte 2.0' };
}
