"""Chemins de lecture du site. Appeler en dernier dans maison.appliquer, après les autres contenus."""
from html import escape, unescape
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]

_PRIX = '/prix-immobilier-cote-d-or/'
_SECTEURS = '/secteurs-dijon-nuits-saint-georges-beaune/'
_CATALOGUE = '/biens-a-vendre-dijon/'
_BEZE = '/biens/349a-maison-beze/'
_MAISON = '/biens/535-maison-dijon/'
_FILM = '/videos/535-maison-dijon/'
_QUARTIER = '/estimation-immobiliere-dijon/montchapet/'
_GUIDE_B = '/conseils-vendeurs/beze-maison-riviere-usages/'
_GUIDE_M = '/conseils-vendeurs/montchapet-marmuzots-estimation-maison-differences/'

_COMMUNES = {
    '/immobilier-fontaine-les-dijon/': (
        'fontaine-les-dijon', '1,3 km', 'Ce rayon peut dépasser les limites de Fontaine-lès-Dijon. '
        'Pour situer votre maison, consultez aussi les ', 'ventes dans la seule commune de Fontaine-lès-Dijon'),
    '/agent-immobilier-beaune/': (
        'beaune', '2 km', 'Pour un logement plus éloigné du centre, élargissez la recherche aux ',
        'ventes de maisons et d’appartements dans toute la commune de Beaune'),
    '/immobilier-nuits-saint-georges/': (
        'nuits-saint-georges', '1,5 km', 'Pour comparer sur trois années complètes, retrouvez les ',
        'prix de vente dans la commune de Nuits-Saint-Georges de 2023 à 2025'),
}
_ENCART = re.compile(r'<!-- renvoi-local -->.*?<!-- /renvoi-local -->', re.S)
_MARCHE = re.compile(r'<!-- marche-communal -->.*?<!-- /marche-communal -->', re.S)
_MAILLAGE = re.compile(r'<!-- maillage -->.*?<!-- /maillage -->', re.S)
_A = re.compile(r'<a\b[^>]*?\shref=(["\x27])([^"\x27]*)\1[^>]*>.*?</a>', re.I | re.S)


def _page(url):
    try:
        return (ROOT / url.strip('/') / 'index.html').read_text(encoding='utf-8')
    except FileNotFoundError:
        return ''


def _existe(url, ancre=''):
    page = _page(url)
    return bool('<main' in page and 'name="robots" content="noindex' not in page
                and (not ancre or 'id="' + ancre + '"' in page))


def _chemin(a):
    p = urlsplit(unescape(a[2]))
    if p.scheme not in ('', 'http', 'https') or p.netloc not in ('', 'shawez-immo.com', 'www.shawez-immo.com'):
        return ''
    return p.path.removesuffix('index.html').rstrip('/') + '/'


def _deja(corps, url):
    return any(_chemin(a) == url for a in _A.finditer(corps))


def _lien(url, libelle):
    return '<a class="link" href="' + escape(url) + '">' + escape(libelle) + '</a>'


def _bloc(contenu):
    return '<!-- renvoi-local -->' + contenu + '<!-- /renvoi-local -->'


def _active(url, fiche=None):
    """Le catalogue public et la fiche doivent toujours concorder, sans cache inter-génération."""
    catalogue = _page(_CATALOGUE)
    grille = re.search(r'<ul\b[^>]*\bid="bl-grid"[^>]*>(.*?)</ul>', catalogue, re.S)
    if not grille or not _deja(grille[1], url):
        return False
    s = _page(url) if fiche is None else fiche
    return ('id="bf"' in s and 'name="robots" content="noindex' not in s
            and 'rel="canonical" href="https://shawez-immo.com' + url + '"' in s)


def _contexte(url, fiche=None):
    s = _page(url) if fiche is None else fiche
    if not _active(url, s):
        return False
    if url == _BEZE:
        return 'à Bèze' in s and 'Maison 6 pièces' in s and 'dépendances' in s
    if url == _MAISON:
        return bool('Montchapet' in s and 'Maison 6 pièces' in s and re.search(r'(?i)quatre chambres[^.<]*au même niveau', s))
    return False


def _commune(m, route):
    slug, rayon, avant, titre = _COMMUNES[route]
    cible = '/prix-immobilier-' + slug + '/'
    if not _existe(cible, 'les-prix-a-retenir'):
        return _MARCHE.sub('', m)
    phrase = re.search(r'<p>En 2025, [^<]*dans un rayon de ' + re.escape(rayon) + r' autour du centre de [^<]*</p>', m)
    if not phrase:
        return _MARCHE.sub('', m)
    # Déplacer le lien de la carte « Pages utiles » au voisinage des chiffres.
    # Le générateur de maillage peut recréer la carte à chaque passage.
    def trier(bloc):
        return _A.sub(lambda a: '' if _chemin(a) == cible else a[0], bloc[0])
    m = _MAILLAGE.sub(trier, _MARCHE.sub('', m))
    if _deja(m, cible):
        return m
    p = ('<!-- marche-communal --><p>' + avant + _lien(cible + '#les-prix-a-retenir', titre)
         + '.</p><!-- /marche-communal -->')
    return m.replace(phrase[0], phrase[0] + p, 1)


def _guides(m, route):
    # La rangée de liens contextuels reste hors du texte exporté dans le flux RSS.
    if route == _GUIDE_B:
        url = _BEZE
        if not _contexte(url):
            return m
        point = '<!-- choix-bien -->'
        titre = 'À voir dans le village de Bèze, une maison de six pièces avec dépendances'
    else:
        url = _FILM
        film = _page(url)
        if not (_contexte(_MAISON) and 'class="route sa-cinema"' in film
                and 'Montchapet' in film and _deja(film, _MAISON) and _existe(url)):
            return m
        point = '<h2 id="section-6">Engager la vente'
        titre = 'Suivre en vidéo la circulation entre les pièces d’une maison à Montchapet'
    if _deja(m, url):
        return m
    bloc = _bloc('<div class="btn-row">' + _lien(url, titre) + '</div>')
    return m.replace(point, bloc + point, 1)


def _fiche(m, route, s):
    if not _active(route, s):
        return m
    cible = titre = ''
    if route == _BEZE and _contexte(route, s):
        cible, titre = _GUIDE_B, 'À Bèze, comprendre la place de la rivière dans la vie du village'
    if route == _MAISON and _contexte(route, s):
        cible, titre = _QUARTIER, 'Voir les prix de vente du quartier Montchapet'
    if cible and not _deja(m, cible) and _existe(cible):
        loc = re.search(r'<section class="bf-sec" aria-labelledby="h-loc">.*?</section>', m, re.S)
        if loc:
            pos = loc.end() - len('</section>')
            m = m[:pos] + _bloc('<p>' + _lien(cible, titre) + '</p>') + m[pos:]
    # Le bloc « À voir aussi » n’existe que s’il reste des biens voisins.
    sans_fil = re.sub(r'<ol\b[^>]*\bbi-crumb\b.*?</ol>', '', m, flags=re.S)
    if not _deja(sans_fil, _CATALOGUE):
        fin = '</section></div><aside class="bf-card bf-desk"'
        lien = _bloc('<p class="btn-row">' + _lien(_CATALOGUE, 'Revenir à tous les biens à vendre') + '</p>')
        m = m.replace(fin, '</section>' + lien + '</div><aside class="bf-card bf-desk"', 1)
    return m


def _adapter(m, route):
    m = _ENCART.sub('', m)
    if route == '/prix-immobilier-chenove/':
        film = '/videos/chenove-grands-crus-vue/'
        if _existe(film, 'visite-film') and not _deja(m, film):
            point = '<h2 id="la-fourchette">'
            lien = _lien(film, 'Visiter en vidéo un T4 avec deux terrasses aux Grands Crus')
            bloc = _bloc('<p>' + lien + ' à Chenôve. La visite montre aussi la vue sur les vignes.</p>')
            m = m.replace(point, bloc + point, 1)
    if route == '/videos/469-maison-neuilly-crimolois/':
        guide = '/prix-immobilier-neuilly-crimolois/'
        if _existe(guide, 'ventes-et-trajets') and not _deja(m, guide):
            point = '<p data-film-direct>'
            lien = _lien(guide + '#ventes-et-trajets', 'Voir les ventes de maisons de cinq pièces ou plus à Neuilly-Crimolois')
            m = m.replace(point, _bloc('<p><u>' + lien + '</u></p>') + point, 1)
    if route in _COMMUNES:
        return _commune(m, route)
    if route in (_GUIDE_B, _GUIDE_M):
        return _guides(m, route)
    if route == '/prix-immobilier-dijon/' and not _deja(m, _CATALOGUE):
        url = _CATALOGUE + '?commune=Dijon'
        catalogue = _page(_CATALOGUE)
        if (_existe(_CATALOGUE) and 'href="' + url + '"' in catalogue
                and re.search(r'<li\b[^>]*\bdata-commune="Dijon"', catalogue)):
            point = '<h2 id="ce-qui-fait-varier-le-prix">'
            bloc = _bloc('<p>' + _lien(url, 'Voir les biens à vendre à Dijon')
                         + '. Les annonces indiquent les prix demandés. Les médianes ci-dessus reposent '
                         'sur les prix de vente enregistrés.</p>')
            m = m.replace(point, bloc + point, 1)
    if re.fullmatch(r'/estimation-immobiliere-dijon/[a-z0-9-]+/', route):
        source = '/estimation-immobiliere-dijon/#quartiers'
        cible = '/prix-immobilier-dijon/#secteur-par-secteur'
        if not _existe('/prix-immobilier-dijon/', 'secteur-par-secteur'):
            source, cible = cible, source
        fin = '">Comparer les neuf quartiers de Dijon</a>'
        m = m.replace('href="' + source + fin, 'href="' + cible + fin, 1)
    if route == _QUARTIER:
        point = '<p><a href="' + _GUIDE_M + '">'
        if _contexte(_MAISON) and not _deja(m, _MAISON):
            bloc = _bloc('<p>' + _lien(_MAISON, 'Voir une maison à Montchapet avec quatre chambres au même niveau') + '</p>')
            m = m.replace(point, bloc + point, 1)
        return m
    if route == '/':
        if _existe(_PRIX, 'le-tableau'):
            m = m.replace('href="' + _PRIX + '">Consulter les prix et les ventes par commune',
                          'href="' + _PRIX + '#le-tableau">Comparer les prix de vente par commune')
        if _existe(_SECTEURS, 'prix-commune'):
            m = m.replace('href="' + _SECTEURS + '">Voir mes secteurs d\'intervention',
                          'href="' + _SECTEURS + '#prix-commune">Écoles et trajets par commune')
        return m
    if route == _PRIX and _existe(_SECTEURS, 'prix-commune'):
        m = re.sub(r'[ \t]*<p>(?:Cliquez sur une commune pour voir le détail|Le tableau regroupe les communes comptant).*?</p>',
                   '', m, count=1, flags=re.S)
        cible = '<h2 id="le-tableau">'
        if cible not in m:
            return m
        # Référence sur les mêmes années complètes que le tableau. La série du
        # semestre récent reste indépendante et ne sert pas au comparateur.
        texte = ('<p id="serie-dijon">À <a href="/prix-immobilier-dijon/">Dijon</a>, de 2023 à 2025, '
                 'le prix médian atteint <strong data-prix="app">2 640 €/m²</strong> pour les '
                 '<span data-n="app">7 422</span> appartements et <strong data-prix="mai">3 300 €/m²</strong> '
                 'pour les <span data-n="mai">1 063</span> maisons de la sélection DVF. '
                 'Les prix au m² sont arrondis à la dizaine d’euros.</p>'
                 '<p id="seuil-communes">Les communes du tableau comptent au moins 30 ventes de logements sur ces trois ans, '
                 'dont au moins 20 pour un même type de bien. Un tiret indique moins de 10 ventes de ce type. '
                 'Pour départager deux communes, consultez aussi les '
                 + _lien(_SECTEURS + '#prix-commune', 'écoles et trajets') + '.</p>')
        return m.replace(cible, _bloc(texte) + cible, 1)
    if route.startswith('/prix-immobilier-') and 'id="ventes-et-trajets"' in m and _existe(_PRIX, 'le-tableau'):
        m = m.replace('href="' + _PRIX + '">Toutes les communes</a>',
                      'href="' + _PRIX + '#le-tableau">Comparer les prix en Côte-d’Or</a>')
    return m


def appliquer(s, chemin):
    """Appeler avec le HTML complet et le chemin relatif, après parcours_local, quartiers et territoire."""
    route = '/' + str(chemin).lstrip('/').removesuffix('index.html')
    a, b = s.find('<main'), s.find('</main>')
    if a < 0 or b <= a:
        return s
    m = s[a:b]
    if route.startswith('/biens/'):
        m = _fiche(_ENCART.sub('', m), route, s)
    else:
        m = _adapter(m, route)
    return s[:a] + m + s[b:]
