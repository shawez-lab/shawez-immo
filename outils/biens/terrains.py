"""Surface du terrain : unité de la case de l'agence, cases fausses déjà relues et année des prix de l'énergie.

L'agence affiche les petits terrains en m² et les domaines en hectares (« 1,59 ha »). Lire le nombre sans son
unité donnait « Terrain de 2 m² » pour un château.
"""
import json, re

from commun import P

CASES_RELUES = P('outils', 'biens', 'cases-relues.json')
PRIX_ENERGIE = P('outils', 'biens', 'prix-energie.json')


def _serre(v):
    return re.sub(r'\s', '', str(v))


def en_m2(case):
    """« 856 m² » donne 856, « 15,88 ha » donne 158800. Sans unité, ce sont des m². Rien de lisible : None."""
    m = re.match(r'(\d+(?:\.\d+)?)(ha\b|hectares?\b)?', re.sub(r'\s', '', str(case or '')).replace(',', '.'), re.I)
    return round(float(m[1]) * (10000 if m[2] else 1), 2) if m else None


def en_clair(surface, fr):
    """Un domaine se lit en hectares, un jardin en m². `fr` écrit les nombres comme la page appelante."""
    if surface >= 10000:
        return '%s hectare%s' % (fr(surface / 10000, True), 's' if surface >= 20000 else '')
    return '%s m²' % fr(surface)


def relire(ref, cases, tableau=False):
    """Remplace une case fausse par la valeur lue sur les documents du bien (cases-relues.json).

    La correction ne vaut que pour la valeur fausse notée : dès que l'agence change sa case, c'est la sienne qui passe.
    « compo » est la ligne « 4 pièces - 125 m² » de sa liste, d'où viennent les pièces et la surface. « dpe », « ges » et
    leurs deux chiffres viennent de son étiquette énergie. Une valeur juste vide retire la case.
    Avec `tableau`, une case que l'agence ne remplit pas (« affiche » vide) est ajoutée, tant qu'elle reste absente.
    """
    with open(CASES_RELUES, encoding='utf-8') as f:
        relues = json.load(f).get(str(ref), {})
    out = {k: relues[k]['juste'] if k in relues and _serre(v) == _serre(relues[k]['affiche']) else v
           for k, v in cases.items()}
    if tableau:
        out.update({k: r['juste'] for k, r in relues.items() if r['affiche'] == '' and k not in cases})
    return out


def annee_des_prix(a):
    """« , abonnements compris, aux prix… » : l'année de référence des prix, à écrire dans l'annonce avec les dépenses d'énergie.

    Lue sur chaque diagnostic (prix-energie.json). Elle ne vaut que pour le montant noté : un nouveau diagnostic se relit.
    Article R. 126-23 du code de la construction. Les prix de 2021 ont été remplacés le 1er juillet 2024.
    """
    with open(PRIX_ENERGIE, encoding='utf-8') as f:
        lue = json.load(f).get(str(a.get('ref')))
    if not lue or _serre(lue['energie']) != _serre(a.get('energie')):
        return ''
    return ', abonnements compris, aux prix %s' % {
        '2021': 'des énergies au 1er janvier 2021',
        '2021-2023': 'moyens des énergies des années 2021, 2022 et 2023'}[lue['prix']]
