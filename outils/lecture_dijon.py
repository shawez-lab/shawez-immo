"""Renvois éditoriaux entre le journal, les quartiers et les services de Dijon."""
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urljoin, urlsplit


_SITE = 'https://shawez-immo.com'
_GUIDES = '/conseils-vendeurs/'
_ESTIMATION = '/estimation-immobiliere-dijon/'
_MAISON = '/vendre-bien-immobilier-dijon/'
_MAIN = re.compile(r'<main\b[^>]*>.*?</main>', flags=re.S | re.I)
_BLOC = re.compile(r'<!-- sa-lecture-dijon -->.*?<!-- /sa-lecture-dijon -->', re.S)
_REPERES = {
    # Mettre le lien après le développement concerné, avant de changer de sujet.
    'video-immobiliere-son-environnement-propriete': 'Utiliser les cartes publiques',
    'dijon-facade-ancienne-histoire-appartement': 'Écrire une légende',
    'copropriete-suivre-chantier-trois-ans-pv': 'Ne pas calculer votre charge',
    'etudiant-dijon-acheter-logement-adapte': 'Séparer achat, séjour et occupation',
    'acheteur-americain-relire-plan-francais': 'Lever l’ambiguïté des niveaux',
    'gresilles-dijon-dossier-immeuble-vendre-logement': 'Décrire l’appartement depuis ses fenêtres',
    'local-velos-copropriete-droits-achat': 'Le règlement intérieur',
    'montchapet-marmuzots-estimation-maison-differences': 'Filmer les relations entre les espaces',
}


def _liens():
    table = {}
    for ligne in json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8')):
        a, b = ligne['source'], ligne['cible']
        if not (b.startswith(_GUIDES) and not a.startswith(_GUIDES)
                and all(re.fullmatch(r'/(?:[a-z0-9-]+/)+', p) for p in (a, b))):
            raise ValueError('Chemin de lecture Dijon invalide')
        for ici, ailleurs, texte in ((a, b, ligne['ancre']), (b, a, ligne['retour'])):
            liens = table.setdefault(ici, {})
            if ailleurs in liens or len(liens) >= 3 or not texte.strip():
                raise ValueError('Vérifier les liens de lecture Dijon')
            liens[ailleurs] = texte
    return table


_LIENS = _liens()


class _Destinations(HTMLParser):
    """Les URL absolues, relatives, paramétrées ou avec une ancre comptent une seule fois."""
    def __init__(self, chemin):
        super().__init__(convert_charrefs=True)
        self.base = _SITE + chemin
        self.vues = set()

    def handle_starttag(self, tag, attrs):
        if tag != 'a':
            return
        href = dict(attrs).get('href')
        if not href:
            return
        try:
            url = urlsplit(urljoin(self.base, href.strip()))
        except ValueError:
            return
        if url.hostname in ('shawez-immo.com', 'www.shawez-immo.com'):
            self.vues.add(url.path.removesuffix('index.html').rstrip('/') + '/')


def _article(page, chemin):
    suite = _REPERES.get(chemin.split('/')[-2])
    if suite:
        for h in re.finditer(r'<h2\b[^>]*>(.*?)</h2>', page, re.S):
            titre = unescape(re.sub(r'<[^>]+>', '', h[1])).strip()
            if titre.startswith(suite) and page[:h.start()].rstrip().endswith('</p>'):
                return h.start()
    # Fin du texte de fond, avant la bibliographie, la prise de contact et le partage.
    return page.find('<section aria-label="Sources et références">')


def _quartier(page, chemin):
    quartier = chemin.split('/')[-2]
    if quartier.startswith(('bourroches-', 'fontaine-d-ouche-', 'universite')):
        # À la suite du paragraphe sur le tram, le relief ou le trajet vers le campus.
        debut = page.find('<section class="sa-q-vie"')
        if debut != -1:
            point = page.find('</div></section><!-- /sa-quartier-vie -->', debut)
            if point != -1:
                return point
    # La première question est propre au quartier. La suivante porte sur les DVF en général.
    reponse = re.search(r'<h2>Vos questions sur l[’\x27]estimation\.?</h2>\s*'
                         r'<h3>[^<]+</h3>\s*<p>(?:(?!</p>).)*</p>', page, re.S)
    return reponse.end() if reponse else -1


def _position(page, chemin):
    if chemin.startswith(_GUIDES):
        return _article(page, chemin)
    if chemin == _ESTIMATION:
        debut = page.find('<div class="em-visite">')
        point = page.find('<div class="btn-row">', debut)
        if debut >= 0 and point > debut and page[:point].rstrip().endswith('</p>'):
            return point
        return -1
    if chemin.startswith(_ESTIMATION):
        return _quartier(page, chemin)
    if chemin == _MAISON:
        # Après les deux cartes de preuves, hors de la grille.
        debut = page.find('<div class="proofs">')
        suite = page.find('<div class="second rv">', debut)
        if debut >= 0 and suite > debut:
            return page.rfind('</div>', debut, suite)
        return -1
    # Pages appartement, maison et immeuble, après les pièces à réunir.
    debut = page.find('<h2 id="preparer">')
    return page.find('<h2 id="mandat">', debut) if debut >= 0 else -1


def appliquer(s, chemin):
    """Accepte un chemin relatif avec index.html. Ne modifie que les renvois balisés."""
    url = '/' + str(chemin).removesuffix('index.html').strip('/') + '/'
    if url not in _LIENS and '<!-- sa-lecture-dijon -->' not in s:
        return s
    s = _BLOC.sub('', s)
    if url not in _LIENS:
        return s
    main = _MAIN.search(s)
    if not main:
        return s
    page = main[0]
    position = _position(page, url)
    if position < 0:
        return s
    liens = _Destinations(url)
    liens.feed(page)
    liens.close()
    contenu = ''.join(
        '<a href="' + escape(cible, quote=True) + '"><span>' + escape(texte)
        + '</span><span aria-hidden="true">→</span></a>'
        for cible, texte in _LIENS[url].items() if cible not in liens.vues
    )
    if not contenu:
        return s
    label = 'À Dijon' if url.startswith(_GUIDES) else 'Dans le journal de Shawez'
    bloc = ('<!-- sa-lecture-dijon --><div class="sa-lecture-dijon" role="group" aria-label="'
            + label + '">' + contenu + '</div><!-- /sa-lecture-dijon -->')
    i = main.start() + position
    return s[:i] + bloc + s[i:]
