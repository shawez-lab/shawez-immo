"""Repères des ventes dijonnaises, liens de visite et jeu de données téléchargeable."""
import json
import re
from pathlib import Path
import preuve_estimation
import preuve_agent
import reperes_dijon

SITE = 'https://shawez-immo.com'
MARCHE = '/marche-immobilier-dijon/'
ESTIMATION = '/estimation-immobiliere-dijon/'
AGENT = '/agent-immobilier-dijon/'
CSV = '/assets/observatoire-dijon/dvf-dijon-s1-2025-2026.csv'
GRILLE = ESTIMATION + '#ventes-comparables-dijon'
VISITE = AGENT + '#vente-centre-dijon'

RENVOIS = {
    '/prix-immobilier-dijon/': (
        ('<h2 id="methode">Sources et limites du calcul</h2>',
         f'<p>Vous vendez un trois-pièces à Dijon&nbsp;? <a class="link" href="{GRILLE}">Comparez les prix des T3 de 50 à 79&nbsp;m²</a> par tranche de 10&nbsp;m². Chaque ligne indique le nombre de ventes et la fourchette de prix de la moitié centrale des appartements.</p>'),),
    '/conseils-vendeurs/choisir-agent-immobilier-dijon/': (
        ('<h2 id="3-regarder-comment-le-bien-sera-montre">',
         f'<p>Dans le centre de Dijon, deux appartements vendus le même mois ont 12&nbsp;m² de différence et seulement 3&#8239;100&nbsp;€ d’écart. <a class="link" href="{VISITE}">Voyez les deux ventes et les points à vérifier sur place.</a></p>'),),
    '/vendre-bien-immobilier-dijon/': (
        ('<a class="link" href="/videos-immobilier-dijon/#film">',
         f'<a class="link" href="{VISITE}">Pourquoi filmer les placards d’un appartement du centre de Dijon&nbsp;?</a>'),),
}


def donnees(s):
    if CSV not in s or 'id="comparateur-dijon"' not in s:
        return s
    url = SITE + MARCHE
    identifiant = url + '#donnees-dvf'
    jeu = {
        '@type': 'Dataset', '@id': identifiant,
        'url': url + '#comparateur-dijon',
        'name': 'Ventes immobilières à Dijon et dans 15 communes voisines aux premiers semestres 2025 et 2026',
        'description': 'Ventes de maisons et d’appartements issues des DVF géolocalisées. Effectifs, quartiles de prix au m², prix et surfaces médians par commune et pour les neuf quartiers de Dijon, de janvier à juin de chaque année.',
        'inLanguage': 'fr-FR',
        'creator': {'@id': SITE + '/#shawez'},
        'isBasedOn': 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees',
        'spatialCoverage': {'@type': 'Place', 'name': 'Dijon et environs, Côte-d’Or, France'},
        'temporalCoverage': ['2025-01-01/2025-06-30', '2026-01-01/2026-06-30'],
        'variableMeasured': ['Ventes retenues', 'Prix médian en euros', 'Quartiles du prix au m²', 'Surface médiane en m²'],
        'distribution': {'@type': 'DataDownload', 'encodingFormat': 'text/csv', 'contentUrl': SITE + CSV}
    }
    def enrichir(m):
        doc = json.loads(m[2])
        if not isinstance(doc, dict):
            return m[0]
        graphe = doc.get('@graph', [])
        page = next((n for n in graphe if n.get('@id') == url + '#page'), None)
        if not page or not any(n.get('@id') == SITE + '/#shawez' for n in graphe):
            return m[0]
        graphe[:] = [n for n in graphe if n.get('@id') != identifiant] + [jeu]
        page['hasPart'] = {'@id': identifiant}
        return m[1]+json.dumps(doc,ensure_ascii=False).replace('</','<\\/')+m[3]
    return re.sub(r'(<script[^>]*type="application/ld\+json"[^>]*>)(.*?)(</script>)', enrichir, s, flags=re.S)


def appliquer(s: str, chemin: str, root: Path) -> str:
    if chemin == '/contact/':
        return reperes_dijon.contact(s)
    if chemin == AGENT:
        return reperes_dijon.agent(preuve_agent.appliquer(s, root), root)
    if chemin == ESTIMATION:
        return reperes_dijon.estimation(preuve_estimation.appliquer(s, root), root)
    if chemin == MARCHE:
        return donnees(s)
    for repere, ajout in RENVOIS.get(chemin, ()):
        if ajout not in s and s.count(repere) == 1:
            s = s.replace(repere, ajout + repere, 1)
    return s
