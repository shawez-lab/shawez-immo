"""Raccord des réponses, du comparateur et des dossiers locaux, après génération."""
from pathlib import Path
import re, json, hashlib
from xml.etree import ElementTree as ET
from urllib.parse import urlparse
import guide_reponses, observatoire_dijon, secteurs_acq, ventes_dijon
from seo.fraicheur import appliquer_page, appliquer_sitemap
base='https://shawez-immo.com/'
def corriger(m):
 d=json.loads(m[2])
 if not isinstance(d,dict) or '@graph' not in d:return m[0]
 nodes=d['@graph']
 ids={n.get('@id') for n in nodes}
 if base+'#agent' in ids or base+'#shawez' not in ids or base+'#gravelin' not in ids:return m[0]
 changed=False
 for n in nodes:
  if n.get('@type')=='WebPage' and n.get('about')=={'@id':base+'#agent'}:
   # Pour un article, le sujet est l'article et non le métier de son auteur.
   article=next((x for x in nodes if x.get('@type')=='Article' and x.get('@id')),None)
   if article:
    n.pop('about');n.setdefault('mainEntity',{'@id':article['@id']})
   else:n['about']={'@id':base+'#shawez'}
   changed=True
  if n.get('@type')=='WebPage' and isinstance(n.get('about'),list) and {'@id':base+'#agent'} in n['about'] and {'@id':base+'#shawez'} in n['about']:
   n['about']=[o for o in n['about'] if o!={'@id':base+'#agent'}];changed=True
  if n.get('@type')=='Service' and n.get('provider')=={'@id':base+'#agent'}:
   n['provider']={'@id':base+'#shawez'};changed=True
 if not changed:return m[0]
 return m[1]+json.dumps(d,ensure_ascii=False).replace('</','<\\/')+m[3]
pat=re.compile('(<script[^>]*type=["\\\']application/ld\\+json["\\\'][^>]*>)(.*?)(</script>)',re.S|re.I)

def finaliser(racine, partiel=False):
    root=Path(racine)
    # Éviter les sources techniques et les pages privées.
    communes=set(secteurs_acq.SECTEURS)
    dossier=root/'assets/observatoire-dijon'
    pages=communes|{'/'+x+'/' for x in ('estimation-immobiliere-dijon','lexique-immobilier','contact','shawez-ali-agent-immobilier-dijon','marche-immobilier-dijon','videos-immobilier-dijon')}
    if not partiel or (dossier/observatoire_dijon.PDF).is_file() and (dossier/'dvf-dijon-s1-2025-2026.csv').is_file():
        observatoire_dijon.appliquer(root)
    guide_reponses.appliquer(root)
    secteurs_acq.construire(root)
    ver=json.loads((root/'outils/seo/ressources-web.json').read_text())
    mesure='/assets/mesure-locale.js?v='+ver['mesure-locale.js'][1][:12]
    script='<script src="'+mesure+'" defer></script>'
    plan=root/'sitemap.xml'
    n=0
    for item in ET.parse(plan).getroot():
        u=item.find('{*}loc').text
        if not u.startswith(base) or u==base+'estimer/':continue
        chemin=urlparse(u).path
        if '..' in chemin or not chemin.endswith('/'):continue
        fichier=root/chemin.lstrip('/')/'index.html'
        if not fichier.is_file():continue
        s=fichier.read_text(encoding='utf-8')
        z=pat.sub(corriger,s) if '#agent' in s else s
        z=ventes_dijon.appliquer(z, chemin, root)
        if chemin in pages or chemin==ventes_dijon.AGENT:
            z=appliquer_page(z,chemin,root)
        if chemin in pages or chemin=='/' or chemin.startswith(('/biens/','/videos/')):
            if '/assets/mesure-locale.js' not in z:
                z=z.replace('</body>',script+'</body>',1)
            else:
                z=re.sub(r'<script src="/assets/mesure-locale[.]js[?]v=[0-9a-f]{12}" defer></script>',script,z)
        if 'assets/maison/visites.js' in z or 'assets/maison/accueil.js' in z:
            for nom in ('maison/accueil.js','maison/visites.js'):
                z=re.sub(re.escape('/assets/'+nom)+r'[?]v=[0-9a-f]{12}', '/assets/'+nom+'?v='+ver[nom][1][:12], z)
        if z!=s:
            fichier.write_text(z,encoding='utf-8')
            n+=1
    s=plan.read_text(encoding='utf-8')
    z=appliquer_sitemap(s,root)
    if s!=z:plan.write_text(z,encoding='utf-8')
    return n

if __name__=='__main__':
    print('Pages actualisées',finaliser(Path(__file__).resolve().parents[1]))
