"""Révision de quatre guides. Le texte source est contrôlé avant remplacement."""
from pathlib import Path
import hashlib, html, json, re

SOURCE='https://www.immobilier.notaires.fr/documents/NotesImmobili%C3%A8res/note_de_conjoncture_ndeg60_juillet_2023-20230727.pdf#page=4'
FR='conseils-vendeurs/acheteurs-etrangers-chiffres-cles/index.html'
EN='en/foreign-buyers-in-france-key-figures/index.html'
VF='conseils-vendeurs/visiter-un-bien-a-distance-video/index.html'
VE='en/buying-property-in-france-from-abroad/index.html'
DONNEES={
FR:(
'En France métropolitaine, les acquéreurs étrangers résidant hors de France ont réalisé 1,8 % des transactions de logements anciens en 2022, selon les Notaires de France.',
'Quelle part des ventes de logements anciens revient aux acheteurs étrangers non résidents ? Comprendre les données notariales et leurs limites en Bourgogne.',
'Un ressortissant belge installé à Dijon et un ressortissant belge vivant à Bruxelles ont la même nationalité. Seul le second relève ici de la catégorie des acquéreurs étrangers non résidents.',
[
('part','À quelles ventes le chiffre se rapporte-t-il ?', 'Le taux de 1,8 % porte sur les ventes de logements anciens en France métropolitaine. La note des notaires publiée en juillet 2023 décrit les achats de 2022. Elle ne donne pas une estimation du marché actuel de Dijon.'),
('qui','Comment lire les chiffres par pays ?', 'Parmi les achats de ce groupe en 2022, les acquéreurs belges représentent 19 % et les Britanniques 17 %. Cette fois, le calcul porte uniquement sur les achats des étrangers vivant hors de France.'),
('budgets','Que peut-on déduire du budget ?', 'La répartition des achats par nationalité ne renseigne pas sur le financement d’un acquéreur. Pour examiner une offre, distinguez le prix proposé, le recours à un prêt et le calendrier souhaité.'),
('bourgogne','Comment situer un bien en Bourgogne ?', 'Pour une maison de village, comparez les ventes de maisons proches par la surface, le terrain et l’état du bâti. Pour un appartement à Dijon, vérifiez aussi l’étage, la présence d’un ascenseur et les annexes. Voir le guide pour <a class="link" href="/conseils-vendeurs/pourquoi-les-etrangers-achetent-en-bourgogne/">présenter une maison de Bourgogne à distance</a>.'),
('vendeur','Quels documents préparer pour la visite ?', 'Rapprochez le plan des photographies et précisez quels bâtiments sont inclus dans la vente. Pour une visite en direct, notez les accès et les pièces que l’acheteur souhaite revoir.'),
('sources','Source et période',f'<a class="link" href="{SOURCE}">Notaires de France, note de conjoncture immobilière 60, juillet 2023, page 4</a>. Les données proviennent des bases BIEN et Perval.')],
[('Un acheteur étranger habite-t-il nécessairement à l’étranger ?', 'Non. La nationalité et le pays de résidence sont deux informations distinctes.'),
('Les achats belges représentent-ils 19 % du marché français ?', 'Non. Cette proportion concerne uniquement les achats de logements anciens par des étrangers non résidents en France métropolitaine en 2022.'),
('Ces chiffres permettent-ils de fixer un prix à Beaune ?', 'Pour fixer un prix à Beaune, recherchez des ventes récentes de biens comparables dans le secteur et vérifiez leurs caractéristiques.')]),
EN:(
'Foreign nationals living outside France accounted for 1.8% of purchases of existing homes in metropolitan France in 2022. This guide explains what that figure can tell you about buying in Burgundy.',
'Read the French notaries’ figures for overseas buyers and compare local sales before setting a budget for a home in Burgundy.',
'The year matters. The French notaries published these figures in July 2023 using transactions from 2022. They provide a historical reference for readers planning a purchase in 2026.',
[
('share','Who is included in the figures?', 'A Belgian national living in Brussels and one living in Dijon have the same nationality. Only the buyer based in Brussels belongs to the group of foreign buyers resident outside France.'),
('who','How do the nationalities compare?', 'In 2022, Belgian buyers accounted for 19% of purchases within that group and British buyers for 17%. The percentages refer to purchases of existing homes in metropolitan France. See the <a class="link" href="/en/who-buys-property-in-france-by-nationality/">guide to buyer nationalities</a>.'),
('budgets','How should you set your budget?', 'Start with recent sales near the property. Check whether each price includes a garage, outbuildings or several plots. Then allow for the work you plan to do. Learn <a class="link" href="/en/real-sale-prices-france-dvf/">how to check recorded sale prices</a>.'),
('where','How local are the figures?', 'An average for metropolitan France cannot tell you how many overseas buyers are looking in a particular village. For regional context, see <a class="link" href="/en/where-foreigners-buy-in-france/">where foreign buyers purchase homes in France</a>.'),
('burgundy','Comparing homes in Burgundy', 'In Dijon, check the floor, lift access and the building’s shared costs. For a village house near Beaune, mark the land and outbuildings on the plan before comparing asking prices.'),
('sources','Source and coverage',f'<a class="link" href="{SOURCE}">Notaires de France, property market report 60, July 2023, page 4</a>. The figures come from the BIEN and Perval databases.')],
[('Does the 1.8% figure include foreign nationals who live in France?', 'No. It covers purchases by foreign nationals living outside France.'),
('Is the Belgian share a percentage of all French sales?', 'No. The 19% share refers to the group of foreign non-resident buyers of existing homes in metropolitan France in 2022.'),
('Can I use a national percentage to estimate a home in Dijon?', 'Look for comparable sales in the neighbourhood and check the size, condition and features of each property.')]),
VF:(
'Pour visiter un bien à distance, repérez les pièces sur le plan, demandez à revoir les accès en direct et comparez les images avec les documents disponibles.',
'Préparez une visite immobilière à distance en Bourgogne. Repérez les accès, demandez les vues manquantes et vérifiez les documents du bien.',
'Pour une maison avec dépendances, notez le trajet entre le portail, la cuisine et les bâtiments annexes. Pour un appartement, partez de l’entrée de l’immeuble et suivez le chemin jusqu’au logement.',
[('film','1. Les images disponibles', 'Lorsque la fiche contient un film, regardez-le avec le plan du logement. Si une pièce ou un passage manque, ajoutez-le à la liste des vues à demander. <a class="link" href="/videos-immobilier-dijon/">Les films des biens</a>.'),
('direct','2. La visite en direct', 'Demandez une vue depuis la fenêtre, puis depuis le fond de la pièce. Pour évaluer le passage d’un meuble, faites mesurer la largeur de la porte et celle du palier.'),
('documents','3. Les documents à consulter', 'Demandez les diagnostics disponibles et vérifiez le périmètre des surfaces indiquées. En copropriété, relevez les travaux évoqués dans les procès-verbaux et les charges associées au lot.'),
('limites','Ce qu’une vidéo ne montre pas', 'La vidéo restitue mal certaines nuisances. Une odeur de cave, le bruit à un autre horaire ou l’état d’une partie inaccessible peuvent justifier une vérification sur place.'),
('vendeur','Pour préparer le logement', 'Vérifiez la connexion dans les dépendances et la cave avant le rendez-vous. Si le signal est insuffisant, préparez des photos qui situent les accès.')],
[('Faut-il un film pour organiser une visite à distance ?', 'Des photos et un plan permettent déjà de préparer les questions et les vues à demander en direct.'),
('Comment préparer une visite en vidéo ?', 'Convenez de l’application, de la langue et de l’horaire. Indiquez à l’avance les pièces ou les équipements que vous souhaitez examiner.'),
('Comment vérifier les dimensions ?', 'Demandez les mesures utiles et comparez-les au plan. Un cadrage large peut modifier la perception des volumes.')]),
VE:(
'Before travelling to Burgundy, compare the listing with the floor plan and arrange a live video tour. Ask the notaire which steps can be completed from abroad.',
'Plan a remote viewing in Burgundy, check the documents and ask the notaire about signing arrangements before you travel.',
'Make a list of what you can establish from the documents and what needs a closer look. For a house with a separate garage, for example, ask to see the route from the street to the garage door.',
[('shortlist','Choosing homes to visit', 'If the listing includes a film, use it to identify rooms you want to see again. During a live tour, ask for a view from each window and measurements for any narrow stairs or doors.'),
('offer','Before making an offer', 'Ask for the available surveys and check the property description against the plan. For an apartment, read the recent meeting minutes and flag any proposed work.'),
('money','Planning the purchase budget', 'Separate the purchase price, acquisition costs and renovation estimates. Ask the notaire for the payment schedule and confirm the details directly with the office.'),
('signing','Signing arrangements', 'Tell the notaire where you will be on the proposed signing date. Ask which documents require your presence and whether a power of attorney would be suitable.'),
('after','Collecting the keys', 'Agree who will collect each set of keys. Include the cellar, garage and shared entrances on the checklist and arrange for meter readings.')],
[('Can I organise a viewing if the listing has no film?', 'Ask whether a live call is possible and send a list of the rooms and access points you would like to see.'),
('Can I complete the entire purchase remotely?', 'Ask the notaire to confirm the arrangements for your particular transaction before booking travel.'),
('What should I check in person?', 'Consider a visit to assess smells, noise at different times of day and areas that could not be inspected during the call.')])}
def texte(s):return ' '.join(html.unescape(re.sub('<[^>]*>','',s)).split())
def bloc(s):return s.partition('<div class="article">')[2].partition('<div class="btn-row"')[0]
def empreinte(s):return hashlib.sha256(texte(re.sub('<!--illu-video-->.*?<!--/illu-video-->','',bloc(s),flags=re.S)).encode()).hexdigest()
def appliquer(s,chemin):
    if chemin not in DONNEES:return s
    debut,desc,intro,sections,faq=DONNEES[chemin]
    fr=chemin in (FR,VF)
    ancien=bloc(s)
    if not ancien or empreinte(s)!=ORIGINE[chemin]:return s
    nav=[(cle,h)for cle,h,_ in sections]+[('questions','Questions fréquentes'if fr else 'Frequently asked questions')]
    corps='<details class="toc"><summary>'+('Sommaire'if fr else 'Contents')+'</summary><ol>'+''.join(f'<li><a href="#{cle}">{h}</a></li>'for cle,h in nav)+'</ol></details>\n<p>'+intro+'</p>'
    videos=re.findall(r'<!--illu-video-->.*?<!--/illu-video-->',ancien,re.S)
    for i,(cle,h,paragraphe) in enumerate(sections):
        corps+=f'\n<h2 id="{cle}">{h}</h2><p>{paragraphe}</p>'
        if not i:corps+=''.join(videos)
    corps+='\n<h2 id="questions">'+nav[-1][1]+'</h2><div class="faq" style="max-width:760px;">'+''.join(f'<details><summary>{q}</summary><div class="a"><p>{a}</p></div></details>' for q,a in faq)+'</div>'
    s=s.replace(ancien,'\n'+corps+'\n',1)
    s=re.sub(r'(<p class="lede[^"]*"[^>]*>).*?(</p>)',lambda m:m[1]+html.escape(debut)+m[2],s,count=1,flags=re.S)
    s=re.sub(r'(<meta (?:name|property)="(?:twitter:|og:)?description" content=")[^"]*"',lambda m:m[1]+html.escape(desc)+'"',s)
    def ld(m):
        d=json.loads(m[2])
        for obj in d.get('@graph',[]):
            typ=obj.get('@type')
            if typ=='FAQPage':
                obj['mainEntity']=[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}}for q,a in faq]
            if typ in ('Article','WebPage'):
                obj['description']=desc
                if typ=='Article'and chemin in (FR,EN):obj['citation']=[SOURCE]
                if 'dateModified'in obj:obj['dateModified']='2026-12-13'
        return m[1]+json.dumps(d,ensure_ascii=False).replace('</','<\\/')+m[3]
    return re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)',ld,s,flags=re.S)
ORIGINE={'conseils-vendeurs/acheteurs-etrangers-chiffres-cles/index.html': '91f44f32054307ae95bea09a1d040de10f9a09469e8de8dd537597885395a09d', 'en/foreign-buyers-in-france-key-figures/index.html': '95d90a18bbedd79ed0eba3b5da1409a7175cda79058cf430873d687c970adf7e', 'conseils-vendeurs/visiter-un-bien-a-distance-video/index.html': 'd63f8e24d8dafca5fdc18c96cdad0071f07457e2e1c4dbddb0bcd5cb2a29b746', 'en/buying-property-in-france-from-abroad/index.html': '604927a524fc6e25f4aeac9891946347a955da0e9b1da8bff68955d16a2ede79'}
