"""Portraits réels des Conseils, sommaire de la rubrique et partage en bas de page."""
from pathlib import Path
import json
import html
import re
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
DONNEES = json.loads((ROOT / 'outils/journal.json').read_text(encoding='utf-8'))
FICHES = DONNEES['articles']
SITE = 'https://shawez-immo.com'
DOSSIER = 'conseils-vendeurs'
BLOC = re.compile(r'<!-- partage-article -->.*?<!-- /partage-article -->\s*', re.S)
RUBRIQUES = re.compile(r'<!-- rubriques-journal -->.*?<!-- /rubriques-journal -->\s*', re.S)
ESC = html.escape

def propre(texte):
    return ' '.join(html.unescape(re.sub('<[^>]*>', '', texte)).split()).rstrip('.')

def ponctuer(texte):
    return re.sub(r' (?=[:!?;])','\u00a0',texte)

def portrait(fiche, carte=False):
    # Article sur un partenaire : sa photo passe en premier (règle de Shawez, 13/12/2026).
    tete = fiche.get('tete')
    if tete:
        if carte:
            return f'<img src="{tete["carte"]}" alt="" width="480" height="600" loading="lazy" decoding="async">'
        return f'<img src="{tete["src"]}" alt="{ESC(tete["alt"])}" width="{tete["width"]}" height="{tete["height"]}" fetchpriority="high" decoding="async">'
    ref = fiche['photo']
    alt = '' if carte else ESC(DONNEES['portraits'][ref])
    source = '/assets/journal/portraits/' + ref
    taille = 'width="480" height="600"' if carte else ('width="800" height="1000"' if ref in ('film-02','film-09','film-14','film-16','film-17','film-18') else 'width="960" height="1200"')
    if carte:
        return f'<img src="{source}-480.webp" alt="" {taille} loading="lazy" decoding="async">'
    return f'<img src="{source}.webp" alt="{alt}" {taille} fetchpriority="high" decoding="async">'

def partage(slug, fiche):
    lien = SITE + '/conseils-vendeurs/' + slug + '/'
    titre = fiche['titre']
    mail = 'mailto:?subject=' + quote(titre) + '&amp;body=' + quote(titre + '\n\n' + lien, safe='')
    wa = 'https://wa.me/?text=' + quote(titre + '\n' + lien, safe='')
    li = 'https://www.linkedin.com/sharing/share-offsite/?url=' + quote(lien, safe='')
    def visuel(fmt,libelle,taille):
        fichier = '/assets/journal/editions/' + fiche['edition'] + '-' + fmt + '.jpg'
        return f'''<figure class="sa-carte" data-format="{fmt}">
              <a class="sa-couverture" href="{fichier}" target="_blank" rel="noopener" aria-label="Agrandir le visuel {libelle} dans un nouvel onglet"><img loading="lazy" decoding="async" src="{fichier}" alt="" width="1080" height="{taille}"></a>
              <figcaption><strong>{libelle}</strong><span>1 080 × {taille//1000} {taille%1000:03d} px</span>
                <a class="sa-enregistrer" href="{fichier}" download="shawez-ali-{slug}-{fmt}.jpg" aria-label="Télécharger le visuel {libelle}">Télécharger <span aria-hidden="true">↓</span></a>
                <button type="button" class="sa-envoyer" aria-label="Partager le visuel {libelle}" hidden>Partager l’image</button>
              </figcaption></figure>'''
    return f'''<!-- partage-article --><section class="sa-partage" id="partager" aria-labelledby="titre-partage">
          <h2 id="titre-partage">Partager <em>cet article.</em></h2>
          <div class="sa-liens">
            <button type="button" class="sa-natif" hidden>Partager</button>
            <button type="button" class="sa-copie" hidden>Copier le lien</button>
            <a href="{wa}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <a href="{li}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a href="{mail}">E-mail</a>
          </div>
          <details class="sa-insta">
            <summary><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2.5" y="2.5" width="19" height="19" rx="5.6"/><circle cx="12" cy="12" r="4.3"/><circle cx="17.6" cy="6.4" r="1.2" fill="currentColor" stroke="none"/></svg>Instagram · Publication et story</summary>
            <div class="sa-formats">{visuel('post','Publication',1350)}{visuel('story','Story',1920)}</div>
            <div class="sa-note">Enregistrez l’image pour l’ajouter dans Instagram. En story, collez l’adresse de l’article dans le sticker «&nbsp;Lien&nbsp;».</div>
            <button type="button" class="sa-legende" hidden>Copier la légende</button>
          </details>
          <div class="sa-etat" role="status"></div>
          <textarea class="sa-manuel" aria-label="Texte à copier" readonly hidden></textarea>
        </section><!-- /partage-article -->'''

def article(s,slug,fiche):
    photo = SITE + (fiche['tete']['src'] if fiche.get('tete') else '/assets/journal/portraits/' + fiche['photo'] + '.webp')
    apercu = SITE + '/assets/journal/editions/' + fiche['edition'] + '-lien.jpg'
    s = re.sub(r'(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*(")',lambda m:m[1]+ESC(fiche['titre'])+m[2],s)
    s = re.sub(r'<img\b[^>]*fetchpriority="high"[^>]*>',lambda m:portrait(fiche),s,count=1)
    s = re.sub(r'(<meta (?:property|name)="(?:og:image|twitter:image)" content=")[^"]*(")',lambda m:m[1]+apercu+m[2],s)
    s = re.sub(r'<!-- edition-meta -->.*?<!-- /edition-meta -->\s*','',s,flags=re.S)
    meta = ('<!-- edition-meta --><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">'
            '<meta property="og:image:type" content="image/jpeg"><meta property="og:image:alt" content="Shawez Ali — '+ESC(fiche['titre'])+'">'
            '<meta name="twitter:image:alt" content="Shawez Ali — '+ESC(fiche['titre'])+'"><!-- /edition-meta -->\n')
    s = re.sub(r'(<meta property="og:image"[^>]*>\s*)',lambda m:m[1]+meta,s,count=1)
    def ld(m):
        d = json.loads(m[1])
        for item in d.get('@graph',[d]):
            if item.get('@type') not in ('Article','NewsArticle','BlogPosting'):
                continue
            # Les photographies intérieures des deux reportages restent créditées.
            images = [photo,apercu]
            if slug in ('les-suites-indivio-conciergerie-dijon','piscine-dijon-declaration-prealable'):
                images.extend(i for i in item.get('image',[]) if isinstance(i,str) and '/assets/conseils/' in i)
            item['image'] = list(dict.fromkeys(images))
        return m[0].replace(m[1],json.dumps(d,ensure_ascii=False).replace('</','<\\/'))
    s = re.sub(r'<script type="application/ld\+json">(.*?)</script>',ld,s,flags=re.S)
    s = re.sub(r'(<h1\b[^>]*>)(.*?)(</h1>)',lambda m:m[1]+ponctuer(m[2])+m[3],s,count=1,flags=re.S)
    s = BLOC.sub('',s)
    s = re.sub(r'(</div>\s*<aside class="art-side")',lambda m:partage(slug,fiche)+'\n      '+m[1],s,count=1)
    if 'class="sa-raccourci"' not in s:
        s = re.sub(r'(<div class="byline">.*?)(</div>)',lambda m:m[1]+'<a class="sa-raccourci" href="#partager">Partager ↓</a>'+m[2],s,count=1,flags=re.S)
    return s

def index(s):
    s = RUBRIQUES.sub('',s)
    s = re.sub(r'<!-- compléments-conseils -->.*?<!-- /compléments-conseils -->','',s,flags=re.S)
    s = s.replace('Ce qu\'il faut savoir avant <em>de vendre à Dijon.</em>', 'Les clés de l’immobilier <em>en Bourgogne.</em>')
    s = s.replace('Un guide et des articles courts, écrits à partir de ce que je vois sur le terrain. Pas de jargon, pas de promesses, des sources quand il y a des chiffres.', 'Comment défendre le prix d’une maison à Beaune, comparer deux terrasses à Dijon ou préparer la vente d’un commerce ? Je partage ici ce que je regarde en visite.')
    def carte(m):
        fiche = FICHES.get(m[2])
        return m[1]+portrait(fiche,True) if fiche else m[0]
    s = re.sub(r'(<a class="post rv" href="/conseils-vendeurs/([^/"]+)/">\s*<div class="post-img">)<img\b[^>]*>',carte,s)
    ajouts = []
    for slug,fiche in FICHES.items():
        url = '/conseils-vendeurs/'+slug+'/'
        if 'class="post rv" href="'+url+'"' not in s:
            ajouts.append(f'<a class="post rv" href="{url}"><div class="post-img">{portrait(fiche,True)}</div><span class="meta">{ESC(fiche["rubrique"])}</span><h3>{ESC(fiche["titre"])}</h3></a>')
    if ajouts:
        s = s.replace('<div class="posts">','<div class="posts"><!-- compléments-conseils -->'+''.join(ajouts)+'<!-- /compléments-conseils -->',1)
    # L'ordre de lecture des cartes est aussi celui du sommaire structuré.
    def sommaire_ld(m):
        data = json.loads(m[1])
        for item in data.get('@graph',[]):
            if item.get('@id') != SITE + '/conseils-vendeurs/#editorial-guides':
                continue
            liste = []
            for slug in re.findall(r'<a class="post rv" href="/conseils-vendeurs/([^/]+)/">', s):
                if slug in FICHES:
                    liste.append({'@type':'ListItem','url':SITE+'/conseils-vendeurs/'+slug+'/',
                                  'name':FICHES[slug]['titre'],'position':len(liste)+1})
            if len(liste)==len(FICHES):
                item['itemListElement'] = liste
                item['numberOfItems'] = len(liste)
            return m[0].replace(m[1],json.dumps(data,ensure_ascii=False).replace('</','<\\/'))
        return m[0]
    s = re.sub(r'<script type="application/ld\+json">(.*?)</script>',sommaire_ld,s,flags=re.S)
    s = re.sub(r'(<span class="meta">[^<]*</span>\s*<h3>)(.*?)(</h3>)',lambda m:m[1]+ponctuer(m[2])+m[3],s)
    liens = []
    def chapitre(m):
        ident = 'conseils-theme-'+str(len(liens)+1)
        liens.append(f'<a href="#{ident}">{ESC(propre(m[2]))}</a>')
        return '<h2 id="'+ident+'" '+m[1]+'>'+m[2]+'</h2>'
    s = re.sub(r'<h2 (?:id="conseils-theme-\d+" )?(class="display d-l"[^>]*)>(.*?)</h2>',chapitre,s,flags=re.S)
    sommaire = '<!-- rubriques-journal --><details class="journal-index"><summary>Explorer par thème</summary><nav aria-label="Rubriques des conseils">'+''.join(liens)+'</nav></details><!-- /rubriques-journal -->\n'
    s = re.sub(r'(<p class="lede">.*?</p>\s*)',lambda m:m[1]+sommaire,s,count=1,flags=re.S)
    return s

def appliquer(s,chemin):
    if chemin==DOSSIER+'/index.html':
        return index(s)
    if chemin.startswith(DOSSIER+'/'):
        slug = chemin.split('/')[1]
        if slug in FICHES:
            return article(s,slug,FICHES[slug])
    return s

def tout(ecrire=True):
    n=0
    for fichier in [ROOT/DOSSIER/'index.html',*sorted((ROOT/DOSSIER).glob('*/index.html'))]:
        s=fichier.read_text(encoding='utf-8')
        r=appliquer(s,fichier.relative_to(ROOT).as_posix())
        if s!=r:
            if ecrire:
                fichier.write_text(r,encoding='utf-8')
            n+=1
    return n
