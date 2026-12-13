"""Transformations pures des pages de prix et quartiers, série DVF du 13 décembre 2026.
Utiliser applicable(s, chemin) avec le chemin relatif du fichier, y compris llms.txt.
Aucun accès réseau, aucune écriture. Conserver les deux fichiers JSON voisins.
"""
from pathlib import Path
import html,json,re
BASE=Path(__file__).resolve().parent
SECTEURS=json.loads((BASE/'quartiers.json').read_text(encoding='utf-8'))
PRIX=json.loads((BASE/'reperes.json').read_text(encoding='utf-8'))
DVF='https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
SOURCE=f'<a href="{DVF}">DVF, DGFiP</a>'
LD=re.compile(r'(<script\b[^>]*application/ld\+json[^>]*>)(.*?)(</script>)',re.S|re.I)
def _txt(s):return ' '.join(html.unescape(re.sub('<[^>]+>',' ',s)).split())
def _faq(s, nouvelle, quartier=False):
    q,a=nouvelle
    regex=(r'(<h3>)(Les données DVF reflètent-elles les prix d’aujourd’hui \?)(</h3><p>)([^<]*)(</p>)' if quartier else
           r'(<details><summary>)(Combien coûte une estimation à [^<]+)(</summary><div class="a"><p>)(La première fourchette en ligne est offerte\.[^<]+)(</p></div></details>)')
    m=re.search(regex,s)
    if not m:
        if html.escape(q) in s and html.escape(a) in s: return s
        raise ValueError(f'FAQ à vérifier avant de remplacer par {q}')
    oldq,olda=map(html.unescape,(m[2],m[4]))
    s=s[:m.start()]+m[1]+html.escape(q)+m[3]+html.escape(a)+m[5]+s[m.end():]
    done=[]
    def change(j):
        if isinstance(j,list):
            for x in j:change(x)
        elif isinstance(j,dict):
            if j.get('@type')=='FAQPage':
                for e in j['mainEntity']:
                    if e['name']==oldq and e['acceptedAnswer']['text']==olda:
                        e['name']=q;e['acceptedAnswer']['text']=a
                        done.append(1)
            else:
                for v in j.values():change(v)
    def replace(m):
        if 'FAQPage' not in m[2]:return m[0]
        avant=len(done)
        j=json.loads(m[2]);change(j)
        if len(done)==avant:return m[0]
        return m[1]+json.dumps(j,ensure_ascii=False).replace('</','<\\/')+m[3]
    s=LD.sub(replace,s)
    if len(done)!=1: raise ValueError(f'FAQ visible et données structurées différentes pour {oldq}')
    return s
def _prix(s,chemin):
    m=re.search(r'<p class="lede"[^>]*>(.*?)</p>',s,re.S)
    if not m:raise ValueError(chemin)
    if DVF in m[1]:return s
    if chemin in PRIX:
        v=PRIX[chemin]
        t=re.search(r'id="les-prix-a-retenir".*?<tbody>(.*?)</tbody>',s,re.S)
        rows=re.findall(r'<tr>(.*?)</tr>',t[1],re.S)
        table=[[_txt(c) for c in re.findall(r'<td[^>]*>(.*?)</td>',row,re.S)] for row in rows]
        if {c[0]:c[1:]for c in table}!=v['types'] or '2023 à 2025' not in t[0]:
            raise ValueError('Tableau DVF mis à jour, recalcul nécessaire sur '+chemin)
        if v['mode']=='local':lede=m[1].replace('(DVF, DGFiP)',f'({SOURCE})')
        elif v['mode']=='special':lede=m[1].replace('€/m².',f'€/m² ({SOURCE}).',1)
        elif 'ventes de logements signées' in m[1]:lede=html.escape(v['intro'])+f' Données {SOURCE}.'
        else:raise ValueError('Introduction à vérifier pour '+chemin)
        if 'faq' in v and 'sans engagement de visite sur place' not in s:raise ValueError('Conserver les conditions du déplacement')
    elif chemin=='prix-immobilier-dijon/index.html':
        if not all(t in _txt(s)for t in ('2 687 €/m²','2 973 €/m²','2 680 €/m²','3 259 €/m²')):raise ValueError('Dijon, chiffres modifiés')
        lede=f'À Dijon, de janvier à juin 2026, les prix médians des ventes retenues dans les données {SOURCE} atteignent <strong>2 687 €/m² pour les appartements</strong> et <strong>2 973 €/m² pour les maisons</strong>. Sur l’année 2025 complète, les médianes étaient de 2 680 et 3 259 €/m² respectivement.'
    elif chemin=='prix-immobilier-cote-d-or/index.html':
        if not all(t in _txt(s)for t in ('2 562 €/m²','2 037 €/m²','76 communes')):raise ValueError('Département, chiffres modifiés')
        lede=f'En Côte-d’Or, au premier semestre 2026, la sélection {SOURCE} donne un prix médian de <strong>2 562 €/m² pour les appartements</strong> et de <strong>2 037 €/m² pour les maisons</strong>. Le <a href="#le-tableau">tableau de 76 communes</a> porte sur les ventes de 2023 à 2025.'
    else:return s
    if DVF not in lede:raise ValueError('Source absente '+chemin)
    s=s[:m.start(1)]+lede+s[m.end(1):]
    if chemin in PRIX and 'faq'in PRIX[chemin]:s=_faq(s,PRIX[chemin]['faq'])
    return s
def _quartier(s,slug):
    nom,citation,q,a,ajout=SECTEURS[slug]
    m=re.search(r'<p class="sq-repere" id="ventes-2026">(.*?)</p>',s,re.S)
    if not m or '#methode' not in s:raise ValueError(slug)
    if ajout in m[1]:return s
    if '2026' not in m[1]: raise ValueError('Semestre modifié '+slug)
    if slug=='gresilles':
        lede='Aux Grésilles, la sélection DVF compte 16 ventes d’appartements au premier semestre 2026, sous le seuil de 30 retenu pour publier une médiane semestrielle.'
    else:lede=m[1]
    s=s[:m.start(1)]+lede+' '+ajout+s[m.end(1):]
    return _faq(s,(q,a),True)
def _llms(s):
    titre='## Les neuf quartiers de Dijon au premier semestre 2026'
    if titre in s:return s
    lignes=[titre,'',f'Ventes simples de janvier à juin 2026. Pour chaque groupe, le prix total médian et le prix médian au m² sont calculés séparément. Les médianes semestrielles sont publiées à partir de 30 ventes. [Données DVF géolocalisées du 20 octobre 2026]({DVF}).','']
    for slug,(nom,citation,*_)in SECTEURS.items():
        lignes.append(f'- [{nom}](https://shawez-immo.com/estimation-immobiliere-dijon/{slug}/#ventes-2026) — {citation}')
    lignes+=['','## Visites et annonces','']
    if not (s.count('- [T1 près des Facultés à Dijon]')==1 and s.count('- [T3 à Montchapet]')==1):raise ValueError('Rubrique de quartiers modifiée')
    s=re.sub(r'^- \[T1 près des Facultés à Dijon\].*\n- \[T3 à Montchapet\].*\n',lambda m:'\n'+'\n'.join(lignes)+'\n',s,flags=re.M)
    ligne=next((x for x in s.splitlines() if x.startswith('[Ahuy](https://shawez-immo.com/prix-immobilier-ahuy/)')),None)
    if ligne:
        communes=[]
        for lien in ligne.split(' · '):
            slug=re.fullmatch(r'\[([^\]]+)\]\(https://shawez-immo.com/(prix-immobilier-[a-z0-9-]+/)\)',lien)
            if not slug:raise ValueError('Lien de prix à vérifier')
            typ=PRIX[slug[2]+'index.html']['types']
            chiffres=[f'{cell[0]} {t.lower()} à {cell[1]}' for t,cell in typ.items() if int(cell[0])>=10]
            communes.append(f'- {lien} — '+', '.join(chiffres)+' en médiane.')
        if len(communes)!=76:raise ValueError('Périmètre Côte-d’Or modifié')
        s=s.replace(ligne,'Médianes DVF de 2023 à 2025 par type de logement, à partir de dix ventes dans la commune. Le nombre indiqué correspond aux ventes retenues pour le calcul.\n\n'+'\n'.join(communes),1)
    return s
def applicable(s,chemin):
    chemin=str(chemin).lstrip('/')
    if chemin=='llms.txt':return _llms(s)
    if chemin in PRIX or chemin in ('prix-immobilier-dijon/index.html','prix-immobilier-cote-d-or/index.html'):return _prix(s,chemin)
    m=re.fullmatch(r'estimation-immobiliere-dijon/([^/]+)/index.html',chemin)
    if m and m[1] in SECTEURS:return _quartier(s,m[1])
    return s

# Livraison DGFiP / Etalab du 20 octobre 2026. Totaux communaux uniquement.
SEMESTRE=json.loads((BASE/'volumes-2026-s1.json').read_text(encoding='utf-8'))

def semestre_local(s,chemin):
    d=SEMESTRE.get(chemin)
    if not d or 'id="ventes-semestre"' in s:
        return s
    na,nm=d['appartements'],d['maisons']
    if max(na,nm)>=30:
        raise ValueError('Tableau semestriel manquant '+chemin)
    def chiffre(n,nom):
        return str(n)+' '+nom+('s' if n>1 else '')
    v=[chiffre(n,nom) for n,nom in [(na,'appartement'),(nm,'maison')] if n]
    lieu=html.escape(d['commune'])
    message=(f'<p class="lede" id="ventes-semestre"><strong>De janvier à juin 2026.</strong> '
             f'À {lieu}, les actes retenus dans la base {SOURCE} portent sur {" et ".join(v)}. '
             'En dessous de 30 ventes par type de logement sur six mois, la médiane serait trop sensible aux particularités des biens. '
             'Les prix affichés ici portent donc sur 2023 à 2025.</p>')
    if na+nm==1:
        message=message.replace('les actes retenus dans la base '+SOURCE+' portent sur 1 ', 'le seul acte retenu dans la base '+SOURCE+' porte sur '+('une ' if nm else 'un '))
    motif=r'(<p class="lede"[^>]*>.*?</p>)'
    cible,n=re.subn(motif,lambda m:m[1]+message,s,count=1,flags=re.S)
    if n!=1:
        raise ValueError('Introduction absente '+chemin)
    return cible
