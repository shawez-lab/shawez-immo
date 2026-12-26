"""Où se trouve un bien, tel qu'on l'écrit en public.

Shawez, 26/12/2026 : le château de la réf. 438 se dit « près de Beaune ». Sa commune et son adresse ne se donnent
qu'à un acheteur sérieux et qualifié, de vive voix. La règle tient par référence, dans lieux-discrets.json, pour que
la copie des annonces de l'agence ne remette jamais la commune. Ce dépôt est public : on n'y écrit pas son vrai nom,
ni ici, ni dans un essai, ni dans un message de commit.

Un lieu discret commence toujours par « Près de ». Même règle côté serveur : functions/_lib/lieu.js.
"""
import json, os, re, unicodedata

_PRES_DE = re.compile(r"^Près (de |d['’])", re.I)
_CHEMIN = re.compile(r'^(/vente/\d+)-[^/]+(/.*)$')

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lieux-discrets.json'), encoding='utf-8') as f:
    DISCRETS = {ref: lieu for ref, lieu in json.load(f).items() if not ref.startswith('_')}


def discret(commune):
    return bool(_PRES_DE.match(commune or ''))


def a_lieu(commune, majuscule=False):
    """« à Talant », « près de Beaune »."""
    if discret(commune):
        return ('P' if majuscule else 'p') + commune[1:]
    return ('À ' if majuscule else 'à ') + commune


def adresse_ld(annonce):
    """Adresse pour Google : un lieu discret n'est pas une commune, on s'arrête à la région."""
    if discret(annonce.get('commune')):
        return {'@type': 'PostalAddress', 'addressRegion': 'Bourgogne-Franche-Comté', 'addressCountry': 'FR'}
    return {'@type': 'PostalAddress', 'addressLocality': annonce['commune'],
            'postalCode': annonce.get('cp') or '', 'addressCountry': 'FR'}


def _motif(commune):
    """La commune écrite avec ou sans accents, traits d'union ou « Saint » en entier."""
    lettres = {'a': 'aàâä', 'c': 'cç', 'e': 'eéèêë', 'i': 'iîï', 'o': 'oôö', 'u': 'uùûü'}
    simple = unicodedata.normalize('NFKD', commune).encode('ascii', 'ignore').decode().lower()
    mots = []
    for mot in re.findall(r'[a-z0-9]+', simple):
        mots.append(r'(?:saint|st\.?)' if mot in ('saint', 'st') else ''.join(
            '[%s]' % lettres[x] if x in lettres else re.escape(x) for x in mot))
    return re.compile(r'(?:\b(?:à|de)\s+)?\b' + r"[\s\u00a0'’-]*".join(mots) + r'\b(?:\s*\(\d{5}\))?', re.I)


def carte_discrete(carte):
    """Une ligne de la liste de l'agence, sans la commune quand elle doit rester discrète.

    L'agence ouvre la même fiche quel que soit le nom écrit après le numéro de la commune : on y met « bourgogne »."""
    lieu = DISCRETS.get(carte['ref'])
    if not lieu:
        return carte
    return {**carte, 'commune': lieu, 'cp': '', 'chemin': _CHEMIN.sub(r'\1-bourgogne\2', carte['chemin'])}


def texte_discret(ref, texte, commune):
    """Le texte de l'agence sans le vrai nom de la commune, si elle est discrète."""
    lieu = DISCRETS.get(ref)
    if not lieu or not texte or not commune:
        return texte
    return _motif(commune).sub(lambda m: a_lieu(lieu, majuscule=m.start() == 0), texte)
