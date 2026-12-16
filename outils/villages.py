"""Repères d'achat sur les pages de prix. Python 3.9, aucune requête réseau.

Les exemples utilisent les ventes simples de prix_communes.charge(), regroupées
par commune actuelle et type, puis, selon le cas, par nombre de pièces et par surface.
Ils ne permettent pas d'attribuer un prix à la proximité d'une école ou d'un arrêt.
Sources locales et plans officiels contrôlés le 13 décembre 2026.
"""
import re
from html import escape, unescape

_DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
_DIVIA = 'https://static.divia.fr/pdf/thermo-lignes/thermo-'

_EDUCATION = 'https://data.education.gouv.fr/explore/assets/fr-en-annuaire-education/view/?refine=code_commune%3A'
_MOBIGO = 'https://www.viamobigo.fr/ftp/document/'
_LR108 = ('Mobigo LR108 (PDF)', _MOBIGO + 'mobigo-lr108-remilly-sur-tille-arc-sur-tille-quetigny-dijon.pdf')
_LR113 = ('Mobigo LR113 (PDF)', _MOBIGO + 'mobigo-lr113-beaune-nuits-st-georges-dijon.pdf')
_LR114 = ('Mobigo LR114 (PDF)', _MOBIGO + 'pdfsam-merge.pdf')

# Séries DVF de 2023 à 2025. « serie » indique le type et l’effectif du groupe de départ.
# Les prix sont des montants de vente en euros. Un sous-groupe de moins de 30 ventes
# peut être dénombré, mais il n’a pas de prix de référence propre.
_DOSSIERS = {
    'neuilly-crimolois': dict(
        nom='Neuilly-Crimolois', serie=('Maisons', 54),
        titre='Cinq pièces ou plus à Neuilly-Crimolois ?',
        exemple='Sur les 54 ventes de maisons retenues à Neuilly-Crimolois de 2023 à 2025, '
                '<strong>36 concernaient des maisons de cinq pièces ou plus</strong>. '
                'Toutes tailles confondues, la surface bâtie médiane était de 95 m².',
        analyse='Si vous cherchez trois chambres et un bureau, commencez par compter les pièces où l’on peut fermer la porte. '
                'Un séjour double peut occuper deux des cinq pièces annoncées. Sur le plan, repérez aussi les chambres en enfilade.',
        terrain='À Crimolois, la maternelle de l’école Henri Hirschy se trouve place des Graivôlons et l’élémentaire rue de la République. '
                'Si vous déposez deux enfants, essayez les deux trajets à la suite. Pour continuer vers Dijon, la ligne B16 dessert '
                'Neuilly-Crimolois République et Neuilly Liberté. Elle rejoint le tram T1 à Grand Marché, à Quetigny.',
        ecole=('École Henri Hirschy', 'https://www.neuilly-crimolois.fr/grandir-vieillir/etablissements-scolaires/ecole-primaire-h-hirschy/'),
        trajet=('Divia B16 (PDF)', _DIVIA + 'b16.pdf'),
    ),
    'chevigny-saint-sauveur': dict(
        nom='Chevigny-Saint-Sauveur', serie=('Appartements', 113),
        titre='Un trois-pièces de 60 à 69 m² à Chevigny-Saint-Sauveur',
        exemple='À Chevigny-Saint-Sauveur, 80 des 113 appartements de trois pièces vendus de 2023 à 2025 '
                'dans cette sélection mesuraient entre 60 et 69 m². Le prix médian de ces 80 ventes était de <strong>164 900 €</strong>.',
        analyse='Deux annonces affichent la même surface et des prix proches ? Vérifiez si le garage est compris dans les deux prix. '
                'Quand un appartement et son garage sont vendus ensemble, le montant de la vente peut couvrir les deux.',
        terrain='Le collège Camille Claudel et le lycée Jean-Marc Boivin se trouvent route de Dijon. '
                'Le plan de la L7 indique le même arrêt, Lycée Boivin, pour les deux établissements. '
                'Si votre enfant continue vers Dijon, repérez aussi la correspondance avec le T1 à Grand Marché. '
                'Pour un achat en rez-de-jardin, faites le trajet depuis le portillon réellement accessible à pied.',
        ecole=('Établissements de Chevigny', 'https://www.chevigny-saint-sauveur.fr/a-tout-age/scolarite/les-etablissements-scolaires/'),
        trajet=('Divia L7 (PDF)', _DIVIA + 'l7.pdf'),
    ),
    'chenove': dict(
        nom='Chenôve', serie=('Maisons', 38), modification='2026-12-16T09:43:00+01:00', maj_fr='16 décembre 2026',
        titre='Quel budget pour cinq pièces à Chenôve ?',
        exemple='Les 38 ventes de maisons de cinq pièces retenues à Chenôve de 2023 à 2025 donnent un '
                '<strong>prix médian de 235 000 €</strong>. La surface bâtie médiane est de 92 m².',
        analyse='Ces deux médianes sont calculées séparément. Pour estimer une maison de 92 m², '
                'repérez les pièces de plain-pied et celles aménagées sous les combles. '
                'Dans une chambre mansardée, quelle longueur de mur peut accueillir une armoire ?',
        terrain='Les deux collèges de Chenôve, Édouard Herriot et Le Chapitre, sont indiqués à l’arrêt Chenôve Centre sur le plan du tram T2. '
                'Le collège Henri Dunant, près de l’arrêt Valendons, se trouve à Dijon. '
                'Avant de choisir un logement, vérifiez le collège de secteur de l’adresse et faites le trajet à pied jusqu’à l’entrée.',
        ecole=('Écoles et collèges de Chenôve', 'https://chenove.fr/ecoles-colleges-et-lycee'),
        trajet=('Divia T2 (PDF)', _DIVIA + 't2.pdf'),
    ),
    'plombieres-les-dijon': dict(
        nom='Plombières-lès-Dijon', serie=('Maisons', 68),
        titre='À Plombières, quelle place pour le jardin ?',
        exemple='À Plombières-lès-Dijon, les données de vente indiquent la surface du terrain pour 63 des 68 maisons '
                'retenues de 2023 à 2025. Parmi elles, <strong>34 disposaient d’au moins 400 m² de terrain</strong>.',
        analyse='Le terrain peut comprendre la cour, les accès et le sol de la maison. '
                'Pour déjeuner dehors, faut-il descendre un escalier, passer par la cour ou traverser une rue ? '
                'En visite, faites le chemin depuis la cuisine jusqu’à l’endroit où vous installeriez la table.',
        terrain='La maternelle Pasteur est rue du Château d’Eau et l’élémentaire Pierre Chevalier rue du Moulin. '
                'Pour un départ en train après l’école, regardez le plan du B12. Depuis Plombières Mairie, '
                'il dessert notamment Le Lac, Square Darcy et Gare SNCF. Vérifiez le retour le jour où vous comptez l’emprunter.',
        ecole=('Écoles de Plombières', 'https://plombieres-les-dijon.fr/services/les-ecoles/'),
        trajet=('Divia B12 (PDF)', _DIVIA + 'b12.pdf'),
    ),
    'beaune': dict(
        nom='Beaune', serie=('Appartements', 157),
        titre='Quel prix pour un deux-pièces à Beaune ?',
        exemple='Parmi les 157 ventes de deux-pièces retenues à Beaune de 2023 à 2025, '
                '<strong>89 ont été conclues pour au moins 100 000 € et moins de 150 000 €</strong>. '
                'Le prix médian des 157 appartements était de 122 000 €.',
        analyse='Avant de fixer votre plafond, demandez les derniers procès-verbaux de copropriété. '
                'Si la toiture doit être reprise, cherchez le montant prévu pour le lot qui vous intéresse et les dates des appels de fonds.',
        terrain='Pour un achat sans voiture, essayez un matin de semaine le trajet entre le logement, l’école et la gare de Beaune. '
                'L’élémentaire des Blanches-Fleurs se trouve impasse des Chilènes et celle des Remparts rue Vivant-Gardin. '
                'Une fois l’école de secteur confirmée, comparez le trajet à pied avec les horaires de Côte & Bus, le réseau de l’agglomération. '
                'Pour le retour, essayez la correspondance avec votre train habituel.',
        ecole=('Écoles élémentaires de Beaune', 'https://www.beaune.fr/beaune-au-quotidien/autour-de-lecole/les-ecoles-elementaires-de-beaune/'),
        trajet=('Réseau Côte & Bus', 'https://www.beaunecoteetsud.com/vos-services/transports/cote-bus-le-reseau-de-transports-publics-de-lagglomeration/'),
    ),
    'bligny-sur-ouche': dict(
        nom='Bligny-sur-Ouche', serie=('Maisons', 32),
        titre='À Bligny-sur-Ouche, quelle surface de terrain avec la maison ?',
        exemple='Dans les 32 ventes de maisons retenues à Bligny-sur-Ouche de 2023 à 2025, '
                'la surface médiane des terrains était de <strong>764 m²</strong>. Celle des maisons était de 85 m².',
        analyse='Avec 32 ventes en trois ans, on ne peut pas en déduire le prix d’une dépendance. '
                'Si vous cherchez un atelier, faites préciser sur le plan ce qui est vendu avec le logement. '
                'Pouvez-vous rejoindre l’atelier depuis la cour avec du matériel encombrant ?',
        terrain='À Bligny-sur-Ouche, on trouve l’école primaire allée des Cordiers et le collège Jean Lacaille place des Cordiers. '
                'Pour rejoindre Dijon, la fiche Mobigo LR117 distingue les arrêts École, Collège et 3 Faisans. '
                'Plusieurs départs passent par 3 Faisans sans desservir les deux autres arrêts. '
                'Avant de retenir une maison pour sa proximité avec l’école, refaites aussi le trajet jusqu’au car aux heures de travail.',
        ecole=('École et collège de Bligny', _EDUCATION + '21087'),
        trajet=('Mobigo LR117 (PDF)', _MOBIGO + 'mobigo-lr117-bligny-sur-ouche-dijon.pdf'),
    ),
    'couchey': dict(
        nom='Couchey', serie=('Maisons', 46),
        titre='Quatre ou cinq pièces à Couchey ?',
        exemple='De 2023 à 2025, <strong>32 des 46 maisons</strong> de cette sélection à Couchey '
                'comptaient quatre ou cinq pièces. La surface bâtie médiane des 46 maisons était de 90 m².',
        analyse='À surface égale, que gagnez-vous avec une pièce de plus ? Sur les deux plans, dessinez la table une fois dépliée '
                'et les portes des chambres ouvertes. Vous verrez si la place du bureau se gagne au détriment du coin repas.',
        terrain='L’école primaire Louis Combes se trouve rue Jules Ferry. Si vous déposez un enfant avant de prendre le car pour Dijon, '
                'vérifiez d’abord le nom de l’arrêt. À Couchey, la LR114 passe par Mairie et la LR113 par le croisement de la RD 974. '
                'Depuis le même portail, vos deux itinéraires à pied seront différents.',
        ecole=('École Louis Combes', _EDUCATION + '21200'),
        trajet=_LR114, autre=_LR113,
    ),
    'fenay': dict(
        nom='Fénay', serie=('Maisons', 51),
        titre='À Fénay, ce qui change quand on écarte les petites maisons',
        exemple='À Fénay, le prix médian des 51 ventes de maisons retenues de 2023 à 2025 était de 264 500 €. '
                'Si l’on retient seulement les 32 maisons de plus de 50 m², la médiane passe à <strong>304 900 €</strong>.',
        analyse='Les deux chiffres couvrent les mêmes années. L’écart vient du choix des maisons à comparer. '
                'Pour estimer un pavillon de 120 m², commencez par des surfaces voisines avant de regarder la médiane de toute la commune.',
        terrain='À Fénay, la première question pour une famille est celle du hameau. L’école Jean-Pierre Halm se situe à Domois. '
                'Le car scolaire communal relie les hameaux de Fénay et de Chevigny à cette école. '
                'La mairie demande de réserver sur le portail famille au plus tard la veille du trajet. '
                'Pensez au jour où l’un des parents commence plus tôt et à la personne qui pourra accompagner l’enfant.',
        ecole=('École Jean-Pierre Halm', 'https://www.fenay.fr/vie-locale/education/ecole-elementaire-jp-halm/'),
        trajet=('Transport scolaire de Fénay', 'https://www.fenay.fr/infos-pratiques/transport-scolaire/'),
    ),
    'gevrey-chambertin': dict(
        nom='Gevrey-Chambertin', serie=('Appartements', 67),
        titre='À Gevrey-Chambertin, quelle place pour les deux et trois-pièces ?',
        exemple='À Gevrey-Chambertin, les logements de deux ou trois pièces représentent <strong>43 des 67 ventes d’appartements</strong> '
                'retenues de 2023 à 2025. La surface médiane de l’ensemble des 67 appartements était de 65 m².',
        analyse='Si vous rejoignez la gare à vélo, commencez la visite devant la porte de l’immeuble, vélo à la main. '
                'Où le ranger en rentrant ? Une volée de marches ou une porte trop étroite peut changer votre trajet quotidien. '
                'Les données de vente ne permettent pas de chiffrer cet avantage.',
        terrain='Le groupe scolaire Roupnel se situe rue Jacques Bazin à Gevrey-Chambertin. Le collège La Champagne, lui, se trouve à Brochon. '
                'Sur la LR114, Mobigo distingue les arrêts Gare et Collège. Pour une famille qui utilise les deux, '
                'repérez les départs qui desservent bien les deux arrêts. Le calendrier scolaire peut changer le trajet du mercredi.',
        ecole=('Établissements du secteur', 'https://ville-gevrey-chambertin.fr/ecole/'),
        trajet=_LR114,
    ),
    'arc-sur-tille': dict(
        nom='Arc-sur-Tille', serie=('Maisons', 49),
        titre='Une maison avec 600 m² de terrain à Arc-sur-Tille',
        exemple='Parmi les 49 ventes de maisons retenues à Arc-sur-Tille de 2023 à 2025, '
                '46 indiquent une surface de terrain. Sur ces 46 ventes, <strong>31 portent sur un terrain d’au moins 600 m²</strong>.',
        analyse='Pour installer un potager, demandez où se trouvent les limites de la parcelle et repérez les zones à l’ombre '
                'de la maison et des bâtiments voisins. Quelle partie du terrain reçoit du soleil et reste facile à arroser ?',
        terrain='À Arc-sur-Tille, la maternelle et la primaire se trouvent toutes deux rue de la Mairie. '
                'La ligne Mobigo LR108 vers Quetigny et Dijon distingue les arrêts Rue des Planches, École et Moulin. '
                'Certains cars s’arrêtent à École sans passer par Rue des Planches. '
                'Pour comparer deux maisons, partez du passage qui correspond à votre heure d’arrivée au travail.',
        ecole=('Annuaire de la commune', 'https://www.arc-sur-tille.fr/adresses/'),
        trajet=_LR108,
    ),
    'nuits-saint-georges': dict(
        nom='Nuits-Saint-Georges', serie=('Appartements', 36),
        titre='Un deux-pièces à moins de 100 000 € à Nuits-Saint-Georges ?',
        exemple='Sur les 36 ventes de deux-pièces retenues à Nuits-Saint-Georges de 2023 à 2025, '
                '<strong>24 se sont conclues à moins de 100 000 €</strong>. La médiane des 36 ventes était de 90 000 €.',
        analyse='Pour un achat destiné à la location, séparez les charges de copropriété récupérables de celles qui vous resteront. '
                'Si le logement est déjà loué, rapprochez le dernier décompte de charges du loyer hors charges inscrit au bail.',
        terrain='Si vous partagez votre semaine entre Beaune et Dijon, repérez les arrêts Gare et Marché de la LR113. '
                'Un aller depuis le marché et un retour par la gare peuvent donner deux parcours très différents à pied. '
                'Pour une visite en semaine, passez aussi rue Jean Jaurès, où se situe le collège Félix Tisserand, '
                'à la sortie des cours pour juger de la circulation autour du logement.',
        ecole=('Collège et écoles de Nuits', _EDUCATION + '21464'),
        trajet=_LR113,
    ),
    'marsannay-la-cote': dict(
        nom='Marsannay-la-Côte', serie=('Maisons', 109),
        titre='Pourquoi comparer les maisons de 82 m² à Marsannay-la-Côte ?',
        exemple='À Marsannay-la-Côte, 84 des 109 ventes de maisons de cinq pièces retenues de 2023 à 2025 '
                'portaient sur une surface bâtie de 82 m². Le prix médian de ces 84 ventes était de <strong>205 000 €</strong>.',
        analyse='Si votre maison est de cette taille, vous pouvez commencer par comparer des surfaces identiques. '
                'Sur le plan de la parcelle, repérez la place que prennent le bâti, les accès et le stationnement. '
                'Quelle surface reste-t-il d’un seul tenant pour le jardin ?',
        terrain='Si votre enfant fréquente le collège Marcel Aymé, essayez le trajet à pied jusqu’à l’entrée de l’établissement. '
                'La fiche Mobigo LR114 distingue les arrêts Mairie et Collège Aymé (centre commercial). '
                'Pour une correspondance avec le tram à Dijon, repérez aussi l’arrêt Bourroches Machureau sur la fiche.',
        ecole=('Collège Marcel Aymé', _EDUCATION + '21390'),
        trajet=_LR114,
    ),
    'quetigny': dict(
        nom='Quetigny', serie=('Appartements', 38),
        titre='Quelle place pour les quatre-pièces de 78 m² à Quetigny ?',
        exemple='Sur les 38 ventes de quatre-pièces retenues à Quetigny de 2023 à 2025, '
                '19 concernaient des appartements de 78 m². Le prix médian de l’ensemble des 38 ventes était de <strong>142 500 €</strong>.',
        analyse='Si vous comparez deux appartements de 78 m², regardez la position de chacun dans l’immeuble. '
                'Combien de fenêtres donnent sur la rue ? À quelle heure le soleil entre-t-il dans le séjour ? '
                'Une seconde visite à un autre moment de la journée vous aidera à comparer la lumière.',
        terrain='Si votre enfant fréquente le collège Jean Rostand, essayez le trajet depuis l’immeuble à l’heure d’entrée des élèves. '
                'Pour vos déplacements en car, la fiche Mobigo LR108 distingue deux arrêts à Quetigny. '
                'En période scolaire, certaines courses passent par Collège. Pendant les vacances scolaires, '
                'les cars indiqués desservent Château sans passer par Collège.',
        ecole=('Collège Jean Rostand', _EDUCATION + '21515'),
        trajet=_LR108,
    ),
    'talant': dict(
        nom='Talant', serie=('Appartements', 61),
        titre='À Talant, des quatre-pièces de 60 à 119 m²',
        exemple='De 2023 à 2025, les 61 appartements de quatre pièces de cette sélection à Talant mesuraient de 60 à 119 m². '
                'Parmi eux, <strong>39 se sont vendus à moins de 200 000 €</strong>.',
        analyse='Avez-vous besoin de trois chambres fermées ? Sur le plan, vérifiez si la quatrième pièce est une chambre '
                'ou le prolongement du séjour. Le nombre de pièces indiqué dans les données de vente ne le précise pas.',
        terrain='Pour le collège Boris Vian, Divia indique Talant Dullin sur le plan de la L5 et Rétisseys sur celui de la B10. '
                'Comparez les deux chemins à pied jusqu’à l’entrée du collège. La L5 dessert aussi la gare SNCF et l’université.',
        ecole=('Collège Boris Vian', _EDUCATION + '21617'),
        trajet=('Divia L5 (PDF)', _DIVIA + 'l5.pdf'),
        autre=('Divia B10 (PDF)', _DIVIA + 'b10.pdf'),
    ),
    'fontaine-les-dijon': dict(
        nom='Fontaine-lès-Dijon', serie=('Maisons', 73),
        titre='Quelle taille de terrain pour une maison de cinq pièces à Fontaine-lès-Dijon ?',
        exemple='Sur les 73 ventes de maisons de cinq pièces retenues à Fontaine-lès-Dijon de 2023 à 2025, '
                '<strong>58 portaient sur un terrain d’au moins 400 m²</strong>. Le prix médian des 73 maisons était de 395 625 €.',
        analyse='Un jardin peut être difficile à aménager si le terrain forme une bande étroite autour de la maison. '
                'Sur place, mesurez la distance entre la façade et la clôture du côté où vous imaginez votre terrasse.',
        terrain='Si vous accompagnez un enfant à la maternelle Les Carrois et un autre à l’élémentaire du même nom, '
                'essayez les deux trajets à la suite. Pour continuer vers la Toison d’Or, la L9 passe notamment par Presles.',
        ecole=('Écoles Les Carrois', _EDUCATION + '21278'),
        trajet=('Divia L9 (PDF)', _DIVIA + 'l9.pdf'),
    ),
    'longvic': dict(
        nom='Longvic', serie=('Maisons', 40),
        titre='À Longvic, combien de maisons de quatre pièces sous 250 000 € ?',
        exemple='De 2023 à 2025, <strong>24 des 40 maisons de quatre pièces</strong> de cette série à Longvic '
                'se sont vendues à moins de 250 000 €. La médiane des 40 ventes était de <strong>239 500 €</strong>.',
        analyse='Si votre budget total est de 250 000 €, quelle part pouvez-vous consacrer à l’achat de la maison ? '
                'Avant de faire une offre, déduisez les frais d’acquisition et faites chiffrer les travaux à réaliser avant votre emménagement.',
        terrain='Pour rejoindre le collège Roland Dorgelès, Divia indique l’arrêt Pommerets sur la L6. '
                'Si vous travaillez à Dijon et poursuivez en tram, repérez la correspondance avec le T1 ou le T2 à République.',
        ecole=('Collège Roland Dorgelès', _EDUCATION + '21355'),
        trajet=('Divia L6 (PDF)', _DIVIA + 'l6.pdf'),
    ),
    'saint-apollinaire': dict(
        nom='Saint-Apollinaire', serie=('Appartements', 41),
        titre='Quel prix pour un trois-pièces de 60 à 69 m² à Saint-Apollinaire ?',
        exemple='De 2023 à 2025, 41 des 53 appartements de trois pièces retenus à Saint-Apollinaire mesuraient entre 60 et 69 m². '
                'Le prix médian de ces 41 ventes était de <strong>185 000 €</strong>.',
        analyse='Pour départager deux appartements de cette taille, demandez le dernier décompte annuel de charges. '
                'Le chauffage et l’eau chaude sont-ils inclus ? Si vous les réglez séparément, ajoutez ces dépenses avant de comparer.',
        terrain='Les écoles primaires Val Sully et Paquier d’Aupré ont chacune un arrêt du même nom sur la L8. '
                'Vérifiez auprès de la mairie quelle école correspond à votre adresse. La L8 dessert aussi l’arrêt Urgences CHU.',
        ecole=('Écoles de Saint-Apollinaire', _EDUCATION + '21540'),
        trajet=('Divia L8 (PDF)', _DIVIA + 'l8.pdf'),
    ),
    'ahuy': dict(
        nom='Ahuy', serie=('Maisons', 36),
        titre='Chercher une maison à Ahuy avec au moins quatre pièces et 100 m²',
        exemple='Sur les 36 ventes de maisons retenues à Ahuy de 2023 à 2025, 34 concernaient des logements '
                'd’au moins quatre pièces. Si l’on demande aussi 100 m² de surface bâtie ou plus, '
                '<strong>20 maisons réunissent les deux critères</strong>.',
        analyse='Si vous cherchez une pièce pour travailler au calme, repérez celle qui donne sur la rue. '
                'En visite, asseyez-vous à la place du bureau, volets ouverts. Que voit-on depuis le trottoir ? '
                'Un autre agencement des meubles suffit-il à préserver votre intimité ?',
        terrain='À l’école des Mille Couleurs, la maternelle et l’élémentaire partagent le même site depuis janvier 2024. '
                'Après avoir accompagné vos enfants, essayez le trajet à pied jusqu’au terminus Ahuy de la B10, '
                'que Divia repère près de la mairie. La correspondance avec le tram T2 se fait à Nation.',
        ecole=('École des Mille Couleurs', 'https://www.ahuy.fr/annuaire-services/ecole-primaire-dahuy/'),
        trajet=('Divia B10 (PDF)', 'https://static.divia.fr/pdf/thermo-lignes/thermo-b10.pdf'),
    ),
    'aiserey': dict(
        nom='Aiserey', serie=('Maisons', 45),
        titre='À Aiserey, quel prix pour une maison avec au moins 600 m² de terrain ?',
        exemple='De 2023 à 2025, les données de vente indiquent une surface de terrain pour 44 des 45 maisons '
                'retenues à Aiserey. Sur ces 44 maisons, 33 disposaient d’au moins 600 m² de terrain. '
                'Le prix médian de ces 33 ventes était de <strong>223 000 €</strong>.',
        analyse='Si une ancienne ferme vous intéresse, demandez à voir les parcelles comprises dans la vente. '
                'Une fois la cour, la grange et les accès repérés sur le plan, reste-t-il assez de terrain '
                'd’un seul tenant pour votre projet ? Les montants de vente ne permettent pas d’isoler le prix du terrain.',
        terrain='À Aiserey, la maternelle se trouve rue Bossuet et l’élémentaire place de la Mairie. '
                'Sur la ligne Mobigo LR111, certains cars passent par la place de la Mairie sans desservir Potangey. '
                'Sur la fiche, repérez l’arrêt desservi au retour et comparez les jours de classe avec les vacances.',
        ecole=('Écoles d’Aiserey', 'https://data.education.gouv.fr/explore/assets/fr-en-annuaire-education/view/?refine=code_commune%3A21005'),
        trajet=('Mobigo LR111 (PDF)', 'https://www.viamobigo.fr/ftp/document/mobigo-lr111-losne-st-jean-de-losne-longecourt-en-plaine-dijon.pdf'),
    ),
    'genlis': dict(
        nom='Genlis', serie=('Maisons', 65),
        titre='À Genlis, les maisons de cinq pièces se sont-elles vendues plus cher ?',
        exemple='À Genlis, de 2023 à 2025, le prix médian des 34 maisons de quatre pièces de cette sélection '
                'était de <strong>206 800 €</strong>. Celui des 31 maisons de cinq pièces était de <strong>186 000 €</strong>.',
        analyse='Ces deux groupes réunissent des maisons différentes. Les 20 800 € d’écart ne mesurent donc pas la valeur '
                'd’une pièce. Avant de visiter, demandez les deux plans. Si vous avez besoin de trois chambres, '
                'pouvez-vous les aménager sans sacrifier le séjour ni traverser une chambre pour rejoindre la suivante ?',
        terrain='Genlis compte deux écoles élémentaires, Paul Bert et Jules Ferry. Confirmez d’abord auprès de la mairie '
                'celle qui correspond à votre adresse. Pour poursuivre en car, la fiche Mobigo LR109 mentionne l’arrêt Gare '
                'et la LR110 l’arrêt Centre. Vérifiez la course qui dessert votre arrêt le jour voulu.',
        ecole=('Écoles de Genlis', 'https://www.genlis.fr/services/education-jeunesse-scolarite/'),
        trajet=('Mobigo LR109 (PDF)', 'https://www.viamobigo.fr/ftp/document/mobigo-lr109-soissons-sur-nacey-pontailler-sur-saone-longchamp-dijon.pdf'),
        autre=('Mobigo LR110 (PDF)', 'https://www.viamobigo.fr/ftp/document/mobigo-lr110-auxonne-genlis-dijon.pdf'),
    ),
}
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
    sources = ''.join(_lien(d[k]) for k in ('ecole', 'trajet', 'autre') if k in d)
    return (
        '<!-- village-bloc --><div class="sa-village">'
        '<h2 id="ventes-et-trajets">' + escape(d['titre']) + '</h2>'
        '<p>' + d['exemple'] + ' ' + _lien(('DVF 2023–2025', _DVF)) + ' (DGFiP et Etalab).</p>'
        '<p>' + escape(d['analyse']) + '</p>'
        '<h3>Écoles et transports</h3><p>' + escape(d['terrain']) + '</p>'
        '<div class="sa-village-sources">' + sources + '</div>'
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
    type_bien, effectif = d['serie']
    coherent = any(t == type_bien and 30 <= effectif <= int(n) for t, n, _ in lignes)
    if coherent and int(periode[1]) <= 2023 and 2025 <= int(periode[2]):
        lien = '<!-- village-lien --><li><a href="#ventes-et-trajets">Ventes de 2023 à 2025, écoles et transports</a></li><!-- /village-lien -->'
        main = main.replace(_SOMMAIRE, lien + _SOMMAIRE, 1).replace(_ANCRE, _exemple(d) + _ANCRE, 1)
    page = corps[:debut] + main + corps[fin:]
    if '<!-- village-bloc -->' in main:
        page = page.replace('Mis à jour le 18 novembre 2026','Mis à jour le 13 décembre 2026')
        if d.get('modification'):
            maj = d['modification']
            page = page.replace('Mis à jour le 13 décembre 2026', 'Mis à jour le ' + d['maj_fr'])
            page = re.sub(r'("dateModified"\s*:\s*")([0-9-]{10})(T[^"]+)?"',
                          lambda m: m[0] if m[2] >= maj[:10] else m[1] + (maj if m[3] else maj[:10]) + '"', page)
        page = re.sub(r'("dateModified"\s*:\s*")([0-9]{4}-[0-9]{2}-[0-9]{2})"',
                      lambda m: m[1]+max(m[2], '2026-12-13')+'"', page)
    return page
