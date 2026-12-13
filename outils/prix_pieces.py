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
            '</section><!-- /dvf-pieces -->')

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
            '<a href="#quartiers">Les 9 quartiers</a><a href="#faq">Questions</a>'
            '</div><!-- /acces-pieces -->'+s[i:])
