"""Conserver le titre final des conseils, jusque dans les liens de partage."""
from html import escape, unescape
import re
from urllib.parse import quote

_ARTICLE = re.compile(r'conseils-vendeurs/([a-z0-9-]+)/index\.html')
_BLOC = re.compile(r'<!-- partage-article -->.*?<!-- /partage-article -->', re.S)
_WA = re.compile(r'href="https://wa\.me/\?text=[^"]*"')
_MAIL = re.compile(r'href="mailto:\?subject=[^"]*"')


_ALT = re.compile(r'(<meta (?:property="og|name="twitter):image:alt" content="Portrait de Shawez Ali et titre de l’article « )([^"]+)( »")')


def appliquer(s, chemin):
    """Aligner les deux liens et les textes alternatifs qui citent un ancien titre."""
    article = _ARTICLE.fullmatch(chemin)
    if not article or '<!-- partage-article -->' not in s:
        return s
    blocs = list(_BLOC.finditer(s))
    titres = re.findall(r'<meta property="og:title" content="([^"]+)"', s)
    urls = re.findall(r'<meta property="og:url" content="([^"]+)"', s)
    adresse = f'https://shawez-immo.com/conseils-vendeurs/{article[1]}/'
    if len(blocs) != 1 or len(titres) != 1 or urls != [adresse]:
        raise ValueError(f'Partage à examiner pour {chemin}')
    titre = unescape(titres[0])
    lien = quote(adresse, safe='')
    objet = quote(titre, safe='')
    bloc = blocs[0]
    texte, n = _WA.subn(f'href="https://wa.me/?text={objet}%0A{lien}"', bloc[0])
    texte, m = _MAIL.subn(f'href="mailto:?subject={objet}&amp;body={objet}%0A%0A{lien}"', texte)
    if n != 1 or m != 1:
        raise ValueError(f'Liens de partage à examiner pour {chemin}')
    s = s[:bloc.start()] + texte + s[bloc.end():]
    def remplacer(m):
        if unescape(m[2]) == titre:
            return m[0]
        return m[1] + escape(titre, quote=True) + m[3]
    return visuels_versionnes(_ALT.sub(remplacer, s), article[1])


def visuels_versionnes(s, slug):
    """Forcer une URL distincte lorsque le portrait d’une carte a changé."""
    if slug not in ('location-gerance-couple-consentement-propriete-fonds', 'magny-sur-tille-norges-etangs-abbayotte', 'maladiere-drapeau-clemenceau-trois-histoires-vendre', 'nolay-maison-histoire-usages-anciens', 'presenter-jardin-hiver-photos-saisons', 'terrain-eaux-pluviales-infiltration-exutoire', 'vendre-maison-succession-dijon', 'vendre-restaurant-copropriete-reglement-activites'):
        return s
    if '/portraits/shawez-ali-bras-croises-veste-rose.webp' not in s:
        return s
    from hashlib import sha256
    from pathlib import Path
    racine = Path(__file__).resolve().parents[2]
    for format_carte in ('lien', 'post', 'story'):
        chemin = '/assets/journal/partages/shawez-ali-' + slug + '-' + format_carte + '.jpg'
        fichier = racine / chemin[1:]
        if chemin not in s or not fichier.is_file():
            continue
        version = sha256(fichier.read_bytes()).hexdigest()[:12]
        s = re.sub(re.escape(chemin) + r'(?:[?]v=[0-9a-f]{12})?(?=")', chemin + '?v=' + version, s)
    return s
