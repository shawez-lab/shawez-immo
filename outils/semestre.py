"""Comparaison DVF à période et livraison constantes, sans données individuelles."""
import re
from html import escape

# Médiane au m² du premier semestre, ventes simples, DGFiP et Etalab, 20 octobre 2026.
# Par type, nombre et médiane de 2025 puis nombre et médiane de 2026.
# Montants arrondis à l'euro après le calcul. Écart sur les médianes avant arrondi.
_DONNEES = {
    'dijon': (
        'À Dijon, les ventes d’appartements et de maisons suivent des directions différentes. '
        'Pour une maison de ville, je vérifie d’abord les ventes de maisons du quartier, même si les appartements y sont plus nombreux.',
        [('Appartements',1217,2625,1151,2687,'+2,4'),('Maisons',173,3214,156,2973,'−7,5')],
        '/estimation-immobiliere-dijon/#prix-par-pieces','À Dijon, comparer les prix selon le nombre de pièces'),
    'beaune': (
        'À Beaune, la médiane des appartements varie de 14 € par m² entre les deux semestres. '
        'Celle des maisons progresse de 143 € par m². Un hôtel particulier en centre-ville demande des références plus précises que la médiane des maisons.',
        [('Appartements',123,2685,100,2699,'+0,5'),('Maisons',68,2650,55,2793,'+5,4')],
        '/agent-immobilier-beaune/','Préparer une vente à Beaune'),
    'chevigny-saint-sauveur': (
        'À Chevigny-Saint-Sauveur, les deux semestres comptent presque autant de ventes d’appartements. '
        'L’écart entre les médianes atteint 88 € par m². Pour les maisons, moins de 30 ventes par semestre ont été retenues.',
        [('Appartements',52,2506,54,2594,'+3,5')],
        '/prix-immobilier-cote-d-or/','Les communes autour de Dijon'),
    'chenove': (
        'À Chenôve, la moitié des appartements retenus au premier semestre 2026 s’est vendue à moins de 1 130 € par m². '
        'Avec 43 ventes, l’échantillon est trop réduit pour publier ici un pourcentage d’évolution. Pour les maisons, consultez la série sur trois ans.',
        [('Appartements',52,1337,43,1130,None)],
        '/prix-immobilier-cote-d-or/','Les prix dans les communes voisines'),
    'talant': (
        'Pour situer un trois-pièces de 70 m² à Talant, je regarde aussi les 76 trois-pièces vendus de 2023 à 2025. '
        'Leur surface médiane était de 68 m². Je compare ensuite les plans. À surface égale, un couloir plus court peut laisser la place à un coin bureau.',
        [('Appartements',43,2443,39,2078,None)],
        '#ce-qui-se-vend','Les prix par nombre de pièces à Talant de 2023 à 2025'),
    'fontaine-les-dijon': (
        'À Fontaine-lès-Dijon, la surface médiane des appartements vendus au premier semestre 2026 dépasse de 10 m² '
        'celle du premier semestre 2025. Pour vendre une maison et rester dans la commune, regardez le prix total '
        'des appartements qui offrent le nombre de pièces souhaité.',
        [('Appartements',37,2710,41,2676,None)],
        '#ce-qui-se-vend','Les appartements de Fontaine-lès-Dijon par nombre de pièces de 2023 à 2025'),
    'marsannay-la-cote': (
        'À Marsannay-la-Côte, le prix médian de 214 500 € porte sur les 36 maisons du semestre, toutes surfaces confondues. '
        'Si la vôtre compte cinq pièces sur 82 m², regardez aussi les 84 ventes qui réunissent ces deux critères entre 2023 et 2025. '
        'Les deux groupes de maisons diffèrent, ce qui empêche de mesurer une évolution des prix.',
        [('Maisons',None,None,36,2474,None)],
        '#ventes-et-trajets','Les ventes de maisons de 82 m² à Marsannay-la-Côte (2023–2025)'),
    'cote-d-or': (
        'Dijon concentre près de sept ventes d’appartements sur dix en Côte-d’Or et moins d’une vente de maison sur dix dans la sélection de 2026. '
        'Ces chiffres couvrent tout le département, Dijon comprise. Le tableau par commune qui suit porte sur 2023 à 2025.',
        [('Appartements',1748,2500,1646,2562,'+2,5'),('Maisons',1702,2188,1677,2037,'−6,9')],
        '/prix-immobilier-dijon/#ventes-semestre','Comparer avec Dijon'),
}
# Prix total médian et surface bâtie médiane. Aucun montant sous 30 ventes du même type.
_COMPLEMENTS = {
    'talant': {2026: (138000,70), 2025: (149245,72)},
    'fontaine-les-dijon': {2026: (160000,67), 2025: (155000,57)},
    'marsannay-la-cote': {2026: (214500,82)},
}
_OPEN = '<!-- dvf-semestre -->'
_CLOSE = '<!-- /dvf-semestre -->'
_SOURCE = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
def fmt(n):
    return f'{n:,}'.replace(',', '\u202f')

def appliquer(s, chemin):
    slug = chemin.split('/')[0].replace('prix-immobilier-', '', 1)
    if slug not in _DONNEES:
        return s
    s = re.sub(_OPEN+'.*?'+_CLOSE, '', s, flags=re.S)
    h = re.search(r'<h1\b.*?</h1>.*?<p class="lede"[^>]*>.*?</p>', s, re.S)
    if not h:
        return s
    note,lignes,chemin2,lien = _DONNEES[slug]
    parts = []
    comparer = all(ligne[1] is not None for ligne in lignes)
    complements = _COMPLEMENTS.get(slug, {})
    for lib,n1,x1,n2,x2,ecart in lignes:
        assert n2 >= 30 and (n1 is None or n1 >= 30)
        assert ecart is None or (n1 is not None and min(n1,n2) >= 50)
        evolution = f'<span>{ecart}&nbsp;%</span>' if ecart else ''
        parts.append(f'<div><h3>{lib}{evolution}</h3><dl>')
        for an, n, x in ((2026,n2,x2), (2025,n1,x1)):
            if n is None:
                continue
            valeur = f'{fmt(x)}&nbsp;€/m²'
            if an == 2026:
                valeur = '<strong>' + valeur + '</strong>'
            detail = ''
            if an in complements:
                prix, surface = complements[an]
                detail = (f'<small>Prix total médian&nbsp;{fmt(prix)}&nbsp;€ · '
                          f'Surface&nbsp;médiane&nbsp;{fmt(surface)}&nbsp;m²</small>')
            parts.append(f'<div><dt>{an}</dt><dd>{valeur} <small>{fmt(n)} ventes</small>{detail}</dd></div>')
        parts.append('</dl></div>')
    periode = '<p class="sa-periode">Comparaison avec les six premiers mois de 2025</p>' if comparer else ''
    methode = ('Les écarts en pourcentage sont calculés avant arrondi, à partir de 50 ventes dans chaque semestre. '
               'Les biens vendus changent d’une période à l’autre. Ces écarts ne mesurent donc pas la variation de valeur de votre logement.</p>'
               '<p>Les deux semestres proviennent de la même publication. La série annuelle plus bas utilise une édition antérieure. '
               'Certaines transactions ont pu être complétées depuis.')
    if complements:
        limite = ('Les ventes de maisons du premier semestre 2026 sont trop peu nombreuses pour en afficher la médiane. '
                  'Pour les appartements, il faut au moins 50 ventes sur chacun des deux semestres pour publier une évolution en pourcentage.'
                  if comparer else
                  'Moins de 30 maisons ont été retenues au premier semestre 2025. Pour les appartements, le premier semestre '
                  '2026 compte aussi moins de 30 ventes dans cette sélection.')
        methode = ('Le prix total, le prix au m² et la surface bâtie ont chacun leur propre médiane. '
                   'Le prix total peut inclure des dépendances ou un terrain.</p><p>' + limite +
                   ' La série 2023 à 2025 présentée plus bas repose sur une édition antérieure des données.')
    bloc = (_OPEN+'<section class="sa-semestre" id="ventes-semestre" aria-labelledby="titre-semestre">'
            '<h2 id="titre-semestre">Prix au m² de janvier à juin 2026</h2>'
            + periode + '<div class="sa-marches">'+''.join(parts)+'</div><p>'+escape(note)+'</p>'
            '<p class="sa-justif">Médianes calculées sur les ventes simples de la base <a href="'+_SOURCE+'">DVF géolocalisée</a> '
            'de la DGFiP et d’Etalab, édition du 20 octobre 2026.</p>'
            '<details><summary>Comment lire ces chiffres ?</summary><p>Pour chaque vente d’un seul logement, le prix est divisé par la surface bâtie. '
            'La médiane partage les résultats en deux groupes de même taille. Elle est affichée dès 30 ventes par catégorie. '
            + methode + '</p></details>'
            f'<a class="sa-suite" href="{chemin2}">{lien} <span aria-hidden="true">→</span></a></section>'+_CLOSE)
    s=s[:h.end()]+bloc+s[h.end():]
    s=re.sub(r'("dateModified"\s*:\s*")2026-(?:10-17|11-18)"',r'\g<1>2026-12-13"',s)
    s=s.replace('Mis à jour le 18 novembre 2026','Mis à jour le 13 décembre 2026')
    s=s.replace('Source : DVF (notaires, 2023-2025)','Ventes DVF de 2023 à juin 2026')
    precision = ("La comparaison des premiers semestres" if comparer else "Le calcul du premier semestre 2026")
    s=s.replace("qui recense les ventes enregistrées par les services fiscaux, jusqu'au 30 décembre 2025.",
        "pour la série 2023 à 2025 arrêtée au 30 décembre 2025. " + precision + " utilise la publication du 20 octobre 2026.")
    if slug=='cote-d-or':
        s=s.replace("Prix au m² des appartements et des maisons dans 24 communes autour de Dijon, calculés sur les ventes réelles 2023-2025 (DVF).",
          "Prix au m² en Côte-d’Or au premier semestre 2026, puis repères de 2023 à 2025 dans 76 communes. Ventes DVF des maisons et des appartements.")
    return s
