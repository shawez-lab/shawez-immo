"""Dates de rédaction des études de prix, relevées dans l'historique de main.

Le générateur du 18 novembre a remplacé la date de première publication
des études d'octobre par celle de la mise à jour. Pour ces pages uniquement,
on reprend le premier ajout et la révision éditoriale du texte, avec le
décalage horaire enregistré à chaque fois. Aucun horodatage de construction.
"""
from pathlib import Path
import json
import re
from .fraicheur import SCRIPT, SITE

_DATES = json.loads(Path(__file__).with_name('dates-prix.json').read_text(encoding='utf-8'))


def appliquer(s, chemin):
    page = re.fullmatch(r'prix-immobilier-([a-z-]+)/index\.html', chemin)
    if not page or page[1] not in _DATES['articles']:
        return s
    initial, revision = (_DATES['editions'][ref] for ref in _DATES['articles'][page[1]])
    identifiant = SITE + '/' + chemin.removesuffix('index.html') + '#article'

    def ajuster(m):
        if identifiant not in m['json']:
            return m[0]
        data = json.loads(m['json'])
        change = False
        for article in data.get('@graph', []) if isinstance(data, dict) else []:
            if article.get('@type') != 'Article' or article.get('@id') != identifiant:
                continue
            if article.get('datePublished') in (initial[:10], '2026-11-18'):
                article['datePublished'] = initial
                change = True
            if article.get('dateModified') in (revision[:10], '2026-11-18', '2026-10-17'):
                article['dateModified'] = revision
                change = True
        if not change:
            return m[0]
        return m['ouvre'] + json.dumps(data, ensure_ascii=False).replace('</','<\\/') + m['ferme']

    return SCRIPT.sub(ajuster, s)
