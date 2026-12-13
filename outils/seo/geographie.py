"""Libellés publics des communes. Traitement en mémoire, sans modifier les ventes DVF."""

_GUIDE = '/conseils-vendeurs/neuilly-crimolois-ancien-nom-acte-maison/'
_ANCIEN = '/prix-immobilier-neuilly-les-dijon/'
_ACTUEL = '/prix-immobilier-neuilly-crimolois/'
_COLLONGES = '/prix-immobilier-collonges-les-premieres/'


def appliquer(s, chemin):
    """Accepte la route du site ou le nom relatif du fichier HTML, XML ou texte."""
    route = '/' + str(chemin).lstrip('/').removesuffix('index.html')
    if route == _ANCIEN:
        return s  # la redirection vers la commune nouvelle est déjà en place

    # Les actes anciens conservent leurs noms historiques. Réparer aussi les
    # descriptions déjà reprises dans les cartes, données structurées et RSS.
    if route in (_GUIDE, '/conseils-vendeurs/', '/conseils/feed.xml'):
        s = s.replace('Votre acte mentionne Neuilly-Crimolois ou Crimolois',
                      'Votre acte mentionne Neuilly-lès-Dijon ou Crimolois')
        s = s.replace('le nom de Crimolois ou de Neuilly-Crimolois.',
                      'le nom de Crimolois ou de Neuilly-lès-Dijon.')
        s = s.replace('la réunion de Neuilly-Crimolois et de Crimolois.',
                      'la réunion de Neuilly-lès-Dijon et de Crimolois.')

    # Ne modifier que le secteur d'activité, le sélecteur et les liens vers
    # les prix. Un remplacement global effacerait de nouveau le nom historique.
    s = s.replace(_ANCIEN, _ACTUEL)
    for avant in (
            '"@type": "City", "name": "Neuilly-lès-Dijon"',
            '"@type":"City","name":"Neuilly-lès-Dijon"',
            'href="' + _ACTUEL + '">Neuilly-lès-Dijon</a>',
            '<option value="Neuilly-lès-Dijon">Neuilly-lès-Dijon</option>'):
        s = s.replace(avant, avant.replace('Neuilly-lès-Dijon', 'Neuilly-Crimolois'))
    if route == '/llms.txt':
        s = s.replace('Plombières-lès-Dijon, Neuilly-lès-Dijon,',
                      'Plombières-lès-Dijon, Neuilly-Crimolois,')

    # Conserver le chemin historique de Collonges, y compris le canonical et
    # les liens déjà diffusés. Changer les libellés de la commune entière.
    if route in (_COLLONGES, '/', '/prix-immobilier-cote-d-or/', '/plan-du-site/', '/llms.txt'):
        s = s.replace('Collonges-lès-Premières', 'Collonges-et-Premières')
    if route == _COLLONGES:
        import re
        s = s.replace('>Collonges-et-Premières et Premières, réunies en 2019</a>',
                      '>Collonges-lès-Premières et Premières, réunies en 2019</a>')
        s = re.sub(r'(<p class="lede">)31 ventes de logements signées[^<]+</p>',
                   r'\g<1>À Collonges-et-Premières, les 31 ventes de maisons retenues de 2023 à 2025 donnent un prix médian arrondi à 2 250 €/m². '
                   'Le calcul porte sur les deux anciennes communes, <a href="https://www.insee.fr/fr/statistiques/2011101?geo=COM-21183">Collonges-lès-Premières et Premières, réunies en 2019</a>.</p>', s, count=1)
        s = s.replace('Mis à jour le 18 novembre 2026', 'Mis à jour le 13 décembre 2026')
        s = re.sub(r'("dateModified"\s*:\s*")2026-11-18"',r'\g<1>2026-12-13"',s)
    return s
