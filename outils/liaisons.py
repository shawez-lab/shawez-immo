"""Lier chaque conseil local validé au marché de sa commune, dans les deux sens."""
import re
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit


_RACINE = Path(__file__).resolve().parents[1]

# Liste fermée. La ressemblance entre deux noms de communes ne suffit pas.
# Le premier guide reste toujours visible, les suivants se déplient sur place.
_COMMUNES = {
    "ahuy": ("Ahuy", (
        "ahuy-maison-rue-seuil-intimite",
    )),
    "aiserey": ("Aiserey", (
        "aiserey-ferme-ecluse-deux-histoires",
    )),
    "arc-sur-tille": ("Arc-sur-Tille", (
        "arc-sur-tille-patrimoine-eau",
    )),
    "arnay-le-duc": ("Arnay-le-Duc", (
        "arnay-le-duc-maison-recevoir-table",
    )),
    "auxonne": ("Auxonne", (
        "auxonne-batiment-vitrine-logement",
    )),
    "beaune": ("Beaune", (
        "beaune-centre-ville-logement-vie-quotidienne-vente",
        "beaune-blanches-fleurs-logement-cheminements-vente",
        "beaune-bretonniere-vignes-rouges-maison-transformations",
        "beaune-camp-americain-histoire-maison-vente",
        "beaune-champagne-saint-nicolas-facade-rue-interieur",
        "beaune-echaliers-route-seurre-lac-presentation-bien",
        "beaune-hotel-particulier-histoire-vie-actuelle",
        "beaune-saint-jacques-appartement-lumiere-espaces",
        "beaune-saint-martin-montagne-maison-terrain-vue",
        "beaune-sans-voiture-tester-semaine-ordinaire",
        "challanges-beaune-maison-hameau-cour-dependances",
        "gigny-beaune-maison-hameau-usages-dossier-vente",
    )),
    "bligny-les-beaune": ("Bligny-lès-Beaune", (
        "bligny-les-beaune-maison-terrain-en-longueur",
    )),
    "bligny-sur-ouche": ("Bligny-sur-Ouche", (
        "bligny-sur-ouche-maison-atelier",
    )),
    "chenove": ("Chenôve", (
        "chenove-logement-vie-culturelle-cedre",
    )),
    "chevigny-saint-sauveur": ("Chevigny-Saint-Sauveur", (
        "chevigny-saint-sauveur-rez-de-jardin-copropriete",
    )),
    "corcelles-les-monts": ("Corcelles-les-Monts", (
        "corcelles-les-monts-vue-maison-cadrage",
    )),
    "couchey": ("Couchey", (
        "couchey-choisir-ventes-comparables-maison",
    )),
    "daix": ("Daix", (
        "daix-village-champmoron-bonvaux",
    )),
    "fenay": ("Fénay", (
        "fenay-domois-chevigny-reperes-maison",
    )),
    "fontaine-les-dijon": ("Fontaine-lès-Dijon", (
        "fontaine-les-dijon-vendre-rester-dans-la-commune",
    )),
    "genlis": ("Genlis", (
        "genlis-maison-velo-rangement",
    )),
    "gevrey-chambertin": ("Gevrey-Chambertin", (
        "gevrey-chambertin-vieux-bourg-gare-histoire-maison",
    )),
    "is-sur-tille": ("Is-sur-Tille", (
        "is-sur-tille-maison-trajet-gare",
    )),
    "ladoix-serrigny": ("Ladoix-Serrigny", (
        "ladoix-serrigny-maison-ambiance-sonore",
    )),
    "longvic": ("Longvic", (
        "longvic-confort-ete-vendre-logement",
    )),
    "magny-sur-tille": ("Magny-sur-Tille", (
        "magny-sur-tille-norges-etangs-abbayotte",
    )),
    "marsannay-la-cote": ("Marsannay-la-Côte", (
        "marsannay-champagne-haute-maison-jumelee",
    )),
    "meursault": ("Meursault", (
        "meursault-maison-vigneronne-cour-histoire",
    )),
    "neuilly-crimolois": ("Neuilly-Crimolois", (
        "neuilly-crimolois-ancien-nom-acte-maison",
    )),
    "nolay": ("Nolay", (
        "nolay-maison-histoire-usages-anciens",
    )),
    "perrigny-les-dijon": ("Perrigny-lès-Dijon", (
        "perrigny-les-dijon-fenetres-volets-vente",
    )),
    "plombieres-les-dijon": ("Plombières-lès-Dijon", (
        "plombieres-les-dijon-jardin-non-attenant",
    )),
    "pouilly-en-auxois": ("Pouilly-en-Auxois", (
        "pouilly-en-auxois-maisons-canal-travail",
    )),
    "quetigny": ("Quetigny", (
        "quetigny-maison-parc-chateau-architecture",
    )),
    "saint-apollinaire": ("Saint-Apollinaire", (
        "saint-apollinaire-maison-ville-transformations",
    )),
    "sainte-marie-la-blanche": ("Sainte-Marie-la-Blanche", (
        "sainte-marie-la-blanche-facade-enduit-avant-vente",
    )),
    "saulieu": ("Saulieu", (
        "saulieu-porte-cochere-stationnement",
    )),
    "savigny-les-beaune": ("Savigny-lès-Beaune", (
        "savigny-les-beaune-maison-pierres-jardin-histoire",
    )),
    "sennecey-les-dijon": ("Sennecey-lès-Dijon", (
        "sennecey-les-dijon-facade-pierre-brique",
    )),
    "seurre": ("Seurre", (
        "seurre-maison-jardin-fruitier",
    )),
    "talant": ("Talant", (
        "talant-vendre-maison-pieces-irregulieres",
    )),
    "venarey-les-laumes": ("Venarey-les-Laumes", (
        "venarey-les-laumes-maison-equipements-acces",
    )),
}
_PRIX = {"prix-immobilier-" + ville + "/index.html": ville for ville in _COMMUNES}
_GUIDES = {
    "conseils-vendeurs/" + guide + "/index.html": ville
    for ville, (_, guides) in _COMMUNES.items()
    for guide in guides
}
_BLOC = re.compile(r'<!-- lectures-locales -->.*?<!-- /lectures-locales -->\n?', re.S)
_H1 = re.compile(r'<h1\b[^>]*>(.*?)</h1\s*>', re.S | re.I)
_LIENS = re.compile(r"""<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1""", re.S | re.I)
_ARTICLE = '<div class="article">'
_SOURCES = '<section aria-label="Sources et références">'
_QUESTIONS = '<h2 id="questions">'


def _titre(chemin):
    """Le titre visible peut varier après une révision du journal."""
    try:
        page = (_RACINE / chemin / 'index.html').read_text(encoding='utf-8')
    except FileNotFoundError:
        return ''
    titre = _H1.search(page)
    if not titre:
        return ''
    texte = unescape(re.sub(r'<[^>]+>', '', titre.group(1)))
    return re.sub(r'[ \t\r\n]+', ' ', texte).strip()


def _presents(main):
    chemins = set()
    for _, href in _LIENS.findall(main):
        try:
            url = urlsplit(unescape(href))
        except ValueError:
            continue
        if url.netloc.lower() in ('', 'shawez-immo.com', 'www.shawez-immo.com'):
            chemins.add(url.path.removesuffix('index.html').rstrip('/'))
    return chemins


def _lien(chemin, texte):
    return '<a href="/' + chemin + '/">' + escape(texte) + '</a>'


def appliquer(s, chemin):
    """Retourner le HTML sans toucher aux autres liens ni aux pages non retenues."""
    guide = chemin in _GUIDES
    ville = _GUIDES.get(chemin) or _PRIX.get(chemin)
    if ville is None:
        return s
    s = _BLOC.sub('', s)
    debut = s.find('<main')
    fin = s.find('</main>', debut)
    article = s.find(_ARTICLE, debut, fin)
    if debut < 0 or fin < 0 or article < 0:
        return s
    emplacement = s.find(_SOURCES if guide else _QUESTIONS, article, fin)
    if emplacement < 0:
        return s
    nom, slugs = _COMMUNES[ville]
    presents = _presents(s[debut:fin])
    liens = []
    if guide:
        prix = 'prix-immobilier-' + ville
        if '/' + prix not in presents and (_RACINE / prix / 'index.html').is_file():
            liens.append(_lien(prix, 'Consulter les prix de vente à ' + nom))
        label = 'Le marché local'
    else:
        for slug in slugs:
            cible = 'conseils-vendeurs/' + slug
            if '/' + cible in presents:
                continue
            titre = _titre(cible)
            if titre:
                liens.append(_lien(cible, titre))
        label = 'À lire aussi'
    if not liens:
        return s
    bloc = '<!-- lectures-locales --><div class="sa-local"><span>' + label + '</span>' + liens[0]
    if len(liens) > 1:
        n = len(liens) - 1
        texte = ('1 autre article' if n == 1 else str(n) + ' autres articles') + ' sur ' + nom
        bloc += '<details><summary>' + escape(texte) + '</summary>' + ''.join(liens[1:]) + '</details>'
    bloc += '</div><!-- /lectures-locales -->\n'
    return s[:emplacement] + bloc + s[emplacement:]
