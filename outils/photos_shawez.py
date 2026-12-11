#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Une photo de Shawez par article des Conseils (demande de Shawez du 10/12/2026).

Avant : 259 cartes de /conseils-vendeurs/ affichaient la même photo (costume rose).
Chaque article a désormais sa propre photo de Shawez, adaptée au sujet, rangée dans
assets/conseils/<slug>.webp (1100x1375, en-tête et partage) et
assets/conseils/<slug>-720.webp (720x900, cartes). La liste est photos_shawez.json.

Le script est relançable et doit passer APRÈS les générateurs qui réécrivent les
cartes ou les en-têtes (outils/seo/blog_hubs.py, editorial_hubs.py, illustrer.py) :
  • remplace l'image de chaque carte qui mène à /conseils-vendeurs/<slug>/ ;
  • remplace la photo d'en-tête de l'article (img fetchpriority="high"), son
    og:image, son twitter:image et l'image de l'Article dans le JSON-LD.
L'image du schéma Person (photo de profil de Shawez) n'est pas touchée.

    python3 outils/photos_shawez.py           # écrit
    python3 outils/photos_shawez.py --blanc   # bilan sans écrire
"""
import glob, html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://shawez-immo.com'
LISTE = os.path.join(ROOT, 'outils', 'photos_shawez.json')


def charger():
    d = json.load(open(LISTE, encoding='utf-8'))
    ok = {}
    for slug, alt in d.items():
        if os.path.isfile(os.path.join(ROOT, 'assets', 'conseils', slug + '.webp')) and \
           os.path.isfile(os.path.join(ROOT, 'assets', 'conseils', slug + '-720.webp')):
            ok[slug] = alt
    return ok


CARTE = re.compile(r'(<a class="post rv" href="/conseils-vendeurs/([^/"]+)/">(\s*)<div class="post-img">)(<img\b[^>]*>)')
GENERIQUES = ('portrait-veste-verte', 'portrait-costume-rose')


def cartes(h, photos):
    n = 0
    def rep(m):
        nonlocal n
        slug = m.group(2)
        if slug not in photos:
            return m.group(0)
        img = m.group(4)
        # Cartes mises en avant (sur plusieurs lignes) : on garde leur photo
        # d'origine, sauf si c'est un portrait générique.
        if m.group(3) and not any(g in img for g in GENERIQUES):
            return m.group(0)
        neuf = re.sub(r'src="[^"]*"', 'src="/assets/conseils/%s-720.webp"' % slug, img)
        neuf = re.sub(r'width="\d+"', 'width="720"', neuf)
        neuf = re.sub(r'height="\d+"', 'height="900"', neuf)
        if neuf != img:
            n += 1
        return m.group(1) + neuf
    return CARTE.sub(rep, h), n


def article(h, slug, alt):
    grand = '/assets/conseils/%s.webp' % slug
    m = re.search(r'<img\b[^>]*fetchpriority="high"[^>]*>', h)
    if not m:
        return h, False
    img = m.group(0)
    neuf = re.sub(r'src="[^"]*"', 'src="%s"' % grand, img)
    neuf = re.sub(r'width="\d+"', 'width="1100"', neuf)
    neuf = re.sub(r'height="\d+"', 'height="1375"', neuf)
    neuf = re.sub(r'alt="[^"]*"', 'alt="%s"' % html.escape(alt, quote=True), neuf)
    h2 = h[:m.start()] + neuf + h[m.end():]
    h2 = re.sub(r'(<meta (?:property|name)="(?:og:image|twitter:image)" content=")[^"]*(")',
                r'\g<1>' + SITE + grand + r'\g<2>', h2)
    # image de l'Article dans le JSON-LD (pas celle de Person)
    def ld(mm):
        try:
            data = json.loads(mm.group(1))
        except ValueError:
            return mm.group(0)
        noeuds = data.get('@graph', [data]) if isinstance(data, dict) else []
        for x in noeuds:
            if isinstance(x, dict) and x.get('@type') in ('Article', 'BlogPosting', 'NewsArticle'):
                x['image'] = [SITE + grand] if isinstance(x.get('image'), list) else SITE + grand
        return mm.group(0).replace(mm.group(1), json.dumps(data, ensure_ascii=False))
    h2 = re.sub(r'<script type="application/ld\+json">(.*?)</script>', ld, h2, flags=re.S)
    return h2, h2 != h


def main(ecrire):
    photos = charger()
    nc = na = 0
    for p in [os.path.join(ROOT, 'conseils-vendeurs', 'index.html')]:
        h = open(p, encoding='utf-8').read()
        h2, n = cartes(h, photos)
        nc += n
        if ecrire and h2 != h:
            open(p, 'w', encoding='utf-8').write(h2)
    for slug, alt in photos.items():
        p = os.path.join(ROOT, 'conseils-vendeurs', slug, 'index.html')
        if not os.path.isfile(p):
            continue
        h = open(p, encoding='utf-8').read()
        h2, ch = article(h, slug, alt)
        if ch:
            na += 1
            if ecrire:
                open(p, 'w', encoding='utf-8').write(h2)
    print('%d photos disponibles, %d cartes et %d articles %s' %
          (len(photos), nc, na, 'mis à jour' if ecrire else 'à mettre à jour'))


if __name__ == '__main__':
    main('--blanc' not in sys.argv)
