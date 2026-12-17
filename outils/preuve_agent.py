"""Exemple dijonnais de visite et de comparaison. Uniquement sur la page agent."""
from html import unescape
from pathlib import Path
import re

ANCRE = 'vente-centre-dijon'
FILM = '/videos/dijon-appartement-vendu/'
VENTES = '/estimation-immobiliere-dijon/centre-ville/'
INTRO = ('<p class="lede">Je suis Shawez Ali, agent immobilier chez GRAVELIN IMMO à Dijon. Pourquoi filmer le couloir d’un appartement du centre de Dijon&nbsp;? '
         '<a class="link" href="#vente-centre-dijon"><u>Ce que je regarde en visite</u></a></p>')
CAS = """<h2 id="vente-centre-dijon">Un appartement vendu dans le centre de Dijon</h2>
        <p>Quand vous visitez un appartement, vous voulez savoir si vous aurez besoin d’une armoire. <a href="/videos/dijon-appartement-vendu/?t=26#visite-film">À 26 secondes du film, j’ouvre les placards</a> du couloir. Vous voyez tout de suite la place qu’ils offrent.</p>
        <p><strong>Quelles ventes retenir pour estimer le vôtre&nbsp;?</strong> Prenons deux ventes publiées dans le quartier. En décembre 2025, un 55&nbsp;m² s’est vendu 126&#8239;900&nbsp;€ et un 67&nbsp;m², 130&#8239;000&nbsp;€. Pour 12&nbsp;m² de différence, l’écart est de 3&#8239;100&nbsp;€.</p>
        <p>Le <a href="/estimation-immobiliere-dijon/centre-ville/#ventes">tableau des ventes du centre (DVF)</a> ne dit rien de la lumière dans le séjour, de l’étage ou des travaux votés. En visite, je regarde ces points avec vous. Si vous hésitez entre deux prix, demandez-moi quelle vente j’ai retenue pour votre avis de valeur écrit et pourquoi.</p>"""


def _texte(s: str) -> str:
    return ' '.join(unescape(re.sub(r'<[^>]+>', ' ', s)).split())


def appliquer(s: str, root: Path) -> str:
    if 'id="vente-centre-dijon"' in s:
        return s
    if not re.search(r'<link\b(?=[^>]*rel="canonical")(?=[^>]*href="https://shawez-immo.com/agent-immobilier-dijon/")', s):
        return s
    film = (root / FILM.strip('/') / 'index.html').read_text(encoding='utf-8')
    quartier = (root / VENTES.strip('/') / 'index.html').read_text(encoding='utf-8')
    if '?t=26#visite-film' not in film or 'ouvre ensuite les rangements' not in _texte(film):
        raise ValueError('Vérifier le chapitre à 26 s du film de Dijon.')
    extrait = re.search(r'<section\b[^>]*id="ventes"[^>]*>.*?</section>', quartier, flags=re.S)
    ventes = _texte(extrait[0]) if extrait else ''
    if not all(v in ventes for v in ('12/2025 Appartement 55 m² 126 900 €', '12/2025 Appartement 67 m² 130 000 €')):
        raise ValueError('Vérifier les deux ventes DVF de décembre 2025.')
    toc = '<li><a href="#qui-je-suis">'
    if s.count(toc) != 1:
        raise ValueError('Vérifier le sommaire de la page agent.')
    s = s.replace(toc, '<li><a href="#vente-centre-dijon">Un appartement vendu dans le centre</a></li>' + toc, 1)
    s, nb = re.subn(r'<p class="lede">Je suis Shawez Ali,[^<]*</p>', INTRO, s, count=1)
    s, cas = re.subn(r'<p>Vous cherchez un agent immobilier à Dijon pour vendre, acheter ou louer \?[^<]*</p>', CAS, s, count=1)
    if not (nb and cas):
        raise ValueError('Vérifier l’introduction de la page agent.')
    return s
