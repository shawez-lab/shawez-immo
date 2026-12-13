"""Accès aux données locales depuis la carte de Bourgogne."""
from html import escape
import re
if __package__:
    from . import reperes_semestre, villages
else:
    import reperes_semestre, villages

SECTEURS = (
    ('Au nord et à l’ouest de Dijon', ('fontaine-les-dijon','talant','plombieres-les-dijon','ahuy')),
    ('À l’est de Dijon', ('saint-apollinaire','quetigny','chevigny-saint-sauveur','arc-sur-tille')),
    ('Vers la plaine de la Saône', ('longvic','neuilly-crimolois','fenay','genlis','aiserey')),
    ('De Chenôve à Beaune', ('chenove','marsannay-la-cote','couchey','gevrey-chambertin','nuits-saint-georges','beaune')),
    ('Dans la vallée de l’Ouche', ('bligny-sur-ouche',)),
)

def _ligne(m):
    slug=m[2]
    focus=reperes_semestre._FOCUS.get(slug)
    if not focus:
        return m[0]
    groupes=focus[-1]
    if groupes:
        pieces,n,prix,_,surface = next((g for g in groupes if g[0]==3),groupes[0])
        if n<30:
            raise ValueError('Échantillon trop petit')
        precision=f'{n} T{pieces} · {prix:,} € · {surface} m²'.replace(',',' ').replace('.',',')
    elif slug=='gresilles':
        precision='Trop peu de ventes · Voir les repères de 2025'
    elif slug.startswith('bourroches-'):
        precision='37 maisons · 214 000 € · 82 m²'
    else:
        return m[0]
    return m[1]+'<span>'+escape(precision)+'</span></li>'

def appliquer(s):
    s=re.sub(r'<!-- liens-communes -->.*?<!-- /liens-communes -->','',s,flags=re.S)
    s=re.sub(r'<!-- legende-quartiers -->.*?<!-- /legende-quartiers -->','',s,flags=re.S)
    def liste(m):
        intro=('<!-- legende-quartiers --><p class="terr-periode">De janvier à juin 2026, voici le nombre de ventes retenues, '
               'le prix médian et la surface médiane. Chaque ligne précise le type de logement. '
               'Les montants viennent des <a href="'+reperes_semestre._SOURCE+'">ventes DVF</a>, avec un minimum de 30 ventes par groupe.</p><!-- /legende-quartiers -->')
        return intro+re.sub(r'(<li><a href="/estimation-immobiliere-dijon/([^/]+)/">[^<]+</a>)<span>.*?</span></li>',_ligne,m[0],flags=re.S)
    s=re.sub(r'<ul class="terr-list">.*?</ul>',liste,s,count=1,flags=re.S)
    entrees=[]
    for titre,cles in SECTEURS:
        liens=['<li><a href="/prix-immobilier-'+cle+'/">'+escape(villages._DOSSIERS[cle]['nom'])+'</a></li>'
               for cle in cles if cle in villages._DOSSIERS]
        if liens:
            entrees.append('<div><h3>'+escape(titre)+'</h3><ul>'+''.join(liens)+'</ul></div>')
    ancre='<div class="shell texte" id="territoire-texte"'
    if ancre not in s:
        raise ValueError('Section du territoire absente')
    bloc=('<!-- liens-communes --><section class="shell terr-communes" aria-labelledby="prix-commune">'
          '<h2 class="display d-l" id="prix-commune">Combien se vendent les biens <em>dans votre commune&nbsp;?</em></h2>'
          '<p>Choisissez une commune pour consulter les ventes de maisons ou d’appartements, les écoles et les trajets. '
          'Pour situer ces prix dans le département, <a href="/prix-immobilier-cote-d-or/#le-tableau">comparez les prix des communes de Côte-d’Or</a>.</p>'
          '<div class="terr-lieux">'+''.join(entrees)+'</div></section><!-- /liens-communes -->')
    return s.replace(ancre,bloc+ancre,1)
