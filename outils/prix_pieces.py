"""Dijon. Prix de ventes agrégés par nombre de pièces, janvier à juin 2026."""
import re
from math import floor

# Fichier DVF géolocalisé du 20 octobre 2026, 21231, ventes simples, seuil de 30.
# SHA-256 18f4c6a2e7cfe333e3561a6415389099b20d274a7cce5522227f2c9ab8c8afd9
# Type, pièces, ventes, Q1, médiane, Q3, médiane des €/m², surface bâtie médiane.
# Les quartiles utilisent la méthode exclusive comme dans prix_communes.py.
SERIES = (
    ('Appartement',1,248,65000,76080,91375,3131,26),
    ('Appartement',2,307,95000,122000,144480,2826,45),
    ('Appartement',3,331,119000,155000,189000,2450,63),
    ('Appartement',4,190,132250,174500,245500,2256,78.5),
    ('Appartement',5,74,203750,257791.5,379100,2640.5,106),
    ('Maison',4,43,194000,215000,310000,2777,84),
    ('Maison',5,74,253782.5,356400,463750,2922.5,115),
)
SOURCE='https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'

def chiffre(v):
    return f'{floor(v+0.5):,}'.replace(',', '\u202f')

def panneau(genre,pieces,n,q1,med,q3,m2,surf):
    if n < 30 or not 0 < q1 < med < q3:
        raise ValueError('Série DVF incomplète')
    etiquette = ('1 pièce' if pieces == 1 else f'{pieces} pièces') + (' ou plus' if pieces == 5 else '')
    titre = genre+' · '+etiquette
    repere = round((med-q1)*1000/(q3-q1))
    surface = str(surf).replace('.',',')
    return (f'<div class="dp-vente" data-type="{genre}" data-pieces="{pieces}">'
            f'<h3>{titre}</h3><span class="dp-n">{n} ventes</span>'
            f'<p class="dp-montant">{chiffre(med)}&nbsp;€</p><p class="dp-legende">Prix de vente médian</p>'
            '<svg class="dp-trait" viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true">'
            '<path d="M1 6V26M1 16H999M999 6V26" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/>'
            f'<path d="M{repere} 0v32" stroke="currentColor" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>'
            f'<div class="dp-bornes" aria-hidden="true"><span>{chiffre(q1)}&nbsp;€</span><span>{chiffre(q3)}&nbsp;€</span></div>'
            f'<p class="dp-milieu">La moitié des ventes se situe entre {chiffre(q1)}&nbsp;€ et {chiffre(q3)}&nbsp;€.</p>'
            f'<dl><div><dt>Prix médian au m²</dt><dd>{chiffre(m2)}&nbsp;€</dd></div>'
            f'<div><dt>Surface médiane</dt><dd>{surface}&nbsp;m²</dd></div></dl></div>')

def bloc():
    tableaux = ''.join(panneau(*v) for v in SERIES)
    return ('<!-- dvf-pieces --><section class="shell" id="prix-par-pieces" aria-labelledby="titre-prix-pieces">'
            '<div class="dp-grille"><div class="dp-texte">'
            '<p class="label">Dijon · Janvier à juin 2026</p>'
            '<h2 id="titre-prix-pieces">Les prix de vente <em>par nombre de pièces</em></h2>'
            '<p>À Dijon, sur 331 appartements de trois pièces vendus au premier semestre 2026, le prix médian atteint 155&#8239;000&nbsp;€. '
            'Pour les quatre pièces, il passe à 174&#8239;500&nbsp;€ en appartement et à 215&#8239;000&nbsp;€ en maison.</p>'
            '<div class="dp-choix"></div></div>'
            '<div class="dp-fiches" aria-live="polite" aria-atomic="true">'+tableaux+'</div></div>'
            '<div class="dp-suite"><div><p>Je commence par le quartier et la surface. Pour deux T3 de même taille, je regarde ensuite l’étage, la lumière et les travaux de copropriété.</p>'
            '<p><a class="link" href="#estimation-texte">Comparer deux maisons de 60&nbsp;m² à Montchapet et à Université</a></p>'
            '<p class="dp-source">Source · <a href="'+SOURCE+'">DVF géolocalisée</a>, DGFiP et Etalab, édition du 20 octobre 2026.</p></div>'
            '<a class="btn btn-primary" href="#formulaire">Demander mon avis de valeur <span class="arw" aria-hidden="true">↑</span></a></div>'
            '<details><summary>Quelles ventes sont retenues à Dijon&nbsp;?</summary>'
            '<p>Le calcul porte sur les ventes d’un seul logement dans la commune, du 1er janvier au 30 juin 2026, dépendances éventuelles comprises. '
            'Sur 1&#8239;151 appartements, un seul n’a pas de nombre de pièces exploitable. Sur 156 maisons, seuls deux groupes atteignent le seuil de 30 ventes. '
            'La dernière catégorie réunit les logements de cinq pièces et plus.</p>'
            '<p>Le trait vertical marque le prix médian entre le premier et le troisième quartile. Un quart des ventes se situe sous la borne basse et un quart au-dessus de la borne haute, à l’effet des ex æquo près. '
            'Le prix au m² est calculé vente par vente sur la surface bâtie, qui peut différer de la surface Carrez. Les médianes de prix et de surface sont calculées séparément. '
            'Ces repères décrivent les ventes passées. Vous pouvez aussi <a href="/prix-immobilier-dijon/#ventes-semestre">comparer les prix de janvier à juin en 2025 et 2026 à Dijon</a>.</p></details>'
            '</section>' + guide_t3() + '<!-- /dvf-pieces -->')

def appliquer(s):
    s=re.sub(r'<!-- dvf-pieces -->.*?<!-- /dvf-pieces -->','',s,flags=re.S)
    s=re.sub(r'<!-- acces-pieces -->.*?<!-- /acces-pieces -->','',s,flags=re.S)
    ancre='<!-- dijon-quartiers-pilier -->'
    entree='<p class="estimation-meta">'
    if ancre not in s or entree not in s:
        raise ValueError('Point d’insertion introuvable sur la page d’estimation de Dijon')
    s=s.replace(ancre,bloc()+ancre,1)
    i = s.index('</p>', s.index(entree)) + 4
    return (s[:i]+'<!-- acces-pieces --><div class="est-reperes" role="group" aria-label="Accès direct">'
            '<a class="dp-acces" href="#prix-par-pieces">Prix par pièces</a>'
            '<a href="#t3-dijon">T3 de 60&nbsp;m²</a><a href="#quartiers">Les 9 quartiers</a><a href="#faq">Questions</a>'
            '</div><!-- /acces-pieces -->'+s[i:])


# Recoupe géographique sur les trois années civiles complètes. Ne pas mélanger
# cette sélection à la série semestrielle, qui inclut toutes les surfaces.
# Empreinte DVF ed0d77943c935cc01c9c2a7c6a16227c292b30af0fd466b56d22464001dfb64e
TROIS_PIECES = (
    ('Bourroches, Port du Canal, Valendons et Montagne Sainte-Anne', 'bourroches-port-du-canal-valendons-montagne-sainte-anne', 85, 145000),
    ('Centre-ville', 'centre-ville', 121, 160000),
    ('Chevreul et Parc', 'chevreul-parc', 125, 145000),
    ('Fontaine d’Ouche, Faubourg Raines, Larrey et Motte Giron', 'fontaine-d-ouche-faubourg-raines-larrey-motte-giron', 92, 98775),
    ('Grésilles', 'gresilles', 16, None),
    ('Maladière, Drapeau et Clemenceau', 'maladiere-drapeau-clemenceau', 99, 143500),
    ('Montchapet', 'montchapet', 140, 155000),
    ('Université', 'universite', 79, 137890),
    ('Varennes, Toison d’Or et Joffre', 'varennes-toison-d-or-joffre', 85, 180000),
)


def guide_t3():
    if len({q[1] for q in TROIS_PIECES}) != 9 or sum(q[2] for q in TROIS_PIECES) != 842:
        raise ValueError('Répartition des T3 à vérifier')
    lignes = []
    for nom, slug, n, prix in TROIS_PIECES:
        if (n < 30) != (prix is None):
            raise ValueError('Seuil de publication des T3 à vérifier')
        valeur = chiffre(prix) + '&nbsp;€' if prix else '—'
        lignes.append(f'<tr><th scope="row" style="white-space:normal;overflow-wrap:anywhere">'
                      f'<a href="/estimation-immobiliere-dijon/{slug}/">{nom}</a></th>'
                      f'<td>{n}</td><td>{valeur}</td></tr>')
    return (
        '<section class="shell dq dq-section" id="t3-dijon" aria-labelledby="titre-t3-dijon">'
        '<p class="dq-kicker">Guide du 14 décembre 2026 · Dijon</p>'
        '<h2 id="titre-t3-dijon">Combien se vend un T3 de 60&nbsp;m² à Dijon&nbsp;?</h2>'
        '<p>À Dijon, le prix médian des trois-pièces de 55 à 65&nbsp;m² atteint <strong>148&#8239;000&nbsp;€</strong> '
        'sur 842 ventes enregistrées de 2023 à 2025 dans les données DVF. À Montchapet, la médiane se situe '
        'à 155&#8239;000&nbsp;€ pour 140 ventes, contre 137&#8239;890&nbsp;€ pour 79 ventes dans le quartier Université.</p>'
        '<div class="dq-scroll" role="region" aria-label="Comparaison des trois-pièces par quartier" tabindex="0">'
        '<table><caption>T3 de 55 à 65&nbsp;m² vendus à Dijon de 2023 à 2025. Prix total de vente.</caption>'
        '<thead><tr><th scope="col">Quartier</th><th scope="col">Ventes</th><th scope="col">Médiane</th></tr></thead>'
        '<tbody>' + ''.join(lignes) + '</tbody></table></div>'
        '<p class="dq-note">Aux Grésilles, 16 ventes correspondent à ces critères. Pour cette comparaison par surface, '
        'une médiane est publiée à partir de 30 ventes par secteur.</p>'
        '<h3>Quel prix retenir pour votre appartement&nbsp;?</h3>'
        '<p>Pour un T3 de 60&nbsp;m² à Chevreul, partez des 125 ventes du secteur Chevreul et Parc. '
        'La moitié des prix se situe à 145&#8239;000&nbsp;€ ou moins. Avant de fixer un prix, vérifiez si les ventes '
        'les plus proches comprenaient un garage ou une cave. Ces annexes peuvent être comprises dans le prix de l’acte.</p>'
        '<p>Comparez ensuite l’étage, la présence d’un ascenseur et les travaux votés dans la copropriété. '
        'Deux appartements de même surface peuvent laisser à l’acheteur des budgets de travaux très différents.</p>'
        '<p>Les 331 T3 du <a href="#prix-par-pieces">premier semestre 2026</a> couvrent toutes les surfaces. '
        'Comparer directement les deux médianes ne permet donc pas de mesurer une hausse des prix.</p>'
        '<div class="dq-method"><p>Sources · <a href="' + SOURCE + '">Ventes DVF géolocalisées de la DGFiP et d’Etalab</a>, '
        'années complètes 2023 à 2025, et <a href="https://api-carto.dijon.fr/arcgis/rest/services/OPENDATA/opendata/FeatureServer/66">'
        'contours des quartiers de Dijon</a>. Sélection du 14 décembre 2026. Un seul logement par vente, '
        'trois pièces principales et surface bâtie de 55 à 65&nbsp;m² inclus. La surface bâtie peut différer de la surface Carrez.</p></div>'
        '<p><a class="dq-button" href="#formulaire">Demander un avis de valeur à Dijon →</a></p></section>')
