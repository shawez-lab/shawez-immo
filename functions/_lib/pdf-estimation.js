/* Gabarit unique des estimations et des avis de valeur en PDF.

   Un seul gabarit pour tous les documents remis à un vendeur : l'estimation envoyée tout de suite après le parcours
   /estimer/, et l'avis de valeur écrit après la visite. Mêmes pages, mêmes polices, mêmes couleurs, à chaque fois.

     const gabarit = ouvrirGabarit(octets de /assets/pdf/gabarit.bin);     // polices, logos, portrait (outils/pdf/preparer.py)
     const pdf = await ecrirePdf(gabarit, donnees);                         // Uint8Array

   Aucune bibliothèque : le fichier PDF est écrit ici, ligne à ligne, ce qui tient dans le temps de calcul d'une
   fonction du site. Le même module tourne dans Node (outils/pdf/estimation.mjs) pour les avis de valeur faits à la main.

   Rien n'est inventé ici : chaque chiffre vient de « donnees » (réponses du vendeur, ventes DVF, fourchette calculée ou
   prix décidés par l'agent). Une rubrique sans donnée n'est pas imprimée. */

const LARGEUR = 595.28, HAUTEUR = 841.89, MARGE = 48, UTILE = LARGEUR - 2 * MARGE, BAS = 70;

const COULEURS = {
  nuit: '30151E', ciel: 'F0D7B6', azur: '641E32', azurVif: '79293F', blanc: 'FFFFFF', brume: 'FAF7F1',
  texte: '453A32', gris: '675B52', grisClair: '74665E', filet: 'DED5C9', filetFort: 'B8A99A', voile: 'F1EBE0', voileCiel: 'EFE0DE',
  etoile: 'F5B301', nuitTexte: 'FFF9F0', nuitGris: 'E6D6C6', nuitFilet: '815663', alerte: '8A3B12', alerteFond: 'FFF4E8',
  signature: '571B2D', agence: '0E1A4F', repere: '1C54CA', // Respecter le logo de l’agence et la légende du graphique.
};

/* ---------------------------------------------------------------------------------------------------------------
   Le paquet : « SAPDF1\n », longueur de l'en-tête (4 octets), en-tête JSON, puis les blocs binaires bout à bout.
   --------------------------------------------------------------------------------------------------------------- */
export function ouvrirGabarit(tampon) {
  const o = tampon instanceof Uint8Array ? tampon : new Uint8Array(tampon);
  if (o.length < 16 || String.fromCharCode(...o.subarray(0, 6)) !== 'SAPDF1') throw new Error('gabarit illisible');
  const n = new DataView(o.buffer, o.byteOffset, o.byteLength).getUint32(7, true);
  const entete = JSON.parse(new TextDecoder().decode(o.subarray(11, 11 + n)));
  const debut = 11 + n;
  const bloc = (b) => o.subarray(debut + b[0], debut + b[0] + b[1]);
  const polices = {};
  let i = 0;
  for (const [cle, m] of Object.entries(entete.polices)) {
    const car = new Map();
    for (let k = 0; k < m.u.length; k += 2) car.set(m.u[k], m.u[k + 1]);
    const paires = bloc(m.crenage).slice();           // copie : les tableaux typés veulent un départ aligné
    polices[cle] = {
      cle, res: 'F' + (++i), nom: m.nom, asc: m.asc, desc: m.desc, cap: m.cap, xh: m.xh, bbox: m.bbox, italique: m.italique, graisse: m.graisse,
      car, w: m.w, tnum: new Map(Object.entries(m.tnum || {}).map(([a, b]) => [+a, b])),
      kc: new Uint32Array(paires.buffer, 0, m.paires), kv: new Int16Array(paires.buffer, 4 * m.paires, m.paires),
      programme: bloc(m.bloc), brut: m.brut, unicode: bloc(m.unicode),
    };
  }
  const images = {};
  for (const [cle, m] of Object.entries(entete.images)) images[cle] = { ...m, octets: bloc(m.bloc) };
  return { polices, images, films: entete.films || [], logo: { ...entete.logo, octets: bloc(entete.logo.bloc) } };
}

/* ---------------------------------------------------------------------------------------------------------------
   Petits outils : nombres, dates, typographie française
   --------------------------------------------------------------------------------------------------------------- */
const NB = ' ';
const n2 = (v) => { const s = (Math.round(v * 100) / 100).toFixed(2); return s.replace(/\.?0+$/, '') || '0'; };
export const nombre = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
export const euros = (v) => (v == null || v === '' || Number.isNaN(+v) ? '' : nombre(v) + NB + '€');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function dateLongue(iso) { const p = String(iso || '').slice(0, 10).split('-'); return p.length === 3 && +p[1] ? (+p[2] === 1 ? '1er' : +p[2]) + ' ' + MOIS[+p[1] - 1] + ' ' + p[0] : ''; }
const moisAnnee = (am) => { const p = String(am || '').split('-'); return p.length >= 2 && +p[1] ? MOIS[+p[1] - 1] + ' ' + p[0] : ''; };
const moisCourt = (am) => { const p = String(am || '').split('-'); return p.length >= 2 ? p[1] + '/' + p[0] : ''; };
const distance = (m) => (m >= 1000 ? String(Math.round(m / 100) / 10).replace('.', ',') + NB + 'km' : Math.round(m) + NB + 'm');
const pluriel = (n, un, plusieurs) => n + NB + (n > 1 ? plusieurs : un);
const majuscule = (s) => { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
/* Espaces insécables et apostrophes : le texte est écrit simplement, la typographie est posée ici. */
export function fr(s) {
  return String(s == null ? '' : s).replace(/'/g, '’').replace(/ ([:;?!»%€])/g, NB + '$1').replace(/« /g, '«' + NB).replace(/(\d) (\d{3})(?!\d)/g, '$1' + NB + '$2')
    .replace(/(\d) (m²|m\b|km\b|h\b|ans?\b|pièces?\b|ventes?\b)/g, '$1' + NB + '$2').replace(/€ (le|au) m²/g, '€' + NB + '$1' + NB + 'm²');
}

/* Barème public de l'agence (shawez-immo.com/honoraires/) : forfait de 4 500 € sous 70 000 €, puis 7 %, 6,5 %, 6 % et
   5,5 % selon la tranche, TTC, calculés sur le prix de vente. */
export function honoraires(prix) {
  if (!(prix > 0)) return null;
  if (prix < 70000) return { montant: 4500, libelle: 'forfait de 4' + NB + '500' + NB + '€' };
  const taux = prix <= 100000 ? 7 : prix <= 200000 ? 6.5 : prix <= 300000 ? 6 : 5.5;
  return { montant: Math.round(prix * taux / 100), libelle: String(taux).replace('.', ',') + NB + '%' };
}
const arrondi = (v) => { const pas = v >= 500000 ? 5000 : 1000; return Math.round(v / pas) * pas; };

/* ---------------------------------------------------------------------------------------------------------------
   Texte : glyphes, crénage, largeur
   --------------------------------------------------------------------------------------------------------------- */
const SECOURS = { 0x2192: '>', 0x2022: '-', 0x2010: '-', 0x2011: '-', 0x2212: '-', 0x2018: '\'', 0x2019: '\'', 0x201C: '"', 0x201D: '"', 0x2026: '...', 0x0153: 'oe', 0x0152: 'OE' };
const EXPOSANTS = { '²': '2', '³': '3' };

function glyphes(P, s, tnum) {
  const g = [];
  for (const ch of s) {
    let cp = ch.codePointAt(0);
    if (cp === 0x202F || cp === 0x2009 || cp === 0x2007) cp = 0xA0;
    if (cp === 0xA0 && !P.car.has(cp)) cp = 0x20;
    let id = P.car.get(cp);
    if (id === undefined) {
      const r = SECOURS[cp];
      if (r) for (const c of r) { const k = P.car.get(c.codePointAt(0)); if (k !== undefined) g.push(k); }
      continue;
    }
    if (tnum && P.tnum.has(id)) id = P.tnum.get(id);
    g.push(id);
  }
  return g;
}
function crenage(P, a, b) {
  const cle = a * 65536 + b, kc = P.kc;
  let lo = 0, hi = kc.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, v = kc[m];
    if (v === cle) return P.kv[m];
    if (v < cle) lo = m + 1; else hi = m - 1;
  }
  return 0;
}
function largeurGlyphes(P, g, taille, esp) {
  let w = 0;
  for (let i = 0; i < g.length; i++) { w += P.w[g[i]] || 0; if (i) w += crenage(P, g[i - 1], g[i]); }
  return (w * taille) / 1000 + (esp ? esp * g.length : 0);
}
const hex4 = (v) => (v < 16 ? '000' : v < 256 ? '00' : v < 4096 ? '0' : '') + v.toString(16).toUpperCase();
function tj(P, g) {
  let s = '[<';
  for (let i = 0; i < g.length; i++) {
    if (i) { const k = crenage(P, g[i - 1], g[i]); if (k) s += '>' + (-k) + '<'; }
    s += hex4(g[i]);
  }
  return s + '>]TJ';
}
function morceaux(s) {
  if (!/[²³]/.test(s)) return [{ t: s, exp: false }];
  const m = [];
  for (const part of s.split(/([²³])/)) { if (part) m.push(EXPOSANTS[part] ? { t: EXPOSANTS[part], exp: true } : { t: part, exp: false }); }
  return m;
}

const rgb = (c) => { const h = COULEURS[c] || c; return n2(parseInt(h.slice(0, 2), 16) / 255) + ' ' + n2(parseInt(h.slice(2, 4), 16) / 255) + ' ' + n2(parseInt(h.slice(4, 6), 16) / 255); };

/* ---------------------------------------------------------------------------------------------------------------
   Le fichier PDF : objets, flux, table de références
   --------------------------------------------------------------------------------------------------------------- */
const ascii = (s) => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 0xFF; return o; };
const chaineUtf16 = (s) => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += hex4(s.charCodeAt(i)); return '<' + h + '>'; };
const datePdf = (d) => 'D:' + d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';

async function comprimer(octets) {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined' || typeof Response === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); } catch (e) { return null; }
}

class Fichier {
  constructor() { this.objets = [null]; }
  reserver() { this.objets.push(null); return this.objets.length - 1; }
  poser(num, dict, flux = null) { this.objets[num] = { dict, flux }; return num; }
  ajouter(dict, flux = null) { return this.poser(this.reserver(), dict, flux); }
  octets(racine, info) {
    const parts = [ascii('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')];
    let pos = parts[0].length;
    const decalages = [0];
    const pousser = (o) => { parts.push(o); pos += o.length; };
    for (let i = 1; i < this.objets.length; i++) {
      const { dict, flux } = this.objets[i];
      decalages[i] = pos;
      if (flux) {
        pousser(ascii(`${i} 0 obj\n<<${dict}/Length ${flux.length}>>\nstream\n`));
        pousser(flux);
        pousser(ascii('\nendstream\nendobj\n'));
      } else pousser(ascii(`${i} 0 obj\n${dict}\nendobj\n`));
    }
    const xref = pos;
    let t = `xref\n0 ${this.objets.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < this.objets.length; i++) t += String(decalages[i]).padStart(10, '0') + ' 00000 n \n';
    t += `trailer\n<</Size ${this.objets.length}/Root ${racine} 0 R/Info ${info} 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
    pousser(ascii(t));
    const tout = new Uint8Array(pos);
    let p = 0;
    for (const o of parts) { tout.set(o, p); p += o.length; }
    return tout;
  }
}

/* Dimensions d'un JPEG (photos d'un avis de valeur), lues dans son en-tête. */
export function dimensionsJpeg(o) {
  if (o[0] !== 0xFF || o[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < o.length) {
    if (o[i] !== 0xFF) { i++; continue; }
    const m = o[i + 1];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: (o[i + 5] << 8) | o[i + 6], l: (o[i + 7] << 8) | o[i + 8], composantes: o[i + 9] };
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD7) || m === 0x01) { i += 2; continue; }
    i += 2 + ((o[i + 2] << 8) | o[i + 3]);
  }
  return null;
}

/* ---------------------------------------------------------------------------------------------------------------
   Le document : pages, texte, formes
   --------------------------------------------------------------------------------------------------------------- */
class Document {
  constructor(G) {
    this.G = G; this.pages = []; this.p = null; this.y = 0; this.photos = [];
  }
  page(fond = 'blanc') {
    this.p = { ops: [], liens: [], fond };
    this.pages.push(this.p);
    if (fond !== 'image') this.p.ops.push(`${rgb(fond)} rg 0 0 ${n2(LARGEUR)} ${n2(HAUTEUR)} re f`);
    this.y = HAUTEUR - MARGE;
    return this.p;
  }
  police(o) { return this.G.polices[(o && o.police) || 'texte']; }
  /* Glyphes et largeur d'un texte, calculés une seule fois (les exposants ² et ³ sont de vrais petits chiffres). */
  composer(s, o = {}) {
    const P = this.police(o), taille = o.taille || 10.5, segs = [];
    let l = 0;
    for (const m of morceaux(String(s))) {
      const g = glyphes(P, m.t, o.tnum);
      if (!g.length) continue;
      segs.push({ g, exp: m.exp });
      l += largeurGlyphes(P, g, m.exp ? taille * 0.6 : taille, o.esp);
    }
    return { P, taille, segs, l };
  }
  mesure(s, o = {}) { return this.composer(s, o).l; }
  /* Une ligne de texte, posée sur sa ligne de base. Rend sa largeur. */
  texte(s, x, y, o = {}) {
    const { P, taille, segs, l } = this.composer(s == null ? '' : s, o);
    if (o.droite) x -= l; else if (o.centre) x -= l / 2;
    let ops = `BT ${rgb(o.couleur || 'texte')} rg ${n2(x)} ${n2(y)} Td`;
    if (o.esp) ops += ` ${n2(o.esp)} Tc`;
    for (const m of segs) ops += m.exp ? ` /${P.res} ${n2(taille * 0.6)} Tf ${n2(taille * 0.36)} Ts ${tj(P, m.g)} 0 Ts` : ` /${P.res} ${n2(taille)} Tf ${tj(P, m.g)}`;
    this.p.ops.push(ops + (o.esp ? ' 0 Tc' : '') + ' ET');
    if (o.lien) this.lien(x, y - taille * 0.28, l, taille * 1.2, o.lien);
    return l;
  }
  lien(x, y, w, h, uri) { this.p.liens.push({ x, y, w, h, uri }); }
  /* Coupe un texte en lignes qui tiennent dans une largeur (les espaces insécables tiennent les mots ensemble). */
  couper(s, o, max) {
    const lignes = [], espace = this.mesure(' ', o);
    for (const par of String(s == null ? '' : s).replace(/\r/g, '').split('\n')) {
      const mots = par.split(' ').filter(Boolean);
      if (!mots.length) { lignes.push(''); continue; }
      let cur = '', lc = 0;
      for (let mot of mots) {
        let lm = this.mesure(mot, o);
        // un mot plus large que la ligne (lien, suite de caractères) : coupé net
        while (lm > max && mot.length > 1) {
          if (cur) { lignes.push(cur); cur = ''; lc = 0; }
          let k = mot.length - 1;
          while (k > 1 && this.mesure(mot.slice(0, k), o) > max) k--;
          lignes.push(mot.slice(0, k)); mot = mot.slice(k); lm = this.mesure(mot, o);
        }
        if (!cur) { cur = mot; lc = lm; } else if (lc + espace + lm <= max) { cur += ' ' + mot; lc += espace + lm; } else { lignes.push(cur); cur = mot; lc = lm; }
      }
      lignes.push(cur);
    }
    return lignes;
  }
  /* Paragraphe à partir de this.y (haut du bloc). Avance this.y et le rend. */
  paragraphe(s, o = {}) {
    const taille = o.taille || 10.5, inter = o.interligne || Math.round(taille * 1.52 * 10) / 10, x = o.x == null ? MARGE : o.x, max = o.largeur || UTILE - (x - MARGE);
    for (const l of this.couper(fr(s), o, max)) {
      if (o.coule !== false) this.place(inter);
      if (l) this.texte(l, o.centre ? x + max / 2 : o.droite ? x + max : x, this.y - taille * 0.82, { ...o, lien: null });
      this.y -= inter;
    }
    return this.y;
  }
  hauteur(s, o = {}) { const taille = o.taille || 10.5; return this.couper(fr(s), o, o.largeur || UTILE).length * (o.interligne || Math.round(taille * 1.52 * 10) / 10); }
  place(h) { if (this.y - h < BAS) { this.page(); this.entete(); } }

  /* ---------- formes ---------- */
  rect(x, y, w, h, o = {}) {
    this.p.ops.push((o.fond ? rgb(o.fond) + ' rg ' : '') + (o.bord ? `${rgb(o.bord)} RG ${n2(o.ep || 0.7)} w ` : '') + `${n2(x)} ${n2(y)} ${n2(w)} ${n2(h)} re ${o.fond && o.bord ? 'B' : o.fond ? 'f' : 'S'}`);
  }
  cheminArrondi(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    const k = r * 0.5523, a = n2;
    return `${a(x + r)} ${a(y)} m ${a(x + w - r)} ${a(y)} l ${a(x + w - r + k)} ${a(y)} ${a(x + w)} ${a(y + r - k)} ${a(x + w)} ${a(y + r)} c ${a(x + w)} ${a(y + h - r)} l ${a(x + w)} ${a(y + h - r + k)} ${a(x + w - r + k)} ${a(y + h)} ${a(x + w - r)} ${a(y + h)} c ${a(x + r)} ${a(y + h)} l ${a(x + r - k)} ${a(y + h)} ${a(x)} ${a(y + h - r + k)} ${a(x)} ${a(y + h - r)} c ${a(x)} ${a(y + r)} l ${a(x)} ${a(y + r - k)} ${a(x + r - k)} ${a(y)} ${a(x + r)} ${a(y)} c h`;
  }
  arrondi(x, y, w, h, r, o = {}) {
    this.p.ops.push((o.gs ? `/${o.gs} gs ` : '') + (o.fond ? rgb(o.fond) + ' rg ' : '') + (o.bord ? `${rgb(o.bord)} RG ${n2(o.ep || 0.7)} w ` : '') + this.cheminArrondi(x, y, w, h, r) + (o.fond && o.bord ? ' B' : o.fond ? ' f' : ' S') + (o.gs ? ' /Plein gs' : ''));
  }
  trait(x1, y1, x2, y2, o = {}) { this.p.ops.push(`${rgb(o.couleur || 'filet')} RG ${n2(o.ep || 0.7)} w ${o.pointille ? '[2 2.4] 0 d ' : ''}${n2(x1)} ${n2(y1)} m ${n2(x2)} ${n2(y2)} l S${o.pointille ? ' [] 0 d' : ''}`); }
  filet(y, o = {}) { this.trait(o.x1 == null ? MARGE : o.x1, y, o.x2 == null ? MARGE + UTILE : o.x2, y, o); }
  disque(cx, cy, r, o = {}) {
    const k = r * 0.5523, a = n2;
    const gs = o.gs || (o.opacite ? 'Voile' : '');
    this.p.ops.push((gs ? `/${gs} gs ` : '') + (o.fond ? rgb(o.fond) + ' rg ' : '') + (o.bord ? `${rgb(o.bord)} RG ${n2(o.ep || 0.8)} w ` : '') +
      `${a(cx + r)} ${a(cy)} m ${a(cx + r)} ${a(cy + k)} ${a(cx + k)} ${a(cy + r)} ${a(cx)} ${a(cy + r)} c ${a(cx - k)} ${a(cy + r)} ${a(cx - r)} ${a(cy + k)} ${a(cx - r)} ${a(cy)} c ${a(cx - r)} ${a(cy - k)} ${a(cx - k)} ${a(cy - r)} ${a(cx)} ${a(cy - r)} c ${a(cx + k)} ${a(cy - r)} ${a(cx + r)} ${a(cy - k)} ${a(cx + r)} ${a(cy)} c h ${o.fond && o.bord ? 'B' : o.fond ? 'f' : 'S'}` + (gs ? ' /Plein gs' : ''));
  }
  etoile(cx, cy, r, couleur = 'etoile') {
    let s = '';
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; s += `${n2(cx + q * Math.cos(a))} ${n2(cy + q * Math.sin(a))} ${i ? 'l' : 'm'} `; }
    this.p.ops.push(`${rgb(couleur)} rg ${s}h f`);
  }
  /* Contour fermé passant par des points [x, y]. gs : état graphique nommé (transparence), remis à « Plein » ensuite. */
  polygone(points, o = {}) {
    if (points.length < 3) return;
    let s = '';
    points.forEach((q, i) => { s += `${n2(q[0])} ${n2(q[1])} ${i ? 'l' : 'm'} `; });
    this.p.ops.push((o.gs ? `/${o.gs} gs ` : '') + (o.fond ? rgb(o.fond) + ' rg ' : '') + (o.bord ? `${rgb(o.bord)} RG ${n2(o.ep || 0.8)} w 1 j ` : '') + s + 'h ' + (o.fond && o.bord ? 'B' : o.fond ? 'f' : 'S') + (o.bord ? ' 0 j' : '') + (o.gs ? ' /Plein gs' : ''));
  }
  /* Bouton de lecture : disque clair, triangle nuit. */
  lecture(cx, cy, r) {
    this.disque(cx, cy, r + 2.5, { fond: 'nuit', gs: 'Ombre' });
    this.disque(cx, cy, r, { fond: 'blanc' });
    const t = r * 0.44;
    this.polygone([[cx - t * 0.72, cy + t], [cx - t * 0.72, cy - t], [cx + t * 1.1, cy]], { fond: 'nuit' });
  }
  /* Pastille cliquable : texte centré dans un arrondi. Rend sa largeur. */
  bouton(s, x, y, o = {}) {
    const taille = o.taille || 10.5, h = o.h || 34, t = fr(s), l = o.l || this.mesure(t, { police: 'demi', taille }) + (o.marge == null ? 36 : o.marge * 2);
    this.arrondi(x, y, l, h, h / 2, o.contour ? { fond: o.fond || 'blanc', bord: o.contour, ep: 1 } : { fond: o.fond || 'nuit' });
    this.texte(t, x + l / 2, y + h / 2 - taille * 0.34, { police: 'demi', taille, couleur: o.couleur || (o.contour ? 'nuit' : 'blanc'), centre: true });
    if (o.lien) this.lien(x, y, l, h, o.lien);
    return l;
  }
  coche(x, y, t, couleur = 'azur') { this.p.ops.push(`${rgb(couleur)} RG ${n2(t * 0.16)} w 1 J 1 j ${n2(x)} ${n2(y + t * 0.5)} m ${n2(x + t * 0.36)} ${n2(y + t * 0.14)} l ${n2(x + t)} ${n2(y + t * 0.86)} l S 0 J 0 j`); }
  image(nom, x, y, w, h, o = {}) {
    let ops = 'q ';
    if (o.rayon) ops += this.cheminArrondi(x, y, w, h, o.rayon) + ' W n ';
    this.p.ops.push(ops + `${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(y)} cm /${nom} Do Q`);
  }
  logo(x, centreY, w, couleur = 'signature') {
    // Une seule échelle pour la porte et les lettres. La même couleur s’applique au trait et au remplissage.
    const e = w / this.G.logo.l, facteur = e.toFixed(6), teinte = rgb(couleur);
    const y = centreY - this.G.logo.h * e / 2;
    this.p.ops.push(`q ${teinte} rg ${teinte} RG ${facteur} 0 0 ${facteur} ${n2(x)} ${n2(y)} cm /Logo Do Q`);
  }
  agence(x, y, w, clair = false) { const g = this.G.images.gravelin, h = (w * g.h) / g.l; this.image(clair ? 'AgenceClair' : 'AgenceNuit', x, y, w, h); return h; }

  /* ---------- habillage des pages intérieures ---------- */
  entete() {
    const h = 108 * 176 / 1259; // Hauteur typographique historique, indépendante des proportions du logo.
    this.logo(MARGE, HAUTEUR - 44 - h / 2, 108);
    this.texte(this.titreCourant || '', MARGE + UTILE, HAUTEUR - 44 - h + 4.5, { police: 'note', taille: 9, couleur: 'grisClair', droite: true });
    this.y = HAUTEUR - 44 - h - 42;
  }
  /* Ouverture de rubrique, comme sur le site : un mot en italique léger, puis le titre en Instrument Serif. */
  rubrique(surtitre, titre, o = {}) {
    this.texte(fr(surtitre), MARGE, this.y - 9, { police: 'note', taille: 11, couleur: 'azur' });
    this.y -= 22;
    const taille = o.taille || 31;
    for (const l of this.couper(fr(titre), { police: 'serif', taille }, o.largeur || UTILE)) { this.texte(l, MARGE, this.y - taille * 0.78, { police: 'serif', taille, couleur: 'nuit' }); this.y -= taille * 1.06; }
    this.y -= o.apres == null ? 16 : o.apres;
  }
  intertitre(s, o = {}) { this.place(40); this.texte(fr(s), o.x == null ? MARGE : o.x, this.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' }); this.y -= 22; }
  note(s, o = {}) {
    const style = { police: 'note', taille: 8.6, interligne: 12.6, couleur: 'gris', ...o };
    const h = this.hauteur(s, { ...style, largeur: style.largeur || UTILE - ((style.x == null ? MARGE : style.x) - MARGE) });
    // une note tient avec son bloc : elle peut descendre jusqu'au filet du pied de page plutôt que d'ouvrir une page pour une ligne
    if (this.y - h < BAS && this.y - h >= 54) style.coule = false;
    return this.paragraphe(s, style);
  }
  puces(liste, x, w, o = {}) {
    for (const t of liste) {
      const h = this.hauteur(t, { largeur: w - 16, ...o });
      this.place(h + 5);
      if (o.coche) this.coche(x, this.y - 10.5, 7.5, o.coche === true ? 'azur' : o.coche); else this.disque(x + 3, this.y - 6.8, 1.9, { fond: 'azur' });
      this.paragraphe(t, { x: x + 16, largeur: w - 16, coule: false, ...o });
      this.y -= 5;
    }
  }
  /* Tableau : colonnes { titre, largeur, droite?, police? }, lignes de cellules (texte ou { t, police, couleur }). */
  tableau(colonnes, lignes, o = {}) {
    const total = colonnes.reduce((s, c) => s + c.largeur, 0), x0 = o.x == null ? MARGE : o.x, taille = o.taille || 9.2;
    let hl = o.hauteur || 24;
    const xs = []; let cx = x0; for (const c of colonnes) { xs.push(cx); cx += c.largeur; }
    const double = lignes.some((l) => (l.cellules || l).some((v) => v && typeof v === 'object' && v.sous));
    const cellule = (i, v, yy, extra = {}) => {
      const c = colonnes[i], t = v && typeof v === 'object' ? v : { t: v };
      const opt = { taille, tnum: !!c.droite, couleur: 'texte', police: c.police || 'texte', ...extra, ...(t.police ? { police: t.police } : {}), ...(t.couleur ? { couleur: t.couleur } : {}) };
      let s = fr(t.t == null ? '' : t.t);
      const max = c.largeur - (c.droite ? 4 : 10);
      // un nom de rue un peu long s'écrit d'abord plus petit ; il n'est coupé que s'il ne tient toujours pas
      while (opt.taille > 7.8 && this.mesure(s, opt) > max) opt.taille = Math.round((opt.taille - 0.2) * 10) / 10;
      if (this.mesure(s, opt) > max) { while (s.length > 2 && this.mesure(s + '…', opt) > max) s = s.slice(0, -1); s = s.replace(/[\s,]+$/, '') + '…'; }
      if (c.droite) this.texte(s, xs[i] + c.largeur - 2, yy, { ...opt, droite: true }); else this.texte(s, xs[i] + (i ? 4 : 0), yy, opt);
    };
    const tete = () => {
      colonnes.forEach((c, i) => cellule(i, c.titre, this.y - 11, { police: 'demi', taille: 8.2, couleur: 'gris', tnum: false }));
      this.y -= 18; this.trait(x0, this.y, x0 + total, this.y, { couleur: 'nuit', ep: 0.9 });
    };
    if (double) hl += 11;
    this.place(18 + hl * Math.min(3, lignes.length + 1));
    tete();
    lignes.forEach((l, k) => {
      if (this.y - hl < BAS) { this.page(); this.entete(); tete(); }
      if (l.fond) this.rect(x0 - 6, this.y - hl, total + 12, hl, { fond: l.fond });
      const yy = this.y - hl / 2 - taille * 0.34 + (double ? 5.5 : 0);
      (l.cellules || l).forEach((v, i) => {
        cellule(i, v, yy, l.fond ? { police: 'demi', couleur: 'nuit' } : {});
        if (v && typeof v === 'object' && v.sous) cellule(i, { t: v.sous, police: 'texte', couleur: 'gris' }, yy - 12, { taille: 8.2 });
      });
      this.y -= hl;
      if (!l.fond || k === lignes.length - 1) this.trait(x0, this.y, x0 + total, this.y);
    });
  }
}

/* ---------------------------------------------------------------------------------------------------------------
   Les données, mises au propre : libellés, trois prix, net vendeur
   --------------------------------------------------------------------------------------------------------------- */
/* Les biens qui ne se calculent pas en ligne : de quoi dépend leur valeur, et ce qui se regarde avec le vendeur. */
const AUTRES = {
  commerce: {
    valeur: 'Un fonds de commerce ne se calcule pas en ligne. Sa valeur dépend du chiffre d’affaires, du bail, de l’emplacement et du matériel.',
    visite: ['Les trois derniers bilans et le chiffre d’affaires.', 'Le bail commercial, son loyer et sa date de renouvellement.', 'L’emplacement, le passage et la concurrence autour.', 'Le matériel, l’agencement et les travaux à prévoir.', 'Les fonds comparables cédés dans le secteur.'],
  },
  murs: {
    valeur: 'Des murs commerciaux ne se calculent pas en ligne. Leur valeur dépend du bail en cours, du loyer, de l’emplacement et de l’état des locaux.',
    visite: ['Le bail en cours, le loyer et les charges.', 'L’emplacement, la vitrine et le passage.', 'L’état des locaux et les travaux à prévoir.', 'Les documents utiles à la vente, des diagnostics à la taxe foncière.', 'Les murs comparables vendus dans le secteur.'],
  },
  immeuble: {
    valeur: 'Un immeuble ne se calcule pas en ligne. Sa valeur dépend des loyers, de l’état de chaque lot, de la toiture et de l’emplacement.',
    visite: ['Chaque lot, sa surface, son état et son loyer.', 'La toiture, la façade, les parties communes et les compteurs.', 'Les baux en cours, les charges et la taxe foncière.', 'Les diagnostics et les travaux à prévoir.', 'Les immeubles comparables vendus dans le secteur.'],
  },
  terrain: {
    valeur: 'Un terrain ne se calcule pas en ligne. Sa valeur dépend de ce que l’urbanisme permet d’y construire, de la surface, de l’accès et des réseaux.',
    visite: ['Ce que le plan local d’urbanisme permet d’y construire.', 'La surface réelle, les limites et l’accès.', 'L’eau, l’électricité et l’assainissement.', 'La pente, le sol et l’exposition.', 'Les terrains comparables vendus dans le secteur.'],
  },
  autre: {
    valeur: 'Un bien comme le vôtre ne se calcule pas en ligne. Sa valeur dépend de l’emplacement, de l’état et de ce qu’on peut en faire.',
    visite: ['L’emplacement et l’accès.', 'L’état réel du bien et les travaux à prévoir.', 'Les documents utiles à la vente.', 'Ce qui se vend de comparable dans le secteur.'],
  },
};

function preparer(d) {
  const b = d.bien || {}, est = d.estimation || {};
  const maison = b.type === 'maison', appart = b.type === 'appartement';
  const x = {
    avis: d.genre === 'avis', reference: d.reference || '', date: String(d.date || new Date().toISOString()).slice(0, 10),
    client: d.client || {}, bien: b, marche: d.marche || {}, ventes: d.ventes || [], enVente: d.en_vente || [], est,
    maison, appart, autre: !maison && !appart, sorte: !maison && !appart ? String(b.autre_type || 'autre') : '',
    nomBien: maison ? 'maison' : appart ? 'appartement' : 'bien',
    typeBien: b.type_libelle || (maison ? 'Maison' : appart ? 'Appartement' : 'Bien'),
    forces: d.forces || [], reserves: d.reserves || [], justification: d.justification || '', notes: b.notes || d.notes || '',
    strategie: d.strategie || [], photos: d.photos || [],
    conseiller: { nom: 'Shawez Ali', role: 'Agent immobilier', tel: '07 67 57 92 28', email: 'shawez@gravelin-immo.com', agence: 'GRAVELIN IMMO', adresse: '30 rue Bannelier, 21000 Dijon', site: 'shawez-immo.com', ...(d.conseiller || {}) },
    avisGoogle: d.avis_google || null,
    // ce qui donne envie d'appeler : la vue du ciel de l'adresse, les créneaux libres, la réponse sur le délai de vente,
    // et ce que seul l'agent peut fournir (avis de clients, message filmé, garantie, acheteurs en recherche)
    vue: d.vue && d.vue.octets ? d.vue : null,
    creneaux: Array.isArray(d.creneaux) ? d.creneaux.filter((k) => k && k.debut && k.jour && k.heure).slice(0, 3) : [],
    delai: String(b.delai_cle || ''), contenu: d.contenu || {}, agendaRelie: d.agenda === 'relie',
    // estimation préparée par l'agent, sans formulaire en ligne : ni questionnaire ni espace du vendeur à citer
    parAgent: d.origine === 'agent',
  };
  const tel = x.conseiller.tel.replace(/\D/g, '').slice(1), ref = x.reference ? ' ' + x.reference : '';
  x.liens = {
    tel: 'tel:+33' + tel,
    whatsapp: `https://wa.me/33${tel}?text=${encodeURIComponent(x.avis ? `Bonjour Shawez, j'ai reçu mon avis de valeur${ref} et je souhaite en parler.` : `Bonjour Shawez, j'ai reçu mon estimation${ref} et je souhaite fixer la visite.`)}`,
    rdv: (d.liens && d.liens.rdv) || `https://${x.conseiller.site}/visite/`,
  };
  x.nomClient = [x.client.civilite, x.client.prenom, x.client.nom].filter(Boolean).join(' ');
  x.resume = [b.surface ? b.surface + NB + 'm²' : '', b.pieces ? pluriel(b.pieces, 'pièce', 'pièces') : ''].filter(Boolean).join(', ');
  x.titre = x.avis ? 'Avis de valeur' : 'Estimation';
  // les trois prix : ceux de l'agent pour un avis de valeur ; sinon le haut, le centre et le bas de la fourchette calculée
  const p = d.prix || {};
  if (p.marche || p.presentation || p.plancher) x.prix = { presentation: p.presentation || null, marche: p.marche || null, plancher: p.plancher || null };
  else if (est.fourchette && est.bas && est.haut) {
    const centre = b.surface && est.prix_m2 ? arrondi(est.prix_m2 * b.surface) : arrondi((est.bas + est.haut) / 2);
    x.prix = { presentation: est.haut, marche: Math.min(est.haut, Math.max(est.bas, centre)), plancher: est.bas };
    x.marge = Math.round(((est.haut - est.bas) / (est.haut + est.bas)) * 100);
  } else x.prix = null;
  if (x.prix) {
    x.bas = x.prix.plancher || x.prix.marche; x.haut = x.prix.presentation || x.prix.marche;
  }
  return x;
}

/* ---------------------------------------------------------------------------------------------------------------
   Les pages
   --------------------------------------------------------------------------------------------------------------- */
/* Le fondu de la vue du ciel dans la couverture : part de la photo qui reste visible, du haut vers le bas de l'image.
   Le haut reste sombre sous les logos, le milieu est clair (c'est là que se pose le repère « Chez vous »), le bas se fond
   dans la nuit sous le titre. La photo et le contour de la parcelle sont dessinés entiers, puis le fond de la couverture
   revient par-dessus à travers ce masque : ils s'effacent ensemble, sans raccord. Un lecteur de PDF qui ignorerait le
   masque montrerait la couverture de toujours. */
const FONDU_VUE = [[0, 0.38], [0.14, 0.42], [0.24, 0.48], [0.30, 0.66], [0.36, 0.90], [0.50, 0.94], [0.57, 0.86], [0.625, 0.52], [0.675, 0.20], [0.74, 0.07], [0.84, 0.02], [1, 0]];
export const REPERE_VUE = [0.5, 0.46];        // où l'adresse se place dans l'image (de 0 à 1 depuis le coin haut gauche)
function masqueVue(n = 128) {
  const o = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); let k = 1;
    while (k < FONDU_VUE.length - 1 && FONDU_VUE[k][0] < t) k++;
    const [t0, a0] = FONDU_VUE[k - 1], [t1, a1] = FONDU_VUE[k];
    o[i] = Math.round(255 * (1 - (a0 + ((a1 - a0) * (t - t0)) / (t1 - t0 || 1))));      // clair = le fond revient
  }
  return o;
}
function vueCouverture(D, x) {
  const v = x.vue, h = (LARGEUR * v.h) / v.l, y0 = HAUTEUR - h;
  D.p.ops.push(`q ${n2(LARGEUR)} 0 0 ${n2(h)} 0 ${n2(y0)} cm /Vue Do Q`);
  const px = (u) => u * LARGEUR, py = (w) => y0 + (1 - w) * h;
  const point = Array.isArray(v.point) ? v.point : REPERE_VUE;
  let cx = px(point[0]), cy = py(point[1]), haut = null;
  if (v.parcelle && Array.isArray(v.parcelle.anneaux)) {
    D.p.ops.push(`q 0 ${n2(y0)} ${n2(LARGEUR)} ${n2(h)} re W n`);
    let sx = 0, sy = 0, n = 0, top = -Infinity;
    for (const a of v.parcelle.anneaux) {
      const pts = a.map((q) => [px(q[0]), py(q[1])]);
      D.polygone(pts, { fond: 'blanc', gs: 'Teinte' });
      D.polygone(pts, { bord: 'ciel', ep: 5.5, gs: 'Halo' });
      D.polygone(pts, { bord: 'blanc', ep: 1.5 });
      for (const q of pts) { sx += q[0]; sy += q[1]; n++; top = Math.max(top, q[1]); }
    }
    D.p.ops.push('Q');
    // l'étiquette se pose au-dessus de la parcelle, sans cacher le toit ; hors de la zone claire, elle revient à l'adresse
    if (n && sx / n > 70 && sx / n < LARGEUR - 70 && top > y0 + h * 0.40 && top < y0 + h * 0.70) { cx = sx / n; cy = top; haut = top + 5; }
  }
  D.p.ops.push(`q /FonduVue gs 0 ${n2(y0)} ${n2(LARGEUR)} ${n2(h)} re W n ${n2(LARGEUR)} 0 0 ${n2(HAUTEUR)} 0 0 cm /Couverture Do Q`);
  if (haut == null) {
    D.disque(cx, cy, 7, { fond: 'nuit', gs: 'Ombre' });
    D.disque(cx, cy, 5.2, { fond: 'blanc' });
    D.disque(cx, cy, 2.5, { fond: 'azur' });
    haut = cy + 12;
  }
  const t = fr('Chez vous'), lt = D.mesure(t, { police: 'demi', taille: 9.5 }) + 24;
  D.polygone([[cx - 5.5, haut + 6], [cx + 5.5, haut + 6], [cx, haut]], { fond: 'blanc' });
  D.arrondi(cx - lt / 2, haut + 5, lt, 21, 10.5, { fond: 'blanc' });
  D.texte(t, cx, haut + 11.8, { police: 'demi', taille: 9.5, couleur: 'nuit', centre: true });
  D.texte(fr(`Photo aérienne : ${v.source || 'IGN'}`), LARGEUR - MARGE, y0 + h * 0.40, { police: 'note', taille: 6.8, couleur: 'blanc', droite: true });
}

function couverture(D, x) {
  D.page('image');
  D.image('Couverture', 0, 0, LARGEUR, HAUTEUR);
  if (x.vue) vueCouverture(D, x);
  const piedAgence = HAUTEUR - 52 - 22 - 2;
  const hauteurAgence = D.agence(MARGE + UTILE - 104, piedAgence, 104, true);
  D.logo(MARGE, piedAgence + hauteurAgence / 2, 158, 'blanc');
  let y = 652;
  D.texte(x.avis ? 'Avis de valeur' : fr('Estimation de votre bien'), MARGE, y, { police: 'note', taille: 14, couleur: 'ciel' });
  y -= 62;
  const titre = fr(x.autre ? 'Votre bien,' : `Votre ${x.nomBien},`);
  let taille = 60; while (taille > 40 && D.mesure(titre, { police: 'serif', taille }) > UTILE - 20) taille -= 2;
  D.texte(titre, MARGE - 2, y, { police: 'serif', taille, couleur: 'blanc' });
  // le mot fort, en capitales grasses dans une pastille blanche : la signature du site
  const mot = 'AU JUSTE PRIX', tm = 19, lm = D.mesure(mot, { police: 'gras', taille: tm, esp: 0.3 });
  y -= 62;
  D.arrondi(MARGE, y, lm + 44, 40, 20, { fond: 'blanc' });
  D.texte(mot, MARGE + 22, y + 13.4, { police: 'gras', taille: tm, couleur: 'nuit', esp: 0.3 });
  y -= 44;
  const adresse = String(x.bien.adresse || x.bien.commune || '');
  const m = adresse.match(/^(.*?)[,\s]+(\d{5}\s+.+)$/);
  const lignesAdresse = m ? [m[1], m[2]] : [adresse];
  for (const l of D.couper(fr(lignesAdresse[0]), { police: 'demi', taille: 14.5 }, 215)) { D.texte(l, MARGE, y, { police: 'demi', taille: 14.5, couleur: 'blanc' }); y -= 19; }
  if (lignesAdresse[1]) { D.texte(fr(lignesAdresse[1]), MARGE, y, { taille: 12.5, couleur: 'nuitTexte' }); y -= 19; }
  y -= 4;
  const detail = [x.typeBien, x.resume].filter(Boolean).join(' de ').replace(/ de (\d)/, ' de $1');
  for (const l of D.couper(fr(detail), { taille: 11.5 }, 205)) { D.texte(l, MARGE, y, { taille: 11.5, couleur: 'nuitGris' }); y -= 16; }

  // bloc du bas, à gauche du portrait
  let yb = 262;
  const ligne = (etiquette, valeur) => {
    if (!valeur) return;
    D.texte(etiquette, MARGE, yb, { police: 'note', taille: 9.5, couleur: 'nuitGris' });
    yb -= 16;
    for (const l of D.couper(fr(valeur), { police: 'demi', taille: 12 }, 190)) { D.texte(l, MARGE, yb, { police: 'demi', taille: 12, couleur: 'blanc' }); yb -= 15.5; }
    yb -= 12;
  };
  ligne(x.avis ? 'Préparé pour' : 'Préparée pour', x.nomClient);
  ligne('Le', dateLongue(x.date));
  ligne('Référence', x.reference);
  D.trait(MARGE, 104, MARGE + 150, 104, { couleur: 'nuitFilet', ep: 0.8 });
  D.texte(fr(`${x.conseiller.nom}, agent immobilier`), MARGE, 84, { police: 'demi', taille: 11, couleur: 'blanc' });
  D.texte(x.conseiller.tel, MARGE, 67, { taille: 10.5, couleur: 'nuitTexte', lien: 'tel:+33' + x.conseiller.tel.replace(/\D/g, '').slice(1) });
  D.texte(x.conseiller.email, MARGE, 51, { taille: 10.5, couleur: 'nuitTexte', lien: 'mailto:' + x.conseiller.email });
}

function pageBien(D, x) {
  const b = x.bien;
  D.page(); D.entete();
  D.rubrique('Votre bien', x.avis ? `Votre ${x.nomBien}, pièce par pièce` : 'Ce que vous m’avez décrit');
  if (!x.avis) { D.paragraphe(`Cette estimation part de ${x.parAgent ? 'ce que vous m’avez dit de votre bien' : 'vos réponses au questionnaire'}. Je vérifie chaque point avec vous pendant la visite.`, { couleur: 'texte', largeur: 400 }); D.y -= 14; }
  const lignes = [];
  const add = (k, v) => { if (v !== '' && v != null && v !== false) lignes.push([k, String(v)]); };
  add('Adresse', b.adresse);
  add('Type de bien', x.typeBien);
  add(x.autre ? 'Surface' : 'Surface habitable', b.surface ? b.surface + ' m²' : '');
  add('Pièces', b.pieces ? pluriel(b.pieces, 'pièce', 'pièces').replace(NB, ' ') + (b.chambres != null && b.chambres !== '' ? `, dont ${pluriel(b.chambres, 'chambre', 'chambres').replace(NB, ' ')}` : '') : '');
  if (x.appart) add('Étage', b.etage == null || b.etage === '' ? '' : (b.etage === 0 ? 'Rez-de-chaussée' : b.etage + (b.etage === 1 ? 'er' : 'e') + ' étage') + (b.etages_immeuble ? `, immeuble de ${pluriel(b.etages_immeuble, 'étage', 'étages').replace(NB, ' ')}` : ''));
  if (x.maison) { add('Terrain', b.terrain != null && b.terrain !== '' ? nombre(b.terrain) + ' m²' : ''); add('Niveaux', b.niveaux); }
  add('Époque de construction', b.epoque);
  add('État général', b.etat);
  add(x.avis ? 'Équipements' : 'Atouts déclarés', (b.atouts || []).join(', '));
  const cad = x.vue && x.vue.parcelle && x.vue.parcelle.section && x.vue.parcelle.numero ? x.vue.parcelle : null;
  if (cad) add('Au cadastre', `Section ${cad.section}, parcelle ${cad.numero}${cad.contenance ? `, ${nombre(cad.contenance)} m²` : ''}`);
  for (const l of b.lignes || []) if (Array.isArray(l)) add(l[0], l[1]);
  if (!x.avis) { add('Votre projet de vente', b.delai); add('Le prix que vous avez en tête', b.prix_ideal ? euros(b.prix_ideal) : ''); }
  D.filet(D.y, { couleur: 'nuit', ep: 0.9 });
  for (const [k, v] of lignes) {
    const lv = D.couper(fr(v), { police: 'demi', taille: 10.5 }, UTILE - 190), h = Math.max(1, lv.length) * 15 + 13;
    D.place(h);
    D.texte(fr(k), MARGE, D.y - 19, { couleur: 'gris' });
    lv.forEach((t, i) => D.texte(t, MARGE + 190, D.y - 19 - i * 15, { police: 'demi', couleur: 'nuit' }));
    D.y -= h; D.filet(D.y);
  }
  if (x.vue) {
    D.y -= 10;
    const ecartTerrain = cad && cad.contenance && x.maison && b.terrain > 0 && Math.abs(cad.contenance - b.terrain) / b.terrain > 0.1;
    D.note((cad ? 'Parcelle repérée à votre adresse sur le plan cadastral. ' : '') +
      (ecartTerrain ? 'Sa surface diffère du terrain que vous m’avez décrit : votre propriété tient peut-être sur plusieurs parcelles, on le regarde ensemble. ' : cad ? 'Je vérifie ses limites avec vous sur place. ' : '') +
      `Photo aérienne de la couverture : ${x.vue.source || 'IGN'}${cad ? ' ; parcelle : cadastre (DGFiP)' : ''}. ${x.vue.licence || 'Licence Ouverte 2.0'}.`);
    D.y += 6;
  }
  D.y -= 26;
  if (x.notes) {
    D.intertitre('Ce que j’ai vu sur place');
    D.paragraphe(x.notes, { interligne: 16.5 });
  } else if (!x.avis) {
    const t = x.autre
      ? 'Un bien comme le vôtre se juge sur pièces et sur place. Je regarde le dossier avec vous avant de parler de prix.'
      : (x.maison ? 'La lumière, le plan, les finitions, les travaux déjà faits, l’état de la toiture, le terrain.' : 'La lumière, la vue, le plan, les finitions, les travaux déjà faits, l’état de l’immeuble.') +
        ' Ce sont eux qui déplacent un prix de plusieurs milliers d’euros, dans un sens ou dans l’autre. Je les regarde sur place, avec vous.';
    const h = D.hauteur(t, { largeur: UTILE - 44, interligne: 16 }) + 58;
    D.place(h);
    D.arrondi(MARGE, D.y - h, UTILE, h, 12, { fond: 'brume' });
    D.texte(fr(x.autre ? 'Ce qu’un formulaire ne dit pas' : 'Ce qu’un calcul ne voit pas'), MARGE + 22, D.y - 28, { police: 'serif', taille: 17, couleur: 'nuit' });
    const y0 = D.y; D.y -= 40;
    D.paragraphe(t, { x: MARGE + 22, largeur: UTILE - 44, interligne: 16, coule: false });
    D.y = y0 - h - 10;
  }
}

function pagesPhotos(D, x) {
  if (!x.photos.length) return;
  D.page(); D.entete();
  D.rubrique('Les photos', 'Le bien en images');
  const parLigne = 2, gout = 12, w = (UTILE - gout * (parLigne - 1)) / parLigne, h = w * 0.68;
  x.photos.forEach((ph, i) => {
    const col = i % parLigne;
    if (col === 0) { if (D.y - h - (ph.legende ? 18 : 6) < BAS) { D.page(); D.entete(); } }
    const xi = MARGE + col * (w + gout), yi = D.y - h;
    // l'image remplit sa case sans être déformée : on la recadre au centre
    const ri = ph.l / ph.h, rc = w / h;
    let iw = w, ih = h, ix = xi, iy = yi;
    if (ri > rc) { iw = h * ri; ix = xi - (iw - w) / 2; } else { ih = w / ri; iy = yi - (ih - h) / 2; }
    D.p.ops.push(`q ${D.cheminArrondi(xi, yi, w, h, 8)} W n ${n2(iw)} 0 0 ${n2(ih)} ${n2(ix)} ${n2(iy)} cm /${ph.res} Do Q`);
    if (ph.legende) D.texte(fr(ph.legende), xi + 2, yi - 12, { police: 'note', taille: 8.6, couleur: 'gris' });
    if (col === parLigne - 1 || i === x.photos.length - 1) D.y -= h + (x.photos.some((p) => p.legende) ? 26 : gout);
  });
}

function pageForces(D, x) {
  if (!x.forces.length && !x.reserves.length) return;
  D.page(); D.entete();
  D.rubrique('Mon regard sur le bien', 'Ses points forts, et ce qu’il faut pondérer');
  const wc = (UTILE - 30) / 2, yTop = D.y; let yFin = D.y;
  [['Les points forts', x.forces, MARGE, true], ['Les points à pondérer', x.reserves, MARGE + wc + 30, false]].forEach(([titre, liste, xc, coche]) => {
    D.y = yTop;
    D.texte(fr(titre), xc, D.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' });
    D.y -= 18; D.trait(xc, D.y, xc + wc, D.y, { couleur: 'nuit', ep: 0.9 }); D.y -= 14;
    if (liste.length) D.puces(liste, xc, wc, { coche: coche ? true : null, interligne: 15.5 }); else D.paragraphe('Rien à signaler.', { x: xc, largeur: wc, couleur: 'gris', coule: false });
    yFin = Math.min(yFin, D.y);
  });
  D.y = yFin;
}

/* Le nuage des ventes : chaque vente est un point sur l'axe des prix au m². */
function nuage(D, x, hauteur = 196) {
  const m = x.marche, tous = (m.points || []).filter((v) => v > 0).slice().sort((a, b) => a - b);
  if (tous.length < 3) return;
  const bien = x.est && x.est.prix_m2 ? x.est.prix_m2 : null;
  // les ventes très loin des autres (au-delà d'une fois et demie l'écart entre les quartiles) écraseraient le graphique :
  // elles restent comptées dans les chiffres, mais ne sont pas dessinées, et la légende le dit
  let pts = tous;
  if (m.m2_bas && m.m2_haut && m.m2_haut > m.m2_bas) {
    const ecart = (m.m2_haut - m.m2_bas) * 1.5;
    pts = tous.filter((v) => v >= m.m2_bas - ecart && v <= m.m2_haut + ecart);
    if (pts.length < 3) pts = tous;
  }
  x.horsGraphique = tous.length - pts.length;
  let min = Math.min(pts[0], bien || pts[0]), max = Math.max(pts[pts.length - 1], bien || 0);
  const amp = Math.max(200, max - min);
  const pas = [100, 200, 250, 500, 1000, 2000, 2500, 5000].find((p) => amp / p <= 6) || 5000;
  min = Math.floor((min - amp * 0.04) / pas) * pas; max = Math.ceil((max + amp * 0.04) / pas) * pas;
  D.place(hauteur + 30);
  const x0 = MARGE + 6, x1 = MARGE + UTILE - 6, yAxe = D.y - hauteur + 42, yHaut = D.y - 34;
  const px = (v) => x0 + ((v - min) / (max - min)) * (x1 - x0);
  // bande de la moitié des ventes, puis l'axe
  if (m.m2_bas && m.m2_haut) D.arrondi(px(m.m2_bas), yAxe, px(m.m2_haut) - px(m.m2_bas), yHaut - yAxe, 6, { fond: 'voileCiel' });
  D.trait(x0, yAxe, x1, yAxe, { couleur: 'filetFort', ep: 0.9 });
  for (let v = min; v <= max + 1; v += pas) {
    D.trait(px(v), yAxe, px(v), yAxe - 4, { couleur: 'filetFort', ep: 0.9 });
    D.texte(nombre(v) + NB + '€', px(v), yAxe - 16, { taille: 8.2, couleur: 'gris', centre: true, tnum: true });
  }
  // les points, empilés quand ils se touchent
  const r = 4.1, poses = [];
  for (const v of pts) {
    const cx = px(v); let niveau = 0;
    while (poses.some((q) => q.n === niveau && Math.abs(q.x - cx) < r * 2 + 0.8)) niveau++;
    poses.push({ x: cx, n: niveau });
  }
  const maxNiveau = Math.max(1, ...poses.map((q) => q.n)), pasY = Math.min(r * 2 + 1.2, (yHaut - yAxe - 14) / (maxNiveau + 1));
  for (const q of poses) D.disque(q.x, yAxe + 9 + q.n * pasY, r, { fond: 'azurVif', opacite: true });
  if (m.m2_median) {
    const xm = px(m.m2_median), t = fr(`Médiane, ${nombre(m.m2_median)} €`), lt = D.mesure(t, { police: 'demi', taille: 8.6 });
    D.trait(xm, yAxe - 22, xm, yHaut, { couleur: 'nuit', ep: 1.1 });
    D.texte(t, Math.max(MARGE + lt / 2, Math.min(MARGE + UTILE - lt / 2, xm)), yAxe - 34, { police: 'demi', taille: 8.6, couleur: 'nuit', centre: true });
  }
  if (bien) {
    const t = fr(`Votre bien, ${nombre(bien)} € le m²`), lt = D.mesure(t, { police: 'demi', taille: 9 }) + 20;
    let xb = px(bien) - lt / 2; xb = Math.max(MARGE, Math.min(MARGE + UTILE - lt, xb));
    const yb = D.y - 20;
    D.trait(px(bien), yAxe, px(bien), yb, { couleur: 'repere', ep: 1.2, pointille: true });
    D.arrondi(xb, yb, lt, 20, 10, { fond: 'repere' });
    D.texte(t, xb + lt / 2, yb + 6.4, { police: 'demi', taille: 9, couleur: 'blanc', centre: true });
    D.disque(px(bien), yAxe, 3.6, { fond: 'repere', bord: 'blanc', ep: 1.2 });
  }
  D.y -= hauteur + 4;
}

function pageMarche(D, x) {
  const m = x.marche, est = x.est;
  const redige = !!(x.avis && m.texte);
  // Aucune vente à montrer (secteur sans prix publiés, lecture en échec, rien autour) : pas de page presque vide,
  // c'est la page du prix qui dit pourquoi. Un avis de valeur garde sa page dès que l'agent a écrit son analyse.
  if (x.autre || (!m.comparables && !redige)) return;
  D.page(); D.entete();
  D.rubrique('Le marché autour de chez vous', 'Les prix signés près de votre adresse');
  if (redige) { D.paragraphe(m.texte, { interligne: 16.5 }); D.y -= 12; }
  else D.paragraphe('Je pars des ventes signées chez le notaire et publiées par l’État. Ce sont des prix payés, pas des prix d’annonce.', { largeur: 410 });
  D.y -= 14;
  if (!m.comparables) { for (const s of m.sources || []) D.note(s); return; }
  const assez = m.comparables >= 5 && m.m2_median;
  const tuiles = [
    [String(m.comparables), m.comparables > 1 ? 'ventes comparables étudiées' : 'vente comparable étudiée'],
    [distance(m.rayon || 0), 'autour de votre adresse'],
    assez ? [nombre(m.m2_median) + NB + '€', 'prix médian au m²'] : ['', 'trop peu de ventes pour une médiane'],
  ];
  const tw = (UTILE - 24) / 3, th = 84;
  tuiles.forEach(([v, l], i) => {
    const xi = MARGE + i * (tw + 12);
    D.arrondi(xi, D.y - th, tw, th, 12, i === 2 && assez ? { fond: 'nuit' } : { fond: 'brume' });
    if (v) D.texte(v, xi + 16, D.y - 44, { police: 'gras', taille: 25, couleur: i === 2 && assez ? 'blanc' : 'nuit', tnum: true });
    for (const [k, ll] of D.couper(fr(l), { taille: 9.2 }, tw - 30).entries()) D.texte(ll, xi + 16, D.y - (v ? 62 : 38) - k * 12, { taille: 9.2, couleur: i === 2 && assez ? 'nuitTexte' : 'gris' });
  });
  D.y -= th + 22;
  const annees = m.annees && m.annees.length ? [m.annees[0], m.annees[m.annees.length - 1]] : null;
  if ((m.points || []).length >= 5) {
    nuage(D, x, x.avis && m.texte ? 172 : 196);
    D.paragraphe(`Chaque point est la vente ${x.maison ? 'd’une maison' : 'd’un appartement'} de surface comparable${annees ? `, signée entre ${annees[0]} et ${annees[1]}` : ''}, à moins de ${distance(m.rayon || 0)} de votre adresse. ` +
      (assez && m.m2_bas && m.m2_haut ? `La bande claire contient la moitié des ventes, entre ${nombre(m.m2_bas)} et ${nombre(m.m2_haut)} € le m². Le trait foncé marque la médiane. ` : '') +
      (est.fourchette && est.prix_m2 ? 'Le repère bleu situe votre bien, une fois pris en compte ce que vous m’avez décrit.' : '') +
      (x.horsGraphique ? ` ${x.horsGraphique > 1 ? `${x.horsGraphique} ventes très éloignées des autres ne sont pas dessinées` : 'Une vente très éloignée des autres n’est pas dessinée'}, pour garder le graphique lisible.` : ''), { interligne: 16 });
    D.y -= 10;
  } else if (!assez) {
    D.paragraphe(`Il n’y a eu que ${pluriel(m.comparables, 'vente comparable', 'ventes comparables')} autour de votre adresse. C’est trop peu pour en tirer un prix par le calcul. Elles sont listées page suivante, à titre d’information.`, { interligne: 16 });
    D.y -= 10;
  }
  const parAnnee = (m.par_annee || []).filter((a) => a && a.annee && a.ventes);
  if (parAnnee.length >= 2) {
    D.y -= 6; D.intertitre('Année par année');
    const n = Math.min(4, parAnnee.length), gout = 12, w = (UTILE - gout * (n - 1)) / n, h = 58;
    D.place(h + 12);
    parAnnee.slice(-n).forEach((a, i) => {
      const xi = MARGE + i * (w + gout);
      D.arrondi(xi, D.y - h, w, h, 10, { fond: 'blanc', bord: 'filetFort', ep: 0.9 });
      D.texte(String(a.annee), xi + 14, D.y - 23, { police: 'note', taille: 10, couleur: 'azur' });
      D.texte(a.m2_median ? fr(`${nombre(a.m2_median)} € le m²`) : fr('trop peu de ventes'), xi + 14, D.y - 42, a.m2_median ? { police: 'demi', taille: 12.5, couleur: 'nuit', tnum: true } : { taille: 9.5, couleur: 'gris' });
      D.texte(fr(pluriel(a.ventes, 'vente', 'ventes')), xi + w - 14, D.y - 23, { taille: 9, couleur: 'gris', droite: true, tnum: true });
    });
    D.y -= h + 10;
    // la première et la dernière année sont souvent incomplètes : on dit de quand à quand vont les ventes publiées
    const periode = m.donnees_depuis && m.donnees_du ? ` Les ventes publiées vont de ${moisAnnee(m.donnees_depuis)} à ${moisAnnee(m.donnees_du)}.` : '';
    D.note(`Prix médian des ventes comparables signées chaque année.${periode} Sur peu de ventes, l’écart d’une année à l’autre ne fait pas une tendance.`);
    D.y -= 8;
  }
  for (const s of m.sources || []) D.note(s);
  D.note(`Source : base DVF, Demandes de valeurs foncières (DGFiP, Etalab), Licence Ouverte 2.0.${m.donnees_du ? ` Dernière vente publiée : ${moisAnnee(m.donnees_du)}.` : ''}`);
}

function pageVentes(D, x) {
  const m = x.marche, b = x.bien;
  if (x.autre || (!x.ventes.length && !x.enVente.length)) return;
  if (x.ventes.length) {
    D.page(); D.entete();
    D.rubrique('Les ventes comparables', x.avis ? 'Les biens vendus qui ressemblent au vôtre' : 'Celles qui ressemblent le plus à votre bien');
    const avecSource = x.ventes.some((v) => v.source), avecTerrain = x.maison && x.ventes.some((v) => v.terrain);
    const cols = [{ titre: 'Date', largeur: 62 }, { titre: 'Rue', largeur: 0 }, { titre: 'Surface', largeur: 48, droite: true }, { titre: 'Pièces', largeur: 38, droite: true }];
    if (avecTerrain) cols.push({ titre: 'Terrain', largeur: 52, droite: true });
    cols.push({ titre: 'Prix de vente', largeur: 74, droite: true }, { titre: 'Prix au m²', largeur: 60, droite: true });
    if (avecSource) cols.push({ titre: 'Source', largeur: 40 }); else cols.push({ titre: 'Distance', largeur: 54, droite: true });
    cols[1].largeur = UTILE - cols.reduce((s, c) => s + c.largeur, 0);
    const rue = (v) => [v.voie, v.commune && v.commune !== b.commune ? v.commune : ''].filter(Boolean).join(', ') || v.commune || '';
    const ligneBien = [{ t: 'Votre bien' }, { t: String(b.adresse || '').replace(/^\d+\s*(bis|ter|quater)?[,\s]*/i, '').replace(/[,\s]+\d{5}\s+.*$/, '') }, b.surface ? b.surface + ' m²' : '', b.pieces ? String(b.pieces) : ''];
    if (avecTerrain) ligneBien.push(b.terrain ? nombre(b.terrain) + ' m²' : '');
    ligneBien.push('', '', '');
    const lignes = [{ cellules: ligneBien, fond: 'brume' }];
    for (const v of x.ventes) {
      const l = [{ t: moisCourt(v.mois), couleur: 'gris' }, rue(v), v.surface ? v.surface + ' m²' : '', v.pieces ? String(v.pieces) : ''];
      if (avecTerrain) l.push(v.terrain ? nombre(v.terrain) + ' m²' : '');
      l.push({ t: v.prix ? euros(v.prix) : '', police: 'demi', couleur: 'nuit' }, v.prix_m2 ? euros(v.prix_m2) : '');
      l.push(avecSource ? { t: v.source || '', couleur: 'gris' } : (v.distance != null ? distance(v.distance) : ''));
      lignes.push(l);
    }
    D.tableau(cols, lignes, { hauteur: 27, taille: 9.6 });
    D.y -= 16;
    const n = x.ventes.length;
    D.note((m.comparables > n ? `${n > 1 ? `Ces ${n} ventes sont` : 'Cette vente est'} ${n > 1 ? 'les plus proches' : 'la plus proche'} de votre bien par la distance, la surface et la date, parmi les ${m.comparables} ventes étudiées. ` : '') +
      'Ventes signées devant notaire, publiées par la DGFiP dans la base DVF. L’État ne publie pas les numéros de rue.');
    if (n < 5) { D.y -= 6; D.note('Moins de cinq ventes comparables : elles sont données à titre d’information et ne suffisent pas à fixer un prix.', { couleur: 'alerte' }); }
  }
  if (x.enVente.length) {
    if (!x.ventes.length || D.y < 300) { D.page(); D.entete(); } else D.y -= 26;
    D.rubrique('La concurrence', 'Les biens en vente en ce moment', { taille: x.ventes.length ? 24 : 31 });
    const avecTerrain = x.maison && x.enVente.some((v) => v.terrain);
    const cols = [{ titre: 'Bien', largeur: 0 }, { titre: 'Surface', largeur: 50, droite: true }, { titre: 'Pièces', largeur: 40, droite: true }];
    if (avecTerrain) cols.push({ titre: 'Terrain', largeur: 54, droite: true });
    cols.push({ titre: 'Prix affiché', largeur: 78, droite: true }, { titre: 'Prix au m²', largeur: 64, droite: true });
    cols[0].largeur = UTILE - cols.reduce((s, c) => s + c.largeur, 0);
    D.tableau(cols, x.enVente.map((v) => {
      const l = [{ t: v.libelle || '', police: 'demi', couleur: 'nuit', sous: [v.commune, v.source].filter(Boolean).join('. ') }, v.surface ? v.surface + ' m²' : '', v.pieces ? String(v.pieces) : ''];
      if (avecTerrain) l.push(v.terrain ? nombre(v.terrain) + ' m²' : '');
      l.push({ t: v.prix ? euros(v.prix) : '', police: 'demi', couleur: 'nuit' }, v.prix_m2 ? euros(v.prix_m2) : v.prix && v.surface ? euros(v.prix / v.surface) : '');
      return l;
    }), { taille: 9.6 });
    D.y -= 14;
    D.note('Prix affichés dans les annonces, honoraires inclus. Un prix affiché n’est pas un prix signé : il se négocie.');
  }
}

function pagePrix(D, x) {
  const b = x.bien, est = x.est, p = x.prix;
  D.page(); D.entete();
  D.rubrique(x.avis ? 'L’avis de valeur' : 'L’estimation', `Ce que vaut votre ${x.nomBien} aujourd’hui`);
  if (!p) {
    const nb = est.comparables || x.marche.comparables || 0;
    const an = (est.annees || x.marche.annees || [])[0], depuis = an ? ` depuis ${an}` : '';
    const t = x.autre
      ? `${AUTRES[x.sorte] ? AUTRES[x.sorte].valeur : AUTRES.autre.valeur} J’étudie votre dossier moi-même et je vous appelle pour en parler.`
      : est.raison === 'sans_dvf'
        ? 'Dans votre secteur, l’État ne publie pas les prix des ventes. C’est le cas en Alsace, en Moselle et à Mayotte. Sans ces prix signés, un chiffre calculé ne vaudrait rien. J’étudie votre bien moi-même et je vous appelle.'
        : est.raison === 'donnees_indisponibles' || est.raison === 'donnees_absentes'
          ? 'Les ventes publiées pour votre commune n’ont pas pu être lues aujourd’hui, et je ne vous donne pas un chiffre sans elles. Je reprends le calcul moi-même et je vous appelle avec une première fourchette.'
          : est.raison === 'peu_de_ventes' && nb > 0
            ? `Il n’y a eu que ${pluriel(nb, 'vente comparable', 'ventes comparables')} autour de votre adresse${depuis}. Un chiffre tiré de si peu de ventes vous induirait en erreur, alors je ne vous en donne pas. J’étudie votre bien moi-même et je vous appelle.`
            : est.raison === 'peu_de_ventes'
              ? `Aucune vente comparable n’a été publiée autour de votre adresse${depuis}. Un chiffre sans vente derrière ne vaudrait rien, alors je ne vous en donne pas. J’étudie votre bien moi-même et je vous appelle.`
              : 'Les ventes publiées autour de votre adresse ne suffisent pas pour un chiffre fiable, alors je ne vous en donne pas aujourd’hui. J’étudie votre bien moi-même et je vous appelle.';
    const h = D.hauteur(t, { largeur: UTILE - 52, taille: 12, interligne: 18.5 }) + 96;
    D.arrondi(MARGE, D.y - h, UTILE, h, 16, { fond: 'nuit' });
    D.texte(fr('Pas de chiffre au hasard'), MARGE + 26, D.y - 44, { police: 'serif', taille: 25, couleur: 'blanc' });
    const y0 = D.y; D.y -= 66;
    D.paragraphe(t, { x: MARGE + 26, largeur: UTILE - 52, taille: 12, interligne: 18.5, couleur: 'nuitTexte', coule: false });
    D.y = y0 - h - 26;
    D.paragraphe('La visite d’estimation est offerte et sans engagement. Vous repartez avec un avis de valeur écrit, fondé sur les ventes du secteur et sur ce que j’aurai vu chez vous.', { largeur: 420, interligne: 16 });
    // ce que la visite apporte, pour que la page ne s'arrête pas sur un refus
    D.y -= 22; D.intertitre(x.sorte === 'commerce' ? 'Ce que je regarde avec vous' : 'Ce que je regarde pendant la visite');
    D.puces(x.autre ? (AUTRES[x.sorte] || AUTRES.autre).visite : [
      'La lumière, la vue et le plan, pièce par pièce.',
      'L’état réel du bien et les travaux à prévoir.',
      x.maison ? 'Le terrain, la toiture, la façade et les dépendances.' : 'L’immeuble, ses parties communes, les charges et les travaux votés.',
      'Les documents utiles à la vente, des diagnostics à la taxe foncière.',
      'Ce qui se vend autour de chez vous en ce moment, et à quel prix.',
    ], MARGE, 430, { interligne: 16 });
    return;
  }
  // la fourchette, en grand
  const hb = 132;
  D.arrondi(MARGE, D.y - hb, UTILE, hb, 16, { fond: 'nuit' });
  D.texte(fr(x.avis ? 'Fourchette de valeur' : 'Fourchette estimée'), MARGE + 26, D.y - 34, { police: 'note', taille: 11, couleur: 'ciel' });
  const tb = euros(x.bas), th = euros(x.haut);
  let tp = 40; while (tp > 26 && D.mesure(tb, { police: 'gras', taille: tp, tnum: true }) + D.mesure(th, { police: 'gras', taille: tp, tnum: true }) + 52 > UTILE - 52) tp -= 2;
  let cx = MARGE + 26;
  cx += D.texte(tb, cx, D.y - 82, { police: 'gras', taille: tp, couleur: 'blanc', tnum: true });
  cx += 12 + D.texte('à', cx + 12, D.y - 82, { police: 'serif', taille: tp * 0.8, couleur: 'ciel' }) + 12;
  D.texte(th, cx, D.y - 82, { police: 'gras', taille: tp, couleur: 'blanc', tnum: true });
  if (b.surface) D.texte(fr(`Soit ${nombre(x.bas / b.surface)} à ${nombre(x.haut / b.surface)} € le m², pour ${b.surface} m².`), MARGE + 26, D.y - 108, { taille: 10.5, couleur: 'nuitTexte' });
  D.texte(fr(`Au ${dateLongue(x.date)}`), MARGE + UTILE - 26, D.y - 34, { police: 'note', taille: 9.5, couleur: 'nuitGris', droite: true });
  D.y -= hb + 20;

  // les trois prix
  const trois = [
    ['Prix de présentation', p.presentation, 'Celui qu’on affiche au départ. Il laisse une marge de discussion sans faire fuir les acheteurs.'],
    ['Prix de marché', p.marche, 'Celui auquel un bien comme le vôtre se signe aujourd’hui.'],
    ['Prix plancher', p.plancher, 'En dessous, mieux vaut attendre ou revoir le projet.'],
  ].filter((t) => t[1]);
  if (trois.length) {
    const gout = 12, tw = (UTILE - gout * (trois.length - 1)) / trois.length;
    const hTexte = Math.max(...trois.map((t) => D.couper(fr(t[2]), { taille: 8.8 }, tw - 32).length)) * 12.4;
    const hc = 112 + hTexte;
    D.place(hc + 10);
    trois.forEach(([titre, prix, explication], i) => {
      const xi = MARGE + i * (tw + gout), fort = titre === 'Prix de marché';
      D.arrondi(xi, D.y - hc, tw, hc, 14, fort ? { fond: 'voileCiel', bord: 'azur', ep: 1.1 } : { fond: 'blanc', bord: 'filetFort', ep: 0.9 });
      D.texte(fr(titre), xi + 16, D.y - 24, { police: 'note', taille: 10.5, couleur: fort ? 'azur' : 'gris' });
      D.texte(euros(prix), xi + 16, D.y - 52, { police: 'gras', taille: 20, couleur: 'nuit', tnum: true });
      if (b.surface) D.texte(fr(`${nombre(prix / b.surface)} € le m²`), xi + 16, D.y - 69, { taille: 9.4, couleur: 'texte', tnum: true });
      const h = honoraires(prix);
      if (h) {
        D.trait(xi + 16, D.y - 79, xi + tw - 16, D.y - 79, { couleur: fort ? 'filetFort' : 'filet' });
        D.texte(fr('Net vendeur'), xi + 16, D.y - 94, { taille: 9, couleur: 'gris' });
        D.texte(euros(prix - h.montant), xi + tw - 16, D.y - 94, { police: 'demi', taille: 10.5, couleur: 'nuit', droite: true, tnum: true });
      }
      D.couper(fr(explication), { taille: 8.8 }, tw - 32).forEach((l, k) => D.texte(l, xi + 16, D.y - 112 - k * 12.4, { taille: 8.8, couleur: 'gris' }));
    });
    D.y -= hc + 12;
    D.note('Net vendeur : prix affiché, honoraires de l’agence déduits selon le barème publié sur shawez-immo.com/honoraires. Ils ne sont dus que si la vente se réalise.' +
      (x.avis ? '' : ' Fourchette établie sans visite, à partir de vos réponses et des ventes publiées : elle se précise sur place.'));
    D.y -= 14;
  }
  if (x.justification) { D.intertitre('Pourquoi ce prix'); D.paragraphe(x.justification, { interligne: 16.5 }); D.y -= 10; }
  // d'où vient le chiffre (à gauche) ; le prix que le vendeur a en tête et la portée du document (à droite)
  const calcul = !x.avis && est.fourchette && est.m2_quartier && b.surface;
  const encadres = [];
  if (b.prix_ideal && p.marche) {
    const ecart = b.prix_ideal - p.marche, pct = Math.round((Math.abs(ecart) / p.marche) * 100);
    if (pct >= 3) encadres.push(['Le prix que vous avez en tête', `Vous pensez à ${euros(b.prix_ideal)}. C’est ${pct} % ${ecart > 0 ? 'au-dessus' : 'en dessous'} du prix de marché estimé, soit ${euros(Math.abs(ecart))} d’écart. ` +
      (ecart > 0 ? 'La visite peut en justifier une partie : on regarde ensemble ce qui fait la différence.' : 'Votre bien vaut peut-être plus que vous ne le pensez : on le vérifie sur place.')]);
  }
  const lg = calcul ? (encadres.length ? 286 : 330) : 0, xd = calcul ? MARGE + lg + 24 : MARGE, ld = calcul ? UTILE - lg - 24 : UTILE;
  const yTop = D.y; let yGauche = D.y;
  if (calcul) {
    D.texte(fr('Comment ce prix est calculé'), MARGE, D.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' });
    D.y -= 22;
    const lignes = [[`Prix médian des ${est.comparables} ventes comparables`, `${nombre(est.m2_quartier)} € le m²`]];
    for (const a of est.ajustements || []) lignes.push([a.libelle, `${a.pct > 0 ? '+' : '−'}${NB}${Math.abs(a.pct)} %`]);
    lignes.push([`Votre bien, pour ${b.surface} m²`, `${nombre(est.prix_m2)} € le m²`, true]);
    for (const [k, v, fort] of lignes) {
      D.texte(fr(k), MARGE, D.y - 14, { police: fort ? 'demi' : 'texte', taille: 10, couleur: fort ? 'nuit' : 'texte' });
      D.texte(fr(v), MARGE + lg, D.y - 14, { police: fort ? 'demi' : 'texte', taille: 10, couleur: fort ? 'nuit' : 'texte', droite: true, tnum: true });
      D.y -= 20.5; D.trait(MARGE, D.y, MARGE + lg, D.y, fort ? { couleur: 'nuit', ep: 0.9 } : {});
    }
    D.y -= 10;
    if (x.marge) D.paragraphe(`La fourchette va de ${x.marge} % en dessous à ${x.marge} % au-dessus de ce prix. Plus les ventes du secteur se ressemblent, plus elle est étroite.`, { largeur: lg, couleur: 'gris', taille: 9.2, interligne: 13.8, coule: false });
    yGauche = D.y;
  }
  D.y = yTop;
  for (const [titre, texte] of encadres) {
    const h = D.hauteur(texte, { largeur: ld - 32, taille: 9.6, interligne: 14.2 }) + 50;
    if (!calcul) D.place(h + 10);
    D.arrondi(xd, D.y - h, ld, h, 12, { fond: 'brume' });
    D.texte(fr(titre), xd + 16, D.y - 25, { police: 'serif', taille: 15.5, couleur: 'nuit' });
    const y0 = D.y; D.y -= 36;
    D.paragraphe(texte, { x: xd + 16, largeur: ld - 32, taille: 9.6, interligne: 14.2, couleur: 'texte', coule: false });
    D.y = y0 - h - 10;
  }
  D.y = Math.min(D.y, yGauche);
}

function pageSuite(D, x) {
  D.page(); D.entete();
  if (x.avis && x.strategie.length) {
    D.rubrique('La stratégie de vente', 'Vendre au bon prix, en trois points');
    x.strategie.slice(0, 3).forEach((s, i) => {
      const h = D.hauteur(s.texte || '', { largeur: UTILE - 70, interligne: 16 }) + 34;
      D.place(h + 14);
      D.filet(D.y, { couleur: 'nuit', ep: 0.9 });
      D.texte(String(i + 1), MARGE, D.y - 40, { police: 'serif', taille: 38, couleur: 'azur' });
      D.texte(fr(s.titre || ''), MARGE + 70, D.y - 26, { police: 'demi', taille: 12.5, couleur: 'nuit' });
      const y0 = D.y; D.y -= 36;
      D.paragraphe(s.texte || '', { x: MARGE + 70, interligne: 16, coule: false });
      D.y = Math.min(D.y, y0 - h) - 14;
    });
    D.y -= 10;
    D.intertitre('La prochaine étape : le mandat exclusif');
    D.paragraphe('Je travaille en exclusivité. C’est ce qui me permet d’engager le film, les photos et tout mon temps sur votre bien, et de tenir un seul prix face aux acheteurs. Nous fixons ensemble le prix d’affichage et les conditions, puis je lance la mise en vente.', { interligne: 16 });
    return;
  }
  D.rubrique('La suite', 'De cette estimation à la vente');
  D.paragraphe('Rien ne vous engage. Voici comment les choses se passent si vous décidez d’avancer.', { largeur: 400 });
  D.y -= 16;
  // un fonds de commerce se vend dans la discrétion : ni film ni annonce à l'adresse, les chiffres après engagement signé
  const commerce = x.sorte === 'commerce', lieu = x.autre ? 'sur place' : 'chez vous';
  const etapes = [
    ['Je vous appelle', 'Dans le quart d’heure en journée, sinon le lendemain à 9 h. On fait le point sur votre projet et sur ce que cette estimation ne dit pas.'],
    ['La visite d’estimation', `Offerte et sans engagement, sous 48 heures si vous le souhaitez. Comptez trois quarts d’heure ${lieu}.`],
    ['L’avis de valeur écrit', commerce
      ? 'Dans les 24 heures qui suivent la visite, avec le prix, les cessions comparables et ce qui se vend en ce moment.'
      : 'Dans les 24 heures qui suivent la visite, avec le prix affiné, les ventes comparables et les biens en concurrence.'],
    ['Le mandat exclusif', commerce
      ? 'Nous fixons ensemble le prix et la stratégie. Je travaille en exclusivité, c’est ce qui me permet d’y mettre tout mon temps et de garder la vente discrète.'
      : 'Nous fixons ensemble le prix et la stratégie. Je travaille en exclusivité, c’est ce qui me permet d’engager le film, les photos et tout mon temps sur votre bien.'],
    ['La mise en vente, jusqu’à la signature', commerce
      ? 'Chaque acheteur signe un engagement de confidentialité avant de recevoir vos chiffres. Un compte rendu le soir même après chaque visite, puis le suivi jusqu’à la signature.'
      : 'Film, photos et drone par Robin et Jason, annonce sur les grands portails et sur mes réseaux. Un compte rendu le soir même après chaque visite, puis le suivi chez le notaire.'],
  ];
  etapes.forEach(([titre, texte], i) => {
    const h = Math.max(46, D.hauteur(texte, { largeur: UTILE - 56, interligne: 15.5 }) + 30);
    D.place(h + 6);
    D.disque(MARGE + 15, D.y - 17, 15, i === 0 ? { fond: 'nuit' } : { fond: 'blanc', bord: 'filetFort', ep: 1 });
    D.texte(String(i + 1), MARGE + 15, D.y - 21.4, { police: 'demi', taille: 12.5, couleur: i === 0 ? 'blanc' : 'nuit', centre: true });
    if (i < etapes.length - 1) D.trait(MARGE + 15, D.y - 34, MARGE + 15, D.y - h - 2, { couleur: 'filetFort', ep: 1 });
    D.texte(fr(titre), MARGE + 50, D.y - 14, { police: 'demi', taille: 12, couleur: 'nuit' });
    const y0 = D.y; D.y -= 22;
    D.paragraphe(texte, { x: MARGE + 50, largeur: UTILE - 56, interligne: 15.5, coule: false });
    D.y = y0 - h - 6;
  });
  D.y -= 10;
  if (blocCalendrier(D, x) || x.parAgent) return;
  const t = `Cette estimation, vos documents et l’avancement de votre dossier vous attendent dans votre espace, sur ${x.conseiller.site}/mon-espace.`;
  const h = D.hauteur(t, { largeur: UTILE - 44, interligne: 16 }) + 30;
  D.place(h + 4);
  D.arrondi(MARGE, D.y - h, UTILE, h, 12, { fond: 'brume' });
  D.lien(MARGE, D.y - h, UTILE, h, `https://${x.conseiller.site}/mon-espace/`);
  const y0 = D.y; D.y -= 15;
  D.paragraphe(t, { x: MARGE + 22, largeur: UTILE - 44, interligne: 16, couleur: 'nuit', coule: false });
  D.y = y0 - h - 10;
}

function pageAgent(D, x) {
  const c = x.conseiller, g = x.avisGoogle;
  D.page(); D.entete();
  D.rubrique('Votre agent immobilier', 'Un seul interlocuteur, jusqu’à la signature');
  // carte : portrait à gauche, coordonnées à droite
  const hc = 236, wp = 198;
  D.arrondi(MARGE, D.y - hc, UTILE, hc, 16, { fond: 'nuit' });
  D.image('Portrait', MARGE, D.y - hc, wp, hc, { rayon: 16 });
  const xt = MARGE + wp + 26, lt = UTILE - wp - 50;
  D.texte(c.nom, xt, D.y - 50, { police: 'serif', taille: 34, couleur: 'blanc' });
  D.texte(fr(`${c.role} à Dijon, chez ${c.agence}`), xt, D.y - 70, { taille: 10.5, couleur: 'nuitTexte' });
  let yc = D.y - 100;
  if (g && g.note && g.nombre) {
    for (let i = 0; i < 5; i++) D.etoile(xt + 6 + i * 14.5, yc + 3.6, 6);
    D.texte(fr(`${String(g.note.toFixed ? g.note.toFixed(1) : g.note).replace('.', ',')}/5 sur ${g.nombre} avis Google`), xt + 80, yc, { police: 'demi', taille: 10.5, couleur: 'blanc' });
    if (g.releve) { yc -= 14; D.texte(fr(`Relevé du ${dateLongue(g.releve)}`), xt + 80, yc, { police: 'note', taille: 8.6, couleur: 'nuitGris' }); }
    yc -= 26;
  }
  D.trait(xt, yc + 10, xt + lt, yc + 10, { couleur: 'nuitFilet', ep: 0.8 });
  yc -= 14;
  D.texte(c.tel, xt, yc, { police: 'gras', taille: 19, couleur: 'blanc', tnum: true, lien: 'tel:+33' + c.tel.replace(/\D/g, '').slice(1) });
  yc -= 20;
  D.texte(c.email, xt, yc, { taille: 10.5, couleur: 'nuitTexte', lien: 'mailto:' + c.email });
  yc -= 16;
  D.texte(fr(`${c.agence}, ${c.adresse}`), xt, yc, { taille: 10.5, couleur: 'nuitTexte' });
  // le message filmé de l'agent, quand il existe : un bouton de lecture dans la carte
  const film = x.contenu.message_video;
  if (film && film.lien) {
    const tf = fr(`Mon message pour vous${film.duree ? `, ${film.duree}` : ''}`), lf = D.mesure(tf, { police: 'demi', taille: 10 }) + 52, yf = D.y - hc + 18;
    D.arrondi(xt, yf, lf, 30, 15, { fond: 'blanc' });
    D.polygone([[xt + 16, yf + 21], [xt + 16, yf + 9], [xt + 26, yf + 15]], { fond: 'nuit' });
    D.texte(tf, xt + 36, yf + 11.4, { police: 'demi', taille: 10, couleur: 'nuit' });
    D.lien(xt, yf, lf, 30, film.lien);
  }
  D.y -= hc + 22;

  const commerce = x.sorte === 'commerce';
  const points = [
    'Vous me parlez directement, du premier appel à la remise des clés.',
    commerce ? 'Le prix repose sur vos chiffres et sur les cessions comparables, et je vous montre lesquelles.' : 'Le prix repose sur les ventes signées autour de chez vous, et je vous montre lesquelles.',
    commerce ? 'Vos chiffres ne partent qu’après un engagement de confidentialité signé par l’acheteur.' : 'Votre bien est filmé, photographié et vu du ciel par Robin et Jason, mon équipe.',
    'Après chaque visite, vous avez un compte rendu le soir même dans votre espace en ligne.',
  ];
  if (!blocAvis(D, x)) { D.puces(points, MARGE, UTILE - 40, { coche: true, interligne: 16, couleur: 'nuit' }); D.y -= 14; }
  const legal = `${x.avis ? 'Cet avis de valeur est' : 'Cette estimation est'} une indication établie le ${dateLongue(x.date)} à partir des informations communiquées${x.avis ? ', de la visite' : ''} et des ventes publiées. ` +
    `${x.avis ? 'Il' : 'Elle'} ne constitue pas une expertise immobilière et n’engage pas sur un prix de vente. ` +
    'Shawez Ali, agent commercial en immobilier immatriculé au RSAC de Dijon sous le n° 843 345 380, agit pour le compte de GRAVELIN IMMO, SAS au capital de 800 €, RCS Dijon 822 940 789, 30 rue Bannelier, 21000 Dijon, ' +
    'titulaire de la carte professionnelle « Transaction sur immeubles et fonds de commerce » n° CPI 2102 2016 000 014 831 délivrée par la CCI de Côte-d’Or.';
  const hl = D.hauteur(legal, { police: 'texte', taille: 7.6, interligne: 11, largeur: UTILE });
  if (!x.avis) {
    const tb = fr('Choisir un créneau'), lb = D.mesure(tb, { police: 'demi', taille: 10.5 }) + 36, lt = UTILE - 48 - lb - 22;
    const texte = `Offerte et sans engagement, trois quarts d’heure ${x.autre ? 'sur place' : 'chez vous'}, au moment qui vous arrange. Appelez-moi au ${c.tel}, ou choisissez votre créneau en ligne.`;
    const hv = D.hauteur(texte, { largeur: lt, taille: 10, interligne: 15 }) + 64;
    // le bloc de la visite et la mention légale restent ensemble : jamais une dernière page pour la mention seule
    if (D.y - hv - 12 - hl < 54) { D.page(); D.entete(); }
    D.arrondi(MARGE, D.y - hv, UTILE, hv, 14, { fond: 'brume' });
    D.texte(fr('On fixe la visite ?'), MARGE + 24, D.y - 36, { police: 'serif', taille: 23, couleur: 'nuit' });
    const xb = MARGE + UTILE - 24 - lb, yb = D.y - hv / 2 - 17;
    D.arrondi(xb, yb, lb, 34, 17, { fond: 'nuit' });
    D.texte(tb, xb + lb / 2, yb + 12.6, { police: 'demi', taille: 10.5, couleur: 'blanc', centre: true });
    D.lien(xb, yb, lb, 34, x.liens.rdv);
    const y0 = D.y; D.y -= 46;
    D.paragraphe(texte, { x: MARGE + 24, largeur: lt, taille: 10, interligne: 15, coule: false });
    D.y = y0;
    D.y -= hv + 12;
  }
  // la mention tient avec sa page : elle peut descendre jusqu'au filet du pied de page plutôt que d'ouvrir une page pour elle seule
  if (D.y - hl < 54) { D.page(); D.entete(); }
  D.y = Math.max(54 + hl, Math.min(D.y, BAS + hl + 4));
  D.paragraphe(legal, { taille: 7.6, interligne: 11, couleur: 'grisClair', coule: false });
}

/* ---------------------------------------------------------------------------------------------------------------
   Les pages qui donnent envie d'appeler : la visite, les films, le suivi
   --------------------------------------------------------------------------------------------------------------- */
const REGARDE = (x) => (x.autre ? (AUTRES[x.sorte] || AUTRES.autre).visite : [
  'La lumière, la vue et le plan, pièce par pièce.',
  'L’état réel du bien et les travaux à prévoir.',
  x.maison ? 'Le terrain, la toiture, la façade et les dépendances.' : 'L’immeuble, ses parties communes, les charges et les travaux votés.',
  'Les documents utiles à la vente, des diagnostics à la taxe foncière.',
  'Ce qui se vend autour de chez vous en ce moment, et à quel prix.',
]);
const avecCreneau = (lien, debut) => lien + (lien.includes('?') ? '&' : '?') + 'h=' + encodeURIComponent(debut);

/* Juste après le prix : l'écart de la fourchette en euros, ce que la visite regarde, et de quoi la fixer d'un toucher. */
function pageVisite(D, x) {
  if (x.avis) return;
  const c = x.conseiller, lieu = x.autre ? 'sur place' : 'chez vous';
  const ecart = x.prix && x.haut > x.bas ? x.haut - x.bas : 0;
  D.page(); D.entete();
  D.rubrique('La visite d’estimation', ecart ? `Où se place votre ${x.nomBien} ?` : 'Le prix juste se décide sur place');
  if (ecart) {
    const hb = 146;
    D.arrondi(MARGE, D.y - hb, UTILE, hb, 16, { fond: 'nuit' });
    const le = D.texte(euros(ecart), MARGE + 26, D.y - 62, { police: 'gras', taille: 46, couleur: 'blanc', tnum: true });
    D.texte(fr('d’écart'), MARGE + 26 + le + 12, D.y - 62, { police: 'serif', taille: 31, couleur: 'ciel' });
    D.texte(fr('entre le bas et le haut de votre fourchette.'), MARGE + 26, D.y - 86, { taille: 12, couleur: 'nuitTexte' });
    D.trait(MARGE + 26, D.y - 103, MARGE + UTILE - 26, D.y - 103, { couleur: 'nuitFilet', ep: 0.8 });
    D.texte(fr(`Trois quarts d’heure ${lieu} suffisent pour savoir où vous êtes.`), MARGE + 26, D.y - 126, { police: 'demi', taille: 12.5, couleur: 'blanc' });
    D.y -= hb + 28;
  } else {
    D.paragraphe(`Un chiffre sérieux demande de voir le bien. La visite est offerte et sans engagement : trois quarts d’heure ${lieu}, et votre avis de valeur écrit arrive dans les 24 heures.`, { largeur: 430, interligne: 16 });
    D.y -= 22;
  }
  // à gauche, ce que la visite regarde ; à droite, les créneaux libres
  const lg = 250, xd = MARGE + lg + 28, ld = UTILE - lg - 28, yTop = D.y, cr = x.creneaux;
  D.texte(fr(ecart ? 'Ce que je regarde, et qui déplace le prix' : 'Ce que je regarde avec vous'), MARGE, D.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' });
  D.y -= 28;
  D.puces(REGARDE(x), MARGE, lg, { coche: true, interligne: 15.5, coule: false });
  const yGauche = D.y;
  const hc = cr.length ? 62 + cr.length * 42 + 40 : 152;
  D.arrondi(xd, yTop - hc, ld, hc, 16, { fond: 'brume' });
  D.texte(fr(cr.length ? 'Mes prochains créneaux' : 'On fixe la visite ?'), xd + 20, yTop - 34, { police: 'serif', taille: 20, couleur: 'nuit' });
  if (cr.length) {
    D.texte(fr('Touchez celui qui vous arrange.'), xd + 20, yTop - 51, { taille: 9.4, couleur: 'gris' });
    let yc = yTop - 62;
    for (const k of cr) {
      yc -= 42;
      D.arrondi(xd + 14, yc, ld - 28, 35, 17.5, { fond: 'blanc', bord: 'filetFort', ep: 0.9 });
      D.texte(fr(majuscule(k.jour)), xd + 32, yc + 12.6, { police: 'demi', taille: 10.5, couleur: 'nuit' });
      D.texte(fr(k.heure), xd + ld - 32, yc + 12.6, { police: 'demi', taille: 10.5, couleur: 'azur', droite: true, tnum: true });
      D.lien(xd + 14, yc, ld - 28, 35, avecCreneau(x.liens.rdv, k.debut));
    }
    D.texte(fr('Un autre moment ?'), xd + 20, yTop - hc + 17, { taille: 9.2, couleur: 'gris' });
    D.texte(fr('Voir tous les créneaux'), xd + ld - 20, yTop - hc + 17, { police: 'demi', taille: 9.2, couleur: 'azur', droite: true, lien: x.liens.rdv });
  } else {
    D.y = yTop - 46;
    D.paragraphe(`Offerte et sans engagement, au moment qui vous arrange. Vous choisissez le créneau, je vous appelle pour le confirmer.`, { x: xd + 20, largeur: ld - 40, taille: 9.6, interligne: 14.2, coule: false });
    D.bouton('Choisir un créneau', xd + 20, yTop - hc + 18, { lien: x.liens.rdv });
  }
  D.y = Math.min(yGauche, yTop - hc) - 20;
  // appeler ou écrire, d'un toucher
  const lb = (UTILE - 12) / 2;
  D.bouton(`Appeler le ${c.tel}`, MARGE, D.y - 40, { l: lb, h: 40, taille: 11.5, lien: x.liens.tel });
  D.bouton('M’écrire sur WhatsApp', MARGE + lb + 12, D.y - 40, { l: lb, h: 40, taille: 11.5, contour: 'nuit', lien: x.liens.whatsapp });
  D.y -= 40 + 14;
  D.note('La visite est offerte et sans engagement.' + (cr.length ? ` ${x.agendaRelie ? 'Créneaux libres dans mon agenda' : 'Créneaux proposés'} le ${dateLongue(x.date)} : je vous appelle pour confirmer celui que vous choisissez.` : ''));
  // les acheteurs qui cherchent ce bien en ce moment : seulement le vrai chiffre du fichier de l'agent, jamais zéro
  const a = x.contenu.acheteurs;
  if (a && a.nombre > 0 && a.texte) {
    const lt = UTILE - 118, h = Math.max(64, D.hauteur(a.texte, { largeur: lt, taille: 11, interligne: 16 }) + (a.releve ? 44 : 30));
    if (D.y - h - 14 >= BAS - 8) {
      D.y -= 14;
      D.arrondi(MARGE, D.y - h, UTILE, h, 14, { fond: 'voileCiel' });
      D.texte(String(a.nombre), MARGE + 46, D.y - h / 2 - 12, { police: 'gras', taille: 34, couleur: 'azur', centre: true, tnum: true });
      const y0 = D.y; D.y -= 14;
      D.paragraphe(a.texte, { x: MARGE + 96, largeur: lt, taille: 11, interligne: 16, couleur: 'nuit', coule: false });
      if (a.releve) D.texte(fr(`Relevé dans mon fichier d’acheteurs le ${dateLongue(a.releve)}.`), MARGE + 96, D.y - 10, { police: 'note', taille: 8.4, couleur: 'gris' });
      D.y = y0 - h;
    }
  }
}

/* Les films de biens du même genre : une image par film, qui ouvre le film d'un toucher. */
const FILMS_DU_BIEN = { maison: ['v2', 'v34', 'v7'], appartement: ['v18', 'v21', 'v35'], studio: ['v3', 'v21', 'v35'], autre: ['v38', 'v2', 'v35'] };
function filmsPour(G, x) {
  if (x.sorte === 'commerce') return [];      // un fonds se vend dans la discrétion : ni film ni annonce à l'adresse
  const genre = x.maison ? 'maison' : x.appart ? (x.bien.surface > 0 && x.bien.surface <= 45 ? 'studio' : 'appartement') : 'autre';
  return FILMS_DU_BIEN[genre].map((id) => (G.films || []).find((f) => f.id === id)).filter((f) => f && G.images[f.image])
    .map((f) => ({ ...f, ...G.images[f.image], res: 'Film' + f.id.replace(/\W/g, ''), lien: `https://${x.conseiller.site}${f.lien}` }));
}
function pageFilms(D, x) {
  const films = x.films || [];
  if (films.length < 2) return;
  D.page(); D.entete();
  D.rubrique('Votre bien, en film', x.maison ? 'Voilà ce que devient une maison comme la vôtre' : x.appart ? 'Voilà ce que devient un appartement comme le vôtre' : 'Chaque bien que je vends a son film');
  D.paragraphe('Chaque bien que je vends a son film, tourné et monté par mon équipe. Touchez une image pour le regarder.', { largeur: 420 });
  D.y -= 16;
  // deux façons de vendre, côte à côte (le tableau de l'accueil du site) : mesuré d'abord, les images prennent la place qui reste
  const lignes = [
    ['Les photos', 'Prises au téléphone.', 'Photos professionnelles, par Robin et Jason.'],
    ['Le film', 'Pas de film, pas de vue du ciel.', x.appart ? 'Un film de visite, tourné et monté.' : 'Un film de visite monté, et le drone.'],
    ['La diffusion', 'Une annonce sur un portail.', 'Leboncoin, SeLoger, Bien’ici, et mes réseaux : Instagram, TikTok, YouTube, LinkedIn.'],
    ['Le prix', 'Fixé sans les ventes du quartier.', 'Fondé sur les ventes réellement signées.'],
    ['Le suivi', 'Vous relancez pour avoir des nouvelles.', 'Un compte rendu le soir même, après chaque visite.'],
  ];
  const c0 = 82, c1 = (UTILE - c0) / 2 - 8, x1 = MARGE + c0, x2 = x1 + c1 + 4, c2 = UTILE - c0 - c1 - 4, st = { taille: 9.4, interligne: 13 };
  const hauteurs = lignes.map((l) => Math.max(D.couper(fr(l[1]), st, c1 - 16).length, D.couper(fr(l[2]), { ...st, police: 'demi' }, c2 - 28).length) * 13 + 13);
  const total = 30 + hauteurs.reduce((s, v) => s + v, 0) + 6;
  const n = films.length, gout = 14, w = (UTILE - gout * (n - 1)) / n, h = Math.max(170, Math.min(250, (w * 16) / 9, D.y - BAS - total - 58));
  films.forEach((f, i) => {
    const xi = MARGE + i * (w + gout), yi = D.y - h, hi = (w * f.h) / f.l;
    D.p.ops.push(`q ${D.cheminArrondi(xi, yi, w, h, 14)} W n ${n2(w)} 0 0 ${n2(hi)} ${n2(xi)} ${n2(yi - (hi - h) / 2)} cm /${f.res} Do Q`);
    D.lecture(xi + w / 2, yi + h / 2, 18);
    D.couper(fr(f.legende), { police: 'demi', taille: 10 }, w - 6).slice(0, 2).forEach((l, k) => D.texte(l, xi + 2, yi - 17 - k * 13, { police: 'demi', taille: 10, couleur: 'nuit' }));
    D.lien(xi, yi - 34, w, h + 34, f.lien);
  });
  D.y -= h + 52;
  if (D.y - total < BAS - 6) return;
  D.arrondi(x2, D.y - total, c2, total, 14, { fond: 'voileCiel' });
  D.texte(fr('Une annonce classique'), x1, D.y - 19, { police: 'note', taille: 10, couleur: 'gris' });
  D.texte(fr('Votre bien avec moi'), x2 + 14, D.y - 19, { police: 'demi', taille: 10.5, couleur: 'nuit' });
  D.y -= 30;
  lignes.forEach((l, i) => {
    const hl = hauteurs[i];
    D.trait(MARGE, D.y, x2 - 4, D.y, {}); D.trait(x2 + 14, D.y, x2 + c2 - 14, D.y, { couleur: 'filetFort' });
    D.texte(fr(l[0]), MARGE, D.y - 17, { police: 'demi', taille: 9.4, couleur: 'nuit' });
    D.couper(fr(l[1]), st, c1 - 16).forEach((s, k) => D.texte(s, x1, D.y - 17 - k * 13, { taille: 9.4, couleur: 'gris' }));
    D.couper(fr(l[2]), { ...st, police: 'demi' }, c2 - 28).forEach((s, k) => D.texte(s, x2 + 14, D.y - 17 - k * 13, { police: 'demi', taille: 9.4, couleur: 'nuit' }));
    D.y -= hl;
  });
  D.y -= 6;
}

/* L'espace du vendeur, tel qu'il s'affiche sur un téléphone pendant les visites : mêmes mots et même ordre que la page
   /mon-espace/ (étape, prochaine étape, comptes rendus, documents). Les comptes rendus sont un exemple. */
function ecranEspace(D, x, x0, yHaut, w) {
  const h = w * 2.04, r = 26, m = 6, y0 = yHaut - h;
  D.arrondi(x0 + 3, y0 - 5, w, h, r, { fond: 'nuit', gs: 'Ombre' });
  D.arrondi(x0, y0, w, h, r, { fond: 'nuit' });
  const xe = x0 + m, ye = y0 + m, we = w - 2 * m, he = h - 2 * m, xi = xe + 13, wi = we - 26;
  D.arrondi(xe, ye, we, he, r - m, { fond: 'blanc' });
  D.arrondi(x0 + w / 2 - 24, yHaut - m - 15, 48, 10, 5, { fond: 'nuit' });
  D.p.ops.push(`q ${D.cheminArrondi(xe, ye, we, he, r - m)} W n`);
  let y = yHaut - m - 40;
  D.texte('ÉTAPE 7 SUR 10', xi, y, { police: 'demi', taille: 5.6, couleur: 'azur', esp: 0.5 });
  y -= 17; D.texte('Visites', xi, y, { taille: 13.5, couleur: 'nuit' });
  y -= 12;
  const pas = wi / 10;
  for (let i = 0; i < 10; i++) D.arrondi(xi + i * pas, y, pas - 2.6, 2.8, 1.4, { fond: i < 6 ? 'azurVif' : i === 6 ? 'nuit' : 'voile' });
  y -= 13;
  const carte = (titre, texte, o = {}) => {
    const lignes = texte ? D.couper(fr(texte), { taille: 6.9 }, wi - 20) : [], hc = 14 + (titre ? 11 : 0) + lignes.length * 9.6;
    D.arrondi(xi, y - hc, wi, hc, 7, { fond: o.fond || 'brume', bord: 'filet', ep: 0.6 });
    let yy = y - 13.5;
    if (titre) { D.texte(fr(titre), xi + 10, yy, { police: 'demi', taille: 7, couleur: 'nuit' }); yy -= 11; }
    lignes.forEach((l, k) => D.texte(l, xi + 10, yy - k * 9.6, { taille: 6.9, couleur: 'texte' }));
    y -= hc + 7;
  };
  const section = (titre, n) => {
    y -= 7; D.trait(xi, y + 9, xi + wi, y + 9, { ep: 0.5 });
    const l = D.texte(fr(titre), xi, y - 4, { police: 'demi', taille: 7.4, couleur: 'nuit' });
    if (n) D.texte(String(n), xi + l + 5, y - 4, { police: 'demi', taille: 6.6, couleur: 'azur' });
    y -= 14;
  };
  carte('Prochaine étape :', 'Après chaque visite, un compte rendu le soir même, ici.');
  // deux visites d'exemple, datées des jours qui précèdent le document
  const jour = (recul) => { const p = x.date.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] - recul)); if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() - 1); return `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
  section('Comptes rendus de visite', 2);
  carte(`Visite du ${jour(1)}`, 'Couple avec deux enfants, déjà propriétaire. Ils ont aimé le séjour et la lumière. Ils reviennent samedi avec leurs parents.', { fond: 'blanc' });
  carte(`Visite du ${jour(3)}`, 'Investisseur. Visite rapide : il compare avec deux autres biens et répond lundi.', { fond: 'blanc' });
  section('Documents de votre vente');
  for (const nom of ['Mandat', 'Diagnostics']) {
    D.arrondi(xi, y - 22, wi, 22, 7, { fond: 'blanc', bord: 'filet', ep: 0.6 });
    D.arrondi(xi + 6, y - 17, 18, 12, 3, { fond: 'voile' });
    D.texte('PDF', xi + 15, y - 13.2, { police: 'demi', taille: 4.6, couleur: 'gris', centre: true });
    D.texte(nom, xi + 30, y - 13.4, { police: 'demi', taille: 7, couleur: 'nuit' });
    y -= 27;
  }
  section('Vos photos et documents');
  D.arrondi(xi, y - 24, wi, 24, 12, { fond: 'blanc', bord: 'filetFort', ep: 0.7 });
  D.texte(fr('Ajouter des photos ou des documents'), xi + wi / 2, y - 14.4, { police: 'demi', taille: 6.8, couleur: 'nuit', centre: true });
  D.p.ops.push('Q');
  return h;
}

/* Ce que le vendeur suit lui-même, et les délais promis par écrit. */
function pageSuivi(D, x) {
  D.page(); D.entete();
  D.rubrique('Votre vente, en direct', 'Vous suivez tout sur votre téléphone');
  const wp = 196, yTop = D.y, xd = MARGE + wp + 40, ld = UTILE - wp - 40;
  const hp = ecranEspace(D, x, MARGE + 2, yTop - 4, wp);
  D.texte(fr('Votre espace en ligne, pendant les visites (exemple).'), MARGE + 2 + wp / 2, yTop - hp - 24, { police: 'note', taille: 8.2, couleur: 'gris', centre: true });
  D.y = yTop - 2;
  D.paragraphe('Chaque visite, chaque compte rendu, chaque offre et chaque document arrivent dans votre espace. Vous n’avez pas à me relancer pour savoir où en est votre vente.', { x: xd, largeur: ld, taille: 11, interligne: 17, coule: false });
  D.y -= 22;
  D.texte(fr('Ce que je vous promets, noir sur blanc'), xd, D.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' });
  D.y -= 24;
  const commerce = x.sorte === 'commerce';
  const promesses = [
    ['Dans le quart d’heure', 'Je vous rappelle après votre demande, en journée. Sinon le lendemain à 9 h.'],
    ['Sous 48 heures', `La visite d’estimation, ${x.autre ? 'sur place' : 'chez vous'}, si vous le souhaitez.`],
    ['En 24 heures', 'Votre avis de valeur écrit, après la visite.'],
    ['Le soir même', commerce ? 'Le compte rendu de chaque visite, dans votre espace.' : 'Le compte rendu de chaque visite d’acheteur, dans votre espace.'],
  ];
  for (const [quand, quoi] of promesses) {
    D.filet(D.y, { x1: xd, x2: xd + ld, couleur: 'filetFort' });
    D.texte(fr(quand), xd, D.y - 28, { police: 'serif', taille: 21, couleur: 'azur' });
    const y0 = D.y; D.y -= 37;
    D.paragraphe(quoi, { x: xd, largeur: ld, taille: 10.2, interligne: 15, coule: false });
    D.y = Math.min(D.y, y0 - 68) - 6;
  }
  D.filet(D.y, { x1: xd, x2: xd + ld, couleur: 'filetFort' });
  D.y -= 12;
  D.note('Ces délais sont mesurés sur chaque dossier, du premier appel à la signature.', { x: xd, largeur: ld, coule: false });
  D.y = Math.min(D.y, yTop - hp - 40) - 12;
  // la garantie : seulement la phrase exacte donnée par l'agent, écrite aussi dans le mandat
  const g = x.contenu.garantie;
  if (g && g.texte) {
    const h = D.hauteur(g.texte, { largeur: UTILE - 52, taille: 11.5, interligne: 17 }) + (g.titre ? 60 : 36);
    if (D.y - h >= BAS) {
      D.arrondi(MARGE, D.y - h, UTILE, h, 16, { fond: 'nuit' });
      const y0 = D.y;
      if (g.titre) { D.texte(fr(g.titre), MARGE + 26, D.y - 36, { police: 'serif', taille: 22, couleur: 'blanc' }); D.y -= 50; } else D.y -= 20;
      D.paragraphe(g.texte, { x: MARGE + 26, largeur: UTILE - 52, taille: 11.5, interligne: 17, couleur: 'nuitTexte', coule: false });
      D.y = y0 - h - 10;
      return;
    }
  }
  // sans garantie à écrire : ce que l'espace range, rubrique par rubrique (les mêmes que sur /mon-espace/)
  const tuiles = [
    ['Chaque visite', 'Le compte rendu, le soir même.'],
    ['Chaque offre', 'Son montant et ses conditions. C’est vous qui décidez.'],
    ['Chez le notaire', 'Chaque étape, du compromis à l’acte.'],
    ['Vos documents', commerce ? 'Mandat, bilans, bail : tout au même endroit.' : 'Mandat, diagnostics, avis de valeur : tout au même endroit.'],
  ];
  const gout = 10, w = (UTILE - gout * 3) / 4, ht = Math.max(...tuiles.map((u) => D.couper(fr(u[1]), { taille: 8.8 }, w - 26).length)) * 12 + 48;
  if (D.y - ht < BAS) return;
  tuiles.forEach(([titre, texte], i) => {
    const xi = MARGE + i * (w + gout);
    D.arrondi(xi, D.y - ht, w, ht, 12, { fond: 'brume' });
    D.texte(fr(titre), xi + 13, D.y - 26, { police: 'serif', taille: 15.5, couleur: 'nuit' });
    D.couper(fr(texte), { taille: 8.8 }, w - 26).forEach((l, k) => D.texte(l, xi + 13, D.y - 43 - k * 12, { taille: 8.8, couleur: 'gris' }));
  });
  D.y -= ht + 10;
}

/* Le calendrier de la vente, calculé depuis la réponse du vendeur sur son délai. Trois mois entre le compromis et l'acte :
   c'est le délai d'usage (prêt de l'acheteur, formalités du notaire). Sans réponse ou sans projet, pas de calendrier. */
function calendrier(x) {
  const p = x.date.split('-').map(Number);
  const mois = (k, annee) => { const d = new Date(Date.UTC(p[0], p[1] - 1 + k, 1)); return MOIS[d.getUTCMonth()] + (annee ? ' ' + d.getUTCFullYear() : ''); };
  const usage = 'c’est le délai d’usage, le temps du prêt de l’acheteur et des formalités du notaire';
  // un fonds de commerce se vend dans la discrétion : ni film ni annonce à l'adresse
  const commerce = x.sorte === 'commerce', preparer = commerce ? 'préparer le dossier et rencontrer les acheteurs' : 'préparer la vente, filmer et faire visiter';
  const lancement = commerce ? 'La mise en vente, dans la discrétion' : 'Photos, film et mise en vente';
  if (x.delai === '6mois') return {
    titre: 'Votre calendrier, en partant de votre date',
    texte: `Vous souhaitez vendre dans les 6 mois : l’acte se signe donc chez le notaire en ${mois(6, true)} au plus tard. Entre le compromis et l’acte, il faut compter environ trois mois, ${usage}. Votre acheteur doit donc être trouvé en ${mois(3)} au plus tard. Cela laisse trois mois pour ${preparer}.`,
    jalons: [['Cette semaine', 'La visite d’estimation'], [`${majuscule(mois(3))} au plus tard`, 'Votre acheteur est trouvé, le compromis est signé'], [`${majuscule(mois(6, true))} au plus tard`, 'L’acte chez le notaire']],
  };
  if (x.delai === 'asap') return {
    titre: 'Votre calendrier, si nous commençons cette semaine',
    texte: `Vous souhaitez vendre dès que possible. La visite d’estimation peut se faire sous 48 heures, et votre avis de valeur écrit arrive 24 heures après. La mise en vente démarre dès votre accord. À partir du compromis, comptez environ trois mois jusqu’à l’acte, ${usage} : un compromis signé en ${mois(2)} donne un acte en ${mois(5)}.`,
    jalons: [['Sous 48 heures', 'La visite d’estimation'], ['24 heures après', 'Votre avis de valeur écrit'], ['Dès votre accord', lancement], ['Trois mois après le compromis', 'L’acte chez le notaire']],
  };
  if (x.delai === 'plus6mois') return {
    titre: 'Votre calendrier : vous avez le temps, et c’est un atout',
    texte: `Vous pensez vendre dans plus de 6 mois. Une vente préparée à l’avance se présente mieux : la visite d’estimation vous dit dès maintenant ce qui vaut la peine d’être fait d’ici là, et ce qui ne changera rien au prix. Le moment venu, comptez environ trois mois entre le compromis et l’acte, ${usage}.`,
    jalons: [['Maintenant', 'La visite et l’avis de valeur'], ['D’ici la mise en vente', 'Ce qui vaut la peine d’être préparé'], ['Le moment venu', commerce ? 'La mise en vente, dans la discrétion' : 'Photos, film et annonce'], ['Trois mois après le compromis', 'L’acte chez le notaire']],
  };
  return null;
}
function blocCalendrier(D, x) {
  const cal = calendrier(x);
  if (!cal) return false;
  const n = cal.jalons.length, w = UTILE / n;
  const hTexte = D.hauteur(cal.texte, { largeur: UTILE - 44, taille: 10, interligne: 15 });
  const hJalons = Math.max(...cal.jalons.map((j) => D.couper(fr(j[1]), { taille: 8.8 }, w - 16).length)) * 11.6 + 40;
  const h = 46 + hTexte + 16 + hJalons + 12;
  if (D.y - h < BAS - 14) return false;
  D.arrondi(MARGE, D.y - h, UTILE, h, 14, { fond: 'brume' });
  D.texte(fr(cal.titre), MARGE + 22, D.y - 30, { police: 'serif', taille: 18, couleur: 'nuit' });
  const y0 = D.y; D.y -= 44;
  D.paragraphe(cal.texte, { x: MARGE + 22, largeur: UTILE - 44, taille: 10, interligne: 15, coule: false });
  const yl = D.y - 22;
  D.trait(MARGE + w / 2, yl, MARGE + UTILE - w / 2, yl, { couleur: 'filetFort', ep: 1.2 });
  cal.jalons.forEach(([quand, quoi], i) => {
    const cx = MARGE + w * (i + 0.5), dernier = i === n - 1;
    D.disque(cx, yl, 5, dernier ? { fond: 'nuit' } : { fond: 'blanc', bord: 'azur', ep: 1.4 });
    D.texte(fr(quand), cx, yl - 18, { police: 'demi', taille: 9, couleur: dernier ? 'nuit' : 'azur', centre: true });
    D.couper(fr(quoi), { taille: 8.8 }, w - 16).forEach((l, k) => D.texte(l, cx, yl - 30 - k * 11.6, { taille: 8.8, couleur: 'gris', centre: true }));
  });
  D.y = y0 - h - 10;
  return true;
}

/* Les avis de sa fiche Google, mot pour mot : des extraits courts, donnés par l'agent (functions/_lib/pdf-contenu.js). */
function blocAvis(D, x) {
  const g = x.avisGoogle, liste = (x.contenu.extraits || []).filter((e) => e && e.texte && e.prenom).slice(0, 3);
  if (!liste.length) return false;
  const n = liste.length, gout = 12, w = (UTILE - gout * (n - 1)) / n, st = { police: 'serif', taille: 13.5 };
  const lignes = liste.map((e) => D.couper(fr(`« ${e.texte} »`), st, w - 32));
  const h = Math.max(...lignes.map((l) => l.length)) * 17 + 62;
  D.place(h + 40);
  D.texte(fr('Ce qu’on lit sur ma fiche Google'), MARGE, D.y - 10, { police: 'demi', taille: 11.5, couleur: 'nuit' });
  if (g && g.lien) D.texte(fr(`Lire les ${g.nombre} avis sur Google`), MARGE + UTILE, D.y - 10, { police: 'demi', taille: 9.4, couleur: 'azur', droite: true, lien: g.lien });
  D.y -= 24;
  liste.forEach((e, i) => {
    const xi = MARGE + i * (w + gout);
    D.arrondi(xi, D.y - h, w, h, 14, { fond: 'brume' });
    for (let k = 0; k < 5; k++) D.etoile(xi + 21 + k * 11.5, D.y - 20, 4.6);
    lignes[i].forEach((l, k) => D.texte(l, xi + 16, D.y - 44 - k * 17, { ...st, couleur: 'nuit' }));
    D.texte(fr(`${e.prenom}, avis Google`), xi + 16, D.y - h + 15, { taille: 8.8, couleur: 'gris' });
  });
  D.y -= h + 16;
  return true;
}

/* ---------------------------------------------------------------------------------------------------------------
   Assemblage du fichier
   --------------------------------------------------------------------------------------------------------------- */
export async function ecrirePdf(G, donnees) {
  const x = preparer(donnees || {});
  const D = new Document(G);
  D.titreCourant = fr(`${x.titre} du ${dateLongue(x.date)}`);
  // photos d'un avis de valeur : des JPEG, incorporés tels quels
  x.photos = x.photos.map((ph, i) => {
    const o = ph.octets instanceof Uint8Array ? ph.octets : new Uint8Array(ph.octets || 0), dim = dimensionsJpeg(o);
    return dim ? { ...ph, octets: o, l: dim.l, h: dim.h, composantes: dim.composantes, res: 'Photo' + (i + 1) } : null;
  }).filter(Boolean).slice(0, 18);

  // la vue du ciel de l'adresse : un JPEG, incorporé tel quel
  if (x.vue) {
    const o = x.vue.octets instanceof Uint8Array ? x.vue.octets : new Uint8Array(x.vue.octets), dim = dimensionsJpeg(o);
    x.vue = dim && dim.l >= 300 && dim.h >= 120 ? { ...x.vue, octets: o, l: dim.l, h: dim.h, composantes: dim.composantes } : null;
  }
  x.films = filmsPour(G, x);

  couverture(D, x);
  pageBien(D, x);
  pagesPhotos(D, x);
  pageForces(D, x);
  pageMarche(D, x);
  pageVentes(D, x);
  pagePrix(D, x);
  pageVisite(D, x);
  pageFilms(D, x);
  pageSuivi(D, x);
  pageSuite(D, x);
  pageAgent(D, x);

  // pieds de page des pages intérieures
  const total = D.pages.length;
  D.pages.forEach((p, i) => {
    if (p.fond === 'image') return;
    D.p = p;
    D.filet(46);
    // sur chaque page : appeler, écrire ou choisir un créneau, d'un toucher
    let xf = MARGE + D.texte(fr(x.conseiller.nom), MARGE, 28.4, { police: 'demi', taille: 8.2, couleur: 'gris' }) + 10;
    for (const [libelle, lien] of [[x.conseiller.tel, x.liens.tel], ['WhatsApp', x.liens.whatsapp], [x.avis ? 'Prendre rendez-vous' : 'Choisir un créneau', x.liens.rdv]])
      xf += D.bouton(libelle, xf, 22.4, { h: 17, taille: 8, marge: 9, fond: 'voileCiel', couleur: 'azur', lien }) + 5;
    D.texte(fr(`${x.reference ? x.reference + ', ' : ''}page ${i + 1} sur ${total}`), MARGE + UTILE, 28.4, { taille: 8.2, couleur: 'grisClair', droite: true, tnum: true });
  });

  const F = new Fichier();
  const racine = F.reserver(), arbre = F.reserver(), info = F.reserver();
  // polices
  const refsPolices = [];
  for (const P of Object.values(G.polices)) {
    const prog = F.ajouter(`/Length1 ${P.brut}/Filter/FlateDecode`, P.programme);
    const desc = F.ajouter(`<</Type/FontDescriptor/FontName/SHAWEZ+${P.nom}/Flags ${P.italique ? 96 : 32}/FontBBox[${P.bbox.join(' ')}]/ItalicAngle ${n2(P.italique)}/Ascent ${P.asc}/Descent ${P.desc}/CapHeight ${P.cap}/XHeight ${P.xh}/StemV ${P.graisse >= 700 ? 140 : P.graisse >= 600 ? 110 : P.graisse <= 300 ? 60 : 84}/FontFile2 ${prog} 0 R>>`);
    const cid = F.ajouter(`<</Type/Font/Subtype/CIDFontType2/BaseFont/SHAWEZ+${P.nom}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${desc} 0 R/DW 1000/W[0[${P.w.join(' ')}]]/CIDToGIDMap/Identity>>`);
    const uni = F.ajouter('/Filter/FlateDecode', P.unicode);
    refsPolices.push(`/${P.res} ${F.ajouter(`<</Type/Font/Subtype/Type0/BaseFont/SHAWEZ+${P.nom}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${uni} 0 R>>`)} 0 R`);
  }
  // images et logos
  const im = G.images, objets = [], etats = [];
  const jpeg = (nom, m) => objets.push(`/${nom} ${F.ajouter(`/Type/XObject/Subtype/Image/Width ${m.l}/Height ${m.h}/ColorSpace/${m.composantes === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode`, m.octets)} 0 R`);
  jpeg('Couverture', im.couverture);
  jpeg('Portrait', im.portrait);
  for (const ph of x.photos) jpeg(ph.res, ph);
  for (const f of x.films) jpeg(f.res, f);
  if (x.vue) {
    objets.push(`/Vue ${F.ajouter(`/Type/XObject/Subtype/Image/Width ${x.vue.l}/Height ${x.vue.h}/ColorSpace/${x.vue.composantes === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode`, x.vue.octets)} 0 R`);
    // le fondu : un dégradé d'une colonne, étiré sur la photo, lu comme masque (clair = le fond de la couverture revient)
    const hv = (LARGEUR * x.vue.h) / x.vue.l;
    const degrade = F.ajouter('/Type/XObject/Subtype/Image/Width 1/Height 128/ColorSpace/DeviceGray/BitsPerComponent 8/Interpolate true', masqueVue(128));
    const forme = F.ajouter(`/Type/XObject/Subtype/Form/BBox[0 0 ${n2(LARGEUR)} ${n2(HAUTEUR)}]/Group<</S/Transparency/CS/DeviceGray>>/Resources<</XObject<</M ${degrade} 0 R>>>>`, ascii(`q ${n2(LARGEUR)} 0 0 ${n2(hv)} 0 ${n2(HAUTEUR - hv)} cm /M Do Q`));
    etats.push(`/FonduVue<</SMask<</Type/Mask/S/Luminosity/G ${forme} 0 R>>>>`);
  }
  const masque = F.ajouter(`/Type/XObject/Subtype/Image/Width ${im.gravelin.l}/Height ${im.gravelin.h}/ColorSpace/DeviceGray/BitsPerComponent 8/Filter/FlateDecode`, im.gravelin.octets);
  const aplat = (hexa) => F.ajouter(`/Type/XObject/Subtype/Image/Width 1/Height 1/ColorSpace/DeviceRGB/BitsPerComponent 8/SMask ${masque} 0 R`, new Uint8Array([parseInt(hexa.slice(0, 2), 16), parseInt(hexa.slice(2, 4), 16), parseInt(hexa.slice(4, 6), 16)]));
  objets.push(`/AgenceNuit ${aplat(COULEURS.agence)} 0 R`, `/AgenceClair ${aplat(COULEURS.blanc)} 0 R`);
  objets.push(`/Logo ${F.ajouter(`/Type/XObject/Subtype/Form/BBox[0 0 ${n2(G.logo.l)} ${n2(G.logo.h)}]/Filter/FlateDecode`, G.logo.octets)} 0 R`);
  const ressources = F.ajouter(`<</Font<<${refsPolices.join('')}>>/XObject<<${objets.join('')}>>/ExtGState<</Voile<</ca 0.62>>/Plein<</ca 1/CA 1>>/Halo<</CA 0.42>>/Teinte<</ca 0.16>>/Ombre<</ca 0.22>>${etats.join('')}>>>>`);
  // pages
  const refsPages = [];
  const flux = await Promise.all(D.pages.map(async (p) => { const brut = ascii(p.ops.join('\n')); const z = await comprimer(brut); return z ? { o: z, z: true } : { o: brut, z: false }; }));
  D.pages.forEach((p, i) => {
    const contenu = F.ajouter(flux[i].z ? '/Filter/FlateDecode' : '', flux[i].o);
    const liens = p.liens.map((l) => `<</Type/Annot/Subtype/Link/Rect[${n2(l.x)} ${n2(l.y)} ${n2(l.x + l.w)} ${n2(l.y + l.h)}]/Border[0 0 0]/A<</S/URI/URI(${String(l.uri).replace(/[()\\]/g, '\\$&')})>>>>`);
    refsPages.push(F.ajouter(`<</Type/Page/Parent ${arbre} 0 R/MediaBox[0 0 ${n2(LARGEUR)} ${n2(HAUTEUR)}]/Resources ${ressources} 0 R/Contents ${contenu} 0 R${liens.length ? `/Annots[${liens.join('')}]` : ''}>>`));
  });
  F.poser(arbre, `<</Type/Pages/Kids[${refsPages.map((r) => r + ' 0 R').join(' ')}]/Count ${refsPages.length}>>`);
  F.poser(racine, `<</Type/Catalog/Pages ${arbre} 0 R/Lang(fr-FR)/ViewerPreferences<</DisplayDocTitle true>>>>`);
  const titre = `${x.titre} - ${x.bien.adresse || x.reference || ''}`.trim();
  const maintenant = donnees && donnees.fabrique_le ? new Date(donnees.fabrique_le) : new Date();
  F.poser(info, `<</Title${chaineUtf16(titre)}/Author${chaineUtf16(`${x.conseiller.nom}, ${x.conseiller.agence}`)}/Subject${chaineUtf16(x.titre)}/Creator${chaineUtf16(x.conseiller.site)}/Producer${chaineUtf16(x.conseiller.site)}/CreationDate(${datePdf(maintenant)})/ModDate(${datePdf(maintenant)})>>`);
  const octets = F.octets(racine, info);
  return { octets, pages: total };
}
