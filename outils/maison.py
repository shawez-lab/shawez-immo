"""Identité de Shawez Ali sur les pages publiques. Dernière passe de construction."""
import re
import os
import hashlib
from functools import lru_cache
from pathlib import Path

if __package__:
    from .seo import dates_films
    from . import lecture_dijon, parcours_guides, prix_pieces, liens_secteurs
    from .profil import appliquer as accorder_profil
    from . import galerie, liaisons, parcours_local, quartiers, villages, semestre, concordance
else:
    from seo import dates_films
    import lecture_dijon, parcours_guides, prix_pieces, liens_secteurs
    from profil import appliquer as accorder_profil
    import galerie, liaisons, parcours_local, quartiers, villages, semestre, concordance

_BASE = '/assets/maison/'
_DOSSIER = Path(__file__).resolve().parents[1] / 'assets' / 'maison'


@lru_cache(maxsize=None)
def ressource(fichier):
    """Les ressources statiques sont conservées sept jours par le CDN."""
    empreinte = hashlib.sha256((_DOSSIER / fichier).read_bytes()).hexdigest()[:12]
    return _BASE + fichier + '?v=' + empreinte

_COULEURS = {
    '0E1A4F':'251E1A','2C3766':'453A32','566089':'685C54','4B5680':'56483F','7882A6':'71655B',
    'F5F7FC':'FAF7F1','E8EDF8':'F1EBE0','DAE2F2':'DAD1C4','EDF1F9':'F2EDE4','16235F':'3F2029',
    '212F73':'4F2834','0A133D':'211019','1C54CA':'641E32','2B6BE6':'79293F','8EC5FF':'EBCEAA',
    'DCE4FA':'FAEEDF','C3CDE8':'E4D9C9','CBD5EE':'E7DBCC','B3BFE8':'D9CCBD','7F8CC2':'C0AF9F',
    'DCE6FF':'FFEDDC','D6E8FF':'F9E5D1','EDF1FF':'FFF6EB'
}
_RGB = {'14,26,79':'42,29,25','142,197,255':'235,206,170','43,107,230':'100,30,50','245,247,252':'250,247,241','22,35,95':'48,21,30'}
_ANC = re.compile(r'<!-- maison-bourgogne -->.*?<!-- /maison-bourgogne -->\n?', re.S)
_ANCHOR = re.compile(r'<link rel="preload" href="/assets/(?:fonts|maison)/[^"]+\.woff2"[^>]*>\n?')
_MARQUE = re.compile(r'<style id="marque-v1">.*?</style>\n?',re.S)
_IMAGE = re.compile(r'(<img\b[^>]*?src=")/assets/logo-(horiz(?:-tag)?|full|mono)-(ink|ivory)\.webp("[^>]*>)')
_STYLE = re.compile(r'(<style\b[^>]*>)(.*?)(</style>)',re.S)
_TEINTE = re.compile(r'#([0-9A-Fa-f]{6})\b|(?<=\()(14,26,79|142,197,255|43,107,230|245,247,252|22,35,95)(?=[,)])')


def teinter(s):
    return _TEINTE.sub(lambda m: '#' + _COULEURS.get(m[1].upper(), m[1]) if m[1] else _RGB[m[2]], s)


def _dessin(m):
    if m[2]=='mono':
        return m[1]+_BASE+'icone.svg?v=vin'+m[4]
    nom = 'ivoire' if m[3]=='ivory' else 'encre'
    apres = re.sub('width="[0-9]+" height="[0-9]+"','width="573" height="118"',m[4])
    return m[1]+_BASE+'shawez-'+nom+'.svg?v=vin'+apres


def appliquer(s, chemin):
    if '</head>' not in s or chemin.startswith(('admin/', 'de-claude/', 'outils/', 'estimation-en-ligne/', 'biens-a-vendre/')):
        return s
    if 'id="nav"' not in s and 'class="dq-header"' not in s:
        return s
    # L’ancien montage de l’escalier et la seconde copie de la boutique Darcy
    # n’ont plus leur place dans les sélections proposées par les anciens modèles.
    s = re.sub(r"(?m)^ \{f:'(?:v35|v5)',t:.*?\},?\n", '', s)
    s = s.replace("s:'Mandat exclusif · en vente'", "s:'Visite d’archive'")
    s = s.replace("t:'La première photo décide en deux secondes'", "t:'Choisir la première photo d’une annonce'")
    s = s.replace("t:'Une maison de 230 m² avec jardin'", "t:'Une maison avec jardin'")
    s = accorder_profil(s)
    s = dates_films.appliquer(s,chemin)
    if chemin=='cookies/index.html':
        s = s.replace("Ce site ne dépose aucun cookie de mesure d'audience ni de publicité.",
                      "Ce site ne dépose aucun cookie de mesure d'audience ni de publicité sans votre accord.")
    # Une fermeture en cours ne doit jamais masquer le menu rouvert au clavier.
    s = s.replace("setTimeout(function(){menu.hidden=true;},330);",
                  "setTimeout(function(){if(burger.getAttribute('aria-expanded')!=='true')menu.hidden=true;},330);")
    s = s.replace("requestAnimationFrame(function(){menu.classList.add('open');});",
                  "requestAnimationFrame(function(){if(burger.getAttribute('aria-expanded')==='true'){menu.classList.add('open');"
                  "var essais=30;requestAnimationFrame(function focusMenu(){if(!menu.classList.contains('open')||menu.contains(document.activeElement))return;"
                  "if(getComputedStyle(mclose).visibility==='visible')mclose.focus();else if(--essais)requestAnimationFrame(focusMenu);});}});")
    s = s.replace("setTimeout(function(){mclose.focus();},60);","")
    # Plusieurs générateurs réutilisent l'en-tête d'un article comme modèle.
    if not re.search(r'/assets/journal/(?:editions|partages)/', s.split('</head>', 1)[0]):
        s = re.sub(r'<!-- edition-meta -->.*?<!-- /edition-meta -->\s*','',s,flags=re.S)
    s = s.replace('viewBox="0 0 620 720" role="img"', 'viewBox="0 0 620 720" role="group"')
    s = s.replace('/assets/og.jpg', _BASE+'shawez-bourgogne-sourire.jpg?v=vin')
    s = s.replace('/assets/shawez-ali-portrait-veste-verte.webp',_BASE+'shawez-dijon-1000.webp')
    s = s.replace('/assets/logo-full-ink.webp',_BASE+'shawez-encre.svg?v=vin')
    s = s.replace('property="og:site_name" content="Shawez Ali — Immobilier, Dijon"', 'property="og:site_name" content="Shawez Ali — Agent immobilier à Dijon et en Bourgogne"')
    s = _ANC.sub('',s)
    s = _ANCHOR.sub('',_MARQUE.sub('',s))
    s = _STYLE.sub(lambda m:m[1]+teinter(m[2])+m[3],s)
    s = _IMAGE.sub(_dessin, s)
    s = re.sub(r'(<meta name="theme-color" content=")[^"]+',r'\1#FAF7F1',s)
    styles = ['identite']
    js = []
    s = liaisons.appliquer(s,chemin)
    if chemin == 'conseils-vendeurs/film-longere-pierre-analyse-plans/index.html':
        s = s.replace('le film de la longère visible dans notre galerie',
                      'le <a href="/videos/longere-en-pierre/">film de la longère en quatre plans</a>')
    if 'class="sa-local"' in s:
        styles.append('liaisons')
    s = parcours_local.appliquer(s,chemin)
    s = concordance.appliquer(s,chemin)
    if chemin.startswith('prix-immobilier-'):
        if __package__:
            from .seo.dates_prix import appliquer as dater_prix
        else:
            from seo.dates_prix import appliquer as dater_prix
        s = villages.appliquer(s,chemin)
        s = semestre.appliquer(s,chemin)
        s = dater_prix(s, chemin)
        if 'class="sa-semestre"' in s:
            styles.append('semestre')
        if 'class="sa-village"' in s:
            styles.append('villages')
    if chemin.startswith('estimation-immobiliere-dijon/'):
        s = quartiers.appliquer(s,chemin)
        if 'class="sa-q-vie"' in s:
            styles.append('quartiers')
    s = lecture_dijon.appliquer(s, chemin)
    if chemin.startswith('conseils-vendeurs/'):
        s = parcours_guides.appliquer(s, chemin)
    if 'class="sa-lecture-dijon"' in s:
        styles.append('lecture-dijon')
    if chemin in ('index.html','videos-immobilier-dijon/index.html'):
        s = galerie.appliquer(s,chemin)
        styles.append('galerie')
    if chemin == 'index.html':
        # La synchronisation quotidienne retire les fiches sorties du catalogue.
        def adresse(m):
            dossier = os.path.join(os.path.dirname(__file__), '..', m[1].lstrip('/'))
            cible = m[1] if os.path.isfile(os.path.join(dossier, 'index.html')) else '/biens-a-vendre-dijon/'
            return '<a href="' + cible + '"><figure><img src="/assets/maison/'
        s = re.sub(r'<a href="(/biens/[^"]+/)"><figure><img src="/assets/maison/', adresse, s)
        styles.extend(('accueil','carte','podcast'))
        js.extend(('accueil','carte'))
    elif chemin == 'secteurs-dijon-nuits-saint-georges-beaune/index.html':
        if __package__:
            from . import territoire
        else:
            import territoire
        s = territoire.appliquer(s)
        styles.append('territoire')
    elif chemin == 'podcast/index.html':
        styles.append('podcast')
    elif chemin.startswith('conseils-vendeurs/'):
        styles.append('journal')
        if 'id="partager"' in s:
            styles.append('partage')
            js.append('partage')
    elif chemin.startswith('biens/') or chemin == 'biens-a-vendre-dijon/index.html':
        styles.append('biens')
    elif chemin in ('estimer/index.html','estimation-immobiliere-dijon/index.html'):
        styles.append('estimation')
        if chemin == 'estimation-immobiliere-dijon/index.html':
            s = prix_pieces.appliquer(s)
            styles.append('pieces')
            js.append('pieces')
    elif chemin == 'shawez-ali-agent-immobilier-dijon/index.html':
        styles.append('portrait')
    s = liens_secteurs.appliquer(s, chemin)
    if chemin == 'prix-immobilier-cote-d-or/index.html' and 'id="serie-dijon"' in s:
        styles.append('comparer-communes')
        js.append('comparer-communes')
    if 'class="film-play"' in s:
        s = s.replace('<figure class="film rv"', '<figure class="sa-film film rv"')
        s = re.sub(r'<button type="button" class="film-play"[^>]*>.*?</button>', '', s, flags=re.S)
    if chemin.startswith('videos/') and 'data-film-direct' in s:
        # Le lecteur personnalisé retire les commandes natives à son démarrage.
        s = re.sub(r'<video\b(?=[^>]*\sid="(?:visite-film|film-longere)")'
                   r'(?![^>]*\scontrols(?=[\s=>]))', '<video controls', s, count=1)
    if 'class="sa-film' in s or 'id="film-longere"' in s:
        styles.append('visites')
        js.append('visites')
    if any(x in s for x in ('class="route sa-cinema"', 'class="sa-index"', 'class="sa-reperes"')):
        styles.append('cinema')
    if chemin == 'index.html':
        s = s.replace('<div class="acc-equipe">', '<div class="acc-equipe" role="group" aria-label="Les étapes du tournage">')
    tableaux = '<table' in s and chemin.startswith(('prix-immobilier-', 'conseils-vendeurs/'))
    if tableaux or chemin == 'index.html':
        js.append('lecture-mobile')
    if (tableaux or chemin in ('index.html','vendre-bien-immobilier-dijon/index.html','vendre-commerce-dijon/index.html')
            or 'class="dq-shell dq-footer"' in s or '<h2 id="biens">' in s):
        styles.append('lecture-mobile')
    bloc=['<!-- maison-bourgogne -->','<link rel="icon" type="image/svg+xml" sizes="any" href="'+_BASE+'icone.svg?v=vin">']
    titre = re.search(r'<h1\b[^>]*>.*?</h1>',s,re.S)
    polices = ['newsreader','manrope']
    if titre and '<em' in titre[0]:
        polices.append('newsreader-italic')
    for police in polices:
        bloc.append(f'<link rel="preload" href="{_BASE}{police}.woff2" as="font" type="font/woff2" crossorigin>')
    for style in styles:
        bloc.append('<link rel="stylesheet" href="' + ressource(style + '.css') + '">')
    for script in js:
        bloc.append('<script defer src="' + ressource(script + '.js') + '"></script>')
    bloc.append('<!-- /maison-bourgogne -->')
    if '--font-display' in s:
        bloc.append('<style id="marque-v1">:root{color-scheme:light;--font-serif:Newsreader,Georgia,serif;--font-text:Manrope,Arial,sans-serif;--font-display:var(--font-text);--font-note:var(--font-text)}</style>')
    if __package__:
        from .seo.finition import traiter as finaliser_page
    else:
        from seo.finition import traiter as finaliser_page
    return finaliser_page(s.replace('</head>','\n'.join(bloc)+'\n</head>',1), chemin)
