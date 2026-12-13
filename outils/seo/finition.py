"""Dernier passage commun au build intégral et à la synchronisation des annonces."""
import html
import json
from pathlib import Path
import re
import hashlib
from . import entites, medias_site, contenu_local, fraicheur

_SCRIPT = re.compile(r'(<script\b[^>]*type="application/ld\+json"[^>]*>)(.*?)(</script>)', re.S)
_TITRES = {'vendre-commerce-dijon/index.html','conseils-vendeurs/index.html','avis/index.html','agent-immobilier-beaune/index.html'}
_SOURCES = re.compile(r'(/assets/maison/(?:accueil\.js|estimation\.css|galerie\.css|visites\.css|journal\.css|identite\.css)\?v=)[a-f0-9]{12}')

def simple(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '',s)).split())

def texte(t,patron):
    m=re.search(patron,t,re.S)
    return simple(m[1]) if m else ''

def titres(s,chemin):
    if chemin not in _TITRES:
        return s
    def section(m):
        cor = m[0]
        if '<h3' not in cor:
            return cor
        return re.sub(r'<h3\b([^>]*)>(.*?)</h3>',r'<h2 class="sa-niveau"\1>\2</h2>',cor, flags=re.S)
    s = re.sub(r'</h1>.*?(?=<h2\b|</main>)',section,s,count=1,flags=re.S)
    if 'class="sa-niveau"' in s:
        def css(m):
            return re.sub(r'(\.(?:block|post|card|article)\s+)h3\b',r'\1:is(h3,h2.sa-niveau)',m[0])
        s = re.sub(r'<style\b[^>]*>.*?</style>',css,s,flags=re.S)
    return s

def aligner(s,chemin):
    h1=texte(s,r'<h1\b[^>]*>(.*?)</h1>')
    title=texte(s,r'<title>(.*?)</title>')
    desc=texte(s,r'<meta name="description" content="([^"]*)"')
    if not h1:
        return s
    def script(m):
        bloc=json.loads(m[2])
        avant=json.dumps(bloc,ensure_ascii=False)
        objets=bloc.get('@graph',[bloc]) if isinstance(bloc,dict) else bloc
        for obj in objets:
            if not isinstance(obj,dict):continue
            t=obj.get('@type')
            if t=='ProfilePage' and chemin=='shawez-ali-agent-immobilier-dijon/index.html' and obj.get('dateModified','')<='2026-12-13':
                obj['dateModified']='2026-12-13T10:22:43+01:00'
            if t=='Article' and obj.get('headline') and obj['headline']!=h1:
                obj['headline']=h1
            if t in ('WebPage','CollectionPage','ProfilePage') and obj.get('name'):
                if title and obj['name'] not in (h1,title):
                    obj['name']=title
                if desc and obj.get('description') and obj['description']!=desc:
                    obj['description']=desc
            if t=='VideoObject' and chemin=='videos/longere-en-pierre/index.html':
                obj['name']=h1
        apres=json.dumps(bloc,ensure_ascii=False)
        return m[0] if apres==avant else m[1]+apres.replace('</','<\\/')+m[3]
    return _SCRIPT.sub(script,s)

def traiter(s, chemin):
    if chemin.startswith(('admin/','mon-espace/','outils/','trial/','assets/','de-claude/','merci/')):
        return s
    s=medias_site.appliquer(s,chemin)
    if 'class="lede"' in s or 'class="sq-repere"' in s:
        s=contenu_local.applicable(s,chemin)
    s=entites.appliquer(s,chemin)
    if chemin.endswith('index.html'):
        s=fraicheur.appliquer_page(s,'/'+chemin[:-10],medias_site.ROOT)
    s=titres(s,chemin)
    s=aligner(s,chemin)
    if chemin in ('index.html','estimation-immobiliere-dijon/index.html','estimer/index.html'):
        def actualiser(m):
            fichier=medias_site.ROOT/m[1].split('?')[0][1:]
            return m[1]+hashlib.sha256(fichier.read_bytes()).hexdigest()[:12]
        s=_SOURCES.sub(actualiser,s)
    return s

def finaliser(root):
    root=Path(root)
    if not (root/'sitemap.xml').exists():return
    medias_site.plan_images(root)
    flux=root/'conseils/feed.xml'
    if flux.is_file():
        source=flux.read_text(encoding='utf-8')
        cible=medias_site.urls(source)
        if cible!=source:flux.write_text(cible,encoding='utf-8')
