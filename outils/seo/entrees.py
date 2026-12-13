"""Révisions éditoriales ciblées. Toute rédaction ultérieure différente est conservée."""
import hashlib
import html
import json
from pathlib import Path
import re

ARTICLES=json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
BASE='https://shawez-immo.com'
def texte(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '',s)).split())

def adapter(s, e):
    """Corrections manuelles. Les liens et les éléments de structure restent en place."""
    cles=e.get('paragraphes',{})
    def paragraphe(m):
        cle=hashlib.sha256(texte(m[2]).encode()).hexdigest()
        if cle not in cles:return m[0]
        liens=re.findall(r'<a\b[^>]*>.*?</a>',m[2],re.S)
        if len(liens)!=cles[cle].count('{}'):return m[0]
        return m[1]+html.escape(cles[cle]).format(*liens)+m[3]
    if cles:s=re.sub(r'(<p\b[^>]*>)(.*?)(</p>)',paragraphe,s,flags=re.S)
    mots={**e.get('inter',{}),**e.get('faq',{})}
    if 'desc' in e:mots[e['ancienne_desc']]=e['desc']
    mots[e['avant']]=e['titre']
    def chaine(m):
        v=texte(m[1])
        return html.escape(mots[v]) if v in mots and v!=mots[v] else m[0]
    s=re.sub(r'(?<=>)([^<>]+)(?=<)',chaine,s)
    return s

def appliquer(s, chemin):
    url='/'+chemin.removesuffix('index.html').lstrip('/')
    e=ARTICLES.get(url)
    hub=chemin in ('conseils-vendeurs/index.html','plan-du-site/index.html')
    if not e and not hub:return s
    def titre(m):
        if texte(m[2]) not in (e['avant'],e['h1'],e['titre']):return m[0]
        if '<a ' in m[2]:return m[0]
        logo=''.join(re.findall(r'<img\b[^>]*>',m[2]))
        suffixe=html.escape(e['titre'])
        if logo:
            logo=re.sub(r' alt="[^"]+"',' alt=""',logo)
            suffixe=logo+' <em>'+suffixe+'</em>'
        elif '<em>' in m[2] and ' ' in e['titre']:
            a,b=e['titre'].rsplit(' ',1)
            suffixe=html.escape(a)+' <em>'+html.escape(b)+'</em>'
        return m[1]+suffixe+m[3]
    if e:
        s=re.sub(r'(<h1\b[^>]*>)(.*?)(</h1>)',titre,s,count=1,flags=re.S)
        s=re.sub(r'(<title>)(.*?)(</title>)',titre,s,count=1)
        def intro(m):
            if '<' in m[2] or texte(m[2]) != e['ancien_debut']:return m[0]
            return m[1]+html.escape(e['debut'])+m[3]
        s=re.sub(r'(<p class="lede[^"]*"[^>]*>)(.*?)(</p>)',intro,s,count=1,flags=re.S)
        def meta(m):
            v=texte(m[3])
            if m[2]=='title' and v in (e['avant'],e['h1']):return m[1]+html.escape(e['titre'])+'"'
            if m[2]=='description' and v==e.get('ancienne_desc'):return m[1]+html.escape(e['desc'])+'"'
            return m[0]
        s=re.sub(r'(<meta (?:name|property)="(?:twitter:|og:)?(title|description)" content=")([^"]*)"',meta,s)
        s=adapter(s,e)
        if e['avant']!=e['titre']:
            def alt(m):
                avant='Portrait de Shawez Ali et titre de l’article « '+e['avant']+' »'
                if texte(m[2])!=avant:return m[0]
                return m[1]+'Portrait de Shawez Ali et titre de l’article"'
            s=re.sub(r'(<meta (?:name|property)="(?:twitter:|og:)image:alt" content=")([^"]+)"',alt,s)
    else:
        def carte(m):
            x=ARTICLES.get(m[2])
            if not x:return m[0]
            contenu=m[3]
            def remplacer(h):
                if texte(h[2]) not in (x.get('carte'),x['avant']):return h[0]
                return h[1]+html.escape(x['titre'])+h[3]
            contenu=re.sub(r'(<h[23]\b[^>]*>)([^<]*)(</h[23]>)',remplacer,contenu)
            if texte(contenu)==x['avant'] and '<' not in contenu:contenu=html.escape(x['titre'])
            return m[1]+adapter(contenu,x)+'</a>'
        s=re.sub(r'(<a\b[^>]*href="(/conseils-vendeurs/[^"/]+/)"[^>]*>)(.*?)</a>',carte,s,flags=re.S)
    def graphe(m):
        ld=json.loads(m[2])
        avant=json.dumps(ld,ensure_ascii=False)
        for obj in ld.get('@graph',[]):
            typ=obj.get('@type')
            if typ in ('BreadcrumbList','ItemList'):
                for li in obj.get('itemListElement',[]):
                    k=li.get('url',li.get('item',''))
                    if not isinstance(k,str):continue
                    a=ARTICLES.get(k.removeprefix(BASE))
                    if a and li.get('name') in (a['avant'],a.get('carte'),a['h1']):li['name']=a['titre']
            if not e:continue
            if typ in ('Article','WebPage'):
                for k in ('headline','name'):
                    if obj.get(k) in (e['h1'],e['avant']):obj[k]=e['titre']
                if 'desc'in e and obj.get('description')==e['ancienne_desc']:obj['description']=e['desc']
                if 'wordCount'in obj and e.get('paragraphes'):
                    corps=s.partition('<div class="article">')[2].partition('<div class="btn-row"')[0]
                    if corps:obj['wordCount']=len(re.findall(r"\b\w+(?:['’-]\w+)*",texte(corps)))
            if typ=='FAQPage' and e.get('faq'):
                for q in obj.get('mainEntity',[]):
                    r=q.get('acceptedAnswer',{})
                    if r.get('text') in e['faq']:r['text']=e['faq'][r['text']]
        apres=json.dumps(ld,ensure_ascii=False)
        return m[0] if apres==avant else m[1]+apres.replace('</','<\\/')+m[3]
    return re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)',graphe,s,flags=re.S)

def flux(s):
    def item(m):
        lien=re.search(r'<link>https://shawez-immo.com(/conseils-vendeurs/[^/]+/)</link>',m[0])
        x=ARTICLES.get(lien[1]) if lien else None
        if not x:return m[0]
        bloc=adapter(m[0],x)
        bloc=re.sub(r'<title>[^<]*</title>', lambda h:'<title>'+html.escape(x['titre'])+'</title>',bloc,count=1)
        bloc=bloc.replace('La première photo décide en deux secondes','Choisir la première photo d’une annonce').replace("Pourquoi la première photo d'une annonce décide en deux secondes.","Le cadrage de la première photo d’une annonce immobilière.")
        return re.sub(r'<strong>(.*?)</strong>',lambda h:'<strong>'+html.escape(x['debut'])+'</strong>' if texte(h[1])==x['ancien_debut'] else h[0],bloc,flags=re.S)
    return re.sub(r'<item>.*?</item>',item,s,flags=re.S)
