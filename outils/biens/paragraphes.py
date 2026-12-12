"""Restitue les paragraphes des descriptifs publics, après expurgation.

On ne lit jamais la source agence. Les repères ci-dessous découpent les mots
déjà présents dans le texte, sans compléter une liste manquante.
"""
from html import escape, unescape
import re


_SECTION = re.compile(
    r'(<section\b[^>]*\baria-labelledby=["\']h-bien["\'][^>]*>\s*'
    r'<h2\b[^>]*>[^<]*</h2>\s*(?:<ul\b[^>]*\bclass="bf-atouts"[^>]*>(?:<li>[^<]*</li>)+</ul>\s*)?)'
    r'((?:<p>[^<]*</p>\s*)+)(</section>)', re.S)
_GEO = re.compile(
    r"(?:Les informations sur les risques auxquels ce bien est exposé sont "
    r"disponibles sur le site Géorisques(?:\s*:?\s*(?:https?://)?(?:www\.)?georisques\.gouv\.fr/?)?"
    r"|(?:Les risques auxquels ce bien est exposé\s*:|Informations sur les risques\s*:"
    r"|Les risques auxquels sont exposés le biens sont visibles sur|Risques consultables sur\s*:"
    r"|Consultez l’état des risques naturels et technologiques sur le site officiel\s*:)"
    r"\s*(?:https?://)?(?:www\.)?georisques\.(?:gouv\.)?fr/?)\.?(?=\s|$)")
_ALIAS = {'mandat': '469', 'combottes': '349a', '533': '474', '461bali': '461'}

# Titre éventuel, débuts des éléments dans l'ordre et reprise du texte courant.
# Une liste n'est traitée que si tous ses repères sont présents.
_CARREZ = ('Cour intérieure', 'Rénovation complète', 'Matériaux et prestations',
           'Cuisine et rangements')
_LISTES = {
    '349a': [('Points forts de la propriété :',
              ('Terrain de la maison', 'Piscine pour', "Cuisine d'été", 'Grande cuisine',
               'Séjour lumineux', 'Bureau pour', 'Chambre au rez', "À l'étage"),
              'Des travaux de rafraîchissement')],
    '425': [('', ('Surface :', 'Étage :', 'Caractère :', 'Mobilier :', 'DPE :',
                  'Emplacement :'), 'Un bien rare')],
    '438': [('Caractéristiques principales', ('Surface habitable :', 'Superficie du domaine :'),
             'Le château Vestibule'),
            ('Le château', ('Vestibule d’entrée', 'Trois salons', 'Salle à manger', 'Boudoir',
                            'Cuisine', 'Sept chambres'), 'Dépendances et annexes'),
            ('Dépendances et annexes', ('Maison d’amis', 'Grenier', 'Caves sous', 'Colombier',
                                        'Grange,'), 'Cette propriété d’exception')],
    '461bali': [('Les atouts :', (*_CARREZ, 'Rétroprojecteur', 'Baignoire'), 'Un bien clé en main')],
    '461': [('Les atouts :', ('19,15', *_CARREZ, 'Rétroprojecteur', 'Baignoire'),
             'Un bien clé en main')],
    '463': [('Chaque studio dispose de sa propre identité :', ('BALI :', 'MARRAKECH :', 'SÉNÉGAL :'),
             'Une expérience'),
            ('Les atouts de cet investissement', ('Rentabilité exceptionnelle', 'Immeuble entièrement',
             'Prestations premium', 'Exploitation optimisée', 'Syndic bénévole', 'Emplacement recherché',
             'Aucun travaux', 'Gestion simplifiée'), 'Les appartements sont')],
    '469': [('', ("un hall d'entrée,", 'un vaste séjour/salon', 'une cuisine indépendante,',
                  '3 chambres,', 'une salle de bains', 'le tout sur un sous-sol'),
             'Le bien est posé')],
    '474': [('Les atouts de l’opération :', ('Immeuble entièrement rénové', 'Toiture neuve',
             'Façades rénovées', 'Menuiseries remplacées', 'Parties communes', 'Plateaux viabilisés',
             'Cave privative', 'Emplacement privilégié'), 'Disponibilités :'),
            ('Disponibilités :', ('Surfaces de', 'Prix à partir'), 'Une belle opportunité')],
    '485': [('Le bien propose une configuration rare avec :', ('5 chambres au total', '4 chambres à',
             'Une salle de bain', 'Un grand dressing', 'Une buanderie', 'Un sous-sol accessible',
             'Une place de stationnement', 'Une agréable cour'), 'Ce bien atypique')],
    '494': [('Le bien se compose de :', ('Un bâtiment d’habitation', 'Une ancienne salle',
             'Des dépendances'), 'Grâce à ses importantes')],
    '501': [('Il se compose de :', ('Une entrée', 'Un salon', 'Une cuisine', 'Deux chambres',
             'Une salle de bains'), 'Les petits plus :'),
            ('Les petits plus :', ('Une cave privative', 'Un emplacement', 'Un parking'), '')],
    '504': [('Conditions du viager :', ('Viager occupé', 'Occupant :', 'Bouquet sec :'), 'Cette formule')],
    '506': [('Les atouts :', ('3 chambres', 'Terrasse', 'Sous-sol complet', 'Garage',
             'Pièce supplémentaire', 'Chauffage au fuel', 'Secteur Dijon Sud'), 'Une maison offrant')],
    '512': [("L'appartement offre un bel espace de vie comprenant :", ('Une entrée', 'Un salon-séjour',
             'Une cuisine', 'Trois chambres', 'Une salle de bains', 'Un cellier'), 'Le plus :')],
    '513': [('Les atouts :', ('23,20', *_CARREZ), 'Un bien clé en main')],
    '534': [('Les atouts du bien :', ('Entrée avec', 'Salon/séjour', '2 grandes chambres',
             'Cuisine indépendante', "Salle d'eau", 'Placards intégrés', 'Jardin collectif'), '')],
}

# Quelques titres collés à la phrase suivante par l'import initial.
_ENTETES = {
    '412': 'Situé au 1er étage', '461': 'À deux pas du Parc', '461bali': 'À deux pas du Parc', '463': 'Découvrez une opportunité',
    '500a': 'Située en plein cœur', '534': 'Entièrement rénové en',
}


def _texte(s):
    return escape(re.sub(r'(?<=\d) *(?=m[²2](?!\w)|€|%)', '\u00a0', s.strip()))


def _paragraphes(s):
    morceaux, courant = [], ''
    for phrase in re.split(r'(?<=[.!?…]) +(?=[A-ZÀÂÉÈÊÎÔÛÇ0-9])', s.strip()):
        if courant and len(courant) + len(phrase) > 275:
            morceaux.append(courant)
            courant = ''
        courant = (courant + ' ' + phrase).strip()
    if courant:
        morceaux.append(courant)
    return ''.join('<p>' + _texte(p) + '</p>' for p in morceaux)


def _decouper(s, cle):
    blocs = []
    debut = _ENTETES.get(cle)
    if debut and 0 < s.find(debut) < 110:
        avant, s = s.split(debut, 1)
        blocs.append('<h3 class="bf-rubrique">' + _texte(avant) + '</h3>')
        s = debut + s
    for titre, reperes, fin in _LISTES.get(cle, ()):
        positions, pos = [], s.find(titre)
        if pos < 0:
            continue
        pos += len(titre)
        for mot in (*reperes, fin):
            idx = s.find(mot, pos) if mot else len(s)
            if idx < 0:
                break
            positions.append(idx)
            pos = idx + len(mot)
        else:
            avant = s[:positions[0]].rstrip()
            if titre and not avant.endswith(titre):
                continue
            if titre:
                avant = avant[:-len(titre)]
            blocs.append(_paragraphes(avant))
            if titre:
                blocs.append('<h3 class="bf-rubrique">' + _texte(titre) + '</h3>')
            blocs.append('<ul class="bf-liste">')
            for i, j in zip(positions, positions[1:]):
                blocs.append('<li>' + _texte(s[i:j]) + '</li>')
            blocs.append('</ul>')
            s = s[positions[-1]:]
    return ''.join(blocs) + _paragraphes(s)


def aerer(html, ref):
    """Renvoie la fiche, en ne touchant qu'aux <p> de la section « Le bien »."""
    section = _SECTION.search(html)
    if not section:
        return html
    origine = str(ref).strip().lower()
    cle = _ALIAS.get(origine, origine)
    brut = ' '.join(unescape(p) for p in re.findall(r'<p>([^<]*)</p>', section[2]))
    texte = ' '.join(brut.split())
    if cle == '461':
        texte = texte.replace('petit coin ecterieur', 'petit coin extérieur')
    if origine == '461bali' and '19,18 m² Loi Carrez' in texte:
        # La puce reprise du studio voisin contredit la surface indiquée dans l'introduction.
        texte = texte.replace('Les atouts : 19,15 m² Loi Carrez Cour intérieure', 'Les atouts : Cour intérieure')
        if 'Les atouts : Cour intérieure' in texte:
            cle = '461bali'
    if cle == '469':
        texte = texte.replace('Neuilly-lès-Dijon','Neuilly-Crimolois')
        # Le texte annonce 339 m² là où la fiche structurée indique 352 m².
        texte = re.sub(r'(?<=terrain clos et arboré) de 339 *m[²2](?=, très calme)', '', texte)
    # La mention réglementaire complète, avec lien, doit déjà figurer en clair hors descriptif.
    suite = html[section.end():]
    if re.search(r'<p\b[^>]*>Les informations sur les risques auxquels ce bien est exposé '
                 r'sont disponibles sur le site Géorisques\s*:\s*<a\b[^>]*'
                 r'href="https://www\.georisques\.gouv\.fr/?"[^>]*>[^<]+</a>\.?</p>', suite):
        texte = ' '.join(_GEO.sub('', texte).split())
    # Certaines fiches de terrain n'ont pas de section énergie ni de mention
    # réglementaire distincte. Isoler alors les mentions existantes sans les ôter.
    morceaux, pos = [], 0
    for mention in _GEO.finditer(texte):
        morceaux.append(_decouper(texte[pos:mention.start()].strip(), cle))
        morceaux.append('<p>' + _texte(mention.group()) + '</p>')
        pos = mention.end()
    morceaux.append(_decouper(texte[pos:].strip(), cle))
    return html[:section.start(2)] + ''.join(morceaux) + html[section.end(2):]
