#!/usr/bin/env python3
"""Page « Plan du site » (/plan-du-site/) : toutes les pages publiques du sitemap, classées par thème,
avec leur titre. Gabarit : l'article « Choisir un agent » (même en-tête, style, pied de page).
Relançable (outils/build.py la refait à chaque construction) : une nouvelle page du sitemap y apparaît seule.

    python3 outils/seo/plan_du_site.py
"""
import datetime as dt, html, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = 'https://shawez-immo.com'
TPL = os.path.join(ROOT, 'conseils-vendeurs/choisir-agent-immobilier-dijon/index.html')
OUT = os.path.join(ROOT, 'plan-du-site', 'index.html')
TITLE = 'Plan du site | Shawez Ali, agent immobilier à Dijon'
DESC = "Toutes les pages du site de Shawez Ali, agent immobilier à Dijon : vendre, estimer, prix au m² par commune, location, commerces, biens à vendre, conseils."

GROUPES = [
    ('Visites et conseils en vidéo', lambda u: u.startswith('/videos/')),
    ('Estimation et prix par quartier de Dijon', lambda u: u.startswith('/estimation-immobiliere-dijon/') and u != '/estimation-immobiliere-dijon/'),
    ('Agent immobilier à Dijon', lambda u: u in ('/', '/agent-immobilier-dijon/', '/shawez-ali-agent-immobilier-dijon/', '/avis/', '/videos-immobilier-dijon/', '/podcast/', '/secteurs-dijon-nuits-saint-georges-beaune/', '/agent-immobilier-beaune/', '/immobilier-nuits-saint-georges/', '/immobilier-fontaine-les-dijon/')),
    ('Vendre et estimer', lambda u: u in ('/estimer/', '/dpe-2027-dijon/', '/vendre-en-60-jours/', '/second-avis/', '/estimation-immobiliere-dijon/', '/vendre-bien-immobilier-dijon/', '/honoraires/', '/simulateur-pret-immobilier-dijon/', '/chateau-a-vendre-bourgogne/')),
    ('Commerces et immobilier professionnel', lambda u: u in ('/vendre-commerce-dijon/', '/fonds-de-commerce-a-vendre-dijon/', '/immobilier-professionnel-dijon/')),
    ('Prix immobilier par commune', lambda u: u.startswith('/prix-immobilier-') or u == '/marche-immobilier-dijon/'),
    ('Location (sans gestion)', lambda u: u.startswith('/location-') or u in ('/estimation-loyer-dijon/', '/louer-appartement-dijon/')),
    ('Biens à vendre', lambda u: u.startswith('/biens') ),
    ('Conseils', lambda u: u.startswith('/conseils-vendeurs/')),
    ('International (English)', lambda u: u.startswith('/en/')),
    ('Pratique', lambda u: True),
]


def titre(u):
    if u == '/':
        return 'Accueil : Shawez Ali, agent immobilier à Dijon'
    f = os.path.join(ROOT, u.strip('/'), 'index.html') if u != '/' else os.path.join(ROOT, 'index.html')
    if not os.path.isfile(f):
        return None
    s = open(f, encoding='utf-8').read()
    m = re.search(r'<title>(.*?)</title>', s, re.S)
    t = html.unescape(m.group(1)).strip() if m else u
    return re.sub(r'\s*[|—]\s*Shawez Ali.*$', '', t)


RECHERCHE = r'''<div class="shell" id="recherche-plan" hidden>
  <style>
    #recherche-plan{margin-block:0 28px;color:#351722}
    #recherche-plan label{display:block;font-weight:600;margin-bottom:10px}
    #recherche-plan .champ{display:flex;align-items:center;gap:8px;max-width:44rem;border-bottom:1px solid #6c3542}
    #recherche-plan .champ:focus-within{box-shadow:0 2px #682337}
    #recherche-plan input{flex:1;min-width:0;padding:13px 0;background:none;color:inherit;font:inherit;font-size:17px;border:none;border-radius:0}
    #recherche-plan input::placeholder{color:#655654}
    #recherche-plan button{font:inherit;color:#652237;font-weight:600;border:0;background:none;min-height:44px;padding:0 6px;cursor:pointer}
    #recherche-plan output{display:block;margin-top:12px;font-size:15px;line-height:1.55}
    #recherche-plan[hidden],#recherche-plan [hidden],#r-plan .pds [hidden]{display:none!important}
    #r-plan .pds a{display:flex;align-items:center;min-height:44px;overflow-wrap:anywhere}
  </style>
  <form role="search" aria-label="Recherche sur le site">
    <label for="recherche-pages">Rechercher un bien, une commune ou un conseil</label>
    <div class="champ">
      <input id="recherche-pages" type="search" spellcheck="false" maxlength="100" placeholder="Talant, prix, maison…" autocomplete="off" aria-controls="rubriques">
      <button type="button" hidden>Effacer</button>
    </div>
    <output for="recherche-pages" aria-live="polite"></output>
  </form>
</div>'''

FILTRE = r'''<script>
(()=>{
  const root=document.getElementById('recherche-plan'),field=root.querySelector('input'),
    clear=root.querySelector('button'),count=root.querySelector('output');
  const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').replace(/[^a-z0-9]+/g,' ').trim();
  const groups=Array.from(document.querySelectorAll('#rubriques .pds-g'),g=>{
    const title=g.querySelector('h2').textContent;
    return [g,Array.from(g.querySelectorAll('li'),li=>[li,normal(title+' '+li.textContent+' '+li.querySelector('a').pathname)])];
  });
  const initial=()=>new URLSearchParams(location.hash.slice(1)).get('recherche')||'';
  function filter(){
    const words=normal(field.value).split(' ');let result=0;
    for(const [g,list] of groups){
      const before=result;
      for(const [li,s] of list){li.hidden=!words.every(w=>s.includes(w));if(!li.hidden)result++}
      g.hidden=before===result;
    }
    clear.hidden=!field.value;
    count.textContent=result===0?'Aucune page trouvée. Essayez le nom de la commune ou un seul mot.':
      result===1?'1 page trouvée':result+' pages'+(field.value?' trouvées':' à parcourir');
  }
  function update(){
    filter();
    if(location.hash&&!location.hash.startsWith('#recherche='))return;
    try{history.replaceState(history.state,'',location.pathname+location.search+(field.value?'#recherche='+encodeURIComponent(field.value):''))}catch(e){}
  }
  function read(){field.value=initial().slice(0,100);filter()}
  field.addEventListener('input',update);
  root.querySelector('form').addEventListener('submit',e=>{e.preventDefault();update()});
  clear.addEventListener('click',()=>{field.value='';update();field.focus()});
  window.addEventListener('hashchange',read);
  read();root.hidden=false;
})();
</script>'''


def construire():
    sm = open(os.path.join(ROOT, 'sitemap.xml'), encoding='utf-8').read()
    urls = [u.replace(BASE, '') for u in re.findall(r'<loc>(.*?)</loc>', sm)]
    urls = [u for u in urls if u != '/plan-du-site/']
    groupes, pris = [], set()
    for nom, test in GROUPES:
        liste = [(u, titre(u)) for u in urls if u not in pris and test(u)]
        liste = [(u, t) for u, t in liste if t]
        pris.update(u for u, _ in liste)
        if nom != 'Biens à vendre':
            liste.sort(key=lambda x: (x[0] != '/', x[0].count('/'), x[1].lower()))
        if liste:
            groupes.append((nom, liste))
    tpl = open(TPL, encoding='utf-8').read()
    h = re.sub(r'<!-- edition-meta -->.*?<!-- /edition-meta -->\s*','',tpl,flags=re.S)
    h = re.sub(r'(<meta (?:name|property)="(?:og:image|twitter:image)" content=")[^"]*(")',
               lambda m: m[1]+BASE+'/assets/maison/shawez-bourgogne-sourire.jpg?v=vin'+m[2],h)
    url = BASE + '/plan-du-site/'
    # Le guide de départ n'est pas une traduction de cette page.
    h = re.sub(r'(<link rel="alternate" hreflang="(?:fr-FR|x-default)" href=")[^"]*(")',
               lambda m: m[1]+url+m[2], h)
    e = lambda x: html.escape(x, quote=True)
    h = re.sub(r'<title>.*?</title>', '<title>%s</title>' % html.escape(TITLE, quote=False), h, count=1, flags=re.S)
    for attr, val in (('name="description"', DESC), ('property="og:title"', TITLE), ('property="og:description"', DESC),
                      ('name="twitter:title"', TITLE), ('name="twitter:description"', DESC), ('property="og:url"', url)):
        h = re.sub(r'(<meta %s content=")[^"]*(")' % re.escape(attr), lambda m: m.group(1) + e(val) + m.group(2), h, count=1)
    h = re.sub(r'(<meta property="og:type" content=")[^"]*(")', r'\1website\2', h, count=1)
    h = re.sub(r'(<link rel="canonical" href=")[^"]*(")', lambda m: m.group(1) + url + m.group(2), h, count=1)
    h = re.sub(r'<body data-route="[^"]*">', '<body data-route="/plan-du-site">', h, count=1)
    graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', tpl, re.S).group(1))['@graph']
    nodes = [n for n in graph if n.get('@type') in ('WebSite', 'Person', 'RealEstateAgent')]
    nodes.append({'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': TITLE, 'description': DESC, 'inLanguage': 'fr-FR',
                  'isPartOf': {'@id': BASE + '/#site'}})
    nodes.append({'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Accueil', 'item': BASE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Plan du site', 'item': url}]})
    ld = json.dumps({'@context': 'https://schema.org', '@graph': nodes}, ensure_ascii=False).replace('</', '<\\/')
    h = re.sub(r'<script type="application/ld\+json">.*?</script>', lambda m: '<script type="application/ld+json">' + ld + '</script>', h, count=1, flags=re.S)
    blocs = ''.join(
        '<section class="pds-g" aria-labelledby="g%d"><h2 id="g%d">%s</h2><ul>%s</ul></section>' % (
            i, i, html.escape(nom), ''.join('<li><a class="link" href="%s">%s</a></li>' % (u, html.escape(t)) for u, t in liste))
        for i, (nom, liste) in enumerate(groupes))
    n = sum(len(l) for _, l in groupes)
    main = '''<main id="main">
<section class="route" data-route="/plan-du-site" id="r-plan">
  <style>.pds{columns:2 22em;column-gap:clamp(32px,5vw,80px);} .pds-g{break-inside:avoid;margin:0 0 36px;} .pds-g h2{font-size:1.25rem;margin:0 0 12px;} .pds-g ul{list-style:none;margin:0;padding:0;} .pds-g li{padding:6px 0;border-bottom:1px solid var(--line);}</style>
  <div class="page-head shell">
    <ol class="crumb" aria-label="Fil d'Ariane"><li><a href="/">Accueil</a></li><li aria-current="page">Plan du site</li></ol>
    <p class="label">Plan du site</p>
    <h1 class="display d-xl" style="margin-top:14px;">Rechercher <em>sur le site.</em></h1>
    <p class="lede">Parcourez %d pages classées par thème, des prix au m² en Côte-d’Or aux visites vidéo des biens en Bourgogne.</p>
  </div>
  %s
  <div class="shell sec-mid"><div class="pds" id="rubriques">%s</div></div>
  %s
</section>
</main>''' % (n, RECHERCHE, blocs, FILTRE)
    h = re.sub(r'<main id="main">.*?</main>', lambda m: main, h, count=1, flags=re.S)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    old = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    # garder les ajouts de build.py (flux RSS, mesure d'audience) déjà posés
    if old != h:
        open(OUT, 'w', encoding='utf-8').write(h)
        return True
    return False


if __name__ == '__main__':
    print('plan du site :', 'mis à jour' if construire() else 'inchangé')
