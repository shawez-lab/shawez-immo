"""Normalisation finale des médias publics. Les identifiants du catalogue et les sources de l'agence restent stables."""
from pathlib import Path
from html import escape, unescape
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
SITE = 'https://shawez-immo.com'
CONFIG = json.loads(Path(__file__).with_name('medias-site.json').read_text(encoding='utf-8'))
NOMS = CONFIG['noms']
ALT = CONFIG['alt']
FILMS = CONFIG['titres']
MEDIA = re.compile(r'(?<![\w/.-])(?P<host>(?:https?:)?//[\w.:-]+)?/(?P<path>(?:[\w%+.-]+/)*[\w-]+\.(?:webp|avif|jpe?g|png|mp4|svg|webm))(?![\w.-])')
TAG = re.compile(r'<(?:img|video|meta)\b[^>]*>', re.I)
SOURCE = re.compile(r'\ssrc="([^"]*)"')
REEL = re.compile(r"\{f:'(v\d+|equipe-v1)',t:'(?:\\.|[^'\\])*',s:")
BOUTON = re.compile(r'(<button\b[^>]*?aria-label="Agrandir la photo \d+ sur \d+)(".*?<img [^>]+>)',re.S)
EDITION = re.compile(r'<meta property="og:image" content="https://shawez-immo\.com/([^"?]+)')
SITEMAP = '{http://www.sitemaps.org/schemas/sitemap/0.9}loc'
PHOTO = re.compile(r'/(assets/biens/[^/]+/[^/"?]+)-\d+\.webp')
GALERIE = re.compile(r'(<template id="bf-lb-t">)(.*?)(</template>)', re.S)
VUE = re.compile(r'<figure>(<picture>.*?</picture>)(?:<figcaption aria-hidden="true">[^<]*</figcaption>)?</figure>', re.S)


def urls(s):
    """Couvre srcset, poster, liens de téléchargement, flux, scripts et JSON-LD sans toucher aux URL externes."""
    def remplace(m):
        host = m['host'] or ''
        if host and host not in (SITE,'//shawez-immo.com','http://shawez-immo.com'):
            return m[0]
        return host + '/' + NOMS.get(m['path'],m['path'])
    return MEDIA.sub(remplace,s)


def champ(tag, attr, texte):
    valeur = escape(texte, quote=True)
    rep = re.compile(r'(\s' + attr + r'=")[^"]*"')
    if rep.search(tag):
        return rep.sub(lambda m: m[1]+valeur+'"',tag,1)
    return tag.replace('>', ' '+attr+'="'+valeur+'">',1)


def appliquer(s, chemin):
    s = urls(s)
    art = EDITION.search(s)
    fr = not chemin.startswith(('en/','nl/'))
    def balise(m):
        tag = m[0]
        if tag.startswith('<meta'):
            if fr and art and art[1] in ALT and re.search(r'(?:property|name)="(?:og|twitter):image:alt"', tag):
                return champ(tag,'content',ALT[art[1]])
            return tag
        match = SOURCE.search(tag)
        if not match:
            return tag
        k = match[1].removeprefix(SITE).lstrip('/').split('?')[0]
        if tag.startswith('<video'):
            if fr and k in FILMS and 'id="visite-film"' not in tag:
                tag = champ(tag,'aria-label',FILMS[k])
            return tag
        if 'aria-hidden="true"' in tag or 'alt=""' in tag:
            return tag
        if fr and k in ALT and not (chemin=='index.html' and k.startswith('assets/journal/portraits/')):
            tag = champ(tag,'alt',ALT[k])
        elif k.startswith('assets/') and not k.startswith('assets/logo'):
            # L'illustration n'a pas à répéter le titre de la page après sa description.
            tag = re.sub(r'( alt="[^"]{12,}?) — [^"]{12,}"',r'\1"',tag)
        return tag
    s = TAG.sub(balise,s)
    if chemin.startswith('biens/'):
        def bouton(m):
            alt = re.search(r' alt="([^"]+)"',m[2])
            return m[1]+(' · '+alt[1] if alt else '')+m[2]
        s = BOUTON.sub(bouton,s)
        if '<meta name="robots" content="noindex' not in s:
            # La vue reste décrite en entier par le texte alternatif. Dans la galerie,
            # garder la légende de la pièce sans répéter la commune sous chaque photo.
            def legende(m):
                src = SOURCE.search(m[1])
                texte = ALT.get(src[1].lstrip('/'), '') if src else ''
                court = texte.rsplit(', ', 1)[0].strip()
                caption = '<figcaption aria-hidden="true">'+escape(court)+'</figcaption>' if court else ''
                return '<figure>'+m[1]+caption+'</figure>'
            s = GALERIE.sub(lambda m: m[1]+VUE.sub(legende, m[2])+m[3], s)
    if 'function reelHTML(' in s:
        def fiche(m):
            cle = m[1]
            f = NOMS.get(cle+'.mp4')
            if not f:
                return m[0]
            t = FILMS[f].replace("'", "\\'") if fr else m[0].split(",t:'",1)[1][:-4]
            return "{f:'"+cle+"',url:'"+f[:-4]+"',t:'"+t+"',s:"
        s = REEL.sub(fiche,s).replace('MEDIA+r.f+', 'MEDIA+(r.url||r.f)+')
    return s


def plan_images(racine=ROOT):
    """Une URL par vue. Préférer le WebP large et ne pas indexer les icônes ou les annonces retirées."""
    racine = Path(racine)
    ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="'+ns+'" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">']
    for e in ET.parse(racine/'sitemap.xml').iter(SITEMAP):
        assert e.text.startswith(SITE+'/')
        rel = e.text[len(SITE)+1:]
        page = (racine/rel/'index.html').read_text(encoding='utf-8')
        main = page.split('<main',1)[-1].split('</main>',1)[0]
        # Les images des biens suggérés appartiennent à leur propre galerie.
        if rel.startswith('biens/'):
            main = re.sub(r'<section [^>]*aria-labelledby="h-sim2".*?</section>', '', main, flags=re.S)
        photos = {}
        for img in re.finditer(r'<img\b[^>]*>',main):
            t = img[0]
            if 'aria-hidden="true"' in t or 'alt=""' in t:
                continue
            src = SOURCE.search(t)
            if not src:
                continue
            f = src[1].split('?')[0]
            if not f.startswith('/assets/') or not f.endswith(('.webp','.avif','.jpg','.png')):
                continue
            if f.startswith(('/assets/logo','/assets/journal/partages/')):
                continue
            if f.startswith('/assets/biens/') and not rel.startswith('biens/'):
                continue
            match = PHOTO.fullmatch(f)
            if match:
                large = match[1]+'-1200.webp'
                if (racine/large).is_file():
                    f = '/'+large
            photos[f] = True
        for f in re.findall(r'<video\b[^>]*?\bposter="(/[^"?]+)',main):
            photos[f] = True
        if photos:
            out.append('  <url><loc>'+escape(e.text)+'</loc>')
            out.extend('    <image:image><image:loc>'+SITE+escape(i)+'</image:loc></image:image>' for i in photos)
            out.append('  </url>')
    out.append('</urlset>')
    texte = '\n'.join(out)+'\n'
    f = racine/'sitemap-images.xml'
    if not f.exists() or f.read_text(encoding='utf-8')!=texte:
        f.write_text(texte,encoding='utf-8')


if __name__ == '__main__':
    plan_images()
