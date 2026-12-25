"""Présentations relues par référence. En cas de changement, le générateur
revient au descriptif usuel. Ne jamais actualiser les empreintes en bloc
sans relire le fond de chaque annonce concernée."""
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re

_CATALOGUE = json.loads(Path(__file__).with_name('lectures-biens.json').read_text(encoding='utf-8'))

def empreinte(annonce):
    # Le passage quotidien ne change pas le fond d'une fiche.
    etat = {k:v for k,v in annonce.items() if k != 'last_seen'}
    return sha256(json.dumps(etat, sort_keys=True, ensure_ascii=False,
                             separators=(',',':')).encode('utf-8')).hexdigest()

def empreinte_redaction(annonce):
    """Prix et disponibilité sont affichés par le générateur courant.

    Aucun de ces textes ne contient de prix de vente. Garder la date du mandat,
    les mentions de vente, la description, les lots, les diagnostics et les photos.
    Un changement de contenu exige une relecture.
    """
    fiche = {k:v for k,v in annonce.items() if k not in (
        'last_seen','status','status_changed','prix','prix_precedent','mentions_agence')}
    car = dict(fiche.get('caracteristiques') or {})
    if 'prix_honoraires_inclus' in car:
        car['prix_honoraires_inclus'] = bool(car['prix_honoraires_inclus'])
    fiche['caracteristiques'] = car
    return empreinte(fiche)


def lecture_valide(annonce):
    item = _CATALOGUE.get(str(annonce.get('ref', '')))
    if (item and annonce.get('status') in ('en vente', 'sous offre', 'sous compromis')
            and item.get('complements')
            and empreinte_redaction(annonce) == item.get('sha256_redaction')):
        return item
    return None


def introduction(annonce):
    article = lecture_valide(annonce)
    if not article:
        return ''
    def texte(s):
        return re.sub(r'(?<=\d) (?=m²|€|%)', '\u00a0', escape(s))
    contenu = ''.join('<p>'+texte(p)+'</p>' for p in article['paragraphes'])
    if article.get('lien'):
        chemin, label = article['lien']
        if re.fullmatch(r'/(?:conseils-vendeurs/[a-z0-9-]+|estimation-immobiliere-dijon/[a-z0-9-]+|prix-immobilier-[a-z-]+|acheter-un-chateau-en-bourgogne)/', chemin):
            contenu += '<p><a class="link" href="'+chemin+'">'+texte(label)+'</a></p>'
    return ('<section class="bf-sec" aria-labelledby="h-lecture-bien">'
            '<h2 id="h-lecture-bien">'+texte(article['titre'])+'</h2>'+contenu+'</section>')


def extrait(annonce):
    """Phrase relue pour Google et l'aperçu WhatsApp, sans prix ni référence."""
    return (lecture_valide(annonce) or {}).get('extrait', '')


def voisinage(annonce):
    """Écoles, commerces et transports de la commune, à placer après la localisation."""
    from reperes_communes import reperes
    return reperes(annonce)
