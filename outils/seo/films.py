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
 '438': ('Un château près de Beaune', 'À Saint-Gervais-en-Vallière, le survol montre la place du château dans son parc. Depuis l’allée, on franchit le seuil pour découvrir le sol à damier de la cuisine.', [(2,'La pièce d’eau'),(10,'L’allée vue du ciel'),(15,'Le seuil du château'),(23,'La cuisine en damier')]),
 '527': ('Un hôtel particulier à Beaune', 'Derrière les façades sur cour, je vous emmène d’une pièce à l’autre dans cet hôtel particulier de 360 m². Regardez les différences de niveau et les ouvertures côté cour.', [(26,'Les arcades sur cour'),(29,'Le jardin intérieur'),(52,'La cuisine'),(64,'Le salon et la cheminée')]),
 '469': ('Une maison de 90 m² à Neuilly-Crimolois', 'Du salon à la salle à manger, le film suit la longueur de la pièce de vie. Après les chambres, la dernière vue montre le jardin et la façade depuis les airs.', [(2,'La lumière côté salon'),(11,'La salle à manger'),(19,'Une première chambre'),(27,'La façade sur le jardin')]),
 '483': ('Un loft avec sauna à Dijon', 'Sur 42 m², le comptoir délimite la cuisine verte. Laissez défiler le film jusqu’au sauna pour situer l’espace de détente par rapport au couchage.', [(2,'Les rangements de la cuisine'),(7,'Le comptoir'),(12,'Le coin nuit'),(22,'Le sauna')]),
 '441': ('Une maison d’architecte à Plombières-lès-Dijon', 'Depuis le garage, la caméra remonte vers les lignes de la maison. Suivez ensuite le passage de la cuisine à la terrasse par les baies vitrées.', [(2,'La façade et le garage'),(8,'Les deux tons de la cuisine'),(18,'Le retour de terrasse')]),
 '535': ('Six pièces à Dijon, quartier Montchapet', 'Deux cuisines aux ambiances différentes, deux chambres et un même fil conducteur, le parquet. Suivez la distribution des pièces à travers les portes ouvertes.', [(3,'L’entrée et ses portes vitrées'),(15,'La première cuisine'),(22,'La chambre sur parquet'),(40,'Les façades en bois de la seconde cuisine')]),
 '525': ('Neuf pièces à Neuilly-Crimolois', 'La visite commence sous la terrasse couverte, à la hauteur de la table. À l’intérieur, elle mène du séjour aux chambres puis revient vers le grand îlot de la cuisine.', [(3,'La terrasse couverte'),(10,'Le séjour sur le jardin'),(22,'Les rangements de la chambre'),(35,'L’îlot central')]),
 '520': ('Une terrasse couverte à Chevigny-Saint-Sauveur', 'Dans ce trois-pièces, on passe du bois clair de la cuisine au salon installé sur la terrasse. Le retour par le coin repas permet de situer les espaces les uns par rapport aux autres.', [(6,'Les meubles de cuisine'),(11,'Le salon extérieur'),(15,'La table du séjour'),(20,'La profondeur de la terrasse')]),
 '519': ('Deux balcons pour un appartement à Dijon', 'À quel moment de la journée utiliser chaque balcon ? En traversant ce quatre-pièces, le film montre les ouvertures et les deux vues successives.', [(8,'La cuisine'),(18,'Le premier balcon'),(29,'La seconde vue'),(34,'Les deux vues côte à côte')]),
 '501': ('Trois pièces et un balcon à Dijon', 'On quitte le canapé bleu pour regarder la rue depuis le balcon. La suite de la visite passe par la cuisine, la chambre et le bureau près de la fenêtre.', [(3,'Le séjour'),(8,'La vue du balcon'),(13,'La cuisine'),(24,'Le bureau devant la fenêtre')]),
 '506': ('Du séjour au jardin à Dijon', 'Après les premières marches, le film traverse le séjour puis montre les chambres. Le dernier plan permet de voir la profondeur du terrain derrière la maison.', [(1,'Les marches de l’entrée'),(4,'Le séjour'),(7,'Un espace de travail'),(17,'Le jardin')]),
 '461': ('Le studio Marrakech à Dijon', 'Le plan de travail se prolonge jusqu’au coin nuit. Dans ce studio dijonnais, la projection se fait face au lit, sur un écran qui descend du plafond.', [(2,'La cuisine'),(6,'Le mur derrière le lit'),(10,'L’écran de projection'),(23,'La baie vitrée')]),
 '461bali': ('Le studio Bali à Dijon', 'Un tour de la pièce en cinq secondes, du lit à la kitchenette. Le miroir rond au-dessus du meuble en bois apparaît dans le dernier plan.', [(1,'L’espace nuit'),(2,'La kitchenette'),(4,'Le coin vasque')]),
 '403': ('Un terrain de 375 m² à Arceau', 'Sur place à Arceau, je présente en dix secondes cette parcelle à bâtir. La fiche du terrain complète cette courte présentation avec les caractéristiques de la parcelle.', [(1,'La présentation sur place'),(5,'La surface du terrain')]),
}
DEBUT, FIN = '<!-- films-actifs -->','<!-- /films-actifs -->'
def bloc(t):
    return DEBUT+t+FIN if t else ''
def sans_bloc(s):
    return re.sub(re.escape(DEBUT)+'.*?'+re.escape(FIN),'',s,flags=re.S)
def sauver(p,s):
    if not p.exists() or p.read_text(encoding='utf-8') != s:
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(s,encoding='utf-8')

def page(modele,slug,ref,player,v):
    titre,desc,cues = FILMS[ref]
    chemin = '/videos/'+slug+'/'
    bien = '/biens/'+slug+'/'
    url = SITE+chemin
    nom = titre+(' en vidéo | Shawez Ali' if len(titre) <= 38 else ' en vidéo')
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
    s = s.replace(SITE+'/film-equipe-poster.webp?v=5',poster).replace('property="og:type" content="website"','property="og:type" content="video.other"')
    player = player.replace('class="sa-film bf-video"','class="sa-film sa-ecran"').replace('id="bf-v"','id="visite-film"').replace('preload="metadata"','preload="none"')
    audio=SON[ref]
    if audio['type']=='parole':
        transcription=audio['texte']
        player=player.replace('</video>','<track kind="captions" srclang="fr" label="Français" src="/assets/maison/neuilly-469.vtt" default></video>')
        legende='<details class="sa-verbatim"><summary>Transcription de la visite</summary><p>'+escape(transcription)+'</p></details>'
        video['caption']={'@type':'MediaObject','contentUrl':SITE+'/assets/maison/neuilly-469.vtt',
                          'encodingFormat':'text/vtt','inLanguage':'fr'}
        video['transcript']=transcription
    else:
        note='Film sans bande-son.' if audio['type']=='muet' else 'Bande musicale sans commentaire de visite.'
        legende='<p class="sa-muet">'+note+' Les repères décrivent les images.</p>'
    video['publisher']={'@id': SITE+'/#gravelin'}
    ajuster(video)
    ld = json.dumps({'@context':'https://schema.org','@graph':site+[doc,fil,video]},ensure_ascii=False).replace('</','<\\/')
    s = re.sub(r'(<script type="application/ld\+json">).*?(</script>)',lambda m:m[1]+ld+m[2],s,1,re.S)
    w,h = re.search(r'width="(\d+)" height="(\d+)"',player).groups()
    liste = ''.join(f'<li><a href="?t={t}#visite-film" data-debut="{t}"><time datetime="PT{t}S">{t//60:02d}:{t%60:02d}</time>{escape(c)}</a></li>' for t,c in cues)
    contenu = f'''<main id="main">
<section class="route sa-cinema" data-route="{chemin}" aria-labelledby="titre-film">
<div class="sa-copie">
  <div class="sa-ecrin" style="--format:{int(w)/int(h):.5f}">{player}</div>
  <div class="sa-cartel">
    <a class="sa-retour" href="/videos-immobilier-dijon/#visites">← Les films de visite</a>
    <h1 id="titre-film">{escape(titre)}</h1>
    <p>{escape(desc)}</p>
    <ol aria-label="Aller à un moment du film">{liste}</ol>
    {legende}
    <a class="sa-voir" href="{bien}">Prix, photos et visite <span aria-hidden="true">→</span></a>
    <p data-film-direct><a href="{escape(urlsplit(video['contentUrl']).path)}">Ouvrir directement la vidéo (MP4)</a></p>
  </div>
</div>
</section>
</main>'''
    return re.sub(r'<main id="main">.*?</main>',lambda _:contenu,s,1,re.S)

def construire():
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
        sauver(sortie,page(modele,slug,ref,extract[0],video))
        action=bloc(f'<a class="sa-reperes" href="{cible}">Le film et ses repères <span aria-hidden="true">↗</span></a>')
        sauver(fiche,texte.replace('</p></div><dl class="bf-keys">','</p>'+action+'</div><dl class="bf-keys">',1))
        if SITE+cible+'<' not in plan:
            plan=plan.replace('</urlset>',f'  <url><loc>{SITE+cible}</loc><lastmod>2026-12-13</lastmod></url>\n</urlset>')
        liens[ref]=(titre,cible,secondes(video['duration']))
    # Une visite sortie du catalogue ne doit jamais laisser de lien d'annonce périmé.
    for p in (ROOT/'videos').glob('*/index.html'):
        if p.parent.name=='longere-en-pierre' or any('/videos/'+p.parent.name+'/'==x[1] for x in liens.values()): continue
        if 'class="route sa-cinema"' not in p.read_text(encoding='utf-8'): continue
        ancien=SITE+'/videos/'+p.parent.name+'/'
        plan=re.sub(r' *<url><loc>'+re.escape(ancien)+r'</loc>.*?</url>\n?', '',plan)
        sauver(p,'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Visite retirée | Shawez Ali</title></head><body><main><p>Cette visite a été retirée du catalogue.</p><a href="/videos-immobilier-dijon/">Découvrir les visites en cours</a></main></body></html>')
    sauver(sm,plan)
    liste=ROOT/'videos-immobilier-dijon/index.html'
    s=sans_bloc(liste.read_text(encoding='utf-8'))
    contenu=''.join(f'<li><a href="{cible}"><span>{escape(titre)}</span><time datetime="PT{d}S">{d//60}:{d%60:02d}</time></a></li>' for titre,cible,d in liens.values())
    repertoire='<section class="sa-index" id="visites"><h2>Choisir une visite filmée</h2><ul>'+contenu+'</ul></section>' if contenu else ''
    repere='<div class="pills reel-filter"'
    sauver(liste,s.replace(repere,bloc(repertoire)+repere,1))
    return liens

if __name__=='__main__':
    print(len(construire()),'films de visite')
