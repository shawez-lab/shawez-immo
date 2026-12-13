"""Rectifications documentées des guides et des légendes du flux."""
from pathlib import Path
import json

REGLES = json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))


def appliquer(s, chemin):
    if chemin in ('index.html', 'conseils/feed.xml'):
        for avant, apres in REGLES['images'].items():
            s = s.replace(avant, apres)
    for avant, apres in REGLES['pages'].get(chemin, []):
        s = s.replace(avant, apres)
        if "'" in avant:
            s = s.replace(avant.replace("'", "&#x27;"), apres)
    return s
