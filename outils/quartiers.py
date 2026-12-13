"""Compléments aux pages DVF des neuf quartiers de Dijon, après la génération et les CTA.

Le module ne fait aucun appel réseau. Les exemples sont calculés à partir des
lignes publiques du tableau de chaque page. Si le millésime ou les lignes
changent, l'exemple devenu invérifiable est retiré. Sources de mobilité et de
quartier vérifiées le 13 décembre 2026, dépliants Divia de la rentrée 2026.
"""
from html import unescape
import re

if __package__:
    from . import reperes_semestre
else:
    import reperes_semestre


_DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
_VILLE = 'https://patrimoine.dijon.fr/le-patrimoine-dijonnais-en-ligne/123-quartiers/quartier-'
_DIVIA = 'https://static.divia.fr/pdf/flyers-etab-scol/flyer-lycee-'
_COLLEGE = 'https://static.divia.fr/pdf/flyers-etab-scol/flyer-coll-'
_REPERES = {
    'universite': (
        'Facultés',
        'Quel arrêt pour rejoindre votre école&nbsp;?',
        'Sur le <a href="https://www.ube.fr/universite/campus-de-dijon/">campus de Dijon</a>, '
        'le tram T1 dessert les arrêts CHU Hôpitaux, '
        'Érasme et Université. Pour les élèves de l’école d’ingénieurs '
        '<a href="https://polytech.ube.fr/venir-a-lesirem">Polytech Dijon</a>, c’est l’arrêt '
        '<strong>Université</strong> qui est conseillé, en tram T1 ou en bus L5.',
        'Si vous visitez un studio aux Facultés, faites le trajet jusqu’au bâtiment où vous aurez '
        'cours. Chronométrez aussi la marche entre le quai et l’amphithéâtre.'
    ),
    'montchapet': (
        'Jouvence et Victor-Hugo',
        'Le matin, direction gare ou lycée&nbsp;?',
        'Montchapet s’est développé '
        'autour de <a href="' + _VILLE + 'montchapet/">la rue de Jouvence et de l’avenue Victor-Hugo</a>, proche de la gare. '
        'Pour le lycée Montchapet, le point de repère est l’arrêt <strong>Clomiers</strong>. '
        'Les bus L5 et B13 y passent. La <a href="' + _DIVIA + 'montchapet.pdf#page=2">fiche Divia '
        'du lycée (PDF)</a> indique ensuite deux minutes à pied jusqu’à l’établissement.',
        'Vous prenez le train et votre enfant va au lycée&nbsp;? Essayez les deux trajets '
        'depuis le portail de la maison. Au retour, de quel côté de la rue se trouve l’arrêt&nbsp;?'
    ),
    'chevreul-parc': (
        'De part et d’autre des allées du Parc',
        'Le Castel à pied, en bus ou en tram&nbsp;?',
        'Dans le <a href="' + _VILLE + 'chevreul-parc/">quartier Chevreul-Parc</a>, le Petit-Cîteaux se situe au nord-ouest des allées '
        'du Parc et le Jardin des Maraîchers au sud-est. Pour rejoindre le lycée polyvalent Le Castel, '
        'la <a href="' + _DIVIA + 'castel.pdf#page=2">fiche Divia du Castel (PDF)</a> indique environ '
        '<strong>une minute à pied</strong> depuis l’arrêt Le Castel du bus Corol et '
        '<strong>cinq minutes</strong> depuis l’arrêt 1<sup>er</sup> Mai du tram T2.',
        'Depuis le hall de l’immeuble, faut-il traverser les allées pour rejoindre votre arrêt&nbsp;? '
        'Si oui, repérez le passage piéton que vous '
        'emprunteriez chaque matin.'
    ),
    'centre-ville': (
        'Entre République et Carnot',
        'Faut-il reprendre un bus pour Carnot&nbsp;?',
        'Depuis République, où se croisent les trams T1 et T2, il reste <strong>six minutes à pied</strong> '
        'jusqu’au collège et au lycée Carnot. Les bus L3 et L6 déposent les élèves à une minute de '
        'l’établissement, à l’arrêt Lycée Carnot, selon la '
        '<a href="' + _COLLEGE + 'lycee-carnot.pdf#page=2">fiche Divia de Carnot (PDF)</a>.',
        'Si vous visitez un appartement dans les <a href="' + _VILLE + 'centre-ville/">rues piétonnes du centre</a>, '
        'comparez le trajet à pied jusqu’à Carnot avec le temps de rejoindre l’arrêt, d’attendre le bus '
        'et de faire le reste du chemin.'
    ),
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': (
        'Avenue Jean-Jaurès',
        'Valendons ou Carraz pour le collège Henri Dunant&nbsp;?',
        'Le tram suit l’<a href="' + _VILLE + 'bourroches-valendons-port-du-canal-montagne-sainte-anne/">avenue Jean-Jaurès</a>. '
        'Sur la ligne T2, la <a href="' + _COLLEGE + 'henri-dunant.pdf#page=2">fiche Divia du collège '
        'Henri Dunant (PDF)</a> indique <strong>trois minutes de marche depuis Valendons</strong> '
        'et dix depuis Carraz.',
        'Si vous vendez le long de l’avenue, précisez aussi de quel côté donnent les chambres. '
        'En visite, prenez le temps d’écouter le passage d’une rame, fenêtre ouverte puis fermée.'
    ),
    'fontaine-d-ouche-faubourg-raines-larrey-motte-giron': (
        'De l’Ouche à la Motte-Giron',
        'Quelle pente au retour du lycée&nbsp;?',
        'À l’ouest de Dijon, le relief change entre <a href="' + _VILLE + 'fontaine-douche-larrey-faubourg-raines-motte-giron/">'
        'les berges de l’Ouche et le plateau de la Motte-Giron</a>. Le bus B13 dessert l’arrêt '
        '<strong>Lycée Marcs d’Or</strong>, à une minute à pied du lycée polyvalent Les Marcs d’Or '
        'selon la <a href="' + _DIVIA + 'marcs-dor.pdf#page=2">fiche Divia du lycée (PDF)</a>.',
        'Pour une maison à flanc de coteau, refaites le trajet de l’arrêt au portail dans le sens '
        'de la montée. Avec un vélo, vérifiez si le raccourci repéré sur le plan passe par un escalier.'
    ),
    'maladiere-drapeau-clemenceau': (
        'Avenue du Drapeau',
        'Quel arrêt choisir pour Gaston Roupnel&nbsp;?',
        'Sur le T2, les arrêts <strong>Drapeau et Junot</strong> sont tous les deux à quatre minutes '
        'à pied du collège Gaston Roupnel. À Junot, on peut aussi prendre le bus Corol, '
        'd’après la <a href="' + _COLLEGE + 'gaston-roupnel.pdf#page=2">fiche Divia du collège (PDF)</a>.',
        'Si vous hésitez entre deux <a href="' + _VILLE + 'maladiere-drapeau-clemenceau/">pavillons de la Maladière</a>, '
        'tracez le trajet direct à pied depuis chacun. Combien de rues votre enfant devra-t-il traverser '
        'pour rejoindre le collège&nbsp;?'
    ),
    'varennes-toison-d-or-joffre': (
        'Coteaux du Suzon et Clos de Pouilly',
        'Un trajet pour le lycée, un autre pour le collège',
        'Le quartier s’étend <a href="' + _VILLE + 'varennes-toison-dor-joffre/">de part et d’autre de l’avenue de Langres</a>. '
        'Pour le <a href="' + _DIVIA + 'de-gaulle.pdf#page=2">lycée international Charles de Gaulle (PDF Divia)</a>, '
        'comptez six minutes à pied depuis <strong>Nation</strong> sur le tram T2. '
        'Pour le <a href="' + _COLLEGE + 'clos-pouilly.pdf#page=2">collège Clos de Pouilly (PDF Divia)</a>, '
        'le bus L6 s’arrête à <strong>Joffre</strong>, à quatre minutes à pied.',
        'Vos enfants se rendent dans les deux établissements&nbsp;? Avant de choisir une maison, '
        'repérez la partie du trajet qu’ils pourront faire ensemble et l’endroit où leurs chemins se séparent.'
    ),
    'gresilles': (
        'De Castelnau au lycée Eiffel',
        'Quel bus pour le collège ou le lycée&nbsp;?',
        'Aux <a href="' + _VILLE + 'gresilles/">Grésilles</a>, les lignes L8 et B19 desservent '
        '<strong>Castelnau</strong>, à cinq minutes à pied du '
        '<a href="' + _COLLEGE + 'champollion.pdf#page=2">collège Champollion (PDF Divia)</a>. '
        'Pour le <a href="' + _DIVIA + 'eiffel.pdf#page=2">lycée technologique Gustave Eiffel (PDF Divia)</a>, '
        'la ligne L3 s’arrête à <strong>Lycée Eiffel</strong>, à une minute à pied de l’établissement.',
        'Si vous visitez un appartement dans une résidence qui compte plusieurs bâtiments, '
        'demandez à voir la sortie piétonne. Permet-elle de rejoindre Castelnau sans faire le tour de la résidence&nbsp;?'
    ),
}
_AJOUT = re.compile(r'<!-- sa-quartier-(vente|vie) -->.*?<!-- /sa-quartier-\1 -->\n?', re.S)
_INTRO = re.compile(r'<p\b[^>]*\bclass="[^"]*\bdq-intro\b[^"]*"[^>]*>.*?</p>', re.S)
_VENTES = re.compile(r'<section\b[^>]*\bid="ventes"[^>]*>(.*?)</section>', re.S)
_NOM = re.compile(r'(?:^|/)estimation-immobiliere-dijon/([^/]+)(?:/index\.html|/)?$')


def _valeur(s):
    return ' '.join(unescape(re.sub(r'<[^>]+>', '', s)).split())


def _prix(n):
    return format(n, ',').replace(',', '\u202f') + '&nbsp;€'


def _vente(s, slug):
    ventes = _VENTES.search(s)
    if not ventes:
        return ''
    # Ne lire que le mois, le type, la surface, le prix et le prix au m² du tableau public.
    exemples, maisons = {}, {}
    gresilles = []
    for ligne in re.findall(r'<tr\b[^>]*>(.*?)</tr>', ventes[1], re.S):
        cells = [_valeur(v) for v in re.findall(r'<td\b[^>]*>(.*?)</td>', ligne, re.S)]
        if len(cells) != 5 or cells[1] not in ('Appartement', 'Maison'):
            continue
        if not re.fullmatch(r'\d+ m²', cells[2]) or not re.fullmatch(r'[\d ]+ €', cells[3]):
            continue
        surface = int(cells[2].split()[0])
        montant = int(cells[3][:-2].replace(' ', ''))
        if cells[0] != '12/2025':
            if (slug == 'gresilles' and cells[0] in ('10/2025', '11/2025')
                    and cells[1] == 'Appartement' and surface == 67):
                gresilles.append((cells[0], montant))
            continue
        groupe = maisons if cells[1] == 'Maison' else exemples
        groupe.setdefault(surface, []).append(montant)
    if slug == 'universite' and exemples.get(19) == [66580]:
        texte = ('Dans le quartier Université, un appartement de 19&nbsp;m² s’est vendu '
                 '<strong>' + _prix(66580) + '</strong> en décembre 2025. Pour estimer un logement étudiant '
                 'aux Facultés, je compare d’abord les petites surfaces entre elles.')
    elif slug == 'montchapet' and exemples.get(50) == [133000]:
        texte = ('À Montchapet, un appartement de 50&nbsp;m² s’est vendu '
                 '<strong>' + _prix(133000) + '</strong> en décembre 2025, soit '
                 + _prix(133000 // 50) + '/m². Pour le comparer au vôtre, je vérifie aussi l’étage, '
                 'la présence d’un ascenseur et les travaux votés en copropriété.')
    elif slug == 'chevreul-parc' and sorted(exemples.get(48, [])) == [77000, 120000]:
        bas, haut = sorted(exemples[48])
        texte = ('À Chevreul-Parc, deux appartements de 48&nbsp;m² se sont vendus ' + _prix(bas)
                 + ' et ' + _prix(haut) + ' en décembre 2025. Les données de vente seules '
                 'n’expliquent pas les <strong>' + _prix(haut - bas) + ' d’écart</strong>.')
    elif slug == 'centre-ville' and exemples.get(44) == [253500] and exemples.get(108) == [257942]:
        petit, grand = exemples[44][0], exemples[108][0]
        texte = ('Dans le centre de Dijon, un appartement de 44&nbsp;m² s’est vendu ' + _prix(petit)
                 + ' en décembre 2025 et un autre de 108&nbsp;m², ' + _prix(grand)
                 + '. Seulement <strong>' + _prix(grand - petit)
                 + ' d’écart</strong> pour 64&nbsp;m² de différence.')
    elif (slug == 'bourroches-port-du-canal-valendons-montagne-sainte-anne'
          and maisons.get(81) == [248000] and exemples.get(81) == [178200]):
        texte = ('Dans ce secteur de Dijon, deux ventes de décembre 2025 portent sur <strong>81&nbsp;m²</strong>. '
                 'La maison s’est vendue ' + _prix(maisons[81][0]) + ', l’appartement '
                 + _prix(exemples[81][0]) + '. Pour situer votre bien, choisissez la ligne correspondant '
                 'à votre type de logement dans le tableau ci-dessous.')
    elif (slug == 'fontaine-d-ouche-faubourg-raines-larrey-motte-giron'
          and exemples.get(78) == [145000] and exemples.get(98) == [149000]):
        petit, grand = exemples[78][0], exemples[98][0]
        texte = ('Dans l’ouest de Dijon, un appartement de 78&nbsp;m² s’est vendu ' + _prix(petit)
                 + ' en décembre 2025. Un autre, de 98&nbsp;m², s’est vendu <strong>' + _prix(grand - petit)
                 + ' de plus</strong> le même mois. On ne peut pas en déduire le prix d’une pièce supplémentaire.')
    elif (slug == 'maladiere-drapeau-clemenceau'
          and maisons.get(88) == [366950] and maisons.get(104) == [235610]):
        texte = ('Dans le secteur Maladière, Drapeau et Clemenceau, deux ventes de maisons illustrent les limites du prix au mètre carré. '
                 'En décembre 2025, celle de 104&nbsp;m² a trouvé acquéreur à <strong>' + _prix(maisons[104][0])
                 + '</strong> et celle de 88&nbsp;m², ' + _prix(maisons[88][0])
                 + '. Les prix seuls ne disent rien de l’état des deux maisons.')
    elif slug == 'varennes-toison-d-or-joffre' and maisons.get(135) == [440000]:
        montant = maisons[135][0]
        texte = ('Dans le secteur Varennes, Toison d’Or et Joffre, une maison de 135&nbsp;m² s’est vendue '
                 '<strong>' + _prix(montant) + '</strong> en décembre 2025, soit environ '
                 + _prix(round(montant / 135)) + '/m². Pour comparer avec la vôtre, vérifiez quelle part '
                 'de la surface se trouve de plain-pied.')
    elif slug == 'gresilles' and sorted(gresilles) == [('10/2025', 97000), ('11/2025', 141750)]:
        (_, octobre), (_, novembre) = sorted(gresilles)
        texte = ('Aux Grésilles, deux ventes d’appartements de 67&nbsp;m² ont été enregistrées en 2025, '
                 'l’une à ' + _prix(octobre) + ' en octobre, l’autre à ' + _prix(novembre)
                 + ' en novembre. Ces <strong>' + _prix(novembre - octobre)
                 + ' d’écart</strong> ne suffisent pas à conclure que les prix ont augmenté en un mois.')
    else:
        return ''
    return ('<!-- sa-quartier-vente --><p class="sa-q-vente">' + texte
            + ' <a href="' + _DVF + '">Source DVF 2025</a>.</p><!-- /sa-quartier-vente -->\n')


def _sans_doublon_centre(entete, intro):
    """Conserve le bloc de réponse et ses liens. Ne retire que la phrase chiffrée identique."""
    debut = entete.find('<!-- search-reponses -->')
    fin = entete.find('<!-- /search-reponses -->', debut)
    if debut < 0 or fin < 0:
        return entete
    phrase = re.compile(
        r'<p>Dans le conseil de quartier Centre-Ville, la médiane des appartements vendus en '
        r'(\d{4}) est de ([\d \u202f\u00a0]+) €/m² sur ([\d \u202f\u00a0]+) ventes simples\. '
        r'(?=Shawez Ali, )'
    ).search(entete, debut, fin)
    if not phrase:
        return entete
    an, prix, nombre = map(_valeur, phrase.groups())
    attendu = (f'En {an}, le prix médian au m² dans le secteur Centre-Ville à Dijon était de '
               f'{prix} €/m² pour les {nombre} appartements (surface bâtie médiane de ')
    if not _valeur(intro).startswith(attendu):
        return entete
    return entete[:phrase.start()] + '<p>' + entete[phrase.end():]


def appliquer(s, chemin):
    """Accepte un chemin de page de type estimation-immobiliere-dijon/universite."""
    match = _NOM.search(str(chemin))
    if not match or match[1] not in _REPERES:
        return s
    slug = match[1]
    s = reperes_semestre.retirer(s)
    s = _AJOUT.sub('', s)
    debut, fin = s.find('<main'), s.find('</main>')
    if debut < 0 or fin < debut:
        return s
    intro = _INTRO.search(s, debut, fin)
    point = s.find('<div class="dq-stats">', debut, fin)
    if not intro or point <= intro.end():
        return s
    surtitre, titre, trajet, conseil = _REPERES[slug]
    bloc = ('<!-- sa-quartier-vie --><section class="sa-q-vie" aria-labelledby="sa-q-titre">'
            '<div><p class="dq-kicker">' + surtitre + '</p><h2 id="sa-q-titre">' + titre
            + '</h2></div><div><p>' + trajet + '</p><p>' + conseil
            + '</p></div></section><!-- /sa-quartier-vie -->\n')
    entete = s[:intro.end()]
    if slug == 'centre-ville':
        entete = _sans_doublon_centre(entete, intro[0])
    page = entete + _vente(s, slug) + s[intro.end():point] + bloc + s[point:]
    return reperes_semestre.appliquer(page, slug)
