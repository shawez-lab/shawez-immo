"""Orienter le lecteur des guides sélectionnés dès l’encart qui suit le chapeau."""
import json
import re
from html import escape, unescape
from pathlib import Path
from urllib.parse import urlsplit
from urllib.parse import quote


_FICHIER = Path(__file__).with_suffix('.json')
_GUIDES = {
    item['article'].lstrip('/') + 'index.html': item
    for item in json.loads(_FICHIER.read_text(encoding='utf-8'))
}
_ENCART = re.compile(
    r'<!-- acquisition-estimation --><aside class="acq-est" '
    r'aria-label="(?:Votre estimation avec Shawez|Pour aller plus loin)">'
    r'<p class="acq-est-title">[^<]*</p><p class="acq-est-copy">[^<]*</p>'
    r'<div class="acq-est-actions"><a class="btn btn-primary" href="[^"]+">[^<]*'
    r'(?=<span aria-hidden="true">→</span></a>)'
)
_LIEN = re.compile(r'<a\b[^>]*?\bhref=["\'](/[^"\']*)["\']')


_BAS = re.compile(
    r'<div class="card" style="margin-top:32px"><h2>Parlons de votre bien</h2>'
    r'<a class="btn btn-primary" href="/estimer/">Demander une estimation offerte '
    r'<span aria-hidden="true">→</span></a></div>|<!-- choix-bien -->.*?<!-- /choix-bien -->',re.S)


def _avis(chemin):
    origine=quote('/'+chemin.removesuffix('index.html'),safe='')
    return '/estimation-immobiliere-dijon/?origine='+origine+'#formulaire'


def _choix(chemin):
    slug=chemin.split('/')[-2]
    avis=_avis(chemin)
    if re.match(r'(?:location-gerance-|vente-fonds-|vente-restaurant-|cession-commerce-|vendre-commerce-|fonds-de-commerce-)',slug):
        titre='Vous envisagez de céder votre fonds ?'
        texte='Le bail, les comptes et le matériel se lisent ensemble. Commençons par distinguer ce que vous cédez de ce qui reste au propriétaire des murs.'
        actions=[('/vendre-commerce-dijon/','Préparer la cession'),('/contact/','Parler de mon commerce')]
    elif re.match(r'(?:vente-murs-|murs-loues-|vendre-murs-|local-commercial-|bail-commercial-)',slug):
        titre='Combien valent les murs loués ?'
        texte='Un même loyer peut laisser des revenus très différents au propriétaire. Je vérifie avec vous les charges, les travaux et les clauses du bail.'
        actions=[('/immobilier-professionnel-dijon/','Étudier les murs'),('/contact/','Parler de mon local')]
    elif re.match(r'(?:terrain-|vendre-terrain-|chateau-|vendre-chateau-)',slug):
        terrain='terrain' in slug
        titre='Quelle est la valeur de votre terrain ?' if terrain else 'Comment évaluer votre propriété ?'
        texte=('Pour examiner les accès et les possibilités de construction, indiquez-moi la commune et la surface de la parcelle.'
               if terrain else 'Les dépendances, le parc et les travaux à prévoir changent la comparaison avec les demeures voisines. Je vous propose d’en faire le tour ensemble.')
        actions=[('/contact/','Présenter mon terrain' if terrain else 'Présenter ma propriété')]
    else:
        titre='Quel prix pour votre logement ?'
        texte='Je peux examiner votre bien et vous remettre un avis de valeur écrit. Pour un premier repère, le simulateur propose une fourchette si les ventes comparables suffisent. L’accès au résultat se fait par e-mail.'
        actions=[(avis,'Demander un avis de valeur'),('/estimer/','Estimer en ligne')]
    liens=''.join('<a class="'+('link' if i else 'btn btn-primary')+'" href="'+escape(url)+'">'+escape(label)+'</a>' for i,(url,label) in enumerate(actions))
    return ('<!-- choix-bien --><div class="card sa-choix"><h2>'+titre+'</h2><p>'+texte+'</p>'
            '<div class="sa-choix-liens">'+liens+'</div></div><!-- /choix-bien -->')


def appliquer(s, chemin):
    """Conserver les autres boutons, l’appel et les repères du générateur SEO."""
    if re.fullmatch(r'conseils-vendeurs/[a-z0-9-]+/index.html',chemin):
        s = _BAS.sub(lambda _: _choix(chemin),s,count=1)
        s = re.sub(r'(href="/estimer/">)Demander (?:une|mon) estimation offerte',r'\1Estimer en ligne',s)
        # Le texte propose un examen personnel. Garder la simulation sur « Estimer en ligne ».
        s = re.sub(r'(<a href=")(?:https://shawez-immo\.com)?/estimer/(">'
                   r'(?:[Dd]emandez une estimation offerte à|[Ss]ollicitez une estimation offerte auprès de)'
                   r' Shawez Ali</a>)', lambda m: m[1]+_avis(chemin)+m[2], s)
    guide = _GUIDES.get(chemin)
    if not guide:
        return s
    bloc = _ENCART.search(s)
    if not bloc:
        return s
    cible = guide['cible']
    url = urlsplit(cible)
    if url.netloc or not re.fullmatch(r'/(?:[a-z0-9-]+/)+', url.path):
        raise ValueError('Destination interne attendue pour ' + chemin)
    if url.path == guide['article']:
        return s

    # Un autre lien du texte ou des lectures complémentaires peut avoir changé
    # depuis la sélection. Les filtres distincts du catalogue restent utiles.
    debut = s.rfind('<main', 0, bloc.start())
    fin = s.find('</main>', bloc.end())
    reste = s[max(0, debut):bloc.start()] + s[bloc.end():fin if fin >= 0 else None]
    for href in _LIEN.findall(reste):
        voisin = unescape(href).split('#', 1)[0]
        if voisin == cible.split('#', 1)[0]:
            return s

    encart = (
        '<!-- acquisition-estimation --><aside class="acq-est" aria-label="Pour aller plus loin">'
        f'<p class="acq-est-title">{escape(guide["titre"])}</p>'
        f'<p class="acq-est-copy">{escape(guide["texte"])}</p>'
        '<div class="acq-est-actions"><a class="btn btn-primary" '
        f'href="{escape(cible)}">{escape(guide["libelle"])} '
    )
    return s[:bloc.start()] + encart + s[bloc.end():]
