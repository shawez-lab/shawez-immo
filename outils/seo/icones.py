"""Icônes de la marque personnelle et cartes des guides publics."""
import re

ICO = '<link rel="icon" href="/favicon.ico" sizes="16x16 24x24 32x32 48x48 64x64 128x128 256x256">'
PNG = '<link rel="icon" href="/favicon.png?v=charte" type="image/png" sizes="96x96">'
APPLE = '<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png?v=charte">'
MANIFESTE = '<link rel="manifest" href="/site.webmanifest">'
THEME = '<meta name="theme-color" content="#F7F5F0">'
SVG = '<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/maison/icone.svg?v=charte">'
_IMAGE = re.compile(r'<meta property="og:image" content="([^"]+)">')

def appliquer(s):
    head, sep, body = s.partition('</head>')
    if not sep or '/assets/maison/icone.svg' not in head:
        return s
    head = head.replace('<link rel="icon" href="/favicon.ico" sizes="32x32">', ICO)
    head = head.replace('<link rel="icon" href="/favicon.ico">', ICO)
    head = head.replace('<link rel="icon" href="/favicon.png" type="image/png" sizes="any">', PNG)
    head = head.replace('<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">', APPLE)
    head = head.replace('<link rel="icon" href="/assets/maison/icone.svg?v=charte">', SVG)
    head = head.replace('<link rel="icon" type="image/svg+xml" href="/assets/maison/icone.svg?v=charte">', SVG)
    # Placer les compléments des pages courtes hors des blocs de styles régénérés.
    ajout = ''.join(v for v in (THEME, ICO, PNG, APPLE, MANIFESTE) if v not in head)
    image = _IMAGE.search(head)
    if image and 'name="twitter:image"' not in head:
        ajout += '<meta name="twitter:image" content="' + image[1] + '">'
    if ajout:
        head = head.replace('<title>', ajout + '<title>', 1)
    return head + sep + body
