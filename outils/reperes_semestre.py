"""Le premier semestre 2026 en regard des pages annuelles de Dijon.

Les effectifs correspondent aux points du fichier géolocalisé arrondis à
cinq décimales avant affectation aux neuf secteurs comme dijon_quartiers.py.
Aucune vente individuelle. Les surfaces sont les surfaces réelles bâties.
"""
import re
from html import escape, unescape
import json

_SOURCE='https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
_CONTOUR='https://api-carto.dijon.fr/arcgis/rest/services/OPENDATA/opendata/FeatureServer/66'

# Données DVF du 20 octobre 2026. Même source et périmètre que prix_pieces.py.
# Pour chaque groupe de 30 appartements ou plus, pièces, ventes,
# médiane des prix, médiane des prix par m² et surface médiane.
_FOCUS = {
    'universite': (
        'Estimation immobilière à Dijon, Université et Facultés',
        'Aux Facultés, 46 appartements d’une pièce ont été vendus au premier semestre 2026. Le prix médian atteint 76 500 € pour une surface médiane de 20 m².',
        'Aux Facultés, les 46 appartements d’une pièce vendus au premier semestre 2026 affichent un prix médian de <strong>76 500 €</strong>. Leur surface médiane est de 20 m², contre 26 m² pour les T1 de Dijon.',
        'Pour un studio près du campus, le prix au m² de l’ensemble du quartier mélange des logements très différents. Sur 138 appartements, toutes tailles confondues, la médiane est de 2 761 €/m². Elle atteint 3 087 €/m² pour les T1.',
        [(1,46,76500,3087,20)]),
    'montchapet': (
        'Estimation immobilière à Montchapet, Dijon',
        'À Montchapet, 85 appartements de trois pièces vendus entre janvier et juin 2026. Prix médian de 173 300 €. Comparez les ventes du T1 au T4 à Dijon.',
        'À Montchapet, 85 appartements de trois pièces ont changé de mains entre janvier et juin 2026. Leur prix médian atteint <strong>173 300 €</strong>, contre 155 000 € pour les T3 de Dijon.',
        'La surface médiane des T3 est de 67 m² à Montchapet, contre 63 m² à Dijon. Avant d’attribuer les 18 300 € d’écart à l’adresse, je compare des logements de même surface.',
        [(1,40,75750,2775,30),(2,62,130650,2894,45.5),(3,85,173300,2612,67),(4,41,198400,2429,80)]),
    'centre-ville': (
        'Estimation immobilière dans le centre-ville de Dijon',
        'Le centre-ville de Dijon compte 76 ventes de T1 et 76 de T2 au premier semestre 2026. Prix médians, surfaces et ventes DVF dans le centre historique.',
        'Dans le centre-ville de Dijon, autant de T1 que de T2 se sont vendus de janvier à juin 2026. Sur 76 ventes dans chaque catégorie, le prix médian passe de <strong>80 000 €</strong> pour un T1 à <strong>126 500 €</strong> pour un T2.',
        'La lecture au m² inverse cet ordre. Les T1 se situent à 3 426 €/m² en médiane et les T2 à 3 013 €/m². Pour estimer un deux-pièces près des Halles, je commence par écarter les petites surfaces qui fausseraient la comparaison.',
        [(1,76,80000,3426,22.5),(2,76,126500,3013,42.5),(3,46,163750,2618,64.5),(4,35,265000,3037,88)]),
    'chevreul-parc': (
        'Estimation immobilière à Dijon, Chevreul et Parc',
        'À Dijon, quartier Chevreul-Parc, le prix médian des trois-pièces atteint 152 250 € sur 44 ventes au premier semestre 2026. Données DVF et estimation.',
        'Dans le secteur Chevreul-Parc, les 44 appartements de trois pièces vendus au premier semestre 2026 atteignent un prix médian de <strong>152 250 €</strong>. Pour les 31 deux-pièces, il est de 104 000 €.',
        'Entre les deux groupes, la surface médiane passe de 41 à 62 m². L’écart de 48 250 € entre les prix médians ne correspond donc pas au prix d’une chambre ajoutée dans un appartement de même taille.',
        [(2,31,104000,2651,41),(3,44,152250,2373,62)]),
    'fontaine-d-ouche-faubourg-raines-larrey-motte-giron': (
        'Estimation immobilière à Dijon, Fontaine d’Ouche et Larrey',
        'Dans le secteur Fontaine d’Ouche, Faubourg Raines, Larrey et Motte Giron, 30 T3 vendus au premier semestre 2026. Médiane, surfaces et limites du secteur.',
        'De janvier à juin 2026, 30 appartements de trois pièces se sont vendus dans le secteur Fontaine d’Ouche, Faubourg Raines, Larrey et Motte Giron. Leur prix médian est de <strong>120 550 €</strong>.',
        'Ces trente ventes couvrent tout le secteur. Pour une estimation à Larrey, je vérifie d’abord dans quelle résidence se trouvent les appartements retenus et quels travaux y ont été votés.',
        [(3,30,120550,2075,64)]),
    'maladiere-drapeau-clemenceau': (
        'Estimation immobilière à Dijon, Maladière et Drapeau',
        'Maladière, Drapeau et Clemenceau à Dijon. Comparez les prix médians des T2 et des T3 sur 73 ventes DVF du premier semestre 2026.',
        'Dans le secteur Maladière, Drapeau et Clemenceau, les prix médians du premier semestre 2026 sont de <strong>122 500 €</strong> pour un deux-pièces et de <strong>142 000 €</strong> pour un trois-pièces.',
        'Les 30 T2 vendus ont une surface médiane de 45,5 m² et les 43 T3 de 60 m². Pour un grand deux-pièces de 60 m², je compare les surfaces et je regarde si le plan permet de créer une chambre avec fenêtre.',
        [(2,30,122500,2960,45.5),(3,43,142000,2463,60)]),
    'varennes-toison-d-or-joffre': (
        'Estimation immobilière à Dijon, Varennes et Toison d’Or',
        'Varennes, Toison d’Or et Joffre à Dijon. Sur 32 ventes de trois-pièces au premier semestre 2026, le prix médian atteint 186 500 €. Source DVF.',
        'Du côté de Varennes, de la Toison d’Or et de Joffre, le prix médian des trois-pièces atteint <strong>186 500 €</strong> sur 32 ventes au premier semestre 2026.',
        'La surface médiane de ces T3 est de 64 m², soit un mètre carré de plus que pour l’ensemble de Dijon. Avant de retenir un prix, je vérifie si chaque acte inclut une place de stationnement ou un garage.',
        [(3,32,186500,2682,64)]),
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': (
        'Estimation immobilière à Dijon, Bourroches et Port du Canal',
        'Des Bourroches à la Montagne Sainte-Anne, 37 maisons et 78 appartements vendus au premier semestre 2026. Médianes de prix et de surface par type de bien.',
        'Dans le secteur Bourroches, Port du Canal, Valendons et Montagne Sainte-Anne, 37 maisons se sont vendues au premier semestre 2026. Leur prix médian est de <strong>214 000 €</strong> pour une surface bâtie médiane de 82 m².',
        'Les 78 appartements du même secteur atteignent 130 000 € en médiane pour 59,5 m². Les ventes de maisons donnent ici un repère distinct de 2 628 €/m². La surface du terrain reste à examiner séparément.',
        []),
    'gresilles': (
        'Estimation immobilière à Dijon, quartier des Grésilles',
        'Aux Grésilles, les 16 ventes d’appartements du premier semestre 2026 restent trop peu nombreuses pour une médiane robuste. Retrouvez les ventes de 2025.',
        'Aux Grésilles, j’ai retenu <strong>16 ventes d’appartements</strong> au premier semestre 2026. Avec si peu de références, quelques logements atypiques peuvent déplacer sensiblement le prix médian.',
        'Ce secteur reste sous le seuil de 30 ventes pour chacun des deux types de logements. Pour une estimation, je repars des ventes de l’année complète et je vérifie la résidence, l’état de l’immeuble et le type de chauffage.',
        []),
}

def _n(val):
    return f'{val:,}'.replace(',', '\u202f').replace('.',',')

def detail(lignes,precision):
    lignes_html = ''.join(
        f'<li><span><b>T{pieces}</b> · {n} ventes</span><strong>{_n(prix)}&nbsp;€</strong>'
        f'<span>{_n(m2)}&nbsp;€/m²</span><span>{_n(surf)}&nbsp;m²</span></li>'
        for pieces,n,prix,m2,surf in lignes)
    chiffres = ('<p class="sq-guidage">Appartements · Prix médian, prix médian au m² et surface médiane</p>'
                '<ul>'+lignes_html+'</ul>' if lignes else '')
    return ('<div class="sq-detail" id="detail-semestre"><p class="dq-kicker">Janvier à juin 2026</p>'
            '<p>'+precision+'</p>'+chiffres+
            '<a href="/estimation-immobiliere-dijon/#prix-par-pieces">Comparer avec les prix par nombre de pièces à Dijon <span aria-hidden="true">→</span></a></div>')

def retirer(s):
    return re.sub(r'<!-- sq-(\w+) -->.*?<!-- /sq-\1 -->','',s,flags=re.S)

def appliquer(s,slug):
    if slug not in _FOCUS or '<section class="dq-hero">' not in s:
        return s
    titre,description,accroche,precision,lignes = _FOCUS[slug]
    # Réutiliser les éléments déjà calculés pour le millésime annuel.
    s = retirer(s)
    s = s.replace('Ventes signées · DVF 2025</p><h1>', 'Ventes signées · 1er semestre 2026</p><h1>',1)
    if 'Ventes signées · 1er semestre 2026</p><h1>' not in s:
        return s
    if slug=='universite':
        s=s.replace('<h1>Estimation immobilière à Dijon<br> Université</h1>',
                    '<h1>Estimation immobilière à Dijon, quartier Université</h1>',1)
    depart = s.index('</h1>',s.index('<section class="dq-hero">'))+5
    intro = ('<!-- sq-repere --><p class="sq-repere" id="ventes-2026">'+accroche.replace(' €','&nbsp;€').replace(' m²','&nbsp;m²')+'</p>'
             '<p class="sq-liens"><a href="#detail-semestre">Détail du semestre</a> · <a href="#methode">Source DVF et méthode</a></p><!-- /sq-repere -->')
    if 'id="comparaison-ventes"' in s:
        if __package__:
            from .secteurs_acq import marque
        else:
            from secteurs_acq import marque
        lien = marque('lien', '<a href="#comparaison-ventes">Comparer les ventes</a> · ')
        intro = intro.replace('<a href="#methode">', lien+'<a href="#methode">', 1)
    s = s[:depart]+intro+s[depart:]
    # La réponse éditoriale reste attachée au nouveau repère de prix
    # lors du prochain passage du générateur search_reponses.
    if '<!-- search-reponses -->' in s and '<!-- search-reponses-anchor -->' not in s:
        s=s.replace('<!-- search-reponses -->','<!-- search-reponses-anchor --><!-- search-reponses -->',1)
    s = s.replace('<p class="dq-intro lede">','<!-- sq-ouvrir --><details class="sq-passe"><summary>Comparer avec les ventes de 2025</summary><!-- /sq-ouvrir --><p class="dq-intro lede">',1)
    s = s.replace('<!-- /sa-quartier-vente -->','<!-- /sa-quartier-vente --><!-- sq-fermer --></details><!-- /sq-fermer -->',1)
    if '<!-- sq-fermer -->' not in s:
        raise ValueError('Exemple annuel absent '+slug)
    s = s.replace('<!-- /acquisition-estimation -->','<!-- /acquisition-estimation --><!-- sq-detail -->'+detail(lignes,precision)+'<!-- /sq-detail -->',1)
    s = s.replace('Pour la Côte-d’Or, la dernière vente de cette série est datée du 2025-12-30.',
                  'Les tableaux annuels s’arrêtent au 30 décembre 2025 pour la Côte-d’Or.')
    methode = ('<!-- sq-source --><p>Le point de janvier à juin 2026 utilise la <a href="'+_SOURCE+'">publication DVF géolocalisée du 20 octobre 2026</a> '
               'de la DGFiP et d’Etalab. Les coordonnées sont arrondies à cinq décimales avant rattachement aux <a href="'+_CONTOUR+'">contours des conseils de quartier de Dijon</a>. '
               'En limite de secteur, cet arrondi peut changer le rattachement d’une vente.</p>'
               '<p>Pour le semestre, je publie une médiane à partir de 30 ventes d’un seul logement par groupe. '
               'Le prix inclut les dépendances éventuelles. Le prix au m² est calculé pour chaque vente avant de retenir la médiane. '
               'La surface bâtie peut différer de la surface Carrez. Les ventes du semestre et celles d’une année complète portent sur des biens différents.</p><!-- /sq-source -->')
    m=re.search(r'<section class="dq-section" id="methode">.*?</h2>',s,re.S)
    if not m or '<!-- sq-detail -->' not in s or '<!-- sq-ouvrir -->' not in s:
        raise ValueError('Page de quartier incomplète '+slug)
    s=s[:m.end()]+methode+s[m.end():]
    for tag,nouveau,cle in [(r'<title>(.*?)</title>',titre,'name'),(r'<meta name="description" content="(.*?)"',description,'description')]:
        valeur = re.search(tag,s)[1]
        if cle=='name':
            s=s.replace('<title>'+valeur+'</title>','<title>'+escape(nouveau)+'</title>',1)
        else:
            s=s.replace('name="description" content="'+valeur+'"','name="description" content="'+escape(nouveau)+'"',1)
        prop='og:title' if cle=='name' else 'og:description'
        s=re.sub(r'(<meta property="'+prop+r'" content=")[^"]*"',lambda m: m[1]+escape(nouveau)+'"',s,count=1)
        old=json.dumps(unescape(valeur),ensure_ascii=False)
        new=json.dumps(nouveau,ensure_ascii=False)
        s=s.replace('"'+cle+'": '+old,'"'+cle+'": '+new)
    # La série annuelle reste identifiable dans les tableaux. Le jeu décrit
    # comprend aussi les groupes et effectifs semestriels réellement affichés.
    def periode(m):
        if '"Dataset"' not in m[2]:
            return m[0]
        data = json.loads(m[2])
        for item in data.get('@graph', []):
            if (item.get('@type') == 'Dataset' and item.get('@id', '').endswith('#donnees')
                    and item.get('temporalCoverage','').startswith('2023-01-01/2025-')):
                item['temporalCoverage'] = '2023-01-01/2026-06-30'
                item['description'] = ('Ventes simples dans le périmètre du conseil de quartier. '
                                       'Séries annuelles de 2023 à 2025 et résultats distincts de janvier à juin 2026.')
                return m[1]+json.dumps(data, ensure_ascii=False).replace('</','<\\/')+m[3]
        return m[0]
    s = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', periode, s, flags=re.S)
    if __package__:
        from .seo.contenu_local import applicable
    else:
        from seo.contenu_local import applicable
    return applicable(s, 'estimation-immobiliere-dijon/' + slug + '/index.html')
