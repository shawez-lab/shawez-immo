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


def revision(s, chemin, scripts):
    """Synchroniser les dates visibles et structurées des articles corrigés."""
    if chemin not in REGLES.get("revisions", {}):
        return s
    initial, date = REGLES["revisions"][chemin]
    libelle = "Updated 13 December 2026" if chemin.startswith("en/") else "Mis à jour le 13 décembre 2026"
    marque = f'<time datetime="{date}">{libelle}</time>'
    s = s.replace(f"<span>{initial}</span>", f"<span>{marque}</span>", 1)
    if marque not in s:
        return s

    def mettre_a_jour(m):
        bloc = json.loads(m[2])
        modifie = False
        for o in bloc.get("@graph", []) if isinstance(bloc, dict) else []:
            if o.get("@type") in ("Article", "WebPage") and o.get("dateModified", "") < date:
                o["dateModified"] = date
                modifie = True
        if not modifie:
            return m[0]
        return m[1]+json.dumps(bloc, ensure_ascii=False).replace("</", "<\\/")+m[3]
    return scripts.sub(mettre_a_jour, s)
