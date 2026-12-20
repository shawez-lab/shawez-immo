"""Normalisation finale des médias publics. Les identifiants du catalogue et les sources de l'agence restent stables."""
from pathlib import Path
from html import escape, unescape
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
SITE = 'https://shawez-immo.com'
CONFIG = json.loads(Path(__file__).with_name('medias-site.json').read_text(encoding='utf-8'))
NOMS = CONFIG['noms']
ALT = CONFIG['alt']
FILMS = CONFIG['titres']
MEDIA = re.compile(r'(?<![\w/.-])(?P<host>(?:https?:)?//[\w.:-]+)?/(?P<path>(?:[\w%+.-]+/)*[\w-]+\.(?:webp|avif|jpe?g|png|mp4|svg|webm))(?![\w.-])')
TAG = re.compile(r'<(?:img|video|meta)\b[^>]*>', re.I)
SOURCE = re.compile(r'\ssrc="([^"]*)"')
REEL = re.compile(r"\{f:'(v\d+|equipe-v1)',t:'(?:\\.|[^'\\])*',s:")
BOUTON = re.compile(r'(<button\b[^>]*?aria-label="Agrandir la photo \d+ sur \d+)(".*?<img [^>]+>)',re.S)
EDITION = re.compile(r'<meta property="og:image" content="https://shawez-immo\.com/([^"?]+)')
SITEMAP = '{http://www.sitemaps.org/schemas/sitemap/0.9}loc'
PHOTO = re.compile(r'/(assets/biens/[^/]+/[^/"?]+)-\d+\.webp')
GALERIE = re.compile(r'(<template id="bf-lb-t">)(.*?)(</template>)', re.S)
VUE = re.compile(r'<figure>(<picture>.*?</picture>)(?:<figcaption(?: aria-hidden="true")?>[^<]*</figcaption>)?</figure>', re.S)



# Vues réutilisées entre plusieurs annonces. Une modification de l’image
# invalide sa légende spécifique, même si le nom du fichier est inchangé.
VUES_VERIFIEES = {
    'assets/biens/461/studio-dijon-piece-principale-lit-coin-cuisine-01-640.webp':
        ('abea2162cf542b8188574e4aa26ae814207aac40fdbbac68b8b8c15e58236047', 'Lit et coin cuisine · Photo aussi publiée sur la fiche 463'),
    'assets/biens/463/immeuble-3-pieces-dijon-lit-coin-cuisine-05-640.webp':
        ('abea2162cf542b8188574e4aa26ae814207aac40fdbbac68b8b8c15e58236047', 'Lit et coin cuisine · Photo aussi publiée sur la fiche 461'),
    'assets/biens/461BALI/studio-dijon-piece-principale-lit-cuisine-bois-01-640.webp':
        ('f32750215b04cd6371eafd1c03b97e8f3313513fba37857bd1119bd4da08876b', 'Lit et cuisine en bois · Photo aussi publiée sur la fiche 463'),
    'assets/biens/463/immeuble-3-pieces-dijon-logement-lit-kitchenette-bois-03-640.webp':
        ('f32750215b04cd6371eafd1c03b97e8f3313513fba37857bd1119bd4da08876b', 'Lit et cuisine en bois · Photo aussi publiée sur la fiche 461BALI'),
    'assets/biens/474/appartement-2-pieces-dijon-escalier-sol-damier-02-640.webp':
        ('c25a619df5f2caafcbd84168becba47c0bc9e65e8c694125f641377b0fc3620f', 'Escalier de l’immeuble et sol en damier'),
    'assets/biens/533/appartement-2-pieces-dijon-escalier-sol-damier-03-640.webp':
        ('c25a619df5f2caafcbd84168becba47c0bc9e65e8c694125f641377b0fc3620f', 'Escalier de l’immeuble et sol en damier'),
    'assets/biens/474/appartement-2-pieces-dijon-piece-vide-cloisons-ouvertes-04-640.webp':
        ('9d9359edbabfb5963ac28fe216e4476692a15d0164aa15b8f91ed9cba215c603', 'Cloisons ouvertes · Lot à confirmer sur plan'),
    'assets/biens/533/appartement-2-pieces-dijon-piece-vide-cloisons-ouvertes-02-640.webp':
        ('9d9359edbabfb5963ac28fe216e4476692a15d0164aa15b8f91ed9cba215c603', 'Cloisons ouvertes · Lot à confirmer sur plan'),
    'assets/biens/474/appartement-2-pieces-dijon-passage-deux-pieces-travaux-05-640.webp':
        ('298228c4aac1c5c5c9de7620228b5da4c4207c17baf8461b89b326dbfda35944', 'Passage entre deux pièces · Lot à confirmer sur plan'),
    'assets/biens/533/appartement-2-pieces-dijon-passage-deux-pieces-travaux-04-640.webp':
        ('298228c4aac1c5c5c9de7620228b5da4c4207c17baf8461b89b326dbfda35944', 'Passage entre deux pièces · Lot à confirmer sur plan'),
    'assets/biens/474/appartement-2-pieces-dijon-piece-travaux-fenetres-06-640.webp':
        ('167a638463c8da7b10ef166740d72244cffcccf99d2f8288d63658d43914a9e4', 'Pièce en travaux, côté fenêtres · Lot à confirmer sur plan'),
    'assets/biens/533/appartement-2-pieces-dijon-piece-travaux-fenetres-01-640.webp':
        ('167a638463c8da7b10ef166740d72244cffcccf99d2f8288d63658d43914a9e4', 'Pièce en travaux, côté fenêtres · Lot à confirmer sur plan'),
    'assets/biens/474/appartement-2-pieces-dijon-facade-limmeuble-rue-07-640.webp':
        ('ed706446337e5dd23af20476b2d7fd803ca7cb4388743eaf4d7e06d85622f03e', 'L’immeuble côté rue'),
    'assets/biens/533/appartement-2-pieces-dijon-facade-limmeuble-rue-05-640.webp':
        ('ed706446337e5dd23af20476b2d7fd803ca7cb4388743eaf4d7e06d85622f03e', 'L’immeuble côté rue'),
    'assets/biens/474/appartement-2-pieces-dijon-facade-interieure-cour-08-640.webp':
        ('18beb1b1e9c097de27e9e11ebdbde9b428e48cd34b5b0bd8a54269cc5529c794', 'Façade de l’immeuble vue depuis la cour'),
    'assets/biens/533/appartement-2-pieces-dijon-facade-interieure-cour-06-640.webp':
        ('18beb1b1e9c097de27e9e11ebdbde9b428e48cd34b5b0bd8a54269cc5529c794', 'Façade de l’immeuble vue depuis la cour'),
    'assets/biens/474/appartement-2-pieces-dijon-cour-facades-claires-09-640.webp':
        ('73121d5c697998042ceedb554b698e1611491d68670f15c46393753c5b349c59', 'Cour de l’immeuble · Droits d’usage à vérifier'),
    'assets/biens/533/appartement-2-pieces-dijon-cour-facades-claires-07-640.webp':
        ('73121d5c697998042ceedb554b698e1611491d68670f15c46393753c5b349c59', 'Cour de l’immeuble · Droits d’usage à vérifier'),
}


def legende_verifiee(src):
    import hashlib
    entree = VUES_VERIFIEES.get(src)
    if not entree:
        return ''
    empreinte, texte = entree
    photo = ROOT / src
    if not photo.is_file() or hashlib.sha256(photo.read_bytes()).hexdigest() != empreinte:
        return ''
    return texte


# Les URL des treize prises du 543 reprennent les numéros de la galerie précédente.
# Les dérivés sont en cache sept jours. Une même image garde son URL à chaque génération.
_PHOTO_543 = re.compile(r'(/assets/biens/543/(?:[0-9]+-(?:640|1200)\.(?:webp|avif)|og\.jpg))(?:\?v=[a-f0-9]{12})?(?![\w.?-])')


def versionner_galerie(s, racine=ROOT):
    if '/assets/biens/543/' not in s:
        return s
    import hashlib
    versions = {}
    def version(m):
        chemin = m[1]
        if chemin not in versions:
            photo = racine / chemin[1:]
            if not photo.is_file() or photo.is_symlink():
                return m[0]
            versions[chemin] = hashlib.sha256(photo.read_bytes()).hexdigest()[:12]
        return chemin + '?v=' + versions[chemin]
    return _PHOTO_543.sub(version, s)


def urls(s):
    """Couvre srcset, poster, liens de téléchargement, flux, scripts et JSON-LD sans toucher aux URL externes."""
    def remplace(m):
        host = m['host'] or ''
        if host and host not in (SITE,'//shawez-immo.com','http://shawez-immo.com'):
            return m[0]
        return host + '/' + NOMS.get(m['path'],m['path'])
    return MEDIA.sub(remplace,s)


def champ(tag, attr, texte):
    valeur = escape(texte, quote=True)
    rep = re.compile(r'(\s' + attr + r'=")[^"]*"')
    if rep.search(tag):
        return rep.sub(lambda m: m[1]+valeur+'"',tag,1)
    return tag.replace('>', ' '+attr+'="'+valeur+'">',1)


# Certaines photographies du catalogue changent de dossier ou de numéro
# lorsque la fiche de l’agence remplace la fiche initiale. Vérifier la vue,
# sans déduire le contenu de la photo de son rang ni de l’adresse du bien.
VUES_PAR_EMPREINTE = {
    "c1b4c860213e472a93f69359e4be566d963a6f26c482f5099cd45e87e5565264": "Projection 3D du séjour meublé sous les poutres apparentes, appartement à Dijon",
    "27a2a0facae079eff88f3fbc5049048119bc0a7547bbb0f474ee5893dffdf030": "Couloir avec fenêtres donnant sur la cour, appartement à Dijon",
    "78376fe5df4e086719b47589d062594d4f846356df13abe32d2e766a1b7af51a": "Cuisine ouverte en angle et mur en pierre du séjour, appartement à Dijon",
    "1d3ba1c2636c7391cd7e60b003177a7f0447cf8e56b0dd0c4e393542778082bf": "Pièce de vie vide côté fenêtres, mur en pierre et poutres apparentes, appartement à Dijon",
    "bea890e85ffa29cb514e93b7032db7e1a8f0142539f30546177c36ea65187218": "Coin repas arrondi et colonnes de rangement de la cuisine, appartement à Dijon",
    "a0783d7e049db364452a551854ed443c4a95272209d4df84117a9df0454acdd5": "Séjour dans son état actuel, sans mobilier de salon, avec cuisine au fond, appartement à Dijon",
    "688f7b405102b83f18136f6318d7387f2cdc2149336c63c217ff41494f6535a4": "Pièce avec poutres apparentes et fenêtre donnant sur les façades voisines, appartement à Dijon",
    "fd6bc966cb97f22248f864c4f6a3deb45f320177d90ad74f256dc753085d34d6": "Salle d’eau avec paroi de douche, miroir rond et sèche-serviettes, appartement à Dijon",
    "c88fd680080c51fda5367e69090ee0af13f2c71118359695c0cc22884f35c8d0": "Vue sur les façades depuis le garde-corps en ferronnerie, appartement à Dijon",
    "febb2d6a4286a4780dea26fe63e3d228093b9ddf557f2357555ccc146f4c2efb": "Pièce aux murs blancs avec porte en bois et fenêtres, appartement à Dijon",
    "40efff341bc78d3598d44d780e3a5cc8852e52a9af31aeb8c3e560eda6362239": "Pièce de vie avec canapé bleu et bureau sous les pavés de verre, studio à Dijon",
    "25cd7ffa5da7cd0c98366439f566ffaca26907bc64ad5ad5f4d6dcc7b2060dd2": "Canapé bleu face au coin cuisine et table basse, studio à Dijon",
    "8f997f1ae2e6bfc9f7598f34de4fcd990f10dd5deef9101c36fec5cf7872be8c": "Cuisine en angle avec four et lave-linge sous le plan de travail, studio à Dijon",
    "b962e8acbd57d7bba8566066da3ca828056e106171245b5b5540cec1e9db5c60": "Salle d’eau avec douche vitrée, WC suspendus et vasque, studio à Dijon",
    "0d269968c492dd4e3ebfec7102e8a6e05464903e45184a131d1a262fd7885f9f": "Cuisine ouverte sur le séjour, plaque de cuisson et four, studio à Dijon",
    "b457a85465dfd4c70a88fd7296595538ef108e5015cf68a4577e3a1a1be61ab4": "Salle d’eau avec douche, rangements ouverts et lave-linge, studio à Dijon",
    "cfd9ff42e4266517ff2af75b64c2469fe5fdcbb737d144c807ff0e31b9a8a444": "Alcôve avec plateau en bois sous la fenêtre intérieure, studio à Dijon"
}


def description_photo(src):
    if src in ALT:
        return ALT[src]
    if not re.fullmatch(r'assets/biens/[a-zA-Z0-9_-]+/[0-9]+-640[.]webp',src):
        return ''
    photo = ROOT / src
    if not photo.is_file() or photo.is_symlink():
        return ''
    import hashlib
    return VUES_PAR_EMPREINTE.get(hashlib.sha256(photo.read_bytes()).hexdigest(), '')


def appliquer(s, chemin):
    s = urls(s)
    art = EDITION.search(s)
    fr = not chemin.startswith(('en/','nl/'))
    def balise(m):
        tag = m[0]
        if tag.startswith('<meta'):
            if fr and art and art[1] in ALT and re.search(r'(?:property|name)="(?:og|twitter):image:alt"', tag):
                return champ(tag,'content',ALT[art[1]])
            return tag
        match = SOURCE.search(tag)
        if not match:
            return tag
        k = match[1].removeprefix(SITE).lstrip('/').split('?')[0]
        if tag.startswith('<video'):
            if fr and k in FILMS and 'id="visite-film"' not in tag:
                tag = champ(tag,'aria-label',FILMS[k])
            return tag
        if 'aria-hidden="true"' in tag or 'alt=""' in tag:
            return tag
        texte = description_photo(k) if fr else ''
        if texte and not (chemin=='index.html' and k.startswith('assets/journal/portraits/')):
            tag = champ(tag,'alt',texte)
        elif k.startswith('assets/') and not k.startswith('assets/logo'):
            # L'illustration n'a pas à répéter le titre de la page après sa description.
            tag = re.sub(r'( alt="[^"]{12,}?) — [^"]{12,}"',r'\1"',tag)
        return tag
    s = TAG.sub(balise,s)
    if chemin.startswith('biens/'):
        def bouton(m):
            alt = re.search(r' alt="([^"]+)"',m[2])
            return m[1]+(' · '+alt[1] if alt else '')+m[2]
        s = BOUTON.sub(bouton,s)
        if '<meta name="robots" content="noindex' not in s:
            # La vue reste décrite en entier par le texte alternatif. Dans la galerie,
            # garder la légende de la pièce sans répéter la commune sous chaque photo.
            def legende(m):
                src = SOURCE.search(m[1])
                texte = description_photo(src[1].lstrip('/').split('?')[0]) if src else ''
                court = texte.rsplit(', ', 1)[0].strip()
                caption = '<figcaption aria-hidden="true">'+escape(court)+'</figcaption>' if court else ''
                precision = legende_verifiee(src[1].lstrip('/').split('?')[0]) if src else ''
                if precision:
                    caption = '<figcaption>'+escape(precision)+'</figcaption>'
                return '<figure>'+m[1]+caption+'</figure>'
            s = GALERIE.sub(lambda m: m[1]+VUE.sub(legende, m[2])+m[3], s)
    if 'function reelHTML(' in s:
        def fiche(m):
            cle = m[1]
            f = NOMS.get(cle+'.mp4')
            if not f:
                return m[0]
            t = FILMS[f].replace("'", "\\'") if fr else m[0].split(",t:'",1)[1][:-4]
            return "{f:'"+cle+"',url:'"+f[:-4]+"',t:'"+t+"',s:"
        s = REEL.sub(fiche,s).replace('MEDIA+r.f+', 'MEDIA+(r.url||r.f)+')
    return s


def plan_images(racine=ROOT):
    """Une URL par vue. Préférer le WebP large et ne pas indexer les icônes ou les annonces retirées."""
    racine = Path(racine)
    ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="'+ns+'" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">']
    for e in ET.parse(racine/'sitemap.xml').iter(SITEMAP):
        assert e.text.startswith(SITE+'/')
        rel = e.text[len(SITE)+1:]
        page = (racine/rel/'index.html').read_text(encoding='utf-8')
        main = page.split('<main',1)[-1].split('</main>',1)[0]
        # Les images des biens suggérés appartiennent à leur propre galerie.
        if rel.startswith('biens/'):
            main = re.sub(r'<section [^>]*aria-labelledby="h-sim2".*?</section>', '', main, flags=re.S)
        photos = {}
        for img in re.finditer(r'<img\b[^>]*>',main):
            t = img[0]
            if 'aria-hidden="true"' in t or 'alt=""' in t:
                continue
            src = SOURCE.search(t)
            if not src:
                continue
            f = src[1].split('?')[0]
            if not f.startswith('/assets/') or not f.endswith(('.webp','.avif','.jpg','.png')):
                continue
            if f.startswith(('/assets/logo','/assets/journal/partages/')):
                continue
            if f.startswith('/assets/biens/') and not rel.startswith('biens/'):
                continue
            match = PHOTO.fullmatch(f)
            if match:
                large = match[1]+'-1200.webp'
                if (racine/large).is_file():
                    f = '/'+large
            photos[f] = True
        for f in re.findall(r'<video\b[^>]*?\bposter="(/[^"?]+)',main):
            photos[f] = True
        if photos:
            out.append('  <url><loc>'+escape(e.text)+'</loc>')
            out.extend('    <image:image><image:loc>'+SITE+escape(versionner_galerie(i, racine))+'</image:loc></image:image>' for i in photos)
            out.append('  </url>')
    out.append('</urlset>')
    texte = '\n'.join(out)+'\n'
    f = racine/'sitemap-images.xml'
    if not f.exists() or f.read_text(encoding='utf-8')!=texte:
        f.write_text(texte,encoding='utf-8')


if __name__ == '__main__':
    plan_images()
