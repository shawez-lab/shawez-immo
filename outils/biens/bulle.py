"""Ce que la bulle de discussion du site sait des biens à vendre : assets/chat/biens.json.

build_biens.construire() l'écrit avec les valeurs des fiches, pour que la bulle ne dise jamais autre chose que la page.
functions/_lib/biens-chat.js le lit à chaque message : une ligne par bien, et la fiche entière de ceux dont on parle.

Il ne contient que ce que le site montre déjà : jamais d'adresse, de vendeur, de téléphone ni d'honoraires.
"""
import json
import os
import re

FICHIER = os.path.join('assets', 'chat', 'biens.json')
SITE = 'shawez-immo.com'
EXTRAIT_MAX, FICHE_MAX = 340, 2400


def propre(s):
    """Une seule ligne, sans parenthèses : la bulle n'en écrit jamais et recopie ce qu'elle lit."""
    s = re.sub(r'\s+', ' ', str(s or '')).strip()
    return re.sub(r'\s*\(([^()]*)\)', r', \1', s)


def euros(prix):
    return '{:,} €'.format(int(round(prix))).replace(',', ' ')


def debut(texte):
    """Les premières phrases entières, pour savoir de quel quartier et de quel genre de bien il s'agit."""
    phrases, taille = [], 0
    for p in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ü])', texte):
        if taille + len(p) > EXTRAIT_MAX:
            break
        phrases.append(p)
        taille += len(p) + 1
    return ' '.join(phrases)


def bien(a, *, titre, chemin, points=(), textes=()):
    """« points » : les faits courts, dans la ligne. « textes » : la fiche, paragraphe par paragraphe."""
    prix = a.get('prix')
    vus, courts = set(), []
    for p in map(propre, points):
        if p and p.lower() not in vus:
            vus.add(p.lower())
            courts.append(p)
    textes = [t for t in map(propre, textes) if t]
    etat = a['status']
    morceaux = [propre(titre), euros(prix) if prix else 'Prix donné avec le dossier' if a['type'] == 'Fonds de commerce' else 'Prix sur demande']
    if etat != 'en vente':
        morceaux[1] += ', ' + etat
    morceaux += ['Réf. %s' % a['ref'], ', '.join(courts), debut(textes[0]) if textes else '']
    fiche, taille = [], 0
    for t in textes:
        if taille + len(t) <= FICHE_MAX:
            fiche.append(t)
            taille += len(t)
    return {'ref': str(a['ref']), 'chemin': chemin, 'etat': etat, 'prix': int(round(prix)) if prix else None,
            'ligne': '- %s. %s%s' % ('. '.join(m.rstrip('.') for m in morceaux if m), SITE, chemin),
            'fiche': '\n'.join(fiche)}


def ecrire(racine, biens, maj):
    cible = os.path.join(racine, FICHIER)
    contenu = json.dumps({'maj': maj, 'biens': biens}, ensure_ascii=False, indent=1) + '\n'
    if os.path.isfile(cible):
        with open(cible, encoding='utf-8') as f:
            if f.read() == contenu:
                return
    with open(cible, 'w', encoding='utf-8') as f:
        f.write(contenu)
