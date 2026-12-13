"""Guides d'achat et de vocabulaire. Exécuter après la construction des pages de prix.

pages(root) retourne les deux pages en mémoire. construire(root) les écrit dans le site.
Pour contrôler une copie hors dépôt, appeler construire(root, dossier_de_sortie).
Les chiffres sont une édition éditoriale datée, pas un prix courant par défaut.
"""
from pathlib import Path
from html import escape, unescape
import json
import re

SITE = 'https://shawez-immo.com'
PROFIL = '/shawez-ali-agent-immobilier-dijon/'
DATE = '2026-12-13'
DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
PRIX = '/prix-immobilier-dijon/'
PIECES = '/estimation-immobiliere-dijon/#prix-par-pieces'
CENTRE = '/estimation-immobiliere-dijon/centre-ville/#ventes-2026'
MONT = '/estimation-immobiliere-dijon/montchapet/#ventes-2026'
PHOTO = '/assets/maison/appartement-dijon-salon-1200.webp'
LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)
PAGES = {
    'acheter-a-dijon': (
        'Acheter à Dijon | Prix par quartier et visites',
        'Que regarder avant d’acheter à Dijon ? Comparez les ventes DVF du centre et de Montchapet selon le nombre de pièces, puis préparez vos visites.',
        'Acheter à Dijon', 'Guide d’achat'),
    'lexique-immobilier': (
        'Lexique immobilier | Comprendre les prix à Dijon',
        'DVF, médiane, surface bâtie, T3… Les mots des annonces et des ventes expliqués avec les chiffres de Dijon, du centre-ville à Montchapet.',
        'Lexique immobilier', 'Lire une annonce et les prix de vente'),
}

# Un seul texte pour les définitions affichées et les DefinedTerm.
TERMES = (
    ('appartement', 'Appartement ou maison', 'Le type de logement détermine quelles ventes comparer. À Dijon, de janvier à juin 2026, la médiane des maisons atteint 2 973 €/m² et celle des appartements 2 687 €/m².', PRIX+'#ventes-semestre', 'Comparer les deux marchés'),
    ('dependance', 'Dépendance', 'Une cave ou un garage peut être vendu avec le logement. Dans les ventes simples retenues ici, le prix enregistré peut donc couvrir le logement et ses dépendances ensemble.', PRIX+'#methode', 'Voir les critères de sélection'),
    ('dvf', 'DVF', 'Demandes de valeurs foncières. Ce jeu de données public décrit des ventes enregistrées. Il permet de comparer des prix de transaction. Il ne donne ni les photos du logement au jour de la vente ni le détail de ses travaux.', DVF, 'Consulter la base publique'),
    ('echantillon', 'Échantillon', 'Ensemble des ventes qui répondent aux mêmes critères. Les 85 T3 de Montchapet font partie des 331 T3 retenus à Dijon au premier semestre 2026. Les additionner compterait certaines ventes deux fois.', MONT, 'Retrouver les T3 de Montchapet'),
    ('evolution', 'Évolution de la médiane', 'Écart entre les médianes de deux périodes. À Dijon, celle des appartements passe de 2 625 à 2 687 €/m² entre les premiers semestres 2025 et 2026. Les logements vendus peuvent changer d’une année à l’autre.', PRIX+'#ventes-semestre', 'Lire la comparaison semestrielle'),
    ('mediane', 'Médiane', 'Valeur qui coupe une série ordonnée en deux. Sur les 331 prix de vente de T3 à Dijon au premier semestre 2026, la médiane correspond au 166ᵉ prix une fois les ventes rangées du montant le plus faible au plus élevé.', PIECES, 'Retrouver le prix médian des T3'),
    ('mutation', 'Mutation', 'Dans les données de vente, une mutation regroupe les éléments qui changent de propriétaire au cours de la même opération. Plusieurs lignes peuvent concerner une seule vente.', PRIX+'#methode', 'Comprendre le comptage des ventes'),
    ('prix-affiche', 'Prix affiché', 'Montant demandé dans l’annonce à la date de consultation. Avant de rapprocher deux prix affichés, vérifiez si le stationnement est compris dans chaque montant.', '/biens-a-vendre-dijon/?commune=Dijon', 'Lire les annonces de Dijon'),
    ('prix-vente', 'Prix de vente', 'Montant enregistré pour la transaction. Un logement vendu avec un garage peut avoir un prix global unique. Les données de vente ne permettent alors pas d’isoler le prix du garage.', PRIX, 'Voir les prix de vente à Dijon'),
    ('prix-m2', 'Prix au m²', 'Pour une vente, le calcul divise le prix par la surface bâtie retenue. Pour un quartier, chaque vente donne son propre prix au m². On classe ensuite ces résultats pour trouver la médiane.', PRIX+'#secteur-par-secteur', 'Comparer les neuf quartiers'),
    ('quartiles', 'Quartiles', 'Le premier et le troisième quartile délimitent la moitié centrale d’une série de prix. Pour les T3 à Dijon au premier semestre 2026, cette moitié se situe entre 119 000 et 189 000 €.', PIECES, 'Situer les prix des trois-pièces'),
    ('surface-batie', 'Surface bâtie', 'Surface du logement enregistrée dans DVF et utilisée ici pour calculer le prix au m². Pour une maison, la superficie du jardin reste à part. Vérifiez quelle surface l’annonce indique avant toute comparaison.', PRIX+'#methode', 'Lire la méthode de calcul'),
    ('t1-t2-t3', 'T1, T2, T3', 'Le chiffre indique le nombre de pièces principales. Un T3 peut avoir un séjour et deux chambres, ou un double séjour et une chambre. Le plan permet de vérifier combien de pièces ferment séparément.', '/acheter-a-dijon/#visite', 'Préparer une visite à Dijon'),
    ('vente-simple', 'Vente simple', 'Dans les calculs présentés ici, la transaction porte sur un seul appartement ou une seule maison, avec des dépendances éventuelles et sans local d’activité. La vente en bloc de plusieurs logements est écartée.', PRIX+'#methode', 'Voir le périmètre des données'),
)

STYLE = """<style id="guide-achat">
.sa-guide{padding-bottom:clamp(54px,8vw,116px)}
.sa-guide .page-head{padding-bottom:clamp(26px,4vw,48px)}
.sa-guide .ga-ouverture{display:grid;grid-template-columns:1.04fr 1fr;gap:clamp(28px,5vw,76px);align-items:center}
.sa-guide .ga-ouverture>*{min-width:0}
.sa-guide h1.display{font-size:clamp(2.8rem,5.4vw,5.8rem);line-height:1.02;margin:14px 0 18px;overflow-wrap:anywhere}
.sa-guide h1 em{color:var(--vin)}
.sa-guide .ga-intro{font-size:clamp(1.03rem,1.3vw,1.22rem);max-width:60ch;color:var(--ink-2);line-height:1.65}
.sa-guide a:not(.btn){color:var(--vin);text-decoration:underline;text-underline-offset:.2em;text-decoration-thickness:1px}
.sa-guide .ga-signature{display:flex;align-items:center;gap:12px;margin:22px 0 0;font-size:.925rem}
.sa-guide .ga-signature img{border-radius:50%;width:48px;height:48px;flex:none}
.sa-guide .ga-signature time{display:block;color:var(--muted)}
.sa-guide figure{margin:0}
.sa-guide figure img{display:block;width:100%;height:auto}
.sa-guide figcaption{font-size:.92rem;color:var(--muted);margin:10px 0 0}
.sa-guide .ga-section{border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:clamp(24px,6vw,92px);padding:clamp(28px,4.2vw,64px) 0}
.sa-guide h2,.sa-guide h3{margin:0;text-wrap:balance}
.sa-guide h2{font-size:clamp(2rem,3.3vw,3.35rem);line-height:1.06}
.sa-guide h3{font-size:1.14rem;margin-bottom:8px}
.sa-guide .ga-section p,.sa-guide .ga-section li,.sa-guide dd{font-size:1.035rem;line-height:1.72;max-width:69ch}
.sa-guide p{margin:0 0 16px}
.sa-guide p:last-child{margin:0}
.sa-guide ul{padding-left:1.15em;margin:0}
.sa-guide .ga-section li+li{margin-top:12px}
.sa-guide .ga-liens{display:flex;flex-wrap:wrap;gap:6px 24px;margin-top:18px}
.sa-guide .ga-liens a,.sa-guide dd a{display:inline-flex;align-items:center;min-height:44px}
.sa-guide .ga-index{background:#efe8de;padding:clamp(18px,3vw,38px)}
.sa-guide .ga-index a{display:inline-flex;align-items:center;min-height:44px;padding-right:18px}
.sa-guide dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 clamp(28px,5vw,80px);margin:0 0 32px}
.sa-guide dl div{border-top:1px solid var(--line);padding:26px 0}
.sa-guide dt{font:420 clamp(1.85rem,2.7vw,2.65rem)/1.12 var(--serif);color:var(--vin);margin-bottom:10px;overflow-wrap:anywhere}
.sa-guide dd{margin:0}
.sa-guide dd a{margin-top:5px;font-size:.94rem}
.sa-guide [id]{scroll-margin-top:calc(var(--nav-h, 82px) + 22px)}
@media(max-width:820px){.sa-guide .ga-ouverture,.sa-guide .ga-section,.sa-guide dl{grid-template-columns:1fr}.sa-guide h1.display{font-size:clamp(2.6rem,11vw,3.8rem)}.sa-guide .ga-section{gap:16px}.sa-guide .ga-index a{padding-right:14px}.sa-guide .ga-liens{gap:8px 18px}.sa-guide a.btn{white-space:normal;height:auto;min-height:48px;text-align:center;padding:12px 18px}}
</style>"""


def l(href, libelle):
    return '<a href="'+escape(href,quote=True)+'">'+escape(libelle)+'</a>'


def partie(ident, titre, contenu):
    return f'<section class="ga-section" aria-labelledby="{ident}"><h2 id="{ident}">{titre}</h2><div>{contenu}</div></section>'


def achat():
    intro = f"""À Dijon, de janvier à juin 2026, le prix médian atteint <strong>2 687 €/m² pour un appartement</strong> et <strong>2 973 €/m² pour une maison</strong>. Le calcul s’appuie sur {l(PRIX+'#ventes-semestre','1 151 ventes d’appartements et 156 ventes de maisons')} enregistrées dans la base DVF."""
    visuel = f'''<figure><img src="/assets/maison/appartement-dijon-salon-640.webp" srcset="/assets/maison/appartement-dijon-salon-640.webp 640w, {PHOTO} 1200w" sizes="(max-width:820px) 100vw, 46vw" width="1200" height="800" fetchpriority="high" decoding="async" alt="Séjour et cuisine à Dijon, fenêtres sur une toiture en tuiles vernissées"><figcaption>À Dijon, les fenêtres de ce séjour donnent sur un toit de tuiles vernissées. Lors de la visite, regardez aussi la vue depuis le canapé.</figcaption></figure>'''
    corps = partie('prix','Quel prix pour un trois-pièces à Dijon ?',f"""
<p>Au premier semestre 2026, le prix médian des <strong>331 T3 vendus à Dijon est de 155 000 €</strong>. La moitié centrale des ventes se situe entre 119 000 et 189 000 €. Avant de choisir les annonces à visiter, notez la surface et le nombre de chambres dont vous avez besoin.</p>
<p>À {l(MONT,'Montchapet')}, les 85 ventes de T3 donnent une médiane de 173 300 €. Ces ventes sont comprises dans le total dijonnais. Pour comprendre l’écart, comparez les surfaces, l’étage, la présence d’un ascenseur et les annexes de chaque logement.</p>
<p>{l(PIECES,'Consulter les ventes à Dijon par nombre de pièces')}</p>""")
    corps += partie('secteurs','Comment choisir le bon point de comparaison ?',f"""
<p>Dans le {l(CENTRE,'centre-ville de Dijon')}, le premier semestre 2026 compte 76 ventes de T1 et 76 ventes de T2. Le prix médian d’un T1 s’élève à 80 000 €, celui d’un T2 à 126 500 €.</p>
<p>Au mètre carré, l’ordre s’inverse. Les T1 atteignent 3 426 €/m² et les T2, 3 013 €/m². Un deux-pièces peut donc afficher un prix au mètre carré plus bas tout en coûtant davantage à l’achat.</p>
<p>Pour élargir votre recherche, le {l(PRIX+'#secteur-par-secteur','comparatif des neuf quartiers')} donne les résultats de 2025, une année complète. Ouvrez ensuite chaque fiche pour séparer les maisons et les appartements et vérifier la période retenue.</p>""")
    corps += partie('visite','Quatre questions à poser sur place',f"""
<ul><li><strong>Combien de chambres ferment séparément ?</strong> Sur le plan d’un T3, repérez les portes et les passages. Une pièce traversante peut changer l’usage du logement.</li>
<li><strong>Où peut-on se tenir debout ?</strong> Dans un appartement mansardé, regardez la hauteur devant la douche et autour du lit. La {l('/videos/dijon-antiquaires-sous-les-toits/','visite sous les toits du quartier des Antiquaires')} montre comment une salle d’eau se loge sous la pente.</li>
<li><strong>Qu’est-ce qui est compris dans le prix ?</strong> Pour la cave et le stationnement, demandez ce qui est vendu avec le logement et ce qui fait l’objet d’un prix séparé.</li>
<li><strong>Quels travaux restent à faire ?</strong> En copropriété, demandez les derniers comptes rendus d’assemblée et les devis disponibles. Pour une maison, faites préciser les dates des travaux et les parties concernées.</li></ul>""")
    corps += partie('comparaison','Après deux visites',f"""
<p>Pour chaque adresse, relevez sur une même ligne le prix demandé, la surface annoncée, l’étage, les annexes incluses et les travaux documentés. Notez à part les questions sans réponse. Vous saurez quoi vérifier lors d’une seconde visite.</p>
<p>Les {l('/lexique-immobilier/#prix-affiche','prix affichés')} changent au fil des annonces. Les chiffres DVF portent sur des ventes déjà enregistrées. Cette différence compte lorsque vous comparez une annonce du jour à une vente du semestre précédent.</p>
<div class="ga-liens"><a class="btn btn-primary" href="/biens-a-vendre-dijon/?commune=Dijon">Voir les biens à Dijon</a>{l('/lexique-immobilier/','Consulter le lexique')}</div>""")
    return intro,visuel,corps


def lexique():
    intro = f"""Que signifie un prix médian de <strong>2 687 €/m²</strong> ? À Dijon, ce chiffre résume {l(PRIX+'#ventes-semestre','1 151 ventes d’appartements')} de janvier à juin 2026. Voici comment lire une annonce et la comparer aux données de vente."""
    index = '<nav class="ga-index" aria-label="Accès aux définitions">'+''.join(l('#'+k,t) for k,t,*_ in TERMES)+'</nav>'
    corps = '<dl>'+''.join(f'<div id="{k}"><dt>{t}</dt><dd>{escape(d)}<br>{l(u,a)}</dd></div>' for k,t,d,u,a in TERMES)+'</dl>'
    corps += partie('exemple','Pourquoi deux prix pour un même quartier ?',f"""
<p>À Montchapet, la médiane de <strong>2 831 €/m²</strong> en 2025 réunit 565 ventes de maisons et d’appartements. Sur la même année, les 490 appartements seuls affichent 2 727 €/m² et les 75 maisons, 3 845 €/m².</p>
<p>Pour retrouver les 2 831 €/m² du quartier, il faut reclasser les 565 prix au mètre carré. Faire la moyenne des deux médianes donnerait à chaque type de logement le même poids, alors que les appartements représentent la majorité des ventes.</p>
<div class="ga-liens">{l(MONT.split('#')[0],'Lire les chiffres de Montchapet')}{l('/acheter-a-dijon/','Préparer un achat à Dijon')}</div>""")
    return intro,index,corps


def contenu(slug):
    titre,desc,h1,label=PAGES[slug]
    intro,visuel,corps = achat() if slug=='acheter-a-dijon' else lexique()
    titre_html = 'Acheter <em>à Dijon</em>' if slug=='acheter-a-dijon' else 'Lexique <em>immobilier</em>'
    sources=partie('sources','Sources et méthode',f"""
<p>{l(DVF,'Demandes de valeurs foncières géolocalisées')}, DGFiP et Etalab, Licence Ouverte 2.0. Les données du premier semestre 2026 proviennent de l’édition du 20 octobre 2026. La série annuelle de 2025 est issue d’une édition antérieure.</p>
<p>Le {l(PRIX+'#methode','calcul des prix à Dijon')} retient une maison ou un appartement par vente, avec dépendances éventuelles. Le nombre de ventes varie selon les quartiers et le type de logement. Une médiane décrit cet ensemble et ne suffit pas pour fixer la valeur d’un logement précis.</p>""")
    return f'''<main id="main">
<section class="route sa-guide" data-route="/{slug}" id="r-{slug}">
<div class="page-head shell">
<ol class="crumb" aria-label="Fil d’Ariane"><li><a href="/">Accueil</a></li><li aria-current="page">{h1}</li></ol>
<div class="ga-ouverture"><div><p class="label">{label}</p>
<h1 class="display">{titre_html}</h1><p class="ga-intro">{intro}</p>
<div class="ga-signature"><img src="/assets/biens/shawez-ali-96.webp" width="48" height="48" alt="Shawez Ali" decoding="async"><div>Par {l(PROFIL,'Shawez Ali')}, agent immobilier<time datetime="{DATE}">Publié le 13 décembre 2026</time></div></div></div>
{visuel}</div></div>
<div class="shell">{corps}{sources}</div>
</section>
</main>'''


def graphe(modele,slug):
    titre,desc,h1,_ = PAGES[slug]
    url=f'{SITE}/{slug}/'
    source=json.loads(LD.search(modele)[1])['@graph']
    base=[o for o in source if o.get('@id') in {SITE+'/#site',SITE+'/#shawez',SITE+'/#gravelin'}]
    auteur={'@id': SITE+'/#shawez'}
    page={'@type':'WebPage','@id':url+'#page','url':url,'name':titre,'description':desc,'inLanguage':'fr-FR',
          'isPartOf':{'@id':SITE+'/#site'},'breadcrumb':{'@id':url+'#fil'},'author':auteur,'datePublished':DATE,'dateModified':DATE,
          'mainEntity':{'@id':url+'#contenu'}}
    fil={'@type':'BreadcrumbList','@id':url+'#fil','itemListElement':[
        {'@type':'ListItem','position':1,'name':'Accueil','item':SITE+'/'},
        {'@type':'ListItem','position':2,'name':h1,'item':url}]}
    entity={'@type':'Article' if slug=='acheter-a-dijon' else 'DefinedTermSet','@id':url+'#contenu','name':h1,'description':desc,'url':url,
            'author':auteur,'publisher':auteur,'datePublished':DATE,'dateModified':DATE,'inLanguage':'fr-FR',
            'mainEntityOfPage':{'@id':url+'#page'},'citation':[DVF,SITE+PRIX,SITE+PIECES,SITE+MONT]}
    if entity['@type']=='Article':
        # Heure de la première publication effective sur Cloudflare Pages.
        entity.update(headline=h1,image=SITE+PHOTO,datePublished='2026-12-13T10:54:33+01:00',
                      dateModified='2026-12-13T10:54:33+01:00')
        entity['citation'].append(SITE+CENTRE)
    else:
        entity['hasDefinedTerm']=[{'@type':'DefinedTerm','@id':url+'#'+k,'name':t,'description':d,'inDefinedTermSet':{'@id':entity['@id']}} for k,t,d,*_ in TERMES]
    return json.dumps({'@context':'https://schema.org','@graph':base+[page,fil,entity]},ensure_ascii=False).replace('</','<\\/')


def pages(root):
    modele=(Path(root)/'plan-du-site/index.html').read_text(encoding='utf-8')
    result={}
    for slug,(titre,desc,h1,label) in PAGES.items():
        url=f'{SITE}/{slug}/'
        s=LD.sub(lambda m:'<script type="application/ld+json">'+graphe(modele,slug)+'</script>',modele,count=1)
        s=re.sub(r'<title>.*?</title>',lambda m:'<title>'+escape(titre)+'</title>',s,count=1)
        for cle,val in [('description',desc),('og:title',titre),('og:description',desc),('twitter:title',titre),('twitter:description',desc),('og:url',url),('og:type','article' if slug=='acheter-a-dijon' else 'website')]:
            s=re.sub(r'(<meta (?:name|property)="'+re.escape(cle)+r'" content=")[^"]*(")',lambda m:m[1]+escape(val)+m[2],s,count=1)
        s=re.sub(r'(<link rel="(?:canonical|alternate" hreflang="(?:fr-FR|x-default))" href=")[^"]*(")',lambda m:m[1]+url+m[2],s)
        s=s.replace('<body data-route="/plan-du-site">',f'<body data-route="/{slug}">')
        s=s.replace('</head>',STYLE+'\n</head>',1)
        s=re.sub(r'<main id="main">.*?</main>',lambda m:contenu(slug),s,count=1,flags=re.S)
        if s.count('href="'+url+'"')<3 or f'id="r-{slug}"' not in s or len(titre)>=60 or len(desc)>=155:
            raise ValueError('Gabarit du guide à vérifier '+slug)
        result[slug+'/index.html']=s
    return result


def construire(root, sortie=None):
    modifies=[]
    for chemin,s in pages(root).items():
        fichier=Path(sortie if sortie is not None else root)/chemin
        if not fichier.is_file() or fichier.read_text(encoding='utf-8')!=s:
            fichier.parent.mkdir(parents=True,exist_ok=True)
            fichier.write_text(s,encoding='utf-8')
            modifies.append(chemin)
    return modifies


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('racine')
    parser.add_argument('sortie',help='Répertoire de destination')
    args=parser.parse_args()
    print(construire(args.racine,args.sortie))
