"""Relier les lecteurs à la bonne offre, en s'appuyant sur le catalogue publié."""
from pathlib import Path
import re
import unicodedata
from html import escape, unescape

ROOT=Path(__file__).resolve().parents[1]
DEBUT='<!-- offre-locale -->'
FIN='<!-- /offre-locale -->'
PRESTIGE='Châteaux et propriétés à vendre en Bourgogne | Shawez Ali'
TEXTES={
 '438':('Un château à Saint-Gervais-en-Vallière','Depuis le parc, la vue remonte vers les façades. Le parc comporte un étang. La superficie du domaine reste à confirmer sur les documents de propriété.'),
 '527':('Un hôtel particulier de 360 m² à Beaune','Autour de la cour se répartissent trois appartements indépendants et un local professionnel, réunis en monopropriété.'),
 '441':('Une maison d’architecte à Plombières-lès-Dijon','Le film permet de suivre le passage de la pièce de vie à la terrasse.'),
 '509':('Une propriété à Couchey','Deux maisons vendues ensemble et une cave voûtée sur la Côte des vins.')}
def offres(refs):
    source=(ROOT/'biens-a-vendre-dijon/index.html').read_text(encoding='utf-8')
    slugs={s.split('-')[0]:s for s in re.findall(r'href="/biens/([^/]+)/"',source)}
    resultat=''
    for ref in refs:
        if ref not in slugs:continue
        slug=slugs[ref]
        s=(ROOT/'biens'/slug/'index.html').read_text(encoding='utf-8')
        if 'id="bf"' not in s: continue
        titre,description=TEXTES[ref]
        resultat+=f'<h3>{titre}</h3><p>{description} <a class="link" href="/biens/{slug}/">Prix et photos</a>'
        film=ROOT/'videos'/slug/'index.html'
        if film.is_file() and 'class="route sa-cinema"' in film.read_text(encoding='utf-8') and 'id="bf-v"' in s:
            resultat+=f' · <a class="link" href="/videos/{slug}/">Visite en vidéo</a>'
        resultat+='</p>'
    return resultat

def formulations(s):
    for avant,apres in (
        ('Alors, qui est le meilleur agent immobilier à Dijon ?', 'Comment départager deux agents à Dijon ?'),
        ('Qui est le meilleur agent immobilier à Dijon ?', 'Comment choisir son agent immobilier à Dijon ?'),
        ('Le meilleur agent pour vous,', 'L’agent à retenir,'),
        ('le meilleur agent immobilier', 'son agent immobilier'),
        ('Meilleur agent immobilier à Dijon', 'Le choix d’un agent à Dijon'),
        ('le%20meilleur%20agent', 'son%20agent'),
        ('le meilleur point de départ', 'un point de départ naturel'),
        ('un meilleur résultat', 'un résultat plus favorable'),
        ('au meilleur de l’été', 'au cœur de l’été'),
        ('le meilleur mois de l’année', 'le mois le plus rentable de l’année'),
        ('donne souvent un meilleur fil que de commencer par une liste d’adjectifs', 'aide à comprendre la maison dès les premières marches'),
        ('votre bien est montré sous son meilleur jour', 'les images montrent les volumes et la lumière de votre bien'),
        ('L’IA remplacera-t-elle', 'Un logiciel remplacera-t-il'),
        ('L’IA va-t-elle remplacer', 'Un logiciel va-t-il remplacer'),
        ('quelle place il laisse à l’IA', 'ce qu’il choisit d’automatiser'),
        ('Les Estudines est le N°1 des résidences étudiantes, 17 000 logements en exploitation et 120 résidences partout en France', 'Les Estudines exploite des résidences étudiantes en France'),
    ):
        s=s.replace(avant,apres)
    return s

def appliquer(s, chemin):
    s=formulations(s)
    if chemin == 'estimation-immobiliere-dijon/index.html':
        s=s.replace('>Estimer en ligne en 2 min</a>', '>Simuler une fourchette de prix</a>')
        s=s.replace('<p class="estimation-meta">Offert, sans engagement. Aucun compte à créer.</p>',
                    '<p class="estimation-meta">Mon avis de valeur est offert, sans engagement. Le simulateur demande votre e-mail et dépend du nombre de ventes comparables.</p>')
    if chemin in ('index.html','agent-immobilier-dijon/index.html','contact/index.html'):
        s=s.replace('"@type": "RealEstateAgent", "@id": "https://shawez-immo.com/#gravelin"',
                    '"@type": "RealEstateAgent", "additionalType": "https://schema.org/LocalBusiness", "@id": "https://shawez-immo.com/#gravelin"')
    if chemin.startswith('biens/') and 'id="bf"' in s:
        s=re.sub(DEBUT+'.*?'+FIN,'',s,flags=re.S)
        ville=re.search(r'<p class="where">([^<]+?) \(\d{5}\)',s)
        # le prix des logements n'aide pas à choisir un commerce
        if ville and 'data-type="Local ou commerce"' not in s:
            nom=unescape(ville[1])
            slug=unicodedata.normalize('NFKD',nom).encode('ascii','ignore').decode().lower()
            cible='prix-immobilier-'+re.sub('[^a-z0-9]+','-',slug).strip('-')
            if (ROOT/cible/'index.html').is_file():
                note=DEBUT+f'<p><a class="link" href="/{cible}/">Consulter les prix de vente à {escape(nom)}</a></p>'+FIN
                s=re.sub(r'(<h2 id="h-loc">Localisation</h2><p>.*?</p>)',lambda m:m[1]+note,s,1,re.S)
    if chemin.startswith('prix-immobilier-'):
        s=re.sub(DEBUT+'.*?'+FIN,'',s,flags=re.S)
        def visite(m):
            page=ROOT/'videos'/m[1]/'index.html'
            if page.is_file() and 'class="route sa-cinema"' in page.read_text(encoding='utf-8'):
                return m[0]+DEBUT+f' · <a href="/videos/{m[1]}/">Visite filmée</a>'+FIN
            return m[0]
        s=re.sub(r'<a href="/biens/([a-z0-9-]+)/">[^<]+</a>',visite,s)
    if 'Immeuble 360' in s:
        s=re.sub(r'Immeuble 360(?: |&nbsp;|\xa0)m² à Beaune','Hôtel particulier de 360 m² à Beaune',s)
    if chemin=='agent-immobilier-beaune/index.html':
        s=re.sub(DEBUT+'.*?'+FIN,'',s,flags=re.S)
        repere='<h2 id="le-marche-a-beaune">'
        s=s.replace(repere,DEBUT+offres(['527'])+FIN+repere,1)
    if chemin=='chateau-a-vendre-bourgogne/index.html':
        s=s.replace('Châteaux et propriétés de prestige en Côte-d’Or | Shawez Ali',PRESTIGE)
        debut='<h2 id="en-vente">En vente en ce moment</h2>'
        fin='<h2 id="vendre-une-demeure">'
        if debut in s and fin in s:
            s=s[:s.index(debut)]+debut+offres(['438','527','441','509'])+'<p><a class="link" href="/biens-a-vendre-dijon/">Tous les biens à vendre en Bourgogne</a></p>\n        '+s[s.index(fin):]
    if chemin.startswith('conseils-vendeurs/'):
        slug=chemin.split('/')[1]
        choix=None
        if slug=='acheter-fonds-de-commerce-dijon':
            choix=('Quel commerce cherchez-vous à reprendre à Dijon ?','Consultez les fonds proposés à la vente et les conditions d’accès aux dossiers.','Voir les fonds à reprendre','/fonds-de-commerce-a-vendre-dijon/')
        elif slug=='acheter-murs-commerciaux-dijon':
            choix=('Vous cherchez des murs commerciaux à Dijon ?','Local occupé ou libre, précisez le bail et l’usage envisagé avant de visiter.','Explorer les locaux professionnels','/immobilier-professionnel-dijon/')
        elif slug in ('trouver-bon-locataire','louer-appartement-dijon-guide-proprietaire'):
            choix=('Quel loyer demander à Dijon ?','Comparez les loyers du secteur avant de publier votre annonce.','Estimer le loyer','/estimation-loyer-dijon/')
        elif slug.startswith(('acheter-','achat-logement-','acheteur-','visiter-un-bien-','visite-bourgogne-')):
            choix=('Où souhaitez-vous acheter en Bourgogne ?','Filtrez les annonces par commune, budget et surface. Les visites filmées permettent de préparer un déplacement.','Consulter les biens à vendre','/biens-a-vendre-dijon/')
        if choix:
            titre,copie,label,href=choix
            def editer(m):
                a=m[0].replace('aria-label="Votre estimation avec Shawez"','aria-label="Votre projet avec Shawez"')
                a=re.sub(r'(<p class="acq-est-title">).*?(</p>)',lambda x:x[1]+titre+x[2],a)
                a=re.sub(r'(<p class="acq-est-copy">).*?(</p>)',lambda x:x[1]+copie+x[2],a)
                return re.sub(r'(<a class="btn btn-primary" href=")[^"]+">[^<]+',lambda x:x[1]+href+'">'+label+' ',a)
            s=re.sub(r'<aside class="acq-est[^"]*".*?</aside>',editer,s,1,re.S)
    return s
