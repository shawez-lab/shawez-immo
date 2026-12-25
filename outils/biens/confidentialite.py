"""Copie assainie des annonces publiques. Aucun accès réseau, disque ou journal."""
from copy import deepcopy
from html import unescape
from html.parser import HTMLParser
import re
from urllib.parse import unquote

# Les espaces insécables sont fréquents dans le texte fourni par l'agence.
_SEP = r'[ \t\u00a0\u202f.\-‑–]*'
_TEL = re.compile(
    r'(?<![\w+])(?:0' + _SEP + r'|(?:\+|00)33' + _SEP +
    r'(?:(?:\(0\)|0)' + _SEP + r')?)[1-9](?:' + _SEP + r'\d{2}){4}(?!\w)')
_MAIL = re.compile(r"(?<![\w.+%-])[\w%+'-]+(?:\.[\w%+'-]+)*@(?:[\w-]+\.)+[^\W\d_]{2,}(?![\w-])", re.I)
_COORD = re.compile(r'(?:(?:tel|mailto):\s*)?(?:' + _MAIL.pattern + r'|' + _TEL.pattern + r')', re.I)
_CONTACT = re.compile(
    r"\b(?:pour (?:tout(?:e|es|s)? |plus (?:d['’]|de ))?(?:renseignements?|informations?|visites?)"
    r"|(?:infos?|informations?|renseignements?|contacts?)\s*(?:&|et)\s*visites?|infos?"
    r"|(?:pour )?(?:me |nous )?contact(?:ez(?:-nous|-moi)?|er)?|conatct|à (?:joindre|contacter)"
    r"|appelez(?:-nous|-moi)?|t[ée]l(?:[ée]phone)?\.?|mobile|portable|courriel|e-?mail|joignable)"
    r"(?=[\s:,.])", re.I)
_MESURE = re.compile(r'€|\b(?:eur(?:os?)?|DPE|GES|kWh|kg|m[²2]|pièces?|chambres?|terrain)\b|%', re.I)
_VENDEUR = re.compile(
    r"\b(?:honoraires?|commission|frais\s+d['’]agence|frais\s+de\s+n[ée]gociation)\b"
    r"(?:\.(?=\d)|[^.!?;\n]){0,100}?\b(?:vendeur(?:s|esse)?|venderesse|cédant)\b"
    r"|\b(?:vendeur|venderesse|cédant)\b[^.!?;\n]{0,45}"
    r"\b(?:supporte|règle|paie|prend en charge)\b[^.!?;\n]{0,25}\b(?:honoraires?|commission|frais d['’]agence)\b", re.I)
# Le numéro d'un diagnostic ou d'un audit donne l'adresse exacte du bien dans la base publique de l'ADEME.
_NUMERO_ADEME = r'\b(?:\d{4}[A-Z]\d{7}|[A-Z]\d{11})[A-Z]\b'
_NOM_NUMERO = (r"(?:(?:\bnum[ée]ro\b|\br[ée]f[ée]rence\b|\br[ée]f\b\.?|\bidentifiant\b|\bn\s?[°º])\s*)?"
               r"(?:(?:de l['’])?ADEME\s*)?(?::\s*)?" + _NUMERO_ADEME)
_CLAUSE_ADEME = re.compile(
    r"\s+porte (?:la |le )" + _NOM_NUMERO + r"\s+et\b"
    r"|(?:\s*,)?\s*\(\s*" + _NOM_NUMERO + r"\s*\)"
    r"|(?:\s*,)?\s*(?:\b(?:portant|sous)\s+)?(?:\b(?:le|la)\s+)?" + _NOM_NUMERO, re.I)
_MENTION = "Le prix affiché ne comprend aucun honoraire à votre charge."
_IDENTIFIANTS = frozenset({
    'id', 'ref', 'cp', 'first_seen', 'last_seen', 'status_changed', 'status',
    'date', 'cle', 'chemin', 'prix', 'prix_precedent', 'surface', 'pieces',
    'dpe', 'ges', 'dpe_kwh_m2_an', 'ges_kg_co2_m2_an', 'photos',
})
_MARQUEUR = '\uFFF0'


def _national(value):
    return re.sub(r'^(?:0033|33)0?', '0', re.sub(r'\D', '', value))


def contacts_site(html):
    """Coordonnées normalisées des liens explicites de la page officielle."""
    tels, mails = set(), set()

    class Liens(HTMLParser):
        def handle_starttag(self, tag, attrs):
            if tag != 'a':
                return
            href = unquote(dict(attrs).get('href') or '').partition('?')[0]
            proto, _, value = href.strip().partition(':')
            if proto.lower() == 'tel' and _TEL.fullmatch(value):
                tels.add(_national(value))
            elif proto.lower() == 'mailto' and _MAIL.fullmatch(value):
                mails.add(value.casefold())

    doc = Liens()
    doc.feed(html)
    doc.close()
    return tels, mails


def _sans_coordonnees(texte, telephones, courriels):
    permis = {_national(x) for x in telephones}
    emails = {x.casefold() for x in courriels}

    def remplacer(m):
        v = re.sub(r'^(?:tel|mailto):\s*', '', m[0], flags=re.I)
        ok = v.casefold() in emails if '@' in v else _national(v) in permis
        return m[0] if ok else _MARQUEUR

    source = re.sub(r'&(?:nbsp|#(?:x[\da-f]+|\d+)|commat|period|plus);', lambda m: unescape(m[0]), texte, flags=re.I)
    filtre = _COORD.sub(remplacer, source)
    if _MARQUEUR not in filtre:
        return texte
    while _MARQUEUR in filtre:
        avant, _, apres = filtre.partition(_MARQUEUR)
        # Supprimer les invitations orphelines en conservant les mesures,
        # le prix et les phrases descriptives de part et d'autre.
        for m in _CONTACT.finditer(avant, max(0, len(avant) - 125)):
            fin = avant[m.start():]
            if not _COORD.search(fin) and not _MESURE.search(fin) and not re.search(r'[!?;\n]|\.\s+[A-ZÀ-Ü]', fin):
                avant = avant[:m.start()]
                break
        avant = re.sub(r"(?:\b(?:au|ou|et|via|par|sur le)\s*)?[, \t:–-]*$", '', avant, flags=re.I)
        apres = re.sub(r"^[ \t]*(?:(?:ou|et|puis)\s+(?=" + _MARQUEUR + r"|par (?:mail|courriel)|au\b))?", '', apres, flags=re.I)
        if not avant or avant.endswith(('.', '!', '?', '\n')):
            apres = apres.lstrip(' \t,.:–-')
        join = '' if not avant or not apres or apres[0] in ',;.!?\n' or avant.endswith('\n') else ' '
        filtre = avant + join + apres
    return filtre.strip(' \t,;:–-')


def _sans_vendeur(texte):
    """Retirer la clause vendeur, sans déduire d'honoraires acquéreur."""
    if not _VENDEUR.search(texte):
        return texte
    gardes = []
    for morceau in re.split(r'(?<=[.!?;])\s+|\n+', texte):
        m = _VENDEUR.search(morceau)
        if not m:
            gardes.append(morceau)
            continue
        avant = morceau[:m.start()].rstrip(' ,:–-')
        if avant.casefold() in ('le', 'les', 'la'):
            avant = ''
        apres = morceau[m.end():]
        suite = re.search(r'(?:\s*[,|]\s+|\s+[–-]\s+|\s+et\s+)(?=(?:prix|DPE|GES|surface|terrain|honoraires?|acquéreur|charges?|copropriété|taxe|[A-ZÀ-Ü]))', apres)
        if not suite:
            # Une seconde information peut suivre sans ponctuation.
            suite = re.search(r'\s+(?=(?:DPE|GES|[Pp]rix|[Mm]aison|[Aa]ppartement|[Ss]urface|[Tt]errain|[Cc]harges|[Cc]opropriété|[Tt]axe)\b)', apres)
        if avant:
            gardes.append(avant)
        if suite:
            gardes.append(_sans_vendeur(apres[suite.end():]))
    return ' '.join(x for x in gardes if x).strip()


def sans_numero_ademe(texte):
    """Retirer le numéro du diagnostic ou de l'audit, garder la lettre, la date et les valeurs."""
    return _CLAUSE_ADEME.sub('', texte)


def nettoyer_texte(texte, telephones=(), courriels=()):
    if not isinstance(texte, str):
        return texte
    texte = sans_numero_ademe(texte)
    texte = re.sub(r'\b1(?:ère|ere|re) photo\s*:\s*aménagement IA\b',
                   'Première photo avec aménagement virtuel', texte, flags=re.I)
    return _sans_vendeur(_sans_coordonnees(texte, telephones, courriels))


def _nettoyer(value, telephones, courriels, key=''):
    if key in _IDENTIFIANTS:
        return deepcopy(value)
    if isinstance(value, dict):
        return {k: _nettoyer(v, telephones, courriels, k) for k, v in value.items()
                if k.casefold() not in ('honoraires_vendeur', 'honoraires_charge_vendeur')}
    if isinstance(value, list):
        return [_nettoyer(x, telephones, courriels) for x in value]
    if key in ('lien', 'visite_virtuelle', 'url') and isinstance(value, str):
        decoded = unquote(value)
        if _sans_coordonnees(decoded, telephones, courriels) != decoded:
            return None
        return value
    return nettoyer_texte(value, telephones, courriels)


def assainir_annonce(annonce, telephones=(), courriels=()):
    """Copie d'une annonce, prête pour le générateur et l'export JSON."""
    if not isinstance(annonce, dict):
        raise ValueError('Annonce invalide')
    resultat = _nettoyer(annonce, telephones, courriels)
    car = annonce.get('caracteristiques') or {}
    vendeur = 'honoraires_vendeur' in car or 'honoraires_charge_vendeur' in car
    hon = annonce.get('honoraires_texte') or ''
    if _VENDEUR.search(hon) and not re.search(r'acqu[ée]reur|acheteur', hon, re.I):
        vendeur = True
    if vendeur and not resultat.get('honoraires_texte'):
        resultat['honoraires_texte'] = _MENTION
    return resultat


def export_public(etat, masques, telephones=(), courriels=()):
    """Conserve les clés de synchronisation, exclut annonces et posts masqués.

    masques accepte le contenu de masques.json, son sous-dictionnaire
    annonces ou une collection de références. Si le fichier est manquant
    ou impossible à lire, interrompre l'export au lieu de publier sans filtre.
    """
    if not isinstance(etat, dict) or not isinstance(etat.get('annonces'), dict):
        raise ValueError('État des annonces manquant')
    if isinstance(masques, dict) and 'annonces' in masques:
        masques = masques['annonces']
    if not isinstance(masques, (dict, set, frozenset, list, tuple)):
        raise ValueError('Liste des masques indisponible')
    exclues = {str(ref).strip().casefold() for ref in masques}

    def visible(ref):
        return str(ref).strip().casefold() not in exclues

    resultat = {k: deepcopy(v) for k, v in etat.items() if k not in ('annonces', 'posts')}
    resultat['annonces'] = {
        ref: assainir_annonce(a, telephones, courriels)
        for ref, a in etat['annonces'].items() if visible(ref) and visible(a.get('ref', ref))
    }
    if 'posts' in etat:
        resultat['posts'] = [_nettoyer(p, telephones, courriels) for p in etat['posts']
                             if visible(p.get('ref', ''))]
    return resultat
