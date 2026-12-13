"""Trois compléments aux pages DVF de Dijon, après la génération et les CTA.

Le module ne fait aucun appel réseau. Les exemples sont calculés à partir des
lignes publiques du tableau de chaque page. Si le millésime ou les lignes
changent, l'exemple devenu invérifiable est retiré. Sources de mobilité et de
quartier vérifiées le 13 décembre 2026, dépliants Divia de la rentrée 2026.
"""
from html import unescape
import re


_DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
_VILLE = 'https://patrimoine.dijon.fr/le-patrimoine-dijonnais-en-ligne/123-quartiers/quartier-'
_DIVIA = 'https://static.divia.fr/pdf/flyers-etab-scol/flyer-lycee-'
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
    exemples = {}
    for ligne in re.findall(r'<tr\b[^>]*>(.*?)</tr>', ventes[1], re.S):
        cells = [_valeur(v) for v in re.findall(r'<td\b[^>]*>(.*?)</td>', ligne, re.S)]
        if len(cells) != 5 or cells[:2] != ['12/2025', 'Appartement']:
            continue
        if not re.fullmatch(r'\d+ m²', cells[2]) or not re.fullmatch(r'[\d ]+ €', cells[3]):
            continue
        surface = int(cells[2].split()[0])
        montant = int(cells[3][:-2].replace(' ', ''))
        exemples.setdefault(surface, []).append(montant)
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
    else:
        return ''
    return ('<!-- sa-quartier-vente --><p class="sa-q-vente">' + texte
            + ' <a href="' + _DVF + '">Source DVF 2025</a>.</p><!-- /sa-quartier-vente -->\n')


def appliquer(s, chemin):
    """Accepte un chemin de page de type estimation-immobiliere-dijon/universite."""
    match = _NOM.search(str(chemin))
    if not match or match[1] not in _REPERES:
        return s
    slug = match[1]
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
    return s[:intro.end()] + _vente(s, slug) + s[intro.end():point] + bloc + s[point:]
