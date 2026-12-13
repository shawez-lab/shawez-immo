"""Orienter le lecteur des guides sélectionnés dès l’encart qui suit le chapeau."""
import json
import re
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit


_FICHIER = Path(__file__).with_suffix('.json')
_GUIDES = {
    item['article'].lstrip('/') + 'index.html': item
    for item in json.loads(_FICHIER.read_text(encoding='utf-8'))
}
_ENCART = re.compile(
    r'<!-- acquisition-estimation --><aside class="acq-est" '
    r'aria-label="(?:Votre estimation avec Shawez|Pour aller plus loin)">'
    r'<p class="acq-est-title">[^<]*</p><p class="acq-est-copy">[^<]*</p>'
    r'<div class="acq-est-actions"><a class="btn btn-primary" href="[^"]+">[^<]*'
    r'(?=<span aria-hidden="true">→</span></a>)'
)
_LIEN = re.compile(r'<a\b[^>]*?\bhref=["\'](/[^"\']*)["\']')


def appliquer(s, chemin):
    """Conserver les autres boutons, l’appel et les repères du générateur SEO."""
    guide = _GUIDES.get(chemin)
    if not guide:
        return s
    bloc = _ENCART.search(s)
    if not bloc:
        return s
    cible = guide['cible']
    url = urlsplit(cible)
    if url.netloc or not re.fullmatch(r'/(?:[a-z0-9-]+/)+', url.path):
        raise ValueError('Destination interne attendue pour ' + chemin)
    if url.path == guide['article']:
        return s

    # Un autre lien du texte ou des lectures complémentaires peut avoir changé
    # depuis la sélection. Les filtres distincts du catalogue restent utiles.
    debut = s.rfind('<main', 0, bloc.start())
    fin = s.find('</main>', bloc.end())
    reste = s[max(0, debut):bloc.start()] + s[bloc.end():fin if fin >= 0 else None]
    for href in _LIEN.findall(reste):
        voisin = unescape(href).split('#', 1)[0]
        if voisin == cible.split('#', 1)[0]:
            return s

    encart = (
        '<!-- acquisition-estimation --><aside class="acq-est" aria-label="Pour aller plus loin">'
        f'<p class="acq-est-title">{escape(guide["titre"])}</p>'
        f'<p class="acq-est-copy">{escape(guide["texte"])}</p>'
        '<div class="acq-est-actions"><a class="btn btn-primary" '
        f'href="{escape(cible)}">{escape(guide["libelle"])} '
    )
    return s[:bloc.start()] + encart + s[bloc.end():]
