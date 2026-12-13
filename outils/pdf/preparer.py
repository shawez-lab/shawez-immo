#!/usr/bin/env python3
"""Prépare le paquet du gabarit PDF : assets/pdf/gabarit.bin.

Le gabarit (functions/_lib/pdf-estimation.js) écrit le PDF sans bibliothèque : tout ce qui coûte du calcul est fait ici,
une fois, et rangé dans un seul fichier que le site lit d'un trait.

  - polices de la marque (Instrument Sans 400, 600 et 700, Instrument Serif italique, Montserrat 300 italique) :
    contours prêts à être incorporés (déjà compressés), largeurs, table des caractères, crénage ;
  - logo « Shawez Ali Immobilier » en tracé vectoriel (assets/maison/shawez-encre.svg) ;
  - logo GRAVELIN IMMO (assets/logo-gravelin-navy.webp) : sa transparence, colorée à la demande ;
  - couverture : fond bordeaux, halo clair et portrait détouré de Shawez (une seule image, sans raccord) ;
  - portrait serré pour la page « Votre agent immobilier ».
  - vignettes des films de biens (page « Votre bien, en film ») : une image par film, au format 9:16.

À relancer quand une police, un logo, le portrait ou un film change :  python3 outils/pdf/preparer.py
Dépendances : fontTools (avec brotli pour lire le woff2) et Pillow. Le résultat est versionné : le site n'a rien à installer.
"""
import io
import json
import os
import re
import struct
import sys
import zlib
from xml.etree import ElementTree

from fontTools.misc.transform import Transform
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen
from fontTools.subset import Options, Subsetter
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw, ImageFilter

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SORTIE = os.path.join(RACINE, 'assets', 'pdf', 'gabarit.bin')
NUIT = (0x30, 0x15, 0x1E)
CIEL = (0xF0, 0xD7, 0xB6)

# Caractères du français courant : c'est entre eux que le crénage est gardé.
FRANCAIS = set(range(0x20, 0x7F)) | {ord(c) for c in 'àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ«»’‘“”…–—€·°\u00a0'}

POLICES = [
    # clé, fichier, graisse (axe wght) ou None, nom PostScript
    ('texte', 'instrument-sans.woff2', 400, 'InstrumentSans-Regular'),
    ('demi', 'instrument-sans.woff2', 600, 'InstrumentSans-SemiBold'),
    ('gras', 'instrument-sans.woff2', 700, 'InstrumentSans-Bold'),
    ('serif', 'instrument-serif-italic.woff2', None, 'InstrumentSerif-Italic'),
    ('note', 'montserrat-300-italic.woff2', None, 'Montserrat-LightItalic'),
]


# Les films montrés dans le PDF : ceux de la galerie de l'accueil, avec la même légende (jamais d'adresse ni de nom).
# identifiant (le film est /<identifiant>.mp4), image source, part du haut à écarter (texte incrusté), légende.
FILMS = [
    ('v2', 'maison-terrasse-plombieres-les-dijon-poster.webp', 0, 'Maison contemporaine'),
    ('v34', 'maison-pierre-piscine-pres-beaune-poster.webp', 0, 'Maison en pierre avec piscine, près de Beaune'),
    ('v7', 'maison-poutres-billard-poster.webp', 0, 'Une maison de caractère, en pierre'),
    ('v18', 'outils/pdf/sources/film-v18.jpg', 0.30, 'T3 avec balcon, cave et parking'),
    ('v21', 'appartement-parquet-dijon-centre-poster.webp', 0, 'Appartement ancien, centre historique'),
    ('v35', 'loft-dijon-charpente-poster.webp', 0, 'Un loft sous la charpente'),
    ('v3', 'outils/pdf/sources/film-v3.jpg', 0, '42 m² esprit Bali, à Dijon'),
    ('v38', 'chateau-parc-saint-gervais-en-valliere-poster.webp', 0, 'Un château du XIXe siècle et son parc'),
]


def crenage(police, gids_utiles, seuil=6):
    """Paires de crénage (GPOS, fonction « kern ») entre les glyphes utiles, en millièmes de cadratin."""
    if 'GPOS' not in police:
        return {}
    gpos = police['GPOS'].table
    ordre = police.getGlyphOrder()
    gid = {n: i for i, n in enumerate(ordre)}
    lookups = set()
    for fr in gpos.FeatureList.FeatureRecord:
        if fr.FeatureTag == 'kern':
            lookups.update(fr.Feature.LookupListIndex)
    paires = {}

    def ajouter(a, b, v):
        if not v or a not in gid or b not in gid:
            return
        ga, gb = gid[a], gid[b]
        if ga in gids_utiles and gb in gids_utiles and (ga, gb) not in paires:
            paires[(ga, gb)] = v

    for i in sorted(lookups):
        lookup = gpos.LookupList.Lookup[i]
        for st in lookup.SubTable:
            if lookup.LookupType == 9:
                st = st.ExtSubTable
            if getattr(st, 'LookupType', lookup.LookupType) not in (2,) and not hasattr(st, 'Format'):
                continue
            if not hasattr(st, 'Coverage'):
                continue
            couverture = st.Coverage.glyphs
            if st.Format == 1 and hasattr(st, 'PairSet'):
                for a, ps in zip(couverture, st.PairSet):
                    for rec in ps.PairValueRecord:
                        ajouter(a, rec.SecondGlyph, rec.Value1.XAdvance if rec.Value1 else 0)
            elif st.Format == 2 and hasattr(st, 'Class1Record'):
                c1 = st.ClassDef1.classDefs
                c2 = st.ClassDef2.classDefs
                par2 = {}
                for nom, c in c2.items():
                    par2.setdefault(c, []).append(nom)
                for a in couverture:
                    ligne = st.Class1Record[c1.get(a, 0)].Class2Record
                    for k2, rec in enumerate(ligne):
                        v = rec.Value1.XAdvance if rec.Value1 else 0
                        if not v or k2 == 0:
                            continue
                        for b in par2.get(k2, []):
                            ajouter(a, b, v)
    sortie = {}
    for (a, b), v in paires.items():
        if abs(v) >= seuil:
            sortie.setdefault(a, []).extend([b, int(round(v))])
    return sortie


def chiffres_tabulaires(police):
    """Substitutions « tnum » (chiffres de même largeur, pour les tableaux) : glyphe → glyphe."""
    if 'GSUB' not in police:
        return {}
    gsub = police['GSUB'].table
    gid = {n: i for i, n in enumerate(police.getGlyphOrder())}
    sortie = {}
    for fr in gsub.FeatureList.FeatureRecord:
        if fr.FeatureTag != 'tnum':
            continue
        for i in fr.Feature.LookupListIndex:
            lookup = gsub.LookupList.Lookup[i]
            for st in lookup.SubTable:
                if lookup.LookupType == 7:
                    st = st.ExtSubTable
                if hasattr(st, 'mapping'):
                    for a, b in st.mapping.items():
                        if a in gid and b in gid:
                            sortie[gid[a]] = gid[b]
    return sortie


def police_prete(fichier, graisse, nom_ps):
    chemin = os.path.join(RACINE, 'assets', 'fonts', fichier)
    f = TTFont(chemin, recalcTimestamp=False)      # sans la date du jour : le même paquet à chaque fois, à l'octet près
    if graisse is not None and 'fvar' in f:
        f = instancer.instantiateVariableFont(f, {'wght': graisse}, inplace=False)
    cmap = dict(f.getBestCmap())
    ordre = f.getGlyphOrder()
    gid = {n: i for i, n in enumerate(ordre)}
    hmtx = f['hmtx'].metrics
    largeurs = [int(hmtx[n][0]) for n in ordre]
    car = {cp: gid[n] for cp, n in cmap.items() if n in gid}
    tnum = chiffres_tabulaires(f)
    # crénage : seulement entre les caractères du français courant (lettres, chiffres, ponctuation), à partir de 10 millièmes
    utiles = {g for cp, g in car.items() if cp in FRANCAIS}
    utiles |= {b for a, b in tnum.items() if a in utiles}
    kern = crenage(f, utiles, 10)
    cles = sorted((a << 16) | l[i] for a, l in kern.items() for i in range(0, len(l), 2))
    valeur = {(a << 16) | l[i]: l[i + 1] for a, l in kern.items() for i in range(0, len(l), 2)}
    paires = struct.pack('<%dI' % len(cles), *cles) + struct.pack('<%dh' % len(cles), *[max(-32768, min(32767, valeur[c])) for c in cles])
    os2, head, hhea, post = f['OS/2'], f['head'], f['hhea'], f['post']
    meta = {
        'nom': nom_ps,
        'upm': head.unitsPerEm,
        'asc': int(getattr(os2, 'sTypoAscender', hhea.ascent)),
        'desc': int(getattr(os2, 'sTypoDescender', hhea.descent)),
        'cap': int(getattr(os2, 'sCapHeight', 0) or 700),
        'xh': int(getattr(os2, 'sxHeight', 0) or 500),
        'bbox': [int(head.xMin), int(head.yMin), int(head.xMax), int(head.yMax)],
        'italique': float(post.italicAngle),
        'graisse': int(graisse or os2.usWeightClass),
        'u': [v for cp in sorted(car) for v in (cp, car[cp])],
        'w': largeurs,
        'paires': len(cles),
        'tnum': {str(a): b for a, b in sorted(tnum.items())},
    }
    # contours seuls : ni instructions, ni tables de mise en forme, ni noms ; les numéros de glyphes ne bougent pas
    o = Options()
    o.retain_gids = True
    o.hinting = False
    o.layout_features = []
    o.name_IDs = []
    o.notdef_outline = True
    o.glyph_names = False
    o.legacy_kern = False
    o.symbol_cmap = False
    o.prune_unicode_ranges = False
    o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'STAT', 'gasp', 'name', 'post', 'OS/2', 'cmap', 'DSIG', 'meta', 'HVAR', 'MVAR', 'avar', 'fvar', 'gvar', 'cvar', 'cvt ', 'fpgm', 'prep']
    s = Subsetter(o)
    s.populate(glyphs=ordre)
    s.subset(f)
    for t in list(f.keys()):
        if t not in ('head', 'hhea', 'maxp', 'hmtx', 'loca', 'glyf', 'GlyphOrder'):
            del f[t]
    tampon = io.BytesIO()
    f.flavor = None
    f.save(tampon)
    brut = tampon.getvalue()
    return meta, brut, paires, vers_unicode(car, tnum)


def vers_unicode(car, tnum=None):
    """Table ToUnicode du PDF : du numéro de glyphe vers le caractère (le plus courant quand plusieurs se partagent un glyphe).
    Les chiffres de tableau (tnum) sont d'autres glyphes que les chiffres courants : ils renvoient au même caractère,
    sinon les prix d'un tableau disparaîtraient d'un copier-coller ou d'une recherche."""
    inverse = {}
    for cp in sorted(car, key=lambda c: (c in (0xA0, 0xAD, 0x2010, 0x2011, 0x2215), c)):
        inverse.setdefault(car[cp], cp)
    for a, b in (tnum or {}).items():
        if a in inverse:
            inverse.setdefault(b, inverse[a])
    lignes = ['/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
              '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def', '/CMapName /Adobe-Identity-UCS def', '/CMapType 2 def',
              '1 begincodespacerange', '<0000> <FFFF>', 'endcodespacerange']
    paires = sorted(inverse.items())
    for i in range(0, len(paires), 100):
        lot = paires[i:i + 100]
        lignes.append('%d beginbfchar' % len(lot))
        for g, cp in lot:
            u = chr(cp).encode('utf-16-be').hex().upper()
            lignes.append('<%04X> <%s>' % (g, u))
        lignes.append('endbfchar')
    lignes += ['endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end']
    return '\n'.join(lignes).encode('ascii')


class TracePDF(BasePen):
    """BasePen convertit aussi les courbes quadratiques du SVG en cubiques PDF."""

    def __init__(self):
        super().__init__(None)
        self.ops = []

    def _tracer(self, commande, *points):
        coords = ' '.join(('%.3f' % v).rstrip('0').rstrip('.') for point in points for v in point)
        self.ops.append(coords + ' ' + commande)

    def _moveTo(self, point):
        self._tracer('m', point)

    def _lineTo(self, point):
        self._tracer('l', point)

    def _curveToOne(self, p1, p2, p3):
        self._tracer('c', p1, p2, p3)

    def _closePath(self):
        self.ops.append('h')


def logo_vectoriel():
    """La porte est dessinée au trait, les lettres par leurs contours remplis."""
    svg = ElementTree.parse(os.path.join(RACINE, 'assets', 'maison', 'shawez-encre.svg')).getroot()
    x, y, larg, haut = map(float, svg.attrib['viewBox'].split())
    pdf = Transform(1, 0, 0, -1, -x, haut + y)
    trace = TracePDF()

    def matrice(element, base):
        # Le logo utilise une translation puis une échelle par groupe et une translation par lettre.
        t = element.get('transform', '')
        if not t:
            return base
        m = re.fullmatch(r'translate\(([^)]+)\)(?:\s*scale\(([^)]+)\))?', t)
        if not m:
            raise ValueError('Transformation inconnue dans le logo : ' + t)
        base = base.translate(*map(float, m[1].split()))
        return base.scale(*map(float, m[2].split())) if m[2] else base

    for groupe in svg:
        repere = matrice(groupe, pdf)
        trait = groupe.get('stroke') == 'currentColor'
        if trait:
            trace.ops.append('q %s w 2 J 0 j' % groupe.attrib['stroke-width'])
        for chemin in groupe:
            parse_path(chemin.attrib['d'], TransformPen(trace, matrice(chemin, repere)))
            trace.ops.append('S' if trait else 'f')
        if trait:
            trace.ops.append('Q')
    return {'l': larg, 'h': haut}, '\n'.join(trace.ops).encode('ascii')


def halo(taille, centre, rayons, force):
    """Halo ciel, doux, comme sur le premier écran du site."""
    l, h = taille
    petit = Image.new('L', (l // 4, h // 4), 0)
    d = ImageDraw.Draw(petit)
    cx, cy = centre[0] * l / 4, centre[1] * h / 4
    rx, ry = rayons[0] * l / 4, rayons[1] * h / 4
    pas = 40
    for i in range(pas, 0, -1):
        t = i / pas
        d.ellipse([cx - rx * t, cy - ry * t, cx + rx * t, cy + ry * t], fill=int(255 * force * (1 - t) ** 1.15))
    return petit.filter(ImageFilter.GaussianBlur(l / 4 / 22)).resize((l, h), Image.LANCZOS)


def portrait():
    return Image.open(os.path.join(RACINE, 'assets', 'shawez-ali-costume-rose-detoure-1000.webp')).convert('RGBA')


def jpeg(im, qualite, fin=True):
    t = io.BytesIO()
    im.convert('RGB').save(t, 'JPEG', quality=qualite, subsampling=0 if fin else 2, optimize=True, progressive=False)
    return t.getvalue()


def vignette(source, haut, l=330, h=587):
    """Image d'un film, recadrée en 9:16 ; « haut » = part du haut de l'image à écarter."""
    im = Image.open(os.path.join(RACINE, source)).convert('RGB')
    y0 = int(im.height * haut)
    hh = im.height - y0
    ll = int(hh * l / h)
    if ll > im.width:
        ll, hh = im.width, int(im.width * h / l)
    x0 = (im.width - ll) // 2
    return jpeg(im.crop((x0, y0, x0 + ll, y0 + hh)).resize((l, h), Image.LANCZOS), 76, fin=False), l, h


def couverture():
    """Page de couverture entière : fond nuit, halo, portrait en bas à droite. 200 points par pouce."""
    l, h = 1654, 2339
    fond = Image.new('RGB', (l, h), NUIT)
    fond.paste(Image.new('RGB', (l, h), CIEL), (0, 0), halo((l, h), (0.70, 0.66), (0.58, 0.46), 0.30))
    p = portrait()
    haut = int(h * 0.66)
    larg = round(p.width * haut / p.height)
    p = p.resize((larg, haut), Image.LANCZOS)
    fond.paste(p, (l - larg - int(l * 0.035), h - haut), p)
    return jpeg(fond, 84), l, h


def portrait_serre():
    """Buste sur fond nuit, pour la carte « Votre agent immobilier »."""
    l, h = 720, 860
    fond = Image.new('RGB', (l, h), NUIT)
    fond.paste(Image.new('RGB', (l, h), CIEL), (0, 0), halo((l, h), (0.5, 0.62), (0.75, 0.6), 0.32))
    p = portrait()
    larg = int(l * 1.06)
    haut = round(p.height * larg / p.width)
    p = p.resize((larg, haut), Image.LANCZOS)
    fond.paste(p, ((l - larg) // 2, int(h * 0.05)), p)
    return jpeg(fond, 84), l, h


def gravelin():
    """Transparence du logo de l'agence (un octet par point), à colorer au moment du dessin."""
    im = Image.open(os.path.join(RACINE, 'assets', 'logo-gravelin-navy.webp')).convert('RGBA')
    a = im.getchannel('A')
    return zlib.compress(a.tobytes(), 9), im.width, im.height


def images_courriel():
    """Vérifie le logo PNG versionné sans le reconstruire ni le modifier."""
    with Image.open(os.path.join(RACINE, 'assets', 'pdf', 'logo-courriel.png')) as logo:
        if logo.size != (573, 118):
            raise ValueError('Le logo des courriels doit mesurer 573 × 118 pixels.')
        print('image des e-mails : logo %d x %d' % logo.size)


def main():
    images_courriel()
    blocs, entete = [], {'version': 1, 'polices': {}, 'images': {}}

    def ranger(octets):
        debut = sum(len(b) for b in blocs)
        blocs.append(octets)
        return [debut, len(octets)]

    for cle, fichier, graisse, nom in POLICES:
        meta, brut, paires, unicode = police_prete(fichier, graisse, nom)
        meta['brut'] = len(brut)
        meta['bloc'] = ranger(zlib.compress(brut, 9))
        meta['crenage'] = ranger(paires)
        meta['unicode'] = ranger(zlib.compress(unicode, 9))
        entete['polices'][cle] = meta
        print('police %-6s %-26s %3d glyphes, %5.1f ko incorporés, %4d paires de crénage' % (cle, nom, len(meta['w']), meta['bloc'][1] / 1024, meta['paires']))

    dims, ops = logo_vectoriel()
    entete['logo'] = {**dims, 'brut': len(ops), 'bloc': ranger(zlib.compress(ops, 9))}
    print('logo vectoriel %.1f ko' % (entete['logo']['bloc'][1] / 1024))

    octets, l, h = couverture()
    entete['images']['couverture'] = {'l': l, 'h': h, 'bloc': ranger(octets), 'filtre': 'DCTDecode'}
    print('couverture %d x %d, %.0f ko' % (l, h, len(octets) / 1024))
    octets, l, h = portrait_serre()
    entete['images']['portrait'] = {'l': l, 'h': h, 'bloc': ranger(octets), 'filtre': 'DCTDecode'}
    print('portrait %d x %d, %.0f ko' % (l, h, len(octets) / 1024))
    octets, l, h = gravelin()
    entete['images']['gravelin'] = {'l': l, 'h': h, 'bloc': ranger(octets), 'filtre': 'FlateDecode', 'masque': True}
    print('logo agence %d x %d, %.1f ko' % (l, h, len(octets) / 1024))

    entete['films'] = []
    for ident, source, haut, legende in FILMS:
        octets, l, h = vignette(source, haut)
        entete['images']['film_' + ident] = {'l': l, 'h': h, 'bloc': ranger(octets), 'filtre': 'DCTDecode'}
        entete['films'].append({'id': ident, 'image': 'film_' + ident, 'legende': legende, 'lien': '/%s.mp4' % ident})
    print('films : %d vignettes, %.0f ko' % (len(FILMS), sum(entete['images']['film_' + f[0]]['bloc'][1] for f in FILMS) / 1024))

    j = json.dumps(entete, separators=(',', ':'), ensure_ascii=True).encode('ascii')
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    with open(SORTIE, 'wb') as f:
        f.write(b'SAPDF1\n')
        f.write(struct.pack('<I', len(j)))
        f.write(j)
        for b in blocs:
            f.write(b)
    print('%s : %.0f ko (en-tête %.0f ko)' % (os.path.relpath(SORTIE, RACINE), os.path.getsize(SORTIE) / 1024, len(j) / 1024))


if __name__ == '__main__':
    sys.exit(main())
