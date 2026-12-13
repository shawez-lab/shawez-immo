"""Repères d'achat sur cinq pages de prix. Python 3.9, aucune requête réseau.

Les exemples utilisent les ventes simples de prix_communes.charge(), regroupées
par commune actuelle, année, type, surface bâtie et nombre de pièces principales.
Ils ne permettent pas d'attribuer un prix à la proximité d'une école ou d'un arrêt.
Sources locales et plans officiels contrôlés le 13 décembre 2026.
"""
import re
from html import escape, unescape

_DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
_DIVIA = 'https://static.divia.fr/pdf/thermo-lignes/thermo-'

# Exemples de 2025. Pour une même surface, on retient toute la série répondant
# aux critères, y compris les prix éloignés de la médiane de la commune.
_DOSSIERS = {
    'neuilly-crimolois': dict(
        nom='Neuilly-Crimolois', maison=True, surface=89, pieces=5,
        prix=(171500, 180000, 200000, 231000),
        titre='Quatre maisons de 89 m², quatre prix',
        analyse='Avec une surface identique sur le papier, quelle place reste-t-il pour la vie de famille ? '
                'Sur le plan de chaque maison, repérez les pièces en enfilade, les rangements et l’accès au jardin depuis la cuisine.',
        terrain='À Crimolois, la maternelle de l’école Henri Hirschy se trouve place des Graivôlons et l’élémentaire rue de la République. '
                'Si vous déposez deux enfants, essayez les deux trajets à la suite. Pour continuer vers Dijon, la ligne B16 dessert '
                'Neuilly-Crimolois République et Neuilly Liberté. Elle rejoint le tram T1 à Grand Marché, à Quetigny.',
        ecole=('École Henri Hirschy', 'https://www.neuilly-crimolois.fr/grandir-vieillir/etablissements-scolaires/ecole-primaire-h-hirschy/'),
        trajet=('Divia B16 (PDF)', _DIVIA + 'b16.pdf'),
    ),
    'chevigny-saint-sauveur': dict(
        nom='Chevigny-Saint-Sauveur', maison=False, surface=60, pieces=3,
        prix=(147500, 164800, 173000, 177000),
        titre='Quel budget pour un trois-pièces de 60 m² ?',
        analyse='Parmi ces quatre ventes, deux se situent à 164 800 € et 173 000 €. '
                'Pour comparer deux annonces, demandez ce qui accompagne le logement. Une place de stationnement ou une cave peut faire partie du prix signé.',
        terrain='Le collège Camille Claudel et le lycée Jean-Marc Boivin se trouvent route de Dijon. '
                'Le plan de la L7 indique le même arrêt, Lycée Boivin, pour les deux établissements. '
                'Si votre enfant continue vers Dijon, repérez aussi la correspondance avec le T1 à Grand Marché. '
                'Pour un achat en rez-de-jardin, faites le trajet depuis le portillon réellement accessible à pied.',
        ecole=('Établissements de Chevigny', 'https://www.chevigny-saint-sauveur.fr/a-tout-age/scolarite/les-etablissements-scolaires/'),
        trajet=('Divia L7 (PDF)', _DIVIA + 'l7.pdf'),
    ),
    'chenove': dict(
        nom='Chenôve', maison=True, surface=99, pieces=5,
        prix=(250000, 338000),
        titre='Deux maisons de 99 m² à Chenôve',
        analyse='La différence atteint 88 000 €. Avant de retenir l’une de ces ventes pour estimer votre maison, '
                'comparez la taille de la parcelle, le garage et les travaux déjà réalisés. Les prix publiés ne détaillent pas l’état intérieur.',
        terrain='Pour une famille qui emprunte le T2, il y a deux arrêts à distinguer. Divia indique Chenôve Centre pour le collège Édouard Herriot '
                'et Valendons pour le collège Henri Dunant. Vérifiez le collège de secteur avant de chronométrer le trajet à pied. '
                'La même ligne dessert Foch Gare à Dijon.',
        ecole=('Écoles et collèges de Chenôve', 'https://chenove.fr/ecoles-colleges-et-lycee'),
        trajet=('Divia T2 (PDF)', _DIVIA + 't2.pdf'),
    ),
    'plombieres-les-dijon': dict(
        nom='Plombières-lès-Dijon', maison=True, surface=95, pieces=4,
        prix=(290000, 348000),
        titre='À Plombières, où se trouve le jardin ?',
        analyse='Les deux actes laissent une question ouverte. Pour sortir une table du séjour et déjeuner au jardin, '
                'faut-il descendre un escalier, passer par la cour ou traverser une rue ? En visite, suivez ce chemin jusqu’au bout.',
        terrain='La maternelle Pasteur est rue du Château d’Eau et l’élémentaire Pierre Chevalier rue du Moulin. '
                'Pour un départ en train après l’école, regardez le plan du B12. Depuis Plombières Mairie, '
                'il dessert notamment Le Lac, Square Darcy et Gare SNCF. Vérifiez le retour le jour où vous comptez l’emprunter.',
        ecole=('Écoles de Plombières', 'https://plombieres-les-dijon.fr/services/les-ecoles/'),
        trajet=('Divia B12 (PDF)', _DIVIA + 'b12.pdf'),
    ),
    'beaune': dict(
        nom='Beaune', maison=False, surface=50, pieces=2,
        prix=(52000, 90000, 120000, 125000, 134240),
        titre='Cinq deux-pièces de 50 m² à Beaune',
        analyse='La vente du milieu se situe à 120 000 €. Sans connaître les travaux votés dans chaque copropriété, difficile d’en faire une offre de référence. '
                'Avant de faire une offre, demandez le montant des charges et les derniers procès-verbaux d’assemblée générale.',
        terrain='Pour un achat sans voiture, essayez un matin de semaine le trajet entre le logement, l’école et la gare de Beaune. '
                'L’élémentaire des Blanches-Fleurs se trouve impasse des Chilènes et celle des Remparts rue Vivant-Gardin. '
                'Une fois l’école de secteur confirmée, comparez le trajet à pied avec les horaires de Côte & Bus, le réseau de l’agglomération. '
                'Pour le retour, essayez la correspondance avec votre train habituel.',
        ecole=('Écoles élémentaires de Beaune', 'https://www.beaune.fr/beaune-au-quotidien/autour-de-lecole/les-ecoles-elementaires-de-beaune/'),
        trajet=('Réseau Côte & Bus', 'https://www.beaunecoteetsud.com/vos-services/transports/cote-bus-le-reseau-de-transports-publics-de-lagglomeration/'),
    ),
}
_PAGES = {'prix-immobilier-' + slug + '/index.html': info for slug, info in _DOSSIERS.items()}
_LIGNE = re.compile(r'<tr><td>(Appartements|Maisons)</td><td>(\d+)</td><td>([\d\s]+)\s*€/m²</td>')
_CHAPEAU = re.compile(r'<p class="lede"(?: data-prix-locaux="1")?>([^<]*)</p>')
_AJOUT = re.compile(r'<!-- village-(bloc|lien) -->.*?<!-- /village-\1 -->', re.S)
_ANCRE = '<h2 id="la-fourchette">'
_SOMMAIRE = '<li><a href="#la-fourchette">'


def _nombre(n):
    return format(n, ',').replace(',', ' ')


def _lien(source):
    texte, url = source
    return '<a href="' + escape(url) + '">' + escape(texte) + '</a>'


def _exemple(d):
    ventes = d['prix']
    nombre = {2: 'deux', 4: 'quatre', 5: 'cinq'}[len(ventes)]
    bien = 'maisons' if d['maison'] else 'appartements'
    a, b = _nombre(ventes[0]) + ' €', _nombre(ventes[-1]) + ' €'
    montant = a + ' et ' + b if len(ventes) == 2 else 'de ' + a + ' à ' + b
    verbe = 'étaient de' if len(ventes) == 2 else 'se sont échelonnés'
    source = _lien(('DVF 2025', _DVF))
    return (
        '<!-- village-bloc --><div class="sa-village">'
        '<h2 id="ventes-et-trajets">' + escape(d['titre']) + '</h2>'
        f'<p>À {d["nom"]}, les prix de vente de {nombre} {bien} de {d["surface"]} m² et {d["pieces"]} pièces '
        f'{verbe} <strong>{montant}</strong> en 2025. Ces montants proviennent des {source} (DGFiP et Etalab).</p>'
        '<p>' + escape(d['analyse']) + '</p>'
        '<h3>Écoles et transports</h3><p>' + escape(d['terrain']) + '</p>'
        '<div class="sa-village-sources">' + _lien(d['ecole']) + _lien(d['trajet']) + '</div>'
        '</div><!-- /village-bloc -->'
    )


def appliquer(s, chemin):
    """Mettre en tête les médianes du tableau. Préserver les liens et les appels à l’action."""
    d = _PAGES.get(chemin)
    if d is None:
        return s
    corps = _AJOUT.sub('', s)
    debut, fin = corps.find('<main'), corps.find('</main>')
    if debut < 0 or fin <= debut:
        return s
    main = corps[debut:fin]
    intro = _CHAPEAU.search(main)
    if not intro or main.count(_ANCRE) != 1 or main.count(_SOMMAIRE) != 1:
        return s
    tableau = unescape(main.split(_ANCRE, 1)[0])
    periode = re.search(r'Prix médians des ventes de (\d{4}) à (\d{4}) à ', tableau)
    lignes = _LIGNE.findall(tableau)
    if not periode or len(lignes) != 2 or {x[0] for x in lignes} != {'Appartements', 'Maisons'}:
        return s
    # Les chiffres restent ceux de la table générée, même après un changement de millésime.
    lignes.sort(key=lambda t: -int(t[1]))
    valeurs = [_nombre(int(''.join(prix.split()))) + ' €/m² pour les ' + type_bien.lower()
               for type_bien, _, prix in lignes]
    total = sum(int(t[1]) for t in lignes)
    chapeau = (
        '<p class="lede" data-prix-locaux="1">'
        f'À {d["nom"]}, le prix médian est de {valeurs[0]} et de {valeurs[1]}. '
        f'Ces chiffres portent sur {total} ventes simples de {periode[1]} à {periode[2]} (DVF, DGFiP).</p>'
    )
    main = main[:intro.start()] + chapeau + main[intro.end():]
    if int(periode[1]) <= 2025 <= int(periode[2]):
        lien = '<!-- village-lien --><li><a href="#ventes-et-trajets">Ventes de 2025, écoles et transports</a></li><!-- /village-lien -->'
        main = main.replace(_SOMMAIRE, lien + _SOMMAIRE, 1).replace(_ANCRE, _exemple(d) + _ANCRE, 1)
    return corps[:debut] + main + corps[fin:]
