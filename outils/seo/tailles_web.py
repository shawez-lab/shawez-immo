"""Préparer les déclinaisons avant publication. Le fichier d'origine reste téléchargeable."""
import concurrent.futures
import hashlib
import io
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
MANIFESTE = Path(__file__).with_name('tailles-web.json')
BALISE = re.compile(r'<picture\b.*?</picture>|<img\b[^>]*>', re.S | re.I)
SOURCE = re.compile(r'\ssrc="/([a-zA-Z0-9_./-]+\.(?:webp|jpe?g))(?:[?]v=[0-9a-f]{12})?"')
LARGEUR = re.compile(r'\swidth="(\d+)"')
FORMAT = re.compile(r' data-tailles="auto" srcset="[^"]*" sizes="[^"]*"')


def attributs(tag):
    if tag.startswith('<picture'):
        return
    tag = FORMAT.sub('', tag)
    if 'srcset=' in tag or 'sizes=' in tag:
        return
    src = SOURCE.search(tag)
    w = LARGEUR.search(tag)
    if src and w and '..' not in src[1]:
        return src[1], int(w[1])


def variantes(entree):
    from PIL import Image, ImageOps
    nom, largeurs = entree
    source = ROOT / nom
    with Image.open(source) as original:
        img = ImageOps.exif_transpose(original)
        if getattr(original, 'is_animated', False):
            return
        w, h = img.size
        if w < 260:
            return
        partage = nom.startswith('assets/journal/partages/')
        if partage:
            tailles = (160, 320, 512) if w / h > .7 else (112, 224, 368)
        else:
            tailles = [320, 480, 768, 1080]
            if min(largeurs) <= 180 or 'logo-' in nom:
                tailles[:0] = [112, 224]
            if nom.endswith(('.jpg', '.jpeg')):
                tailles.append(w)
        resultats = []
        empreinte = hashlib.sha256(source.read_bytes()).hexdigest()
        nom_court = source.stem[:125].rstrip('-')
        for cible in sorted(set(tailles)):
            if cible > w or (cible > .85*w and nom.endswith('.webp')):
                continue
            desc = img.resize((cible, max(1, round(h*cible/w))), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            desc.save(buf, format='WEBP', quality=86, method=5)
            b = buf.getvalue()
            if len(b) >= source.stat().st_size and cible < w:
                continue
            digest = hashlib.sha256(b).hexdigest()
            rel = f'assets/apercus/{nom_court}-{cible}-{digest[:8]}.webp'
            dest = ROOT / rel
            if not dest.exists() or dest.read_bytes() != b:
                dest.write_bytes(b)
            resultats.append([rel, cible, digest])
        if not resultats:
            return
        if not partage and resultats[-1][1] < w and nom.endswith('.webp'):
            resultats.append([nom, w, empreinte])
        return nom, [empreinte, resultats]


def usages_publics():
    usages = {}
    for loc in ET.parse(ROOT / 'sitemap.xml').iterfind('.//{*}loc'):
        chemin = loc.text.removeprefix('https://shawez-immo.com/')
        if not re.fullmatch(r'[a-zA-Z0-9_/-]*', chemin):
            raise ValueError(chemin)
        page = (ROOT / chemin / 'index.html').read_text(encoding='utf-8')
        for element in BALISE.finditer(page):
            data = attributs(element[0])
            if data:
                usages.setdefault(data[0], set()).add(data[1])
    return usages


def actualiser():
    """Compléter les tailles des nouveaux visuels et remplacer les déclinaisons obsolètes."""
    inventaire = json.loads(MANIFESTE.read_text(encoding='utf-8'))
    travaux = []
    for nom, largeurs in sorted(usages_publics().items()):
        # Les photos d’annonce ont leur propre générateur. L’avatar est déjà à sa taille finale.
        if nom.startswith('annonces/') or nom == 'assets/biens/shawez-ali-96.webp':
            continue
        fichier = ROOT / nom
        if not fichier.is_file():
            continue  # Les extractions partielles sont contrôlées par optimisation.verifier.
        if fichier.resolve() != fichier:
            raise ValueError(f'Original indirect {nom}')
        if nom not in inventaire or hashlib.sha256(fichier.read_bytes()).hexdigest() != inventaire[nom][0]:
            travaux.append((nom, largeurs))
    if not travaux:
        return
    (ROOT / 'assets/apercus').mkdir(exist_ok=True)
    for entree in travaux:
        resultat = variantes(entree)
        if resultat:
            inventaire[resultat[0]] = resultat[1]
        else:
            inventaire.pop(entree[0], None)
    MANIFESTE.write_text(json.dumps(inventaire, indent=1, sort_keys=True)+'\n', encoding='utf-8')


def generer():
    usages = usages_publics()
    (ROOT / 'assets/apercus').mkdir(exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        resultats = dict(x for x in pool.map(variantes, sorted(usages.items())) if x)
    MANIFESTE.write_text(json.dumps(resultats, indent=1, sort_keys=True)+'\n', encoding='utf-8')
    print(len(resultats), 'originaux avec variantes')


def adapter(page, inventaire):
    def image(m):
        tag = m[0]
        data = attributs(tag)
        if not data:
            return tag
        nom, w = data
        tag = FORMAT.sub('', tag)
        if nom not in inventaire:
            return tag
        images = inventaire[nom][1]
        candidats = ', '.join(f'/{rel} {taille}w' for rel, taille, _ in images)
        if nom.startswith('assets/journal/partages/'):
            taille = '144px' if nom.endswith('-story.jpg') else '202px'
        elif w <= 180:
            taille = f'{w}px'
        elif 'logo-' in nom:
            taille = '172px'
        else:
            taille = f'(max-width: {w}px) 100vw, {w}px'
        attrs = f' data-tailles="auto" srcset="{candidats}" sizes="{taille}"'
        return re.sub(r'\s*/?>$', lambda fin: attrs + fin[0], tag)
    return BALISE.sub(image, page)


if __name__ == '__main__':
    generer()
