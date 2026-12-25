"""Surface du terrain : unité de la case de l'agence, et cases fausses déjà relues.

L'agence affiche les petits terrains en m² et les domaines en hectares (« 1,59 ha »). Lire le nombre sans son
unité donnait « Terrain de 2 m² » pour un château.
"""
import json, re

from commun import P

CASES_RELUES = P('outils', 'biens', 'cases-relues.json')


def en_m2(case):
    """« 856 m² » donne 856, « 15,88 ha » donne 158800. Sans unité, ce sont des m². Rien de lisible : None."""
    m = re.match(r'(\d+(?:\.\d+)?)(ha\b|hectares?\b)?', re.sub(r'\s', '', str(case or '')).replace(',', '.'), re.I)
    return round(float(m[1]) * (10000 if m[2] else 1), 2) if m else None


def en_clair(surface, fr):
    """Un domaine se lit en hectares, un jardin en m². `fr` écrit les nombres comme la page appelante."""
    if surface >= 10000:
        return '%s hectare%s' % (fr(surface / 10000, True), 's' if surface >= 20000 else '')
    return '%s m²' % fr(surface)


def relire(ref, cases):
    """Remplace une case fausse par la valeur lue sur les documents du bien (cases-relues.json).

    La correction ne vaut que pour la valeur fausse notée : dès que l'agence change sa case, c'est la sienne qui passe.
    « compo » est la ligne « 4 pièces - 125 m² » de sa liste, d'où viennent les pièces et la surface. Une valeur juste
    vide retire la case.
    """
    with open(CASES_RELUES, encoding='utf-8') as f:
        relues = json.load(f).get(str(ref), {})
    serre = lambda v: re.sub(r'\s', '', str(v))
    return {k: relues[k]['juste'] if k in relues and serre(v) == serre(relues[k]['affiche']) else v
            for k, v in cases.items()}
