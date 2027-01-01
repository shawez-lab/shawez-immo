"""Guides bilingues et traductions éditoriales des quatre biens de caractère.
Les offres restent subordonnées aux fiches publiques françaises et au sitemap.
Une annonce retirée, sous offre ou dont les faits ont changé perd sa traduction
en attendant une relecture. Une page de retrait sans données évite la suppression
d'un fichier suivi par la synchronisation."""
import json
import re
from html import escape, unescape
from pathlib import Path
from xml.etree import ElementTree as ET

SITE = 'https://shawez-immo.com'
FR_C = '/acheter-un-chateau-en-bourgogne/'
FR_B = '/acheter-une-maison-a-beaune/'
EN_C = '/en/buying-a-chateau-in-burgundy/'
EN_B = '/en/buying-a-house-in-beaune/'
HUB = '/chateau-a-vendre-bourgogne/'
MARK = '<!--prestige-bilingue-->'
GUIDES = [
 (FR_C, EN_C, 'Acheter un château en Bourgogne', 'Toiture, parc, dépendances et frais annuels. Quels documents demander avant de visiter un château en Bourgogne et de préparer une offre ?',
  '/assets/chateau-facade-allee.webp', 'Façade du château vue depuis l’allée',
  [('Que faut-il regarder pendant la visite ?',
    'Commencez par la toiture. Sur un château, la longueur des gouttières, le nombre de cheminées et la surface à couvrir comptent autant que la nature des tuiles ou de l’ardoise. Demandez les factures et localisez les parties reprises. Une réfection de l’aile principale ne dit rien de la couverture des communs.',
    'Descendez ensuite dans les caves, puis longez le pied des murs au rez-de-chaussée. Signalez les traces d’humidité à un professionnel du bâtiment. Pour les combles, faites examiner la charpente, les poutres et les planchers. Ajoutez à la liste les fenêtres et l’assainissement.'),
   ('Quels travaux sont possibles ?',
    'Faites préciser le statut du château et de ses abords. La protection peut concerner certains éléments du bâtiment. Avant de chiffrer le remplacement des fenêtres ou une reprise de façade, demandez à la mairie quelles démarches prévoir et si les services du patrimoine interviennent.'),
   ('Que coûte le domaine chaque hiver ?',
    'Réunissez les consommations de chauffage de plusieurs hivers et notez les pièces réellement chauffées. Ajoutez le dernier avis de taxe foncière, un devis d’assurance couvrant aussi les dépendances et les dépenses du parc. Les arbres, les murs et les étangs ont chacun leur calendrier d’entretien.',
    'Séparez ces charges courantes des travaux ponctuels. Pour comparer deux domaines, reportez sur une même feuille les dépenses annuelles et les devis de couverture, de menuiserie et d’assainissement.'),
   ('Peut-on y accueillir des hôtes ?',
    'Pour un projet de gîte, de chambres d’hôtes ou de réception, dessinez le parcours des visiteurs, du stationnement aux chambres. Vérifiez avec la mairie la destination des bâtiments, l’accessibilité et les conditions d’accueil du public avant de retenir un revenu prévisionnel.'),
   ('Comment préparer un achat depuis l’étranger ?',
    'Une première visite en vidéo permet de situer les toitures et les dépendances. Demandez ensuite un passage en direct dans les pièces qui restent difficiles à lire sur le plan. Shawez Ali peut réunir les diagnostics et les factures avant votre déplacement.',
    'Si la propriété comprend des bois ou des terres agricoles, demandez au notaire de vérifier les droits de préemption éventuels. Pour un financement depuis l’étranger, faites préciser l’apport attendu par votre banque avant de déposer une offre.')]),
 (FR_B, EN_B, 'Acheter une maison à Beaune et aux alentours', 'Acheter près de Beaune, du village viticole au centre ancien. Comparez les ventes signées, les caves et les travaux à prévoir avant la visite.',
  '/assets/maison-pierre-volets-rouges-beaune.webp', 'Maison en pierre aux volets rouges à Beaune',
  [('Quelle maison chercher autour de Beaune ?',
    'Une maison de vigneron s’organise souvent autour d’une cour, avec une cave et parfois un ancien pressoir. Vérifiez comment on passe de la cuisine au jardin et où l’on stationne quand la cour est occupée. Pour une maison de maître, relevez aussi les hauteurs sous plafond et la surface des dépendances.',
    'Dans une maison de village, commencez par repérer l’accès à la cave voûtée et la place de l’escalier. Sur une maison récente en périphérie, comparez la taille du jardin, les trajets quotidiens et les dépenses de chauffage.'),
   ('Remparts, Côte de Beaune ou Hautes-Côtes ?',
    'Dans Beaune, faites à pied le trajet depuis le stationnement jusqu’à la maison. Recommencez aux heures où vous pensez rentrer. Les abords des remparts offrent d’autres configurations que les rues du centre ancien.',
    'Au sud, comparez Pommard, Volnay et Meursault. Vers Dijon, passez par Nuits-Saint-Georges puis Gevrey-Chambertin. Dans les Hautes-Côtes, refaites le trajet depuis les commerces jusqu’au village avant de fixer votre périmètre.'),
   ('À quel prix les maisons se sont-elles vendues ?',
    'Les données publiques Demandes de valeurs foncières (DVF) donnent les prix des ventes signées. Sélectionnez des maisons de surface proche dans la même commune et vérifiez si la vente comprend plusieurs parcelles. Une cave, une grange ou une cour commune peuvent expliquer une partie de l’écart entre deux biens.'),
   ('Quels documents demander ?',
    'Demandez les diagnostics disponibles, les factures de chauffage et, pour une maison équipée d’un assainissement individuel, le rapport de contrôle. Près d’un monument, renseignez-vous en mairie sur les travaux de façade ou de toiture envisagés. Pour une mise en location, vérifiez le diagnostic énergétique avec un professionnel.',
    'Si des vignes font partie de la vente, demandez le détail des parcelles et faites vérifier par le notaire les éventuels droits de préemption de la Safer.'),
   ('Comment organiser une visite à distance ?',
    'Pour un premier repérage avec Shawez Ali, choisissez un trajet à suivre en vidéo. De la rue jusqu’à la cave, il permet de voir les marches, les seuils et les passages couverts. Réservez la visite sur place aux points que la caméra restitue mal, comme le bruit et la lumière à différentes heures.')])
]

# Slugs, surface, extrait indispensable, titre, description, vues, visite et sections.
BIENS = [
 ('438-chateau-pres-de-beaune','chateau-near-beaune',520,'dont 10 de bois',
  'Château for sale near Beaune',
  'An 18-room château near Beaune on a 39-acre estate, with seven bedrooms, three reception rooms, a separate guest house, gardens and woodland.',
  [('facade-principale-pelouse','Main façade of the château seen from the lawn'),('densemble-chateau-jardin','The château and its garden'),('miroir','Gilt mirror between blue curtains inside the château')],
  '/videos/438-chateau-pres-de-beaune/', EN_C,
  [('Inside the château','The house dates from the 18th century and was enlarged in the 19th. From the hall, with its old tiled floor, a wide staircase leads upstairs. There are three sitting rooms, a dining room and a boudoir. The panelling, the mouldings, the parquet floors and the period fireplaces are all still here. Seven of the 18 rooms are bedrooms.'),
   ('The guest house and grounds','Clipped topiary and a pond sit close to the house. The estate covers 15.88 hectares, about 39 acres, including 10 hectares of woodland. A dovecote, a barn and stables stand in the grounds, and cellars run beneath the main building. A separate guest house of about 60 m² has a living room with its kitchen, a sitting room and two bedrooms. Local farmers work part of the land.'),
   ('Seeing it from abroad','The house looks towards the Côte de Beaune, and the town of Beaune is fifteen minutes away. A first viewing by video can be arranged before you travel.')]),
 ('527-immeuble-beaune','historic-townhouse-beaune',360,'139,18',
  'Historic townhouse for sale in central Beaune',
  'A 360 m² hôtel particulier in Beaune with three apartments, a business unit, a courtyard, a vaulted cellar and a garage. Watch the English tour.',
  [('facade-couverte','Plant-covered façade and tower seen from the garden in Beaune'),('hauteur-cour','Overhead view of the courtyard and tree in Beaune'),('arbre','Tree and stone façade in the inner courtyard')],
  '/videos/beaune-hotel-particulier-anglais/', EN_B,
  [('A private town mansion','In France, a hôtel particulier is a private town mansion. This one dates from the 17th century and is sold as a whole. A tower with a tiled roof, a façade covered in leaves and a half-timbered gallery on stone columns surround the courtyard. A stone spiral staircase leads to the upper floors.'),
   ('Three apartments, floor by floor','On the first floor, the 139.18 m² apartment has a green drawing room with its panelling, a blue one with painted beams, two bedrooms and a separate terrace. The second-floor apartment was renovated in 2025 and has its own heat pump. It measures 117.03 m² under the French Carrez rule and 138.72 m² of floor area. The ground-floor apartment, 42.36 m² Carrez, has one bedroom.'),
   ('The rest of the property','An independent professional unit of 58.08 m² is vacant. A vaulted cellar of about 60 m² completes the sale. The second-floor lease includes a small garden and the use of the garage. The three fitted kitchens stay, and each apartment has its own water and electricity meters. A first viewing by video can be arranged before you travel.')]),
 ('441-maison-plombieres-les-dijon','architect-house-plombieres-les-dijon',153,'construite en 2023',
  'Modern house in Plombières-lès-Dijon',
  'A 153 m² three-bedroom home built in 2023 near Dijon. Explore the south-facing house, open kitchen, terrace and 770 m² plot on video.',
  [('facade-acces','Façade and garage entrance in Plombières-lès-Dijon'),('salon-ouvert','Living room opening onto the kitchen'),('terrasse','Terrace along the house at Plombières-lès-Dijon')],
  '/videos/441-maison-plombieres-les-dijon/', EN_B,
  [('From the kitchen to the terrace','The kitchen and living room open wide onto a paved terrace facing the hills, with no one overlooking. Built in 2023, the house faces south on a 770 m² plot.'),
   ('Three bedrooms, three levels','The 153 m² are spread over three levels. The kitchen, with its island, and the living room form one large space. There are three bedrooms, two bathrooms or shower rooms, a garage and two parking spaces.'),
   ('Heating and surroundings','A heat pump feeds the underfloor heating, and the house is rated A for both energy and emissions. The village schools and shops are close, and so are the Burgundy Canal and the walking trails. Dijon and the A38 are quick to reach. A first viewing by video can be arranged before you travel.')]),
 ('509-propriete-couchey','two-village-houses-couchey',141,'deux maisons',
  'Two renovated houses for sale in Couchey',
  'Two houses facing each other in a lane in Couchey, Burgundy. The 78 m² and 63 m² homes are sold together with two vaulted cellars and a parking space.',
  [('facade-cour','Courtyard façade with two roof windows in Couchey'),('sejour-poutre','Timber beam and wooden stairs in the living room'),('cuisine-ouverte','Open kitchen and dining table by the glazed door')],
  '', EN_C,
  [('One purchase, two front doors','The two houses face each other in a small cul-de-sac in the old part of Couchey, on the wine slopes south of Dijon. They are sold together, 141 m² in all. You could live in one and have guests in the other, or let it.'),
   ('The 78 m² house','On the ground floor, a bedroom has its own shower room and its own outside door. Above, the terrace leads into a 27 m² living room with an open kitchen. At the top, a bedroom of almost 14 m² has a balcony over the village roofs. Its vaulted cellar measures 25 m². Heating comes from a heat pump fitted in 2021.'),
   ('The 63 m² house','The living room and kitchen share 33 m² under a thick timber beam. Upstairs, the 22.5 m² bedroom sits under the rafters, with its own shower room and a separate toilet. Its vaulted cellar measures 30 m² and the heating is electric. One parking space comes with the sale. A first viewing by video can be arranged before you travel.')])
]

# Un acheteur étranger lit la taille d'un domaine en acres.
DOMAINES = {'438-chateau-pres-de-beaune': (15.88, '15.88 ha (39 acres)')}

CSS = """
@font-face{font-family:Montserrat;src:url(/assets/maison/montserrat.woff2);font-weight:300 500;font-display:swap;size-adjust:80%}
@font-face{font-family:Figtree;src:url(/assets/maison/figtree.woff2);font-weight:300 900;font-display:swap}
*{box-sizing:border-box}body{margin:0 auto;width:min(90%,1110px);background:#F7F5F0;color:#2A2826;font:17px/1.76 Figtree,Arial,sans-serif}
header,footer,.links{display:flex;align-items:center;justify-content:space-between;gap:8px 26px;flex-wrap:wrap;border-bottom:1px solid #CFCAC0;padding:18px 0}
a{color:#32474C;text-decoration-thickness:1px;text-underline-offset:5px;padding-block:8px}a:hover{text-decoration-thickness:2px}
header img{width:min(48vw,225px);display:block;height:auto}header a:last-child{padding:10px 0}
nav,footer{font-size:.875rem}nav{margin:16px 0 42px}nav ol{padding:0;display:flex;flex-wrap:wrap;list-style:none;gap:8px}
nav li+li:before{content:' / ';margin-right:8px;color:#6B665E}
h1,h2,.price{font:300 clamp(1.9rem,4.1vw,4rem)/1.26 Montserrat,Arial,sans-serif;text-wrap:balance;margin:.35em 0;overflow-wrap:break-word}
h1{text-transform:uppercase;letter-spacing:.1em}
h2,.price{font-size:clamp(1.7rem,2.9vw,2.5rem);color:#2A2826;margin-top:1.5em}
.eyebrow{letter-spacing:.14em;text-transform:uppercase;color:#3C616B;font-size:13px;font-weight:600}
.intro{max-width:62ch;font-size:clamp(1.08rem,1.9vw,1.3rem)}.price{margin:0}
.links{border:0;justify-content:flex-start;padding:12px 0 26px}.links a:first-child{color:#F7F5F0;background:#2A2826;padding:12px 24px;text-decoration:none}
figure{margin:12px auto 34px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
figure img{display:block;width:100%;height:auto;aspect-ratio:3/2;object-fit:cover}figure.single img{grid-column:span 2;max-height:620px}figure.single{margin-top:24px}figure.pair{margin-top:16px}
article{max-width:720px;margin:auto}aside{padding:20px 0;margin-top:40px;border-block:1px solid #CFCAC0}aside p{margin:4px 0}
footer{justify-content:flex-start;border-block:1px solid #CFCAC0;margin:50px 0}
@media(max-width:600px){body{font-size:16px}h1{letter-spacing:.06em}nav{margin-bottom:20px}.links{display:grid;gap:8px}.links a{width:fit-content}footer{display:grid;gap:2px}}
"""

def alternates(fr,en):
    return ''.join(f'<link rel="alternate" hreflang="{lang}" href="{SITE}{path}">' for lang,path in [('fr-FR',fr),('en',en),('x-default',fr)])

def page(fr,en,title,desc,photos,sections,actions,details='',listing=None):
    english=bool(listing)
    lang='en' if english else 'fr'
    path,other=(en,fr) if english else (fr,en)
    url=SITE+path
    label='Français' if english else 'English'
    crumb=[('/en/','Home'),('/biens-a-vendre-dijon/','Properties in Burgundy'),(en,'Ref. '+fr.split('/')[2].split('-')[0])] if english else [('/','Accueil'),(HUB,'Demeures en Bourgogne'),(fr,title)]
    trail=''.join(f'<li><a href="{link}">{name}</a></li>' if link!=path else f'<li aria-current="page">{name}</li>' for link,name in crumb)
    graph=[{'@type':'WebPage','@id':url+'#page','url':url,'name':title,'description':desc,'inLanguage':lang,'isPartOf':{'@id':SITE+'/#site'},'author':{'@id':SITE+'/#shawez'},'primaryImageOfPage':{'@type':'ImageObject','url':SITE+photos[0][0]},'breadcrumb':{'@id':url+'#breadcrumbs'}},
           {'@type':'BreadcrumbList','@id':url+'#breadcrumbs','itemListElement':[{'@type':'ListItem','position':i,'name':label,'item':SITE+link} for i,(link,label) in enumerate(crumb,1)]}]
    if english:
        graph[0]['mainEntity']={'@id':url+'#listing'}
        graph.append(listing)
    if __package__:
        from . import entites
    else:
        import entites
    graph.extend([entites._agence(),entites._personne(),{
        '@type':'WebSite','@id':SITE+'/#site','url':SITE+'/',
        'name':'Shawez Ali — Agent immobilier à Dijon et en Bourgogne',
        'inLanguage':['fr-FR','en'],'publisher':{'@id':entites.PERSONNE}}])
    ld=json.dumps({'@context':'https://schema.org','@graph':graph},ensure_ascii=False).replace('<',r'\u003c')
    imgs=''
    for i,(src,alt) in enumerate(photos):
        mode='loading="lazy"' if i else 'fetchpriority="high"'
        sizes=''
        if src.endswith('-1200.webp'):
            sizes=f' srcset="{src[:-10]}-640.webp 640w, {src} 1200w" sizes="(max-width: 700px) 90vw, '+('540px' if i else '1100px')+'"'
        imgs+=f'<img src="{src}"{sizes} alt="{escape(alt)}" {mode} decoding="async" width="1200" height="800">'
    lead,_,others=imgs.partition('>')
    cover='<figure class="single">'+lead+'></figure>'
    gallery='<figure class="pair">'+others+'</figure>' if others else ''
    text=''.join('<h2>'+escape(a[0])+'</h2>'+''.join('<p>'+escape(p)+'</p>' for p in a[1:]) for a in sections)
    links=''.join(f'<a href="{href}">{escape(text)}</a>' for href,text in actions)
    intro,cta,legal,privacy=('Burgundy · '+crumb[-1][1],'Arrange a viewing','Legal notice','Privacy') if english else ('Bourgogne · Guide d’achat','Préparer une visite','Mentions légales','Confidentialité')
    return f'''<!doctype html>
<html lang="{lang}"><head>{MARK}
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} | Shawez Ali</title>
<meta name="description" content="{escape(desc)}">
<link rel="canonical" href="{url}">{alternates(fr,en)}
<meta property="og:url" content="{url}"><meta property="og:type" content="website">
<meta property="og:title" content="{escape(title)}"><meta property="og:description" content="{escape(desc)}">
<meta property="og:image" content="{SITE}{photos[0][0]}"><meta property="og:image:alt" content="{escape(photos[0][1])}">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/assets/maison/icone.svg?v=charte">
<link rel="preload" href="/assets/maison/montserrat.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">{ld}</script>
<style>{CSS}</style></head>
<body><header><a href="{crumb[0][0]}"><img src="/assets/maison/shawez-encre.svg?v=charte" width="573" height="118" alt="Shawez Ali"></a><a href="{other}" lang="{"fr" if english else "en"}">{label} ↗</a></header>
<main id="main"><nav aria-label="{'Breadcrumb' if english else 'Fil d’Ariane'}"><ol>{trail}</ol></nav>
<p class="eyebrow">{intro}</p><h1>{escape(title)}</h1>{cover}<p class="intro">{escape(desc)}</p>
{details}<div class="links"><a href="/contact/">{cta}</a>{links}</div>
{gallery}<article>{text}
<aside><a rel="author" href="/shawez-ali-agent-immobilier-dijon/">Shawez Ali</a> · GRAVELIN IMMO
<p><a href="/contact/">{cta} →</a></p></aside></article></main>
<footer><a href="{other}">{label}</a><a href="/mentions-legales/">{legal}</a><a href="/politique-de-confidentialite/">{privacy}</a></footer>
</body></html>
'''

def translate(data,s,urls):
    slug,name,area,needle,title,desc,views,tour,guide,sections=data
    fr,en='/biens/'+slug+'/', '/en/'+name+'/'
    if SITE+fr not in urls or 'noindex' in s or f'<link rel="canonical" href="{SITE}{fr}">' not in s:
        return
    nodes=[x for ld in re.findall(r'<script type="application/ld\+json">(.*?)</script>',s,re.S) for x in json.loads(ld).get('@graph',[]) if x.get('@type')=='RealEstateListing' and x.get('url')==SITE+fr]
    if len(nodes)!=1:
        return
    d=nodes[0]
    offer=d.get('offers',{})
    price=offer.get('price')
    if not (offer.get('availability')=='https://schema.org/InStock' and offer.get('priceCurrency')=='EUR' and isinstance(price,(int,float)) and price>0):
        return
    plain=' '.join(unescape(re.sub('<[^>]*>',' ',s.split('<main')[-1].split('</main>')[0])).split())
    about=d.get('about',{})
    surface=about.get('floorSize') or next((v for v in about.get('additionalProperty',[]) if v.get('name')=='Surface'),{})
    if surface.get('value')!=area or needle.lower() not in plain.lower():
        return
    photos=[]
    ref=slug.split('-')[0]
    for key,alt in views:
        url=next((x for x in d['image'] if x.startswith(SITE+'/assets/biens/'+ref+'/') and key in x and re.fullmatch(r'[a-z0-9-]+-1200\.webp',x.split('/')[-1])),'')
        if url:
            photos.append((url[len(SITE):],alt))
    if not photos:
        return
    url=SITE+en
    listing={'@type':'RealEstateListing','@id':url+'#listing','inLanguage':'en','name':title,'description':desc,'url':url,'image':[SITE+x[0] for x in photos],'provider':{'@id':SITE+'/#shawez'},
             'offers':{'@type':'Offer','availability':offer['availability'],'price':price,'priceCurrency':'EUR','url':url,'seller':{'@id':SITE+'/#gravelin'}},
             'about':{'@type':'Residence','name':title,'address':{k:about['address'][k] for k in ('@type','addressLocality','postalCode','addressRegion','addressCountry') if k in about['address']},
                      'additionalProperty':[{'@type':'PropertyValue','name':'Floor area','value':area,'unitCode':'MTK'}]}}
    actions=[(fr,'Full gallery and French listing')]
    if tour and SITE+tour in urls:
        actions.insert(0,(tour,'English video tour' if 'anglais' in tour else 'Video tour in French'))
    actions.append((guide,'Buying a château' if guide==EN_C else 'Buying near Beaune'))
    cost=f'€{price:,.2f}'.removesuffix('.00')
    facts=[f'{area} m²']
    if slug in DOMAINES:
        hectares,domaine=DOMAINES[slug]
        facts.append(domaine)
        listing['about']['additionalProperty'].append({'@type':'PropertyValue','name':'Land area','value':hectares,'unitCode':'HAR'})
    for label,field in [('Energy rating','Classe énergie \\(DPE\\)'), ('Emissions','Émissions de gaz à effet de serre \\(GES\\)')]:
        m=re.search(field+r'\s*:\s*([A-G])\b',plain)
        facts.append(label+' '+m[1] if m else label+' on request')
    budget=re.search(r"usage standard\s*:\s*(?:entre ([0-9 ]+) € et|environ) ([0-9 ]+) €",plain)
    if budget:
        bornes=['€'+x.strip().replace(' ',',') for x in budget.groups() if x]
        facts.append('Estimated yearly energy cost for standard use '+(' to '.join(bornes) if len(bornes)>1 else 'about '+bornes[0]))
    if "Prix honoraires d'agence inclus" in plain:
        facts.append('Agency fees included')
    elif 'aucun honoraire à votre charge' in plain:
        facts.append('No agency fees for the buyer')
    details=f'<p class="price">{cost}</p><p>{" · ".join(facts)}</p><p><a href="https://www.georisques.gouv.fr/">Property risks on Géorisques</a></p>'
    return page(fr,en,title,desc,photos,sections,actions,details,listing)

def construire(root,biens_seuls=False):
    root=Path(root)
    def file(path):
        return root/path.strip('/')/'index.html'
    def read(path):
        f=file(path)
        return f.read_text(encoding='utf-8') if f.exists() else ''
    def write(path,s,new=False):
        old=read(path)
        if new:
            if __package__:
                from .icones import appliquer as icones_site
            else:
                from icones import appliquer as icones_site
            s=icones_site(s)
        # Preserve the versioned assistant injected by build.py --chat-only.
        if new:
            chat=re.search(r'<script src="/assets/chat/chat\.js(?:\?v=[0-9a-f]{12})?" defer></script>',old)
            if chat and chat[0] not in s:
                s=s.replace('</body>',chat[0]+'\n</body>',1)
        if new and old and MARK not in old:
            raise ValueError('Chemin déjà utilisé '+path)
        if s!=old:
            file(path).parent.mkdir(exist_ok=True,parents=True)
            file(path).write_text(s,encoding='utf-8')
    sm=root/'sitemap.xml'
    if not sm.exists():
        return []
    xml=sm.read_text(encoding='utf-8')
    urls=set(x.text for x in ET.fromstring(xml).iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'))
    # Les tests unitaires peuvent fournir une arborescence partielle.
    if SITE+HUB not in urls or not file(HUB).is_file():
        return []
    change={}
    def bind(path,other,activate,fr,en):
        s=read(path)
        if not s:
            return
        original=s
        s=re.sub(r'<!--prestige-lang-->.*?<!--/prestige-lang-->', '', s,flags=re.S)
        s=re.sub(r'<!--prestige-links-->.*?<!--/prestige-links-->', '', s,flags=re.S)
        if activate:
            s=re.sub(r'<link rel="alternate" hreflang="(?:fr-FR|en|x-default)" href="[^"]+">','',s)
            canonical=f'<link rel="canonical" href="{SITE}{path}">'
            if s.count(canonical)!=1: raise ValueError('Canonique à vérifier '+path)
            s=s.replace(canonical,canonical+'<!--prestige-lang-->'+alternates(fr,en)+'<!--/prestige-lang-->',1)
            label,l=('English version','en') if path==fr else ('Version française','fr')
            a=f'<!--prestige-links--><a lang="{l}" hreflang="{l}" href="{other}" style="display:inline-block;font-size:16px;text-decoration:underline;text-underline-offset:4px;padding-block:10px;color:#32474C">{label} ↗</a><!--/prestige-links-->'
            anchor='</p>' if path==fr and '<p class="where">' in s else '</h1>'
            start=s.index('<p class="where">') if anchor=='</p>' else s.index('<main')
            s=s[:start]+s[start:].replace(anchor,anchor+a,1)
        if s!=original:
            write(path,s)
    for data in BIENS:
        fr,en='/biens/'+data[0]+'/', '/en/'+data[1]+'/'
        content=translate(data,read(fr),urls)
        change[en]=bool(content)
        bind(fr,en,bool(content),fr,en)
        if content:
            write(en,content,True)
        elif file(en).is_file():
            write(en,'<!doctype html><html lang="en"><head>'+MARK+'<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,follow"><title>Listing unavailable | Shawez Ali</title></head><body><main><h1>This English listing is unavailable.</h1><a href="/biens-a-vendre-dijon/">View the current property listings</a></main></body></html>\n',True)
    if not biens_seuls:
        for fr,en,title,desc,photo,alt,sections in GUIDES:
            if SITE+en not in urls or not file(en).exists():
                continue
            actions=[(HUB,'Demeures en Bourgogne'), (FR_C,'Acheter un château') if fr==FR_B else (FR_B,'Acheter à Beaune')]
            if fr==FR_B:
                actions.append(('/prix-immobilier-beaune/','Ventes DVF à Beaune'))
            write(fr,page(fr,en,title,desc,[(photo,alt)],sections,actions),True)
            bind(en,fr,True,fr,en)
            change[fr]=True
        if change.get(FR_C) and change.get(FR_B):
            s=read(HUB)
            nav=f'<nav aria-label="Guides pour acheter en Bourgogne" class="shell" id="guides-bourgogne" style="display:flex;flex-wrap:wrap;gap:12px 30px;padding:24px 0"><a class="link" href="{FR_C}">Acheter un château en Bourgogne</a><a class="link" href="{FR_B}">Acheter une maison à Beaune</a></nav>'
            if 'id="guides-bourgogne"' not in s:
                write(HUB,s.replace('</main>',nav+'</main>',1))
    result=xml
    for path,active in change.items():
        url=SITE+path
        if active and url not in urls:
            result=result.replace('</urlset>',f'  <url><loc>{url}</loc></url>\n</urlset>')
        elif not active and url in urls:
            result=re.sub(r' *<url><loc>'+re.escape(url)+r'</loc>.*?</url>\n?', '',result,flags=re.S)
    if result!=xml:
        sm.write_text(result,encoding='utf-8')
    return [path for path,active in change.items() if active]

if __name__=='__main__':
    print(construire(Path(__file__).resolve().parents[2]))
