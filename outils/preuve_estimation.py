"""Dijon, appartements. Prix total par nombre de pièces et par surface, DVF S1 2026."""
from pathlib import Path
import re

# Extrait local du 20/10/2026, 2026-s1.csv
# SHA256 07e7756c424141c4bc28891952a1466b2082b81920e6cf9cbc688001d9e87c0f
# Observatoire, calcul.py, traitement(), Dijon (21231), 1 151 appartements.
# Pièces, surface minimale, effectif, Q1, médiane, Q3 en euros.
# statistics.quantiles(method='exclusive'), arrondi commercial comme prix_pieces.py.
VENTES = (
    (1, 10, 55, 46400, 60000, 70000),
    (1, 20, 111, 66500, 76000, 86600),
    (1, 30, 68, 76625, 89900, 108315),
    (2, 30, 63, 85000, 109000, 123000),
    (2, 40, 145, 100500, 128300, 141310),
    (2, 50, 58, 115500, 142500, 159350),
    (3, 50, 91, 105000, 123400, 142000),
    (3, 60, 143, 132000, 162500, 187000),
    (3, 70, 52, 151100, 185500, 221750),
    (4, 60, 42, 114750, 132200, 150000),
    (4, 70, 55, 116250, 148000, 182200),
    (4, 80, 44, 172875, 220000, 248000),
)
CSS = """
#ventes-comparables-dijon{display:grid;grid-template-columns:4fr 5fr;gap:clamp(28px,6vw,92px);border-top:1px solid var(--line);padding-block:clamp(38px,6vw,84px);scroll-margin-top:106px}
#ventes-comparables-dijon>*{min-width:0}
#ventes-comparables-dijon h2{font-size:clamp(2rem,4vw,3.8rem);line-height:1.04;margin:14px 0 22px}
#ventes-comparables-dijon p:not(.label){font-size:1rem;line-height:1.6;margin:0 0 1em}
#ventes-comparables-dijon details{border-bottom:1px solid var(--line)}
#ventes-comparables-dijon summary{cursor:pointer;padding:15px 0;font:500 1.4rem/1.2 var(--font-serif);color:#641e32}
#ventes-comparables-dijon summary:focus-visible{outline:2px solid currentColor;outline-offset:3px}
#ventes-comparables-dijon dl{margin:0 0 12px;font-variant-numeric:tabular-nums}
#ventes-comparables-dijon dl>div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 0;border-top:1px solid var(--line)}
#ventes-comparables-dijon dt{font-weight:600;white-space:nowrap}
#ventes-comparables-dijon dd{margin:0;text-align:right;font-size:1.2rem;font-weight:650;color:#641e32}
#ventes-comparables-dijon small{display:block;font:500 .84rem/1.55 var(--font-text);color:#523a3c}
#ventes-comparables-dijon .vd-notes{margin-top:24px}
#ventes-comparables-dijon .vd-notes summary{font:650 .96rem/1.35 var(--font-text)}
#ventes-comparables-dijon .vd-notes p{font-size:.9rem}
#ventes-comparables-dijon a{text-decoration:underline;text-underline-offset:3px}
@media(max-width:850px){#ventes-comparables-dijon{grid-template-columns:1fr}}
@media(max-width:380px){#ventes-comparables-dijon small{font-size:.75rem}#ventes-comparables-dijon dt{font-size:.9rem}}
@media print{#ventes-comparables-dijon details::details-content{content-visibility:visible}}
""".strip()

def euros(x):
    return f'{x:,}'.replace(',', '\u202f') + ' €'

def groupe(pieces):
    lignes = []
    for p, surface, n, q1, med, q3 in VENTES:
        if pieces != p:
            continue
        if n < 30 or not 0 < q1 <= med <= q3:
            raise ValueError('Groupe DVF incomplet')
        lignes.append(f'<div><dt>{surface} à {surface+9} m²<small>{n} ventes</small></dt>'
                      f'<dd>{euros(med)}<small>{euros(q1)} – {euros(q3)}</small></dd></div>')
    label = '1 pièce' if pieces == 1 else f'{pieces} pièces'
    return ('<details' + (' open' if pieces == 3 else '') + '><summary>' + label +
            '</summary><dl>' + ''.join(lignes) + '</dl></details>')

def bloc():
    petits, grands = VENTES[6:8]
    return ("""<section class="shell" id="ventes-comparables-dijon" aria-labelledby="titre-ventes-comparables">
<div><p class="label">Dijon · Janvier à juin 2026</p>
<h2 id="titre-ventes-comparables">Prix des appartements à Dijon par surface et nombre de pièces</h2>"""
            f'<p>À Dijon, au premier semestre 2026, les {petits[2]} T3 de 50 à 59 m² se sont vendus à un prix médian de <strong>{euros(petits[4])}</strong>, contre <strong>{euros(grands[4])}</strong> pour les {grands[2]} T3 de 60 à 69 m².</p>'
            f'<p>Entre 59 et 60 m², on change de tranche. Les {euros(grands[4]-petits[4])} d’écart entre les médianes ne donnent pas la valeur de ce mètre carré. Pour un T3 de 59 m², je regarderais aussi les ventes de 60 ou 61 m² dans la même rue, à un étage similaire et dans le même état.</p>'
            '<a class="link" href="#formulaire">Demander un avis de valeur écrit</a></div>'
            '<div><p>Choisissez le nombre de pièces principales. Le <strong>prix médian</strong> figure au-dessus de la fourchette qui regroupe la moitié centrale des ventes.</p>'
            + ''.join(groupe(n) for n in range(1,5)) +
            """<details class="vd-notes"><summary>Pourquoi certaines surfaces manquent-elles ?</summary>
<p>Sur 1 151 ventes d’appartements à Dijon, seules les tranches de 10 m² comptant au moins 30 ventes pour un même nombre de pièces sont affichées. Pour un autre format, consultez les <a href="#prix-par-pieces">prix toutes surfaces confondues</a>. Pour un trois-pièces, vous pouvez aussi <a href="#t3-dijon">comparer les quartiers sur trois ans</a>.</p>
<p>La surface bâtie déclarée peut différer de la surface Carrez. Chaque vente porte sur un seul logement, avec ses éventuelles dépendances. Les bornes correspondent aux premier et troisième quartiles des prix totaux, arrondis à l’euro. L’adresse, l’état et l’étage peuvent changer la comparaison.</p>
<p>Source · <a href="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees">DVF géolocalisée</a>, DGFiP et Etalab, édition du 20 octobre 2026.</p></details></div></section>""")

def appliquer(s: str, root: Path) -> str:
    """Insertion indépendante des sections existantes et du formulaire."""
    for nom, point, contenu in (
        ('style', '<!-- maison-bourgogne -->', '<style>' + CSS + '</style>'),
        ('lien', '<a href="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees">Source DVF</a>',
         '<a href="#ventes-comparables-dijon">Prix par surface et pièces</a> · '),
        ('corps', '<!-- dvf-pieces -->', bloc()),
    ):
        debut, fin = '<!-- vd-' + nom + ' -->', '<!-- /vd-' + nom + ' -->'
        s = re.sub(re.escape(debut) + '.*?' + re.escape(fin), '', s, flags=re.S)
        if point not in s:
            raise ValueError('Point d’insertion manquant pour ventes comparables Dijon · ' + nom)
        s = s.replace(point, debut + contenu + fin + point, 1)
    return s
