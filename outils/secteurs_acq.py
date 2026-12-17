"""Études de treize secteurs. Après les générateurs de quartier et de commune.

DVF géolocalisées du 20 octobre 2026, premiers semestres 2025 et 2026.
Pour chaque groupe : libellé, année, effectif, Q1, médiane, Q3 en €/m²,
prix total médian et surface bâtie médiane. Division de chaque vente arrondie
à l’euro avant les statistiques de groupe, comme dans le comparateur.
Sous 30 ventes, ne conserver que le libellé, l’année et l’effectif.
Toute nouvelle édition exige de réviser ensemble commentaires et chiffres.
"""
import json
import re
import sys
from pathlib import Path
from html import escape

SECTEURS = {
    '/estimation-immobiliere-dijon/bourroches-port-du-canal-valendons-montagne-sainte-anne/': {
        'titre': 'Deux semestres à 82\xa0m² aux Bourroches',
        'intro': 'La surface médiane des maisons reste la même. Leur prix médian passe de 234\u202f500 à 214\u202f000\xa0€. Pour comprendre ce qui sépare deux maisons, je commencerais par franchir leur portail.',
        'analyse': 'Le périmètre comprend aussi le Port du Canal, les Valendons et la Montagne Sainte-Anne. Le terrain peut entrer dans le montant payé alors que le calcul au mètre carré repose sur la surface bâtie. On ne peut pas attribuer les 20 500 € d’écart au seul jardin.',
        'ventes': [['Maisons', '2025', 46, 2630, 2835, 3297, 234500, '82'], ['Maisons', '2026', 37, 2348, 2628, 3192, 214000, '82']],
        'vendeur': 'Mesurez la largeur utile entre les piliers. Montrez comment un véhicule entre, puis ce qu’il reste pour les vélos et les poubelles. Si le jardin est en retrait, laissez entendre l’ambiance depuis la terrasse.',
        'acheteur': 'Depuis les Valendons, essayez le retour à pied par l’entrée réellement utilisée. Vérifiez ensuite si le garage est accessible quand une voiture occupe déjà l’allée.',
        'faq': [['Pourquoi ne pas diviser le prix par la surface du terrain ?', 'Pour comparer ces maisons, le graphique utilise la même surface bâtie que les autres secteurs. Taille et usage du terrain se vérifient séparément.'], ['La moitié des maisons fait-elle exactement 82 m² ?', 'La médiane situe le centre de la distribution. Les surfaces individuelles peuvent être très différentes de part et d’autre.']],
    },
    '/estimation-immobiliere-dijon/centre-ville/': {
        'titre': 'Un trois-pièces du centre vaut-il le prix du centre ?',
        'intro': 'Appliquer 3 025 €/m² à toutes les surfaces efface une différence bien réelle. Dans le centre de Dijon, la médiane des seuls T3 s’établit à 2 618 €/m² au premier semestre 2026.',
        'analyse': 'Les 253 ventes d’appartements comprennent 76 studios ou T1, 76 deux-pièces et les 46 T3 du graphique. Dans un même quartier, la taille et la distribution du logement changent les ventes à retenir pour votre estimation.',
        'ventes': [['Appartements', '2026', 253, 2480, 3025, 3583, 131500, '47'], ['Appartements T3', '2026', 46, 2225, 2618, 3010, 163750, '64,5']],
        'vendeur': 'Montrez dans le même ordre la porte cochère, la cour et la cage d’escalier. Mesurez la largeur au premier virage. Un acquéreur saura très vite si son canapé peut atteindre le séjour.',
        'acheteur': 'Depuis Darcy ou République, repérez le chemin que vous feriez un jour de courses. Dans le logement, identifiez les fenêtres sur rue et celles sur cour, puis revenez à une heure où l’activité change.',
        'faq': [['La cour suffit-elle à garantir le calme ?', 'Écoutez depuis la chambre et vérifiez les usages de la cour. Une sortie de cuisine ou le passage vers les locaux communs peuvent compter autant que la circulation côté rue.'], ['Le périmètre correspond-il au secteur sauvegardé ?', 'La Ville parle désormais de site patrimonial remarquable pour l’ancien secteur sauvegardé. Le calcul emploie, lui, le conseil de quartier Centre-Ville. Pour une adresse et un projet précis, vérifiez séparément le périmètre patrimonial et les règles qui s’y appliquent auprès de la Ville.']],
    },
    '/estimation-immobiliere-dijon/chevreul-parc/': {
        'titre': 'À Chevreul-Parc, quelle place reste-t-il dehors\xa0?',
        'intro': 'La table tient sur le balcon. Peut-on encore ouvrir la porte du séjour ? Pour comparer deux T3 entre la rue Chevreul et les Allées, je commence par cette mesure.',
        'analyse': 'Les T3 du premier semestre 2026 ont une surface médiane de 62 m², contre 59 m² un an plus tôt. Le budget médian progresse de 25 030 €. L’extrait DVF ne décrit ni la profondeur des balcons ni l’accès au jardin. Il ne chiffre donc aucune prime d’extérieur.',
        'ventes': [['Appartements T3', '2025', 41, 1982, 2240, 2699, 127220, '59'], ['Appartements T3', '2026', 44, 2121, 2373, 2803, 152250, '62']],
        'vendeur': 'Montrez le balcon porte ouverte, puis la vue depuis la chaise. Pour une cour en copropriété, préparez le document indiquant qui peut l’utiliser et par où l’on y accède.',
        'acheteur': 'Depuis un appartement côté Allées, essayez le trajet vers votre arrêt avec le vélo. Revenez par le local commun et vérifiez combien de portes vous devez tenir avant d’arriver chez vous.',
        'faq': [['Quelle différence entre balcon et accès à une cour ?', 'La continuité avec le séjour, les usages autorisés et le passage des voisins comptent. Je vérifie d’abord ce qui accompagne réellement la vente.'], ['Les T3 de 2026 avaient-ils plus souvent un jardin ?', 'Ces données de ventes ne permettent pas de le dire. Je comparerais des plans et des descriptifs vérifiés avant de retenir cette explication.']],
    },
    '/estimation-immobiliere-dijon/fontaine-d-ouche-faubourg-raines-larrey-motte-giron/': {
        'titre': 'De Fontaine d’Ouche à Larrey, quelles différences entre les T3\xa0?',
        'intro': 'La moitié centrale des prix s’étend sur 1\u202f305\xa0€/m². Comment choisir les logements à comparer au vôtre dans un secteur aussi vaste\xa0?',
        'analyse': 'Les trente ventes atteignent tout juste le seuil d’affichage. Elles couvrent ensemble Fontaine d’Ouche, le Faubourg Raines, Larrey et Motte Giron. Les observations de 2025 sont moins nombreuses. Déduire une hausse à Larrey à partir de cette seule sélection serait fragile.',
        'ventes': [['Appartements T3', '2025', 28], ['Appartements T3', '2026', 30, 1135, 2075, 2440, 120550, '64']],
        'vendeur': 'Dessinez trois parcours sur le plan de la résidence. Un pour rejoindre le hall, un pour le stationnement, un pour arriver à l’ascenseur. Ajoutez les marches et les portes intermédiaires.',
        'acheteur': 'Partez du stationnement avec un sac de courses. Si une entrée secondaire facilite le trajet depuis le lycée, vérifiez qui détient le badge et jusqu’où l’ascenseur descend.',
        'faq': [['Pourquoi le prix de 2025 est-il absent\xa0?', 'Le premier semestre compte 28 T3 retenus. Le seuil de 30 limite l’affichage des statistiques de prix. Le nombre de ventes reste visible.'], ['Que choisir comme référence à Larrey ?', 'Commencez par la résidence et les accès comparables, puis élargissez la période en datant chaque vente. Utilisez le grand secteur comme contexte.']],
    },
    '/estimation-immobiliere-dijon/gresilles/': {
        'titre': 'Aux Grésilles, quelles ventes retenir pour un T3\xa0?',
        'intro': 'Sur les 16 appartements retenus entre janvier et juin 2026, trois seulement ont trois pièces. Pour préparer l’avis de valeur, je commence par le dossier du bâtiment.',
        'analyse': 'Le passage de 22 à 16 ventes d’appartements d’un premier semestre à l’autre ne donne ni le sens des prix ni le délai de vente. Élargir la période dans une résidence comparable est parfois plus utile qu’élargir le rayon de recherche.',
        'ventes': [],
        'vendeur': 'Classez les travaux par bâtiment, puis par date. À côté du vote d’un chantier, placez le justificatif de sa réalisation quand vous l’avez. Une photo du hall n’explique pas ce qui a changé dans l’enveloppe du bâtiment.',
        'acheteur': 'Demandez si la façade que vous voyez depuis Castelnau appartient à la même tranche que votre entrée. Consultez les comptes et les décisions de la copropriété concernée avant de chiffrer votre projet.',
        'faq': [['Dois-je partir de la médiane de Dijon ?', 'Elle peut servir de contexte. Pour un T3 aux Grésilles, les références utiles sont celles d’immeubles dont on connaît l’état, le chauffage et les interventions récentes.'], ['Un chantier voté et un chantier terminé se comparent-ils ?', 'Je les présente séparément. La date de décision, les sommes appelées et l’état d’avancement répondent à trois questions différentes.']],
    },
    '/estimation-immobiliere-dijon/maladiere-drapeau-clemenceau/': {
        'titre': 'De Drapeau à Clemenceau, combien coûte une pièce de plus\xa0?',
        'intro': 'Les budgets médians des T2 et des T3 diffèrent de 19\u202f500\xa0€. Avant d’y voir le prix d’une chambre, regardez la taille des logements.',
        'analyse': 'Les surfaces médianes passent de 45,5 m² pour les deux-pièces à 60 m² pour les trois-pièces. Le prix médian au mètre carré suit le mouvement inverse. Pour savoir si l’on doit recloisonner un double séjour, je regarderais les fenêtres disponibles et la façon de desservir la pièce créée.',
        'ventes': [['Appartements T2', '2026', 30, 2449, 2960, 3284, 122500, '45,5'], ['Appartements T3', '2026', 43, 2061, 2463, 2878, 142000, '60']],
        'vendeur': 'Si vous avez ouvert la seconde chambre sur le salon, montrez les plans avant et après. Sur l’axe Clemenceau, indiquez aussi quelle façade recevrait cette chambre si l’on remettait la cloison.',
        'acheteur': 'Sur le trajet entre Junot et le logement, repérez l’accès réel à la résidence. Dans un grand T2, vérifiez si le futur bureau disposerait d’une fenêtre et d’un accès indépendant.',
        'faq': [['Puis-je ajouter 19 500 € après avoir posé une cloison ?', 'Cet écart porte sur deux groupes de taille différente. Pour votre appartement, comparez deux plans de même surface et chiffrez les travaux avant tout arbitrage.'], ['Les arrêts Drapeau et Junot donnent-ils le même accès ?', 'Ils sont tous deux cités pour le collège. Le chemin dépend du portail de départ et des traversées. Parcourez-le à l’heure où vous l’emprunterez.']],
    },
    '/estimation-immobiliere-dijon/montchapet/': {
        'titre': 'Votre T3 à Montchapet a‑t‑il pris 14\u202f700\xa0€ en un an\xa0?',
        'intro': 'Le prix médian des trois-pièces passe de 158\u202f600 à 173\u202f300 € entre les premiers semestres 2025 et 2026. Dans le même temps, la médiane au mètre carré baisse de 12 €.',
        'analyse': 'Les T3 vendus sont plus grands en médiane de 5 m². Ce seul écart ne permet pas d’expliquer les 14\u202f700 €. À surface égale, une entrée ouverte sur le séjour et un dégagement qui dessert les chambres n’offrent pas les mêmes possibilités.',
        'ventes': [['Appartements T3', '2025', 90, 2102, 2624, 3081, 158600, '62'], ['Appartements T3', '2026', 85, 2167, 2612, 3082, 173300, '67']],
        'vendeur': 'À Jouvence, faut-il traverser le salon pour rejoindre la seconde chambre\xa0? Si les deux portes ouvrent sur le couloir, montrez-le sur le plan coté.',
        'acheteur': 'Sur l’axe Victor-Hugo, visitez les deux chambres fenêtres ouvertes, puis fermées. Notez leur orientation et la place restante au pied du lit. Comparez ensuite le trajet vers la gare depuis le bon côté de la voie.',
        'faq': [['Mon T3 de 60 m² a-t-il pris 14 700 € ?', 'Les ventes de 2026 portent sur des appartements globalement plus grands en médiane. Pour 60 m², il faut repartir de T3 de taille voisine et vérifier les travaux, l’étage et les annexes.'], ['Puis-je comparer une maison des Marmuzots à ces T3 ?', 'La parcelle, le portail et le rapport entre séjour et jardin appellent une sélection de maisons. Le tableau des T3 concerne exclusivement des appartements.']],
    },
    '/prix-immobilier-chenove/': {
        'titre': 'À Chenôve, deux terrasses pour quels usages ?',
        'intro': 'Dans la visite filmée aux Grands Crus, on voit deux terrasses. Pour les comparer à la vôtre, je regarderais d’abord depuis quelle pièce on sort et à quel moment de la journée on s’y installe.',
        'analyse': 'Le prix médian passe de 88 100 à 85 000 €, alors que la surface médiane augmente de 68 à 73 m². Ces 43 ventes du premier semestre 2026 concernent la commune entière. La vue, la profondeur des terrasses et l’état de la copropriété restent à examiner aux Grands Crus.',
        'ventes': [['Appartements', '2025', 52, 905, 1337, 2048, 88100, '68'], ['Appartements', '2026', 43, 932, 1130, 1745, 85000, '73']],
        'vendeur': 'Présentez les deux ouvertures depuis l’intérieur. Sur chaque terrasse, montrez la place laissée à la circulation une fois la table installée. Ajoutez l’orientation et le vis-à-vis observé depuis le séjour.',
        'acheteur': 'Regardez le film, puis testez sur place le passage du séjour à la terrasse. Si la vue motive votre choix, vérifiez ce que vous voyez réellement depuis votre fauteuil.',
        'faq': [['Que dit la médiane sur les Grands Crus ?', 'Elle concerne l’ensemble de Chenôve. Une estimation limitée à cette résidence demande des références plus proches et un examen de la copropriété.'], ['Le film donne-t-il le prix signé du T4 ?', 'Le film illustre la distribution et les extérieurs. Le calcul du graphique repose sur les ventes publiques éligibles, sans attribuer un acte à cette visite.']],
    },
    '/prix-immobilier-chevigny-saint-sauveur/': {
        'titre': 'À Chevigny, la terrasse couverte change aussi le séjour',
        'intro': 'Je vous propose de regarder le film de la visite depuis le fond du séjour. Quelle partie du ciel aperçoit-on encore sous l’avancée de la terrasse ?',
        'analyse': 'Les appartements vendus au premier semestre 2026 ont une surface médiane de 65 m², contre 62,5 m² un an plus tôt. Les prix totaux médians sont pourtant séparés de seulement 250 €. Impossible d’isoler le prix d’une terrasse à partir de cette seule comparaison.',
        'ventes': [['Appartements', '2025', 52, 1877, 2506, 2957, 141750, '62,5'], ['Appartements', '2026', 54, 2135, 2594, 3075, 142000, '65']],
        'vendeur': 'Filmez la terrasse à l’heure annoncée et gardez le même réglage de lumière en vous retournant vers le séjour. En rez-de-jardin, précisez aussi qui entretient la partie végétalisée, document à l’appui.',
        'acheteur': 'Regardez le ciel depuis le canapé, puis vérifiez l’intimité du jardin en suivant le chemin piéton vers l’arrêt. Demandez où finit la partie dont vous aurez l’usage.',
        'faq': [['Comment comparer deux terrasses de même surface ?', 'Mesurez la profondeur utile sous l’avancée, les zones de passage et l’orientation. Une bande étroite et un espace où l’on dîne à quatre changent l’usage quotidien.'], ['Puis-je retenir la même référence pour une maison ?', 'Le semestre compte 23 maisons dans la sélection. Reprenez des ventes de maisons sur une durée plus longue et comparez séparément les parcelles.']],
    },
    '/prix-immobilier-fontaine-les-dijon/': {
        'titre': 'Vendre pour rester à Fontaine-lès-Dijon',
        'intro': 'Vous souhaitez garder les trajets vers les Carrois tout en gagnant une chambre. Avant de mettre en vente, dessinez deux colonnes, l’une pour votre appartement, l’autre pour le prochain.',
        'analyse': 'Les appartements du premier semestre 2026 ont une surface médiane supérieure de 10 m² à celle de 2025. Les budgets médians sont séparés de 5 000 €. Ce serait une erreur d’en déduire qu’il suffit de 5 000 € pour acheter dix mètres carrés de plus.',
        'ventes': [['Appartements', '2025', 37, 2353, 2710, 2981, 155000, '57'], ['Appartements', '2026', 41, 2356, 2676, 3261, 160000, '67']],
        'vendeur': 'Dans la première colonne, notez ce qui sera réellement vendu avec le logement et les travaux à venir. Dans la seconde, listez le prix demandé, les frais à vérifier et les travaux du futur appartement. Gardez les mêmes critères pour le stationnement.',
        'acheteur': 'Faites une boucle entre le logement envisagé, les écoles puis l’arrêt. Si le nouveau logement est plus grand, vérifiez où passent les mètres carrés supplémentaires, en particulier dans l’entrée et les dégagements.',
        'faq': [['Quel chiffre retenir pour une maison à Fontaine ?', 'Le premier semestre 2026 ne réunit que 23 ventes de maisons. Il faut élargir la période et distinguer l’état, le jardin et les accès de chaque référence.'], ['Comment présenter mon calendrier de revente ?', 'Indiquez les dates qui dépendent de votre prochain achat et celles qui restent flexibles. On peut alors examiner les deux dossiers et repérer les étapes à confirmer.']],
    },
    '/prix-immobilier-talant/': {
        'titre': 'À Talant, que peut-on loger dans 70 m² ?',
        'intro': 'Une chambre pour un enfant, un bureau fermé ou la seconde moitié du séjour ? Sur le parcours entre le collège Boris-Vian et la gare de Dijon, le nombre de portes sur le plan devient une vraie question.',
        'analyse': 'Les 39 ventes retenues au premier semestre 2026 portent sur des appartements de 70\xa0m² en médiane. Pour apprécier la valeur d’une troisième chambre, je comparerais des logements de même surface en regardant la taille du séjour qui reste sur le plan.',
        'ventes': [['Appartements', '2025', 43, 2035, 2443, 2999, 149245, '72'], ['Appartements', '2026', 39, 1788, 2078, 2487, 138000, '70']],
        'vendeur': 'Placez les lits sur le plan à l’échelle. Dans une pièce irrégulière, donnez la largeur au droit de la porte et à l’emplacement du bureau. Ajoutez le parcours jusqu’à l’arrêt que vous utilisez.',
        'acheteur': 'Demandez à entrer dans chaque chambre sans passer par une autre. Puis essayez de rejoindre la L5 depuis l’entrée où vous rangeriez la poussette.',
        'faq': [['Le recul de la médiane annonce-t-il le prix de mon appartement ?', 'Les deux groupes diffèrent par les biens vendus. Recherchez des logements de même distribution, avec une vue et un accès comparables, avant de fixer un prix.'], ['Puis-je appliquer le graphique à une maison de Talant ?', 'Pour les maisons, seules 23 ventes sont retenues au premier semestre 2026. Je cherche des références sur une durée plus longue et vérifie le terrain.']],
    },
    '/estimation-immobiliere-dijon/universite/': {
        'titre': 'Près du campus, un studio ou moins de 30\xa0m²\xa0?',
        'intro': 'Le budget médian des appartements d’une pièce dépasse de 10\u202f400\xa0€ celui des logements de 9 à 29\xa0m². Un studio de 19\xa0m² peut pourtant figurer dans les deux groupes.',
        'analyse': 'La première sélection dépend du nombre de pièces, la seconde de la surface bâtie. Pour estimer un studio à Montmuzard, je cherche des surfaces voisines puis je vérifie le plan et l’espace qu’occupe la cuisine.',
        'ventes': [['Appartements T1', '2026', 46, 2784, 3087, 3628, 76500, '20'], ['Appartements de 9 à 29 m²', '2026', 37, 2778, 3250, 3655, 66100, '19']],
        'vendeur': 'Filmez l’espace de travail en laissant le couchage en place. Ajoutez la mesure entre le bureau et la kitchenette. Dans une petite surface, un grand angle seul ne répond pas à cette question.',
        'acheteur': 'Partez du bâtiment où se dérouleront les cours. Comptez les traversées jusqu’au logement et testez la place pour ranger manteau et vélo. Demandez les charges détaillées avant de comparer le coût mensuel.',
        'faq': [['Le prix des moins de 30 m² donne-t-il le loyer ?', 'DVF décrit des ventes. Pour envisager la location, il faut rechercher séparément des loyers vérifiables et étudier les charges, les travaux et la situation du logement.'], ['Un T1 de 34 m² figure-t-il dans les deux groupes ?', 'Il peut entrer parmi les appartements d’une pièce. Sa surface l’exclut du groupe de moins de 30 m². Utilisez la surface bâtie indiquée dans la source pour refaire le tri.']],
    },
    '/estimation-immobiliere-dijon/varennes-toison-d-or-joffre/': {
        'titre': 'À la Toison d’Or, par où rentre-t-on vraiment\xa0?',
        'intro': 'Le garage donne parfois sur une rue, l’entrée piétonne sur une autre. Au retour du collège, cette différence peut compter davantage que la distance affichée sur l’annonce.',
        'analyse': 'Le prix du trois-pièces peut aussi comprendre des annexes dont la valeur individuelle reste inconnue. Vérifiez si le stationnement est compris avant de comparer deux annonces.',
        'ventes': [['Appartements T3', '2025', 22], ['Appartements T3', '2026', 32, 2238, 2682, 3119, 186500, '64']],
        'vendeur': 'Dans le descriptif, distinguez emplacement ouvert, box et parking dans une autre rue. Montrez l’itinéraire du coffre à l’ascenseur sans oublier la porte à franchir au sous-sol.',
        'acheteur': 'À l’arrivée depuis Joffre, essayez l’accès à pied. Au retour en voiture, vérifiez hauteur de la rampe et place pour tourner. Demandez quels lots apparaîtront dans le prix annoncé.',
        'faq': [['Peut-on comparer les T3 des deux semestres ?', 'Le premier groupe ne rassemble que 22 ventes. Je donne son effectif et réserve les repères de prix au semestre qui dépasse le seuil de 30.'], ['Le garage vaut-il la différence avec un T3 du centre ?', 'Le prix global ne sépare pas le garage de l’appartement. Les deux secteurs ont aussi des distributions de surfaces et des immeubles différents.']],
    },
}

STYLE = """
#comparaison-ventes{scroll-margin-top:114px;margin:clamp(34px,5vw,62px) 0;color:#251e1a;overflow-wrap:anywhere;font:450 1rem/1.65 Manrope,Arial,sans-serif}
#comparaison-ventes p{max-width:70ch;margin:0 0 15px;font:inherit;color:inherit;text-wrap:pretty}
#comparaison-ventes h2{color:#30151e;font:410 clamp(2rem,4vw,3.2rem)/1.07 Newsreader,Georgia,serif;letter-spacing:-.04em;margin:10px 0 16px;max-width:26ch;text-wrap:balance}
#comparaison-ventes .sc-date{font:650 .76rem/1.55 Manrope,Arial,sans-serif;color:#641e32;letter-spacing:.13em;text-transform:uppercase}
#comparaison-ventes .sc-paire{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:18px;margin:20px 0 10px}
#comparaison-ventes .sc-chiffres{background:#f1ebe0;color:#30151e;padding:clamp(16px,2.1vw,25px);border-radius:3px;min-width:0;font:500 .92rem/1.55 Manrope,Arial,sans-serif;font-variant-numeric:tabular-nums}
#comparaison-ventes .sc-chiffres strong{display:block;color:#641e32;font:410 clamp(1.95rem,3vw,2.6rem)/1 Newsreader,Georgia,serif;letter-spacing:-.045em;margin:15px 0 8px}
#comparaison-ventes .sc-chiffres b{font-weight:680;display:block}
#comparaison-ventes .sc-echelle{position:relative;background:#d7cabe;height:2px;margin:18px 0}
#comparaison-ventes .sc-echelle:before{content:"";position:absolute;top:-3px;left:var(--q1);width:var(--largeur);height:8px;background:#a86a76}
#comparaison-ventes .sc-echelle:after{content:"";position:absolute;transform:translateX(-50%) rotate(45deg);top:-5px;left:var(--mediane);width:12px;height:12px;background:#641e32}
#comparaison-ventes .sc-note{font-size:.875rem;line-height:1.55;color:#57483e;margin-bottom:20px}
#comparaison-ventes h3{margin:0 0 8px;padding:14px 0 0;border-top:1px solid #d5cabc;font:400 1.65rem/1.08 Newsreader,Georgia,serif;letter-spacing:-.035em;color:#641e32}
#comparaison-ventes details{margin:0;padding:0;border:none;border-top:1px solid #d5cabc;background:none;color:inherit}
#comparaison-ventes summary{padding:14px 0;cursor:pointer;line-height:1.5;font:650 1rem/1.5 Manrope,Arial,sans-serif;color:#641e32;display:list-item;list-style:revert}
#comparaison-ventes summary::after{display:none}
#comparaison-ventes a{color:#641e32;text-decoration:underline;text-underline-offset:.22em;text-decoration-thickness:1px;font-weight:650}
#comparaison-ventes .sc-liens{margin:14px 0;display:flex;flex-wrap:wrap;gap:8px 26px}
#comparaison-ventes .sc-liens a{display:inline-block;padding:8px 0}
#comparaison-ventes :focus-visible{outline:2px solid #641e32;outline-offset:3px}
""".strip()


def nombre(n):
    return format(n, ',').replace(',', ' ')


def groupe(ligne):
    type_bien, an, n, *prix = ligne
    base = f'<b>{escape(type_bien)} · {an}</b>{n} ventes'
    if n < 30:
        if prix:
            raise ValueError('Prix affiché sous le seuil.')
        return base + '<div>Moins de 30 ventes, prix non publié.</div>'
    bas, milieu, haut, total, surface = prix
    if not (0 < bas <= milieu <= haut <= 4500):
        raise ValueError('Revoir l’échelle de comparaison.')
    return (base + f'<strong>{nombre(milieu)} €/m²</strong>'
            f'<div>{nombre(total)} € · {surface} m²</div>'
            '<div class="sc-echelle" aria-hidden="true" '
            f'style="--q1:{bas/45:.3f}%;--largeur:{(haut-bas)/45:.3f}%;--mediane:{milieu/45:.3f}%"></div>'
            f'<div>Moitié centrale de {nombre(bas)} à {nombre(haut)} €/m²</div>')


def texte(s):
    s = re.sub(r'(\d) (?=\d{3}\b)', r'\1 ', s)
    return escape(re.sub(r' (?=€|m²|\?|!)', ' ', s), quote=False)


def etude(fiche, chemin):
    if fiche['ventes']:
        groupes = [groupe(v) for v in fiche['ventes']]
        legende = ('Le losange indique la médiane, la bande relie les deux quartiles sur une échelle de 0 à 4 500 €/m². '
                   'Le prix au mètre carré, le prix total et la surface bâtie ont chacun leur médiane.')
    else:
        groupes = ['<b>Appartements · 2025</b><strong>22 ventes</strong>Entre janvier et juin.',
                   '<b>Appartements · 2026</b><strong>16 ventes</strong>2 T1, 6 T2, 3 T3 et 5 T4.']
        legende = 'Aucun groupe n’atteint le seuil de 30 ventes pour afficher une médiane semestrielle.'
    courbes = ''.join(f'<div class="sc-chiffres">{g}</div>' for g in groupes)
    questions = ''.join(f'<details><summary>{texte(q)}</summary><p>{texte(r)}</p></details>' for q, r in fiche['faq'])
    lien = ''
    if chemin.endswith('/montchapet/'):
        lien = '<a data-document-public href="/assets/observatoire-dijon/montchapet-t3-2026.pdf">Lire la fiche des T3 de Montchapet (PDF)</a>'
    if chemin.endswith('/centre-ville/'):
        lien = '<a href="https://www.dijon.fr/les-valeurs-de-dijon/dijon-ville-touristique-et-attractive/">Le site patrimonial remarquable de Dijon</a>'
    return (
        '<section id="comparaison-ventes" aria-labelledby="titre-comparaison-ventes">'
        '<p class="sc-date">Janvier à juin · Ventes DVF</p>'
        f'<h2 id="titre-comparaison-ventes">{texte(fiche["titre"])}</h2>'
        f'<p>{texte(fiche["intro"])}</p>'
        f'<div class="sc-paire">{courbes}</div><p class="sc-note">{legende}</p>'
        f'<p>{texte(fiche["analyse"])}</p>'
        '<div class="sc-paire">'
        f'<div><h3>Si vous vendez</h3><p>{texte(fiche["vendeur"])}</p></div>'
        f'<div><h3>Si vous achetez</h3><p>{texte(fiche["acheteur"])}</p></div></div>'
        + questions + '<div class="sc-liens">' + lien +
        '<a href="/marche-immobilier-dijon/#comparateur-dijon">Comparer les ventes avec un autre secteur</a></div>'
        '<p class="sc-note">Par <a href="/shawez-ali-agent-immobilier-dijon/">Shawez Ali</a> · 17 décembre 2026. '
        'Ventes d’un seul logement avec ses éventuelles dépendances. Source DGFiP et Etalab, DVF géolocalisées du 20 octobre 2026.</p></section>'
    )


def graphe(m, fiche):
    data = json.loads(m[2])
    if not isinstance(data, dict):
        return m[0]
    modifie = False
    for item in data.get('@graph', [data]):
        if item.get('@type') in ('WebPage', 'Article') and item.get('dateModified','') <= '2026-12-17':
            item['dateModified'] = '2026-12-17T14:50:00+01:00' if item.get('@type') == 'Article' else '2026-12-17'
            modifie = True
        if item.get('@type') != 'FAQPage':
            continue
        questions = item['mainEntity']
        # Retirer exclusivement les anciennes questions de cette section.
        questions[:] = [q for q in questions if not q.get('@id','').startswith('#comparaison-question-')]
        for i, (q, r) in enumerate(fiche['faq'], 1):
            if not any(x.get('name') == q for x in questions):
                questions.append({'@type':'Question', '@id':f'#comparaison-question-{i}',
                                  'name':q, 'acceptedAnswer':{'@type':'Answer', 'text':r}})
        modifie = True
    if not modifie:
        return m[0]
    return m[1]+json.dumps(data, ensure_ascii=False).replace('</','<\\/')+m[3]


def marque(nom, contenu):
    return f'<!-- sa-etude-locale-{nom} -->{contenu}<!-- /sa-etude-locale-{nom} -->'


def appliquer(s, chemin):
    chemin = '/' + str(chemin).removesuffix('index.html').strip('/') + '/'
    if chemin not in SECTEURS:
        return s
    fiche = SECTEURS[chemin]
    s = re.sub(r'<!-- sa-etude-locale-(bloc|lien|style) -->.*?<!-- /sa-etude-locale-\1 -->', '', s, flags=re.S)
    blocs = marque('bloc', etude(fiche, chemin))
    raccourci = '<a href="#comparaison-ventes">Comparer les ventes</a>'
    if chemin.startswith('/prix-immobilier-'):
        repere = '<h2 id="la-fourchette">'
        if '<!-- /renvoi-local -->'+repere in s:
            repere = '<!-- renvoi-local -->'
        repere_nav = '<li><a href="#la-fourchette">'
        nav = marque('lien', '<li>'+raccourci+'</li>')
        s = re.sub(r'Mis à jour le (?:1[0-6]) décembre 2026', 'Mis à jour le 17 décembre 2026', s, count=1)
    else:
        repere = '<!-- /sq-detail -->'
        repere_nav = '<a href="#methode">Source DVF et méthode</a>'
        nav = marque('lien', raccourci+' · ')
    if repere not in s or repere_nav not in s or '</head>' not in s:
        raise ValueError('Gabarit de secteur à réexaminer : '+chemin)
    s = s.replace(repere_nav, nav + repere_nav, 1)
    s = s.replace(repere, blocs + repere if chemin.startswith('/prix-') else repere + blocs, 1)
    fin = '<!-- maison-bourgogne -->' if '<!-- maison-bourgogne -->' in s else '</head>'
    s = s.replace(fin, marque('style', '<style>'+STYLE+'</style>')+fin, 1)
    s = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', lambda m: graphe(m, fiche), s, flags=re.S)
    if s.count('id="comparaison-ventes"') != 1 or s.count('#comparaison-question-') != len(fiche['faq']):
        raise ValueError('Contrôler le contenu ou la FAQ : '+chemin)
    return s


def construire(racine):
    modifications = {}
    for chemin in SECTEURS:
        f = Path(racine) / chemin.strip('/') / 'index.html'
        avant = f.read_text(encoding='utf-8')
        apres = appliquer(avant, chemin)
        if appliquer(apres, chemin) != apres:
            raise ValueError("Génération instable : "+chemin)
        if avant != apres:
            modifications[f] = apres
    for f, source in modifications.items():
        f.write_text(source, encoding='utf-8')
    return len(modifications)


if __name__ == '__main__':
    chemin_site = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
    print('Études territoriales —', construire(chemin_site), 'mises à jour sur', len(SECTEURS))
