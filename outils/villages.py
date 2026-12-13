"""Repères d'achat sur les pages de prix. Python 3.9, aucune requête réseau.

Les exemples utilisent les ventes simples de prix_communes.charge(), regroupées
par commune actuelle, année, type et surface bâtie. Les différences de pièces sont signalées.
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
# Pour ces communes, chaque exemple regroupe toutes les ventes simples de 2025
# d'un même type et d'une même surface. Le nombre de pièces peut différer.
# Les prix indiqués sont les montants signés,
# hors toute interprétation sur la rénovation, l'emplacement ou l'état intérieur.
_EDUCATION = 'https://data.education.gouv.fr/explore/assets/fr-en-annuaire-education/view/?refine=code_commune%3A'
_MOBIGO = 'https://www.viamobigo.fr/ftp/document/'
_LR108 = ('Mobigo LR108 (PDF)', _MOBIGO + 'mobigo-lr108-remilly-sur-tille-arc-sur-tille-quetigny-dijon.pdf')
_LR113 = ('Mobigo LR113 (PDF)', _MOBIGO + 'mobigo-lr113-beaune-nuits-st-georges-dijon.pdf')
_LR114 = ('Mobigo LR114 (PDF)', _MOBIGO + 'pdfsam-merge.pdf')
_RURALES = {
    'bligny-sur-ouche': dict(
        nom='Bligny-sur-Ouche',
        titre='Que valent 63 m² à Bligny-sur-Ouche ?',
        exemple='En 2025, deux maisons de 63 m² se sont vendues à Bligny-sur-Ouche. '
                'Celle de deux pièces a changé de mains pour <strong>70 000 €</strong>, celle de trois pièces pour <strong>205 000 €</strong>.',
        analyse='Les données publiques ne permettent pas d’attribuer les 135 000 € d’écart à la pièce supplémentaire. '
                'Si la maison que vous visitez comporte un atelier, demandez à voir séparément le plan du logement et celui des dépendances. '
                'Où passe-t-on avec les outils ? Peut-on rejoindre la cour sans traverser la cuisine ?',
        terrain='À Bligny-sur-Ouche, on trouve l’école primaire allée des Cordiers et le collège Jean Lacaille place des Cordiers. '
                'Pour rejoindre Dijon, la fiche Mobigo LR117 distingue les arrêts École, Collège et 3 Faisans. '
                'Plusieurs départs passent par 3 Faisans sans desservir les deux autres arrêts. '
                'Avant de retenir une maison pour sa proximité avec l’école, refaites aussi le trajet jusqu’au car aux heures de travail.',
        ecole=('École et collège de Bligny', _EDUCATION + '21087'),
        trajet=('Mobigo LR117 (PDF)', _MOBIGO + 'mobigo-lr117-bligny-sur-ouche-dijon.pdf'),
    ),
    'couchey': dict(
        nom='Couchey',
        titre='Deux façons d’habiter 90 m² à Couchey',
        exemple='À Couchey, une maison de quatre pièces de 90 m² s’est vendue <strong>233 000 €</strong> en 2025. '
                'La même année, une maison de cinq pièces de même surface a atteint <strong>310 900 €</strong>.',
        analyse='Pour choisir entre deux plans, dessinez la table une fois dépliée et les portes des chambres ouvertes. '
                'Une pièce de plus peut donner le bureau recherché, ou laisser trop peu de place pour déjeuner ensemble. '
                'Le fichier DVF ne décrit ni la distribution ni les travaux qui resteraient à prévoir.',
        terrain='L’école primaire Louis Combes se trouve rue Jules Ferry. Si vous déposez un enfant avant de prendre le car pour Dijon, '
                'vérifiez d’abord le nom de l’arrêt. À Couchey, la LR114 passe par Mairie et la LR113 par le croisement de la RD 974. '
                'Depuis le même portail, vos deux itinéraires à pied seront différents.',
        ecole=('École Louis Combes', _EDUCATION + '21200'),
        trajet=_LR114, autre=_LR113,
    ),
    'fenay': dict(
        nom='Fénay',
        titre='Les petites maisons dans les ventes de Fénay',
        exemple='En 2025, cinq des quinze maisons vendues à Fénay dans cette série mesuraient au plus 50 m². '
                'Quatre d’entre elles avaient deux pièces et 41 m². Leurs prix allaient de <strong>74 000 à 85 000 €</strong>.',
        analyse='Ces quatre ventes représentent à elles seules plus du quart des maisons de l’année. '
                'Si vous vendez un pavillon de 120 m², comparez-le d’abord à des maisons de taille voisine, '
                'quitte à élargir la recherche aux années précédentes.',
        terrain='À Fénay, la première question pour une famille est celle du hameau. L’école Jean-Pierre Halm se situe à Domois. '
                'Le car scolaire communal relie les hameaux de Fénay et de Chevigny à cette école. '
                'La mairie demande de réserver sur le portail famille au plus tard la veille du trajet. '
                'Pensez au jour où l’un des parents commence plus tôt et à la personne qui pourra accompagner l’enfant.',
        ecole=('École Jean-Pierre Halm', 'https://www.fenay.fr/vie-locale/education/ecole-elementaire-jp-halm/'),
        trajet=('Transport scolaire de Fénay', 'https://www.fenay.fr/infos-pratiques/transport-scolaire/'),
    ),
    'gevrey-chambertin': dict(
        nom='Gevrey-Chambertin',
        titre='À Gevrey-Chambertin, du logement à la gare',
        exemple='Deux trois-pièces de 70 m² se sont vendus à Gevrey-Chambertin en 2025, '
                'l’un <strong>167 000 €</strong>, l’autre <strong>200 150 €</strong>.',
        analyse='Pour comparer deux appartements, commencez la visite devant la porte de l’immeuble, vélo à la main. '
                'Où le ranger en rentrant de la gare ? Une volée de marches ou une porte trop étroite peut changer votre trajet quotidien. '
                'Les données de vente ne permettent pas de chiffrer cet avantage.',
        terrain='Le groupe scolaire Roupnel se situe rue Jacques Bazin à Gevrey-Chambertin. Le collège La Champagne, lui, se trouve à Brochon. '
                'Sur la LR114, Mobigo distingue les arrêts Gare et Collège. Pour une famille qui utilise les deux, '
                'repérez les départs qui desservent bien les deux arrêts. Le calendrier scolaire peut changer le trajet du mercredi.',
        ecole=('Établissements du secteur', 'https://ville-gevrey-chambertin.fr/ecole/'),
        trajet=_LR114,
    ),
    'arc-sur-tille': dict(
        nom='Arc-sur-Tille',
        titre='Quatre ou six pièces dans 96 m² ?',
        exemple='À Arc-sur-Tille, deux maisons de 96 m² ont changé de propriétaire en 2025. '
                'Celle de quatre pièces s’est vendue <strong>220 000 €</strong> et celle de six pièces <strong>240 000 €</strong>.',
        analyse='Les deux pièces de différence ne sont pas forcément deux chambres. '
                'Pour une famille qui cherche trois espaces de nuit indépendants, placez les lits et les armoires sur un plan coté. '
                'Vérifiez ensuite que chacun peut rejoindre la salle de bains sans traverser une autre chambre.',
        terrain='À Arc-sur-Tille, la maternelle et la primaire se trouvent toutes deux rue de la Mairie. '
                'La ligne Mobigo LR108 vers Quetigny et Dijon distingue les arrêts Rue des Planches, École et Moulin. '
                'Certains cars s’arrêtent à École sans passer par Rue des Planches. '
                'Pour comparer deux maisons, partez du passage qui correspond à votre heure d’arrivée au travail.',
        ecole=('Annuaire de la commune', 'https://www.arc-sur-tille.fr/adresses/'),
        trajet=_LR108,
    ),
    'nuits-saint-georges': dict(
        nom='Nuits-Saint-Georges',
        titre='Un deux-pièces à Nuits-Saint-Georges',
        exemple='À Nuits-Saint-Georges, trois appartements de 40 m² et deux pièces se sont vendus en 2025 '
                'pour <strong>60 000 €, 68 000 € et 100 000 €</strong>.',
        analyse='Avant de fixer un budget, reprenez chaque projet en ajoutant au prix la part des travaux de copropriété qui resterait à votre charge. '
                'Pour un achat destiné à la location, séparez ensuite les charges récupérables de celles que vous paierez chaque année.',
        terrain='Si vous partagez votre semaine entre Beaune et Dijon, repérez les arrêts Gare et Marché de la LR113. '
                'Un aller depuis le marché et un retour par la gare peuvent donner deux parcours très différents à pied. '
                'Pour une visite en semaine, passez aussi rue Jean Jaurès, où se situe le collège Félix Tisserand, '
                'à la sortie des cours pour juger de la circulation autour du logement.',
        ecole=('Collège et écoles de Nuits', _EDUCATION + '21464'),
        trajet=_LR113,
    ),
}
_DOSSIERS.update(_RURALES)
# Les effectifs ci-dessous portent sur toutes les ventes simples de 2025
# du type et de la surface indiqués. L’annuaire identifie le collège,
# les fiches Mobigo désignent les arrêts. Aucun des deux ne vaut affectation.
_DOSSIERS.update({
    'marsannay-la-cote': dict(
        nom='Marsannay-la-Côte',
        titre='24 maisons de 82 m², 100 000 € d’écart',
        exemple='À Marsannay-la-Côte, les 24 maisons de 82 m² vendues en 2025 dans cette série comptaient toutes cinq pièces. '
                'Les prix allaient de <strong>140 000 à 240 000 €</strong>, avec une médiane de <strong>208 250 €</strong>.',
        analyse='Même parmi les cinq maisons avec 185 m² de terrain, les prix s’échelonnaient de 180 000 à 224 000 €. '
                'Avant d’estimer la vôtre, repérez sur le plan la place que prennent le bâti, les accès et le stationnement. '
                'Quelle surface reste-t-il d’un seul tenant pour le jardin ?',
        terrain='Si votre enfant fréquente le collège Marcel Aymé, essayez le trajet à pied jusqu’à l’entrée de l’établissement. '
                'La fiche Mobigo LR114 distingue les arrêts Mairie et Collège Aymé (centre commercial). '
                'Pour une correspondance avec le tram à Dijon, repérez aussi l’arrêt Bourroches Machureau sur la fiche.',
        ecole=('Collège Marcel Aymé', _EDUCATION + '21390'),
        trajet=_LR114,
    ),
    'quetigny': dict(
        nom='Quetigny',
        titre='Combien se vend un quatre-pièces de 78 m² à Quetigny ?',
        exemple='En 2025, les onze appartements de 78 m² vendus à Quetigny dans cette série avaient tous quatre pièces. '
                'Leurs prix allaient de <strong>73 000 à 177 400 €</strong>. La médiane était de <strong>140 000 €</strong>.',
        analyse='Pour situer votre appartement dans cette fourchette, ouvrez les derniers procès-verbaux de copropriété. '
                'Si un ravalement a été voté, quelle somme revient à votre lot ? Quels appels de fonds restent à venir ? '
                'Ces montants ne figurent pas dans les données de vente.',
        terrain='Si votre enfant fréquente le collège Jean Rostand, essayez le trajet depuis l’immeuble à l’heure d’entrée des élèves. '
                'Pour vos déplacements en car, la fiche Mobigo LR108 distingue deux arrêts à Quetigny. '
                'En période scolaire, certaines courses passent par Collège. Pendant les vacances scolaires, '
                'les cars indiqués desservent Château sans passer par Collège.',
        ecole=('Collège Jean Rostand', _EDUCATION + '21515'),
        trajet=_LR108,
    ),
})
_PAGES = {'prix-immobilier-' + slug + '/index.html': info for slug, info in _DOSSIERS.items()}
_LIGNE = re.compile(r'<tr><td>(Appartements|Maisons)</td><td>(\d+)</td><td>([\d\s]+)\s*€/m²</td>')
_TROP_PEU = re.compile(r'<tr><td>Appartements</td><td>(\d+)</td><td colspan="3">trop peu de ventes pour un prix fiable</td></tr>')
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
    if 'exemple' in d:
        sources = ''.join(_lien(d[k]) for k in ('ecole', 'trajet', 'autre') if k in d)
        return (
            '<!-- village-bloc --><div class="sa-village">'
            '<h2 id="ventes-et-trajets">' + escape(d['titre']) + '</h2>'
            '<p>' + d['exemple'] + ' ' + _lien(('DVF 2025', _DVF)) + ' (DGFiP et Etalab).</p>'
            '<p>' + escape(d['analyse']) + '</p>'
            '<h3>Écoles et transports</h3><p>' + escape(d['terrain']) + '</p>'
            '<div class="sa-village-sources">' + sources + '</div>'
            '</div><!-- /village-bloc -->'
        )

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
    if not periode:
        return s
    deux_types = len(lignes) == 2 and {t[0] for t in lignes} == {'Appartements', 'Maisons'}
    maisons_seules = len(lignes) == 1 and lignes[0][0] == 'Maisons' and int(lignes[0][1]) >= 10
    if not (deux_types or maisons_seules):
        return s
    # Les chiffres restent ceux de la table générée, même après un changement de millésime.
    lignes.sort(key=lambda t: -int(t[1]))
    valeurs = [_nombre(int(''.join(prix.split()))) + ' €/m² pour les ' + type_bien.lower()
               for type_bien, _, prix in lignes]
    total = sum(int(t[1]) for t in lignes)
    if deux_types:
        texte = (f'À {d["nom"]}, le prix médian est de {valeurs[0]} et de {valeurs[1]}. '
                 f'Ces chiffres portent sur {total} ventes simples de {periode[1]} à {periode[2]} (DVF, DGFiP).')
    else:
        # Effectif limité ou nul côté appartements. La médiane concerne les seules maisons.
        texte = (f'À {d["nom"]}, le prix médian est de {valeurs[0]}, '
                 f'sur {total} ventes simples de {periode[1]} à {periode[2]} (DVF, DGFiP).')
        petit = _TROP_PEU.search(tableau)
        if petit:
            n = int(petit[1])
            texte += (' Une seule vente d’appartement, trop peu pour publier une médiane.' if n == 1 else
                      f' Les {n} ventes d’appartements sont trop peu nombreuses pour publier une médiane.')
    chapeau = '<p class="lede" data-prix-locaux="1">' + texte + '</p>'
    main = main[:intro.start()] + chapeau + main[intro.end():]
    if int(periode[1]) <= 2025 <= int(periode[2]):
        lien = '<!-- village-lien --><li><a href="#ventes-et-trajets">Ventes de 2025, écoles et transports</a></li><!-- /village-lien -->'
        main = main.replace(_SOMMAIRE, lien + _SOMMAIRE, 1).replace(_ANCRE, _exemple(d) + _ANCRE, 1)
    return corps[:debut] + main + corps[fin:]
