"""Faire concorder trois réponses FAQPage avec les paragraphes effectivement lus.

La longère est volontairement hors périmètre : la description visible et celle
du sitemap vidéo décrivent les mêmes séquences avec des formulations distinctes.
"""
from html import unescape
import json
import re


_QUESTIONS = {
    'simulateur-pret-immobilier-dijon': 'Comment calculer sa mensualité de prêt ?',
    'agent-immobilier-beaune': 'Quel est le loyer moyen à Beaune ?',
    'estimation-loyer-dijon': 'Quel est le loyer moyen à Dijon ?',
}
_DETAILS = re.compile(
    r'<details\b[^>]*>\s*<summary>([^<]+)</summary>\s*'
    r'<div class="a">((?:(?!</details>).)+?)</div>\s*</details>', re.S)
_SCRIPT = re.compile(
    r'<script\b[^>]*\btype=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.S | re.I)
_TEXTE = re.compile(r'"text"\s*:\s*("(?:[^"\\]|\\.)*")')
_BALISES = re.compile(r'</?(?:p|strong|em)>|<a class="link" href="#[a-z0-9-]+">|</a>')


def _visible(s, question):
    """Refuser les réponses ambiguës ou dont la structure devient inconnue."""
    main = re.search(r'<main\b[^>]*>(.*?)</main>', s, re.S)
    if not main:
        return None
    candidats = [corps for titre, corps in _DETAILS.findall(main[1])
                 if ' '.join(unescape(titre).split()) == question]
    if len(candidats) != 1:
        return None
    # Une simple suppression de <sup> ferait lire une soustraction au lieu d'une puissance.
    texte = candidats[0].replace('<sup>−n</sup>', '⁻ⁿ').replace('</p>', ' ')
    texte = _BALISES.sub('', texte)
    if '<' in texte or '>' in texte:
        return None
    return ' '.join(unescape(texte).split())


def _reponses(donnees, question):
    if isinstance(donnees, list):
        for element in donnees:
            yield from _reponses(element, question)
    elif isinstance(donnees, dict):
        if '@graph' in donnees:
            yield from _reponses(donnees['@graph'], question)
        if donnees.get('@type') == 'FAQPage':
            questions = donnees.get('mainEntity', [])
            if not isinstance(questions, list):
                return
            for item in questions:
                if not isinstance(item, dict) or item.get('@type') != 'Question':
                    continue
                reponse = item.get('acceptedAnswer')
                if (item.get('name') == question and isinstance(reponse, dict)
                        and reponse.get('@type') == 'Answer' and isinstance(reponse.get('text'), str)):
                    yield reponse['text']


def appliquer(s, chemin):
    """Modifier exclusivement la chaîne JSON visée. Laisser intact le reste de la page."""
    slug = str(chemin).removesuffix('index.html').strip('/')
    question = _QUESTIONS.get(slug)
    if not question:
        return s
    visible = _visible(s, question)
    if not visible:
        return s
    candidats = []
    for script in _SCRIPT.finditer(s):
        try:
            bloc = json.loads(script[1])
        except ValueError:
            continue
        candidats.extend((script, texte) for texte in _reponses(bloc, question))
    if len(candidats) != 1:
        return s
    script, ancien = candidats[0]
    if ancien == visible:
        return s
    champs = [m for m in _TEXTE.finditer(script[1]) if json.loads(m[1]) == ancien]
    if len(champs) != 1:
        return s
    debut, fin = champs[0].span(1)
    valeur = json.dumps(visible, ensure_ascii=False).replace('<', r'\u003c')
    return s[:script.start(1) + debut] + valeur + s[script.start(1) + fin:]
