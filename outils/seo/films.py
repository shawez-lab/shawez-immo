"""Les films de biens actifs. Chapitres relus sur les masters du 13 décembre 2026."""
from pathlib import Path
import json
import re
from html import escape
from urllib.parse import urlsplit
if __package__:
    from .dates_films import ajuster
    from .sitemap_videos import videos, secondes, miniature
else:
    from dates_films import ajuster
    from sitemap_videos import videos, secondes, miniature

ROOT = Path(__file__).resolve().parents[2]
SITE = 'https://shawez-immo.com'
SON = json.loads((Path(__file__).parent/'films-texte.json').read_text(encoding='utf-8'))
# Chaque libellé décrit le plan que l'on trouve à la seconde indiquée.
FILMS = {
 '438': ('Un château à Saint-Gervais-en-Vallière', 'À Saint-Gervais-en-Vallière, une allée traverse le parc jusqu’à l’entrée du château. La vue aérienne situe la façade par rapport au bassin. À l’intérieur, la visite se poursuit dans la cuisine au sol en damier.', [(2,'Le bassin et la statue'),(10,'L’allée vue du ciel'),(15,'L’entrée du château'),(23,'La cuisine au sol en damier')]),
 '527': ('Un hôtel particulier à Beaune', 'À Beaune, une galerie en bois surplombe la cour de cet hôtel particulier de 360 m². Après les arcades et le jardin, la visite se poursuit dans la cuisine puis dans le salon, devant la cheminée.', [(26,'La galerie et les arcades'),(29,'Le jardin intérieur'),(52,'La cuisine'),(64,'La cheminée du salon')]),
 '469': ('Une maison de 90 m² à Neuilly-Crimolois', 'Dans cette maison de 90 m² à Neuilly-Crimolois, le salon et la salle à manger se trouvent dans le prolongement l’un de l’autre. Après les chambres, une vue en hauteur montre la façade côté jardin.', [(2,'Le salon'),(11,'La salle à manger'),(19,'Une chambre'),(27,'La façade côté jardin')]),
 '483': ('Un loft de 42 m² avec sauna à Dijon', 'Dans ce loft de 42 m² à Dijon, le comptoir sépare la cuisine verte du coin nuit. À la fin de la visite, on découvre le sauna en bois et la baignoire à jets.', [(2,'La cuisine verte'),(7,'Le comptoir'),(16,'Le coin nuit'),(22,'Le sauna'),(25,'La baignoire à jets')]),
 '441': ('Une maison avec terrasse à Plombières-lès-Dijon', 'À Plombières-lès-Dijon, la terrasse de cette maison se trouve au-dessus du garage. La vidéo montre le plan de travail de la cuisine puis les baies vitrées qui donnent sur la terrasse.', [(2,'La façade et le garage'),(12,'Le plan de travail de la cuisine'),(18,'La terrasse et les baies vitrées')]),
 '535': ('Une maison de six pièces à Dijon', 'À Dijon, la visite de cette maison de six pièces commence par le séjour sur parquet. Un couloir dessert plusieurs chambres. Les derniers plans montrent la cuisine avec ses placards en bois.', [(5,'Le séjour sur parquet'),(14,'La douche vitrée'),(22,'Une chambre sur parquet'),(38,'Les placards en bois de la cuisine')]),
 '525': ('Une maison de neuf pièces à Neuilly-Crimolois', 'À Neuilly-Crimolois, une table prend place sous la terrasse couverte, le long de la baie vitrée. La visite passe par le séjour, les chambres et le dressing avant de revenir dans la cuisine avec îlot central.', [(3,'La terrasse couverte'),(9,'Le séjour'),(19,'Le dressing'),(35,'L’îlot de la cuisine')]),
 '520': ('Appartement à Chevigny-Saint-Sauveur', 'Cet appartement de 61 m² à Chevigny-Saint-Sauveur dispose d’une terrasse couverte. La vidéo montre la cuisine aménagée en U, la table du séjour et le salon de jardin sous la terrasse couverte.', [(6,'La cuisine en U'),(11,'La terrasse couverte'),(15,'Le coin repas'),(22,'Le salon de jardin')]),
 '519': ('Appartement avec deux balcons à Dijon', 'Un balcon donne sur les arbres et l’autre sur la rue. Dans les dernières secondes, les deux vues apparaissent côte à côte pour comparer les perspectives depuis ce quatre-pièces à Dijon.', [(9,'La cuisine'),(20,'Le balcon côté arbres'),(27,'Le balcon côté rue'),(34,'Les deux vues côte à côte')]),
 '501': ('Appartement de trois pièces à Dijon', 'Le séjour de cet appartement à Dijon donne sur un balcon côté rue. Après la cuisine et la chambre, la visite montre la pièce aménagée en bureau, avec une table devant la fenêtre.', [(3,'Le séjour'),(6,'La vue du balcon'),(13,'La cuisine'),(19,'La chambre'),(24,'Le bureau devant la fenêtre')]),
 '506': ('Une maison de 84 m² avec jardin à Dijon', 'À Dijon, la visite de cette maison de 84 m² commence par les marches de l’entrée. Après le séjour et la chambre avec un lit en hauteur, la vidéo montre le jardin et son coin repas.', [(1,'Les marches de l’entrée'),(4,'Le séjour'),(7,'La chambre avec bureau'),(17,'Le jardin')]),
 '461': ('Le studio Marrakech à Dijon', 'Dans le studio Marrakech à Dijon, la kitchenette fait face au lit. Un écran de projection se déroule devant les rangements de la cuisine. La baie vitrée apparaît dans la dernière partie de la visite.', [(2,'La kitchenette'),(6,'Le lit et la salle d’eau'),(10,'L’écran de projection'),(23,'La baie vitrée')]),
 '461bali': ('Le studio Bali à Dijon', 'Dans le studio Bali à Dijon, le lit, la kitchenette et le coin repas occupent la même pièce. La vidéo se termine devant le meuble en bois et le miroir rond.', [(1,'Le lit'),(2,'La kitchenette et la table'),(4,'Le meuble et le miroir rond')]),
 '403': ('Un terrain de 375 m² à Arceau', 'Shawez Ali présente un terrain à bâtir de 375 m² à Arceau. La superficie apparaît à l’écran à mi-parcours. La fiche du bien donne les caractéristiques de la parcelle et son prix.', [(1,'La présentation du terrain'),(5,'La surface de la parcelle')]),
}
COLLECTION = json.loads(Path(__file__).with_name('collection-films.json').read_text(encoding='utf-8'))
DEBUT, FIN = '<!-- films-actifs -->','<!-- /films-actifs -->'
def bloc(t):
    return DEBUT+t+FIN if t else ''
def sans_bloc(s):
    return re.sub(re.escape(DEBUT)+'.*?'+re.escape(FIN),'',s,flags=re.S)
def sauver(p,s):
    if not p.exists() or p.read_text(encoding='utf-8') != s:
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(s,encoding='utf-8')

def titre_visite(ref, fiche, variante=None):
    """Associer uniquement un prix public disponible, recalculé avec l’annonce."""
    titre=variante or FILMS[ref][0]
    for bloc in re.findall(r'<script type="application/ld\+json">(.*?)</script>',fiche,re.S):
        doc=json.loads(bloc)
        for entite in doc.get('@graph',[doc]) if isinstance(doc,dict) else doc:
            if entite.get('@type')!='RealEstateListing':
                continue
            offre=entite.get('offers',{})
            if offre.get('availability')!='https://schema.org/InStock':
                return titre
            prix=offre.get('price')
            if offre.get('priceCurrency')=='EUR' and isinstance(prix,(int,float)) and prix>0 and int(prix)==prix:
                montant=f'{int(prix):,}'.replace(',', '\u202f')
                return titre+' · '+montant+' €'
    return titre

def titre_page(ref, titre):
    """Le prix provient exclusivement de titre_visite et reste lié à la fiche."""
    sujet, sep, prix = titre.rpartition(' · ')
    if sep and prix.endswith(' €'):
        court = re.sub(r'^(?:Un |Une |Le )', '', sujet)
        court = court[0].upper() + court[1:]
        court = court.replace('de neuf pièces', '9 pièces').replace('de six pièces', '6 pièces')
        court = court.replace('visite en anglais', 'en anglais')
        # Conserver la commune et distinguer les secondes visites du même bien.
        court = {
            '441': 'Maison à Plombières-lès-Dijon',
            'maison-525': 'Maison à Neuilly-Crimolois, dressing',
            'loft-483': 'Loft à Dijon, baignoire et cheminée',
        }.get(ref, court)
        libelle = court + sep + prix
        return ('Vidéo · ' + libelle) if len(libelle) <= 51 else libelle
    if titre.endswith('?'):
        return 'Vidéo · ' + titre
    libelle = titre + ' en vidéo'
    return libelle + ' | Shawez Ali' if len(libelle + ' | Shawez Ali') < 60 else libelle


def page(modele,slug,ref,player,v,edition=None,actifs=None,fiche=''):
    if edition:
        titre,desc,cues = edition['titre'],edition['description'],edition['reperes']
    else:
        titre,desc,cues = FILMS[ref]
    chemin = '/videos/'+slug+'/'
    bien = '/biens/'+slug+'/'
    cta = 'Voir l’annonce et le prix'
    if edition:
        bien,cta = edition['lien']
        # Un bien retiré depuis la date de tournage ne doit pas laisser de lien mort.
        if bien.startswith(('/videos/','/biens/')) and not any(bien.endswith('/'+x+'/') for x in (actifs or ())):
            bien,cta = '/biens-a-vendre-dijon/', 'Voir les biens disponibles'
    url = SITE+chemin
    if fiche:
        titre=titre_visite(ref,fiche,titre)
        if not edition and not titre.endswith(' €'):
            cta = 'Voir la fiche du bien'
    nom = titre_page(ref, titre)
    duree = secondes(v['duration'])
    poster = miniature(v['thumbnailUrl'])
    graphe = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',modele,re.S)[1])
    site = [x for x in graphe['@graph'] if x['@type'] in ('WebSite','Person','RealEstateAgent')]
    items = [('Accueil','/'),('Films de visite','/videos-immobilier-dijon/'),(titre,chemin)]
    fil = {'@type':'BreadcrumbList','@id':url+'#fil','itemListElement':[
        {'@type':'ListItem','position':i,'name':k,'item':SITE+p} for i,(k,p) in enumerate(items,1)]}
    doc = {'@type':'WebPage','@id':url+'#page','url':url,'name':nom,'inLanguage':'fr-FR','description':desc,
        'isPartOf':{'@id':SITE+'/#site'},'breadcrumb':{'@id':url+'#fil'},'mainEntity':{'@id':url+'#film'}}
    video = dict(v, name=titre, description=desc, url=url, inLanguage='fr-FR',
                 **{'@id':url+'#film','mainEntityOfPage':{'@id':url+'#page'}})
    if duree >= 30:
        if not (0 <= cues[0][0] and all(a[0] < b[0] for a,b in zip(cues,cues[1:])) and cues[-1][0] < duree):
            raise ValueError(f'Repères incohérents pour la visite {ref}')
        video['hasPart'] = [
            {'@type':'Clip', 'name':label, 'startOffset':t,
             'endOffset':cues[i+1][0] if i+1<len(cues) else duree, 'url':f'{url}?t={t}#visite-film'}
            for i,(t,label) in enumerate(cues)
        ]
    s = modele
    s = s.replace('/videos/longere-en-pierre',chemin.rstrip('/'))
    s = s.replace(re.search('<title>(.*?)</title>',s)[1],escape(nom))
    s = s.replace(re.search('<meta name="description" content="(.*?)"',s)[1],escape(desc))
    s = s.replace(SITE+'/longere-pierre-cour-poster.webp?v=5',poster).replace('property="og:type" content="website"','property="og:type" content="video.other"')
    player = player.replace('class="sa-film bf-video"','class="sa-film sa-ecran"').replace('id="bf-v"','id="visite-film"').replace('preload="metadata"','preload="none"')
    audio=SON.get(ref,{})
    if edition:
        legende=''
        if not fiche and edition['categorie'] in ('Visites','Commerces') and ref!='v7':
            legende='<p class="sa-muet">Film d’archive. La disponibilité et le prix du bien ont pu changer depuis le tournage.</p>'
        if ref in ('v10','v14','v32','v36'):
            legende='<p class="sa-muet">Les chiffres et les exemples sont ceux du film à la date du tournage. Pour les prix actuels, consultez les ventes enregistrées dans la commune.</p>'
        if ref=='v18':
            # L'ancien montant est incrusté dans le fichier, y compris en plein écran.
            legende='<p class="sa-muet">Film d’archive. Les conditions de vente ont changé depuis le tournage.</p>'
            repere=('<span style="position:absolute;inset:0 0 auto;z-index:2;pointer-events:none;'
                    'padding:.45rem .2rem;text-align:center;background:#34161ff2;color:#fff;'
                    'font:600 .78rem/1.3 var(--sans)">Archive · ancien prix</span>')
            player=player.replace('</video>', '</video>'+repere,1)
        if edition.get('extrait'):
            legende+='<details class="sa-verbatim"><summary>Extrait de la transcription</summary><p>'+escape(edition['extrait'])+'</p></details>'
        if edition.get('transcription'):
            assert not edition.get('extrait')
            video['transcript']=edition['transcription']
            vtt=edition.get('piste')
            langue=edition.get('langue','fr')
            if vtt:
                if not re.fullmatch(r'/assets/maison/[a-z0-9-]+\.vtt',vtt) or langue not in ('fr','en'):
                    raise ValueError(f'Piste non valide pour {ref}')
                label='Anglais' if langue=='en' else 'Français'
                player=player.replace('</video>',f'<track kind="captions" srclang="{langue}" label="{label}" src="{vtt}"></video>',1)
                video['caption']={'@type':'MediaObject','contentUrl':SITE+vtt,'encodingFormat':'text/vtt','inLanguage':langue}
            titre_texte='Transcription en anglais' if langue=='en' else 'Transcription'
            if edition.get('partiel'):
                titre_texte='Transcription partielle' if ref in ('v4','equipe-v1') else 'Transcription des passages audibles'
                # Certains extraits sont omis ou inaudibles. Pas de verbatim intégral dans le balisage.
                video.pop('transcript',None)
            legende+=f'<details class="sa-verbatim"><summary>{titre_texte}</summary><p lang="{langue}">'+escape(edition['transcription'])+'</p></details>'
        if edition.get('muet'):
            note=('Version muette. Les sous-titres reprennent les paroles du film original.' if ref in ('loft-483','photo-cuisine')
                  else 'Film muet. Les sous-titres reprennent les textes à l’écran.')
            precision=' Le prix et la disponibilité sont à vérifier sur la fiche du bien.' if ref!='photo-cuisine' else ''
            legende='<p class="sa-muet">'+note+precision+'</p>'+legende
            player=player.replace('<video controls ', '<video data-sans-son ',1).replace('<track kind="captions"', '<track default kind="captions"',1)
            code=edition.get('reel','')
            if not re.fullmatch(r'[A-Za-z0-9_-]{11}',code):
                raise ValueError('Référence de publication non valide')
            retour_reel=(f'<a class="sa-instagram" target="_blank" rel="noopener noreferrer" aria-label="Voir le montage original sur Instagram" href="https://www.instagram.com/reel/{code}/">'
                         '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" width="20" height="20">'
                         '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.3"/><circle cx="17.5" cy="6.5" r=".65"/></svg></a>')
            player=player.replace('</video>','</video>'+retour_reel,1)
        if ref=='photo-cuisine':
            legende+='<p><a class="link" href="/videos/choisir-premiere-photo-annonce/">Choisir la première photo de son annonce</a></p>'
        if ref=='v21':
            legende+='<p class="sa-muet">Bande musicale sans commentaire de visite.</p>'
        if ref=='v22':
            legende+='<p class="sa-muet">Film sans commentaire de visite. Les repères décrivent les images.</p>'
            legende+='<p>Vous vendez aussi dans le centre ? Consultez les <a class="link" href="/estimation-immobiliere-dijon/centre-ville/#ventes"><u>ventes du quartier</u></a> ou <a class="link" href="/estimation-immobiliere-dijon/"><u>faites estimer votre appartement à Dijon</u></a>.</p>'
        if ref=='v6':
            legende+='<p>Vous préparez une vente à Dijon ? <a class="link" href="/estimation-immobiliere-dijon/"><u>Demandez une estimation à domicile</u></a> pour obtenir un avis de valeur écrit.</p>'
    elif audio['type']=='parole':
        transcription=audio['texte']
        player=player.replace('</video>','<track kind="captions" srclang="fr" label="Français" src="/assets/maison/neuilly-469.vtt" default></video>')
        legende='<details class="sa-verbatim"><summary>Transcription de la visite</summary><p>'+escape(transcription)+'</p></details>'
        video['caption']={'@type':'MediaObject','contentUrl':SITE+'/assets/maison/neuilly-469.vtt',
                          'encodingFormat':'text/vtt','inLanguage':'fr'}
        video['transcript']=transcription
    else:
        note='Film sans bande-son.' if audio['type']=='muet' else 'Bande musicale sans commentaire de visite.'
        legende='<p class="sa-muet">'+note+' Les repères décrivent les images.</p>'
    player=re.sub(r'(<video\b[^>]*? aria-label=")[^"]*"',lambda m: m[1]+escape(titre)+'"',player,count=1)
    video['publisher']={'@id': SITE+'/#gravelin'}
    ajuster(video)
    if edition:
        video['inLanguage']=edition.get('langue','fr-FR')
        for dimension, cle in [('width','largeur'),('height','hauteur')]:
            video[dimension]={'@type':'QuantitativeValue','value':edition[cle],'unitText':'px'}
    ld = json.dumps({'@context':'https://schema.org','@graph':site+[doc,fil,video]},ensure_ascii=False).replace('</','<\\/')
    s = re.sub(r'(<script type="application/ld\+json">).*?(</script>)',lambda m:m[1]+ld+m[2],s,1,re.S)
    w,h = re.search(r'width="(\d+)" height="(\d+)"',player).groups()
    liste = ''.join(f'<li><a href="?t={t}#visite-film" data-debut="{t}"><time datetime="PT{t}S">{t//60:02d}:{t%60:02d}</time>{escape(c)}</a></li>' for t,c in cues)
    if edition and edition.get('langue')=='en':
        legende=legende.replace('<summary>Extrait de la transcription</summary><p>', '<summary>Extrait de la transcription anglaise</summary><p lang="en">')
    # Date de mise à disposition du film, indépendante de la vente et du tournage.
    jour=video['uploadDate'][:10]
    an,mois,num=jour.split('-')
    mois_fr=('janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre')
    libelle=f"{int(num)} {mois_fr[int(mois)-1]} {an}"
    origine=f'Vidéo publiée le <time datetime="{jour}">{libelle}</time>.'
    if fiche and titre.endswith(' €'):
        origine+=f' Prix affiché sur <a class="link" href="{bien}">la fiche du bien</a>.'
    retour = ('/videos-immobilier-dijon/#collection','Tous les films') if edition else ('/videos-immobilier-dijon/#visites','Les films de visite')
    contenu = f'''<main id="main">
<section class="route sa-cinema" data-route="{chemin}" aria-labelledby="titre-film">
<div class="sa-copie">
  <div class="sa-ecrin" style="--format:{int(w)/int(h):.5f}">{player}</div>
  <div class="sa-cartel">
    <a class="sa-retour" href="{retour[0]}">← {retour[1]}</a>
    <h1 id="titre-film">{escape(titre)}</h1>
    <p>{escape(desc)}</p>
    <p class="sa-muet" data-origine-film>{origine}</p>
    <ol aria-label="Aller à un moment du film">{liste}</ol>
    {legende}<a class="sa-voir" href="{bien}">{escape(cta)} <span aria-hidden="true">→</span></a>
    <p data-film-direct><a href="{escape(urlsplit(video['contentUrl']).path)}">Ouvrir directement la vidéo (MP4)</a></p>
  </div>
</div>
</section>
</main>'''
    return re.sub(r'<main id="main">.*?</main>',lambda _:contenu,s,1,re.S)

def construire(*, fiches_seules=False):
    """En génération des biens seuls, relier uniquement les films déjà publiés et concordants."""
    catalogue=(ROOT/'biens-a-vendre-dijon/index.html').read_text(encoding='utf-8')
    slugs={s.split('-')[0]:s for s in re.findall(r'href="/biens/([^/]+)/"',catalogue)}
    modele=(ROOT/'videos/longere-en-pierre/index.html').read_text(encoding='utf-8')
    sm=ROOT/'sitemap.xml'
    plan=sm.read_text(encoding='utf-8')
    liens={}
    for ref, (titre,_,cues) in FILMS.items():
        slug=slugs.get(ref)
        if not slug: continue
        fiche=ROOT/'biens'/slug/'index.html'
        texte=sans_bloc(fiche.read_text(encoding='utf-8'))
        extract=re.search(r'<div class="sa-film bf-video">.*?</div>',texte,re.S)
        if not extract: continue
        source=re.search(r'<video\b[^>]*? src="([^"]+)"',extract[0])[1]
        video=next((v for v in videos(texte) if urlsplit(v['contentUrl']).path==source),None)
        if not video or secondes(video['duration']) <= cues[-1][0]: continue
        cible='/videos/'+slug+'/'
        sortie=ROOT/'videos'/slug/'index.html'
        if fiches_seules:
            if not sortie.is_file() or SITE+cible+'<' not in plan or 'noindex' in texte:
                continue
            visite = sortie.read_text(encoding='utf-8')
            if 'noindex' in visite or not any(
                    v['contentUrl'] == video['contentUrl'] and v.get('duration') == video.get('duration')
                    for v in videos(visite)):
                continue
        else:
            sauver(sortie,page(modele,slug,ref,extract[0],video,fiche=texte))
        action=bloc(f'<a class="sa-reperes" href="{cible}">Le film et ses repères <span aria-hidden="true">↗</span></a>')
        if ref=='469' and SON[ref]['type']=='parole':
            # Les marqueurs retirent ces ajouts avant de régénérer le lecteur de visite.
            piste=bloc('<track kind="captions" srclang="fr" label="Français" src="/assets/maison/neuilly-469.vtt" default>')
            texte=texte.replace(extract[0],extract[0].replace('</video>',piste+'</video>',1),1)
            action+=bloc('<details class="sa-verbatim" data-texte-visite>'
                         '<summary>Transcription de la visite</summary><p lang="fr">'
                         +escape(SON[ref]['texte'])+'</p></details>')
        variantes={'483':('loft-483','36 s'), '525':('maison-525','18 s')}
        if ref in variantes:
            cle,temps=variantes[ref]
            autre=COLLECTION[cle]
            if autre['lien'][0]!='/biens/'+slug+'/':
                raise ValueError('Incohérence entre le montage et sa galerie')
            # Le deuxième film a sa propre page. Il ne consomme aucun octet vidéo
            # avant que le visiteur le choisisse dans la galerie de l’annonce.
            version=bloc(f'<a href="/videos/{autre["slug"]}/" aria-label="{escape(autre["titre"])} · {temps}" '
                         'style="position:absolute;top:8px;left:8px;z-index:3;display:grid;place-items:center;'
                         'min-height:44px;padding:0 .7rem;border-radius:22px;background:#1a0d13e8;color:#fff;'
                         f'font:600 .78rem/1.2 var(--sans);text-decoration:none">Autre visite · {temps} ↗</a>')
            texte=texte.replace(extract[0],extract[0].replace('</video>','</video>'+version,1),1)
        if ref=='527':
            # Deux montages du même bien. Charger le second seulement sur demande.
            version=bloc('<a lang="en" href="/videos/beaune-hotel-particulier-anglais/" '
                         'style="position:absolute;top:8px;left:8px;z-index:3;display:grid;place-items:center;'
                         'min-height:44px;padding:0 .7rem;border-radius:22px;background:#1a0d13d9;color:#fff;'
                         'font:600 .78rem/1.2 var(--sans);text-decoration:none">English tour ↗</a>')
            texte=texte.replace(extract[0],extract[0].replace('</video>','</video>'+version,1),1)
        cible_fiche = '</div><dl class="bf-keys">'
        if texte.count(cible_fiche) != 1:
            raise ValueError(f'Emplacement du lien vidéo absent pour {ref}')
        if '<!--prestige-links-->' in texte:
            action = action.replace('class="sa-reperes"', 'class="sa-reperes" style="display:flex;width:fit-content"')
        rendu = texte.replace(cible_fiche,action+cible_fiche,1)
        if fiches_seules:
            if __package__:
                from ..marque import appliquer
            else:
                from marque import appliquer
            for url in re.findall(r'href="(/videos/[^"/]+/)"', rendu):
                if SITE+url+'<' not in plan or not (ROOT / url[1:] / 'index.html').is_file():
                    raise ValueError(f'Page de visite absente pour {ref}')
            rendu = appliquer(rendu, fiche.relative_to(ROOT).as_posix())
        sauver(fiche,rendu)
        if SITE+cible+'<' not in plan:
            plan=plan.replace('</urlset>',f'  <url><loc>{SITE+cible}</loc><lastmod>2026-12-13</lastmod></url>\n</urlset>')
        liens[ref]=(titre_visite(ref,texte),cible,secondes(video['duration']))
    if fiches_seules:
        return liens
    films_archives={}
    for cle,edition in COLLECTION.items():
        slug=edition['slug']
        source=edition['fichier']
        w,h=edition['largeur'],edition['hauteur']
        titre=edition['titre']
        affiche=edition['image']
        video={'@type':'VideoObject','contentUrl':SITE+source,'thumbnailUrl':[SITE+affiche]}
        if not ajuster(video):
            raise ValueError(f'Pas de date ou de durée vérifiée pour {source}')
        assert re.fullmatch(r'[a-z][a-z0-9-]+',slug) and slug not in films_archives
        lecteur=(f'<div class="sa-film sa-ecran"><video controls id="visite-film" poster="{escape(affiche)}" '
                 f'width="{w}" height="{h}" muted autoplay playsinline loop preload="metadata" disablepictureinpicture '
                 f'aria-label="{escape(titre)}" src="{escape(source)}"></video></div>')
        cible='/videos/'+slug+'/'
        # Rattacher le montant des variantes aux mêmes annonces que la visite
        # principale. Jamais de prix actuel sur une archive ou sur un tournage.
        contenu=''
        if cle in ('beaune-en','loft-483','maison-525'):
            lien=edition['lien'][0]
            lot=next((k for k,s in slugs.items() if lien=='/biens/'+s+'/'),None)
            if lot in liens:
                contenu=(ROOT/'biens'/slugs[lot]/'index.html').read_text(encoding='utf-8')
        sauver(ROOT/'videos'/slug/'index.html',page(modele,slug,cle,lecteur,video,edition,slugs.values(),contenu))
        if contenu:
            edition=dict(edition,titre=titre_visite(cle,contenu,titre))
        if SITE+cible+'<' not in plan:
            plan=plan.replace('</urlset>',f'  <url><loc>{SITE+cible}</loc><lastmod>2026-12-13</lastmod></url>\n</urlset>')
        films_archives[slug]=(edition,cible,secondes(video['duration']))
    # Une visite sortie du catalogue ne doit jamais laisser de lien d'annonce périmé.
    for p in (ROOT/'videos').glob('*/index.html'):
        if not re.match(r'^\d',p.parent.name) or any('/videos/'+p.parent.name+'/'==x[1] for x in liens.values()): continue
        if 'class="route sa-cinema"' not in p.read_text(encoding='utf-8'): continue
        ancien=SITE+'/videos/'+p.parent.name+'/'
        plan=re.sub(r' *<url><loc>'+re.escape(ancien)+r'</loc>.*?</url>\n?', '',plan)
        sauver(p,'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Visite retirée | Shawez Ali</title></head><body><main><p>Cette visite a été retirée du catalogue.</p><a href="/videos-immobilier-dijon/">Découvrir les visites en cours</a></main></body></html>')
    # La génération des annonces replace ces URLs en queue de plan. Garder le
    # même ordre au premier ajout pour laisser le prochain cycle sans différence.
    biens=re.findall(r'  <url><loc>https://shawez-immo\.com/biens/[^<]*</loc>.*?</url>\n',plan)
    if biens:
        for entree in biens:
            plan=plan.replace(entree,'',1)
        plan=plan.replace('</urlset>',''.join(biens)+'</urlset>')
    sauver(sm,plan)
    liste=ROOT/'videos-immobilier-dijon/index.html'
    s=sans_bloc(liste.read_text(encoding='utf-8'))
    contenu=''.join(f'<li><a href="{cible}"><span>{escape(titre)}</span><time datetime="PT{d}S">{d//60}:{d%60:02d}</time></a></li>' for titre,cible,d in liens.values())
    repertoire='<section class="sa-index" id="visites"><h2>Choisir une visite filmée</h2><ul>'+contenu+'</ul></section>' if contenu else ''
    repere='<!-- collection-video -->'
    if s.count(repere)!=1:
        raise ValueError('Emplacement de la collection vidéo introuvable')
    for categorie,nom in [('Conseils','Acheter et vendre'),('Visites','Appartements et maisons'),('Commerces','Commerces et hôtellerie'),('Coulisses','Les coulisses du tournage')]:
        cartes=[]
        for f,cible,d in films_archives.values():
            if f['categorie']!=categorie: continue
            cartes.append(f'<li><a href="{cible}"><img loading="lazy" decoding="async" width="72" height="96" alt="" src="{f["image"]}"><span>{escape(f["titre"])}</span><time datetime="PT{d}S">{d//60}:{d%60:02d}</time></a></li>')
        if cartes:
            ancre=' id="collection"' if categorie=='Conseils' else ''
            repertoire+=f'<section class="sa-index sa-selection"{ancre}><h2>{nom}</h2><ul>{"".join(cartes)}</ul></section>'
    # Les vidéos sont décrites sur leurs pages de lecture. La galerie renvoie à ces pages.
    def schema(m):
        objet=json.loads(m[2])
        graphe=objet['@graph']
        liste=next(x for x in graphe if x['@type']=='ItemList')
        films=[(n,u) for n,u,_ in liens.values()]+[('Une longère en pierre','/videos/longere-en-pierre/')]
        films.extend((f['titre'],u) for f,u,_ in films_archives.values())
        liste.update(name='Visites et conseils en vidéo',itemListElement=[{'@type':'ListItem','position':i,'name':n,'url':SITE+u} for i,(n,u) in enumerate(films,1)])
        return m[1]+json.dumps(objet,ensure_ascii=False).replace('</','<\\/')+m[3]
    s=re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)',schema,s,1,re.S)
    sauver(liste,s.replace(repere,bloc(repertoire)+repere,1))
    return liens

if __name__=='__main__':
    print(len(construire()),'films de visite')
