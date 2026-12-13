"""Guide mensuel du marché à Dijon. Les périodes restent celles des transactions."""
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
import json

DOSSIER = Path(__file__).parent
SLUG = 'marche-immobilier-dijon'
CHEMIN = '/' + SLUG + '/'
SOURCE = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
DATE = '2026-12-13'
# Première diffusion du guide sur Cloudflare Pages, version e4172677.
INSTANT = '2026-12-13T16:16:05+01:00'
TITRE = 'Marché immobilier à Dijon, prix et ventes par trimestre'
DESCRIPTION = ('À Dijon, comparez les prix des appartements et des maisons par trimestre, '
               'puis les ventes par mois de janvier à juin 2025 et 2026. Source DVF.')
H1 = 'Marché immobilier à Dijon'
INTRO = ('À Dijon, les appartements se sont vendus à un prix médian de <strong>2 687 €/m²</strong> '
         'au deuxième trimestre 2026, contre 2 606 €/m² un an plus tôt. Pour les maisons, la médiane passe '
         'de 3 319 à 2 923 €/m² sur les mêmes périodes, selon les ventes DVF publiées le 20 octobre 2026.')
MOIS = ('Janvier','Février','Mars','Avril','Mai','Juin')


def entier(n):
    v = int(Decimal(str(n)).quantize(Decimal(1), rounding=ROUND_HALF_UP))
    return f'{v:,}'.replace(',', '\u202f')


def charger():
    mesures = json.loads((DOSSIER/'marche-dijon.json').read_text(encoding='utf-8'))
    series = {(x['an'], x['periode'], x['nature']): x for x in mesures['series']}
    if len(series) != 24 or any(x['n'] < 30 or x['zone'] != 'Dijon' or x['pieces'] for x in series.values()):
        raise ValueError('Séries DVF à vérifier')
    for an in (2025, 2026):
        for nature in ('Appartement', 'Maison'):
            n = sum(series[an, t, nature]['n'] for t in ('T1', 'T2'))
            if series[an, 'S1', nature]['n'] != n:
                raise ValueError('Total trimestriel incohérent')
        if sum(series[an, f'M{k:02d}', 'Appartement']['n'] for k in range(1,7)) != series[an,'S1','Appartement']['n']:
            raise ValueError('Total mensuel incohérent')
    return series


def table(series,nature,mensuel=False):
    periodes = [(f'M{k:02d}', nom) for k,nom in enumerate(MOIS,1)] if mensuel else [('T1','Janv. – mars'),('T2','Avril – juin')]
    titre = ('Appartements par mois' if mensuel else nature+'s par trimestre')
    def cellule(an, p):
        v = series[an,p,nature]
        return f'<td><b>{entier(v["m2"])}</b> <span>{v["n"]} ventes</span></td>'
    rows = ''.join(f'<tr><th scope="row">{periode}</th>'+cellule(2025,p)+cellule(2026,p)+'</tr>' for p,periode in periodes)
    return ('<table class="md-table"><caption>'+titre+' · médiane en €/m²</caption>'
            '<thead><tr><th scope="col">Période</th><th scope="col">2025</th><th scope="col">2026</th></tr></thead>'
            '<tbody>'+rows+'</tbody></table>')


def contenu(partie,lien):
    s = charger()
    repere = (
        '<p>Entre janvier et mars 2026, à Dijon, le prix médian des appartements vendus atteint 124 840 €. '
        'D’avril à juin, il atteint 133 000 €. Pourquoi cet écart de 8 160 € ?</p>'
        '<p>Les surfaces des biens vendus ont changé. La surface médiane passe de 53 à 55 m², tandis que le prix médian au m² '
        'varie de seulement un euro. Les deux groupes de ventes portent sur des appartements différents. '
        'On ne peut donc pas ajouter 8 160 € à la valeur de son propre logement.</p>'
        +table(s,'Appartement')+
        '<p>Pour un T3, la comparaison utile commence par les autres trois-pièces du secteur. '
        'À étage égal, vérifiez l’ascenseur, le stationnement et les travaux votés dans la copropriété.</p>'
        '<div class="ga-liens">'+lien('/estimation-immobiliere-dijon/#prix-par-pieces','Comparer les T2, T3 et T4')
        +lien('/prix-immobilier-dijon/#secteur-par-secteur','Voir les neuf quartiers')+'</div>')
    maisons = (
        '<p>Au deuxième trimestre, la sélection compte 78 maisons à Dijon en 2025 et autant en 2026. '
        'Le prix total médian est très proche, 265 700 € puis 265 000 €. La surface médiane, elle, passe de 83,5 à 88,5 m².</p>'
        +table(s,'Maison')+
        '<p>Le prix au m² divise le montant de la vente par la surface bâtie. '
        'La valeur du jardin peut entrer dans le montant de la vente sans que le terrain entre dans cette surface. '
        'Pour une maison avec jardin, comparez aussi la taille de la parcelle et ses accès.</p>'
        '<div class="ga-liens">'+lien('/vendre-maison-dijon/','Préparer la vente d’une maison')
        +lien('/prix-immobilier-cote-d-or/','Comparer les communes de Côte-d’Or')+'</div>')
    mois = ('<p>En juin, la sélection passe de 277 ventes d’appartements en 2025 à 218 en 2026. La médiane progresse de 18 €/m². '
            'Ce décompte concerne les ventes enregistrées et retenues dans la base, sans mesurer le délai de vente.</p>'
            +table(s,'Appartement',True)+
            '<p>Les mois disponibles s’arrêtent en juin 2026. Les ventes de maisons sont regroupées par trimestre, '
            'car plusieurs mois comptent moins de 30 ventes.</p>')
    methode = ('<p>Calculs pour la commune de Dijon, code Insee 21231, sur les deux périodes comparées, '
               'de janvier à juin 2025 et de janvier à juin 2026. Les fichiers proviennent de la même publication de la DGFiP '
               'et d’Etalab du 20 octobre 2026.</p>'
               '<p>La sélection retient une vente par mutation avec un seul appartement ou une seule maison, éventuellement avec des dépendances. '
               'Les ventes avec un local d’activité ou sans coordonnées sont exclues. La surface bâtie doit être comprise entre 9 et 1 000 m² '
               'et le prix entre 300 et 12 000 €/m².</p>'
               '<p>Chaque vente compte une fois. Le prix au m² de chaque bien est arrondi à l’euro avant de prendre la médiane. '
               'Le prix médian au m², la surface médiane et le montant médian sont calculés séparément. '
               'Les demi-euros sont arrondis à l’euro supérieur pour l’affichage.</p>'
               '<div class="ga-liens">'+lien(SOURCE,'Consulter les fichiers DVF sur data.gouv.fr')
               +lien('/lexique-immobilier/#mediane','Comprendre la médiane')+'</div>')
    return (partie('appartements','Appartements, que représentent 8 160 € de plus ?',repere)
            +partie('maisons','Maisons, même budget pour quelle surface ?',maisons)
            +partie('mois','Les ventes mois par mois',mois)
            +partie('methode','Quelles ventes sont retenues ?',methode))


STYLE = """<style>
#r-marche-immobilier-dijon .ga-index{background:#391822;color:#fff9ed;border-radius:4px}
#r-marche-immobilier-dijon .ga-index :is(h2,p,a){color:#fff9ed}
#r-marche-immobilier-dijon .ga-index a{color:#f3d9ac}
.md-table{font-variant-numeric:tabular-nums;width:100%;margin:1.75rem 0;border-spacing:0;border-collapse:collapse;line-height:1.35}
.md-table caption{font-size:.92rem;text-align:left;font-weight:600;color:#662139;padding-bottom:14px}
.md-table th,.md-table td{border-block:1px solid #d5c8bc;padding:12px 6px;text-align:right}
.md-table th{font-weight:500;font-size:.92rem}
.md-table th:first-child{text-align:left;padding-left:0;width:31%}
.md-table b{font:500 clamp(1.45rem,3vw,2.1rem)/1.12 var(--serif);display:block;letter-spacing:-.02em}
.md-table span{font-size:.8rem;color:#61554e}
.md-table :is(td,th):last-child{color:#681e36;background:#f1e9df;padding-right:12px}
#r-marche-immobilier-dijon .ga-section p+p{margin-top:1em}
@media(max-width:900px){
#r-marche-immobilier-dijon .ga-index .ga-liens{padding-right:26px}
.md-table{width:calc(100% - 42px - env(safe-area-inset-right,0px))}
.md-table td b{white-space:nowrap}
}
@media(max-width:360px){.md-table :is(td,th):last-child{padding-right:5px}.md-table th:first-child{width:26%}}
@media(max-width:420px){.md-table th,.md-table td{padding:10px 4px}.md-table span{font-size:.75rem}.md-table th{font-size:.84rem}}
</style>"""


def produire(root, modele, base):
    import re
    from html import escape
    url = base.SITE+CHEMIN
    s = modele.replace('data-route="/acheter-a-dijon"',f'data-route="/{SLUG}"')
    s = s.replace(base.SITE+'/acheter-a-dijon/',url)
    s = re.sub(r'<title>.*?</title>',lambda m:'<title>'+escape(TITRE)+'</title>',s,count=1)
    for cle,val in [('description',DESCRIPTION),('og:title',TITRE),('og:description',DESCRIPTION),
                    ('twitter:title',TITRE),('twitter:description',DESCRIPTION)]:
        s = re.sub(r'(<meta (?:name|property)="'+re.escape(cle)+r'" content=")[^"]*(")',lambda m:m[1]+escape(val)+m[2],s,count=1)
    g = json.loads(base.LD.search(s)[1])
    for node in g['@graph']:
        kind = node['@type']
        if kind in ('WebPage','Article'):
            node.update(name=TITRE if kind=='WebPage' else H1,description=DESCRIPTION,datePublished=INSTANT,dateModified=INSTANT)
        if kind=='Article':
            node.update(headline=H1,citation=[SOURCE])
            node.pop('articleBody', None)
        if kind=='BreadcrumbList':
            node['itemListElement'][-1].update(item=url,name=H1)
    ld = json.dumps(g,ensure_ascii=False).replace('</','<\\/')
    s = base.LD.sub(lambda m:'<script type="application/ld+json">'+ld+'</script>',s,count=1)
    a = base.l
    body = contenu(base.partie,a)
    main = f'''<main id="main"><section class="route sa-guide" data-route="/{SLUG}" id="r-{SLUG}">
<div class="page-head shell"><ol class="crumb" aria-label="Fil d’Ariane"><li><a href="/">Accueil</a></li><li aria-current="page">{H1}</li></ol>
<div class="ga-ouverture"><div><p class="label">Point de marché · Décembre 2026</p><h1 class="display">Marché immobilier <em>à Dijon</em></h1>
<p class="ga-intro">{INTRO}</p>
<div class="ga-signature"><img src="/assets/biens/shawez-ali-96.webp" width="48" height="48" alt="Shawez Ali" decoding="async"><div>Par {a(base.PROFIL,'Shawez Ali')}, agent immobilier<time datetime="{INSTANT}">Publié le 13 décembre 2026</time></div></div></div>
<aside class="ga-index"><h2>De janvier à juin 2026</h2><p>Les deux trimestres couvrent 1 151 ventes d’appartements et 156 ventes de maisons à Dijon. Prix et surfaces varient selon les logements vendus.</p>
<div class="ga-liens">{a('#appartements','Appartements')}{a('#maisons','Maisons')}{a('#mois','Détail mensuel')}{a('#methode','Source et méthode')}</div></aside></div></div>
<div class="shell">{body}<div class="ga-liens">{a('/estimation-immobiliere-dijon/','Faire estimer mon bien à Dijon')}{a('/biens-a-vendre-dijon/','Consulter les annonces')}{a('/videos-immobilier-dijon/','Découvrir les visites en vidéo')}</div></div></section></main>'''
    s = re.sub(r'<main id="main">.*?</main>',lambda m:main,s,count=1,flags=re.S)
    return s.replace('</head>',STYLE+'\n</head>',1)
