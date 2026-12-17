"""Observatoire public et deux éclairages sur le métier de Shawez.

Passer après la création des guides, du portrait et de la galerie.
L’édition S1 2025 et S1 2026 est datée et indépendante des générations
ultérieures. Les distributions sont des agrégats, jamais des adresses.
"""
import csv
import hashlib
import json
import re
import unicodedata
from html import escape
from pathlib import Path

MARCHE = 'marche-immobilier-dijon'
PORTRAIT = 'shawez-ali-agent-immobilier-dijon'
VIDEOS = 'videos-immobilier-dijon'
DOSSIER = 'assets/observatoire-dijon'
FICHIER = 'dvf-dijon-s1-2025-2026.csv'
PDF = 'montchapet-t3-2026.pdf'
FORMULAIRE = '/estimation-immobiliere-dijon/?commune=Dijon&amp;origine=%2Fmarche-immobilier-dijon%2F#formulaire'
REPERE = re.compile(r'<!-- od-ouvre -->.*?<!-- od-ferme -->', re.S)


def bloc(s):
    return '<!-- od-ouvre -->' + s + '<!-- od-ferme -->'


def devant(source, cible, contenu):
    if source.count(cible) != 1:
        raise ValueError('Emplacement de l’observatoire à vérifier : ' + cible)
    return source.replace(cible, bloc(contenu) + cible, 1)


def url(root, fichier):
    chemin = root / DOSSIER / fichier
    if not chemin.is_file():
        raise FileNotFoundError(chemin)
    return '/' + DOSSIER + '/' + fichier + '?v=' + hashlib.sha256(chemin.read_bytes()).hexdigest()[:12]


def entier(x):
    return f'{int(x):,}'.replace(',', ' ')


def graphique(titre, valeurs):
    n, q1, med, q3, prix, surface = valeurs
    r = f'<div class="od-chiffres"><b>{titre}</b> · {n} ventes<br>'
    if not med:
        return r + 'Moins de 30 ventes, prix non affichés.</div>'
    a, m, b = [int(x)/45 for x in (q1, med, q3)]
    return (r + f'{entier(q1)} à {entier(q3)} €/m² · médiane de {entier(med)} €/m²'
            + f'<div class="od-barre" aria-hidden="true"><span style="left:{a:.3f}%;width:{b-a:.3f}%"></span>'
            + f'<i style="left:{m:.3f}%"></i></div></div>')


def secteur(nom):
    texte = unicodedata.normalize('NFKD', nom).encode('ascii', 'ignore').decode().lower()
    return re.sub('[^a-z0-9]+', '-', texte).strip('-')


def marche(root):
    with (root / DOSSIER / FICHIER).open(encoding='utf-8-sig', newline='') as f:
        lecteur = csv.reader(f, delimiter=';')
        next(lecteur)
        lignes = list(lecteur)
    groupes = {tuple(r[:6]): r[6:] for r in lignes}
    if len(groupes) != 534 or any((int(r[6]) < 30) != (not any(r[7:])) for r in lignes):
        raise ValueError('Vérifier la série et le seuil de diffusion avant publication')
    quartiers = sorted({r[2] for r in lignes if r[1] == 'Conseil de quartier'})
    communes = sorted({r[2] for r in lignes if r[1] == 'Commune'} - {'Dijon'})
    if len(quartiers) != 9 or len(communes) != 15:
        raise ValueError('Périmètre modifié')
    choix, graphes, surfaces = [], [], []
    for lieu in ['Dijon'] + quartiers + communes:
        zone = 'Conseil de quartier' if lieu in quartiers else 'Commune'
        ville = 'Dijon' if lieu in quartiers else lieu
        data = [groupes[(an,zone,lieu,bien,'Ensemble','Tous')] for bien in ('Appartement','Maison') for an in ('2025','2026')]
        if lieu == 'Dijon' and [(r[0],r[2]) for r in data] != [('1217','2625'), ('1151','2687'), ('173','3214'), ('156','2973')]:
            raise ValueError('Série différente du millésime documenté')
        chiffres = escape(json.dumps(data, ensure_ascii=False, separators=(',',':')))
        choix.append(f'<option data-ventes="{chiffres}" data-commune="{escape(ville)}">{escape(lieu)}</option>')
        if lieu in quartiers:
            lien = f'<a href="/estimation-immobiliere-dijon/{secteur(lieu)}/">{escape(lieu)}</a>'
            graphes.append(graphique(lien, data[1]))
    for r in lignes:
        if r[:5] == ['2026','Commune','Dijon','Appartement','Surface bâtie']:
            surfaces.append(graphique(escape(r[5]).replace('1000','1 000'),r[6:]))
    return f'''<section id="od-marche" aria-labelledby="comparateur-dijon">
<h2 id="comparateur-dijon">Comment les prix ont-ils évolué dans votre secteur ?</h2>
<p>Comparez les ventes du premier semestre 2025 à celles du premier semestre 2026. Les neuf conseils de quartier font partie de Dijon. Les quinze communes voisines sont présentées séparément.</p>
<div class="od-choix">
<label for="od-secteur">Commune ou conseil de quartier<select id="od-secteur">{choix[0]}<optgroup label="Quartiers de Dijon">{''.join(choix[1:10])}</optgroup><optgroup label="Autour de Dijon">{''.join(choix[10:])}</optgroup></select></label>
<label for="od-type">Type de logement<select id="od-type"><option value="0">Appartement</option><option value="2">Maison</option></select></label></div>
<div id="od-resultat" role="status" aria-live="polite" aria-atomic="true"><h3>Dijon · Appartement</h3>
<div><span>Janv. à juin 2025 · 1 217 ventes</span><strong>2 625 €/m²</strong><span>Prix médian de 125 900 €. Surface médiane de 53 m².</span></div>
<div><span>Janv. à juin 2026 · 1 151 ventes</span><strong>2 687 €/m²</strong><span>Prix médian de 130 000 €. Surface médiane de 53 m².</span></div></div>
<noscript><p>Le choix du secteur nécessite JavaScript. Les graphiques et le fichier de données restent accessibles ci-dessous.</p></noscript>
<p>Le prix, la surface et le prix au mètre carré ont chacun leur médiane. Ils peuvent correspondre à trois logements différents. Pour moins de 30 ventes, seul le nombre de ventes est indiqué.</p>
<div class="ga-liens"><a id="od-formulaire" href="{FORMULAIRE}">Quelles ventes retenir pour mon bien ?</a></div>
<details><summary>Les neuf quartiers de Dijon, du centre aux Bourroches</summary>
<p>Appartements vendus de janvier à juin 2026. La barre représente la moitié centrale des prix. Le trait sombre marque la médiane. Toutes les lignes utilisent la même échelle, de 0 à 4 500 €/m².</p>{''.join(graphes)}</details>
<details><summary>Moins de 30 m² ou une seule pièce ?</summary>
<p>Au premier semestre 2026, 191 appartements de moins de 30 m² se sont vendus à Dijon, à un prix médian de 72 000 €. Les 248 appartements d’une pièce atteignent 76 080 € en médiane. Ces deux groupes se recoupent. Pour un studio près des facultés, je commence par comparer les surfaces et le plan.</p>
<p>Appartements à Dijon par surface bâtie sur ce semestre. La barre indique la moitié centrale et le trait la médiane. Échelle de 0 à 4 500 €/m².</p>{''.join(surfaces)}
<div class="ga-liens"><a href="/estimation-immobiliere-dijon/universite/">Étudier le quartier Université</a></div></details>
<details><summary>Comment refaire le calcul ?</summary>
<p>Ces chiffres couvrent les ventes de janvier à juin 2025 et 2026 de la publication DVF du 20 octobre 2026. La sélection suit la <a href="#methode">méthode détaillée ci-dessous</a>. Les quartiles sont calculés par interpolation inclusive. Les groupes par nombre de pièces, surface et lots se recoupent. Seules les lignes « Ensemble » donnent les totaux de chaque type de logement.</p>
<div class="ga-liens" id="donnees-dvf"><a href="/{DOSSIER}/{FICHIER}" download data-document-public>Chiffres par secteur et type de bien (CSV)</a><a href="https://api-carto.dijon.fr/arcgis/rest/services/OPENDATA/opendata/FeatureServer/66">Limites des quartiers de Dijon Métropole</a></div></details>
</section>
<div class="ga-liens"><a href="/estimation-immobiliere-dijon/#ventes-comparables-dijon">Comparer les prix de vente à Dijon par surface et nombre de pièces</a></div>
<section class="ga-section" aria-labelledby="poids-quartiers"><h2 id="poids-quartiers">A-t-on vendu davantage dans les quartiers les plus chers ?</h2><div>
<p>À Dijon, le prix médian des appartements passe de 2 625 à 2 687 €/m² entre les premiers semestres 2025 et 2026. Si chaque quartier avait gardé sa part des ventes de 2025, la médiane de 2026 aurait atteint <strong>2 683 €/m²</strong>. L’écart avec le chiffre observé est de 4 €/m².</p>
<p>Le centre-ville passe de 280 ventes sur 1 217 à 253 sur 1 151. J’ai donné à chacune de ses 253 ventes un poids de 280 divisé par 253. J’ai fait le même calcul dans les huit autres secteurs, puis cherché le prix qui partage en deux le total pondéré.</p>
<p>La répartition entre quartiers explique peu l’écart dans ce calcul. À l’intérieur du même quartier, la taille et l’état des biens vendus peuvent changer d’une année à l’autre.</p></div></section>
<section class="ga-section" aria-labelledby="t3-montchapet"><h2 id="t3-montchapet">Un T3 à Montchapet a‑t‑il pris 14 700 € en un an ?</h2><div>
<p>De janvier à juin 2025, le prix médian des 90 trois-pièces vendus s’établit à 158 600 €. Un an plus tard, sur 85 ventes, il atteint 173 300 €. La surface médiane passe de 62 à 67 m², tandis que le prix médian au mètre carré recule de 2 624 à 2 612 €.</p>
<p>Si votre appartement fait 60 m², je cherche d’abord des ventes de taille proche. Ensuite, je regarde avec vous le plan et ce que le prix comprenait, par exemple un garage.</p>
<div class="ga-liens"><a href="/{DOSSIER}/{PDF}" data-document-public>Lire la fiche sur les T3 de Montchapet (PDF, 1 page)</a><a href="/estimation-immobiliere-dijon/montchapet/">Comparer mon appartement à Montchapet</a></div></div></section>'''


PLAN = '''<section class="pt-bloc shell" id="od-plan" aria-labelledby="od-plan-titre"><div class="pt-visite"><div><p class="pt-note">Le choix des ventes comparables</p>
<h2 id="od-plan-titre">Que comprenait le prix <em>du voisin ?</em></h2></div>
<div class="pt-recit"><p>Vous habitez Montchapet et le trois-pièces de l’étage vient de se vendre. Avant de reprendre son prix, j’aimerais savoir où s’ouvre la deuxième chambre, de quel côté donne le séjour et si le garage était compris.</p>
<p>Sur place, nous regardons le plan, la lumière et les travaux. Si les ventes de votre rue sont trop rares, je vous explique pourquoi j’ai élargi la recherche. Dans mon avis de valeur écrit, je vous montre les références retenues et les points qui restent à vérifier.</p>
<p><a href="/marche-immobilier-dijon/#t3-montchapet">Voir les trois-pièces de Montchapet</a> · <a href="/estimation-immobiliere-dijon/">Demander un avis de valeur</a></p></div></div></section>'''

FILM = '''<section id="od-film" aria-labelledby="od-film-titre"><h2 id="od-film-titre">À Dijon, quel balcon donne sur les arbres ?</h2>
<p>Dans <a href="/videos/519-appartement-dijon/">le film de ce quatre-pièces</a>, le premier balcon apparaît à 00:20. Sept secondes plus tard, vous voyez l’autre, côté rue. À 00:34, les deux vues sont côte à côte. Le film est muet. Pour comparer le bruit, nous pourrons ouvrir les fenêtres de chaque côté pendant la visite.</p>
<div class="od-col" id="visites-courtes">
<div><h3>Que cache la porte de cette cuisine ?</h3>
<p>À Neuilly-Crimolois, elle ressemble à une porte de placard. Quand je l’ouvre, vous découvrez une pièce entière derrière la cuisine.</p>
<p><a href="https://www.instagram.com/reel/De96mNoN1jl/">Voir l’arrière-cuisine sur Instagram</a></p></div>
<div><h3>À deux pas de Notre-Dame ?</h3>
<p>Dans le centre de Dijon, j’ai lancé le chronomètre au pied de l’église. Suivez le trajet jusqu’à la porte de l’appartement, puis regardez la vue depuis la fenêtre.</p>
<p><a href="https://www.tiktok.com/@shawez_immo/video/7719634515500535073">Suivre le trajet sur TikTok</a></p></div>
</div>
<p>Ces deux visites montrent les lieux au moment du tournage. Retrouvez mes autres vidéos sur <a href="https://www.instagram.com/shawez_immo/">Instagram</a> et <a href="https://www.tiktok.com/@shawez_immo">TikTok</a>.</p>
<details><summary>Comment je prépare une visite filmée avec vous</summary><div class="od-col"><div>
<p>Je suis <a href="/shawez-ali-agent-immobilier-dijon/">Shawez Ali</a>, chez GRAVELIN IMMO à Dijon. Quand vous me confiez la vente, je refais avec vous le trajet d’un visiteur. Faut-il traverser le salon pour rejoindre la chambre ? Peut-on encore sortir sur la terrasse une fois la table en place ?</p>
<p>Je note ce qui doit rester privé. Robin prépare les photos et Jason filme les déplacements entre les pièces. Une marche ou des travaux visibles font partie de la visite.</p></div>
<div><p><a href="/videos/chenove-grands-crus-vue/">À Chenôve</a>, suivez le passage de la salle à manger à la terrasse de 00:13 à 00:19.</p>
<p><a href="/videos/520-appartement-chevigny-saint-sauveur/">À Chevigny</a>, regardez la cuisine en U à 00:06 et la terrasse couverte à 00:11.</p>
<p><a href="/videos/527-immeuble-beaune/">À Beaune</a>, retrouvez la galerie à 00:26, le jardin à 00:29 et le salon à 01:04.</p>
<p>Ces exemples montrent les lieux au moment du tournage. Vérifiez la disponibilité du bien avant tout déplacement.</p></div></div>
<p><a href="/vendre-bien-immobilier-dijon/">Préparer la présentation de mon bien à Dijon</a></p></details></section>'''


def appliquer(root):
    root = Path(root)
    css = '<link rel="stylesheet" href="' + url(root, 'observatoire.css') + '">'
    js = '<script src="' + url(root, 'comparateur.js') + '" defer></script>'
    url(root, PDF)
    modifications = {}
    for nom in (MARCHE, PORTRAIT, VIDEOS):
        fichier = root / nom / 'index.html'
        actuel = fichier.read_text(encoding='utf-8')
        s = REPERE.sub('', actuel)
        s = devant(s, '<!-- maison-bourgogne -->' if '<!-- maison-bourgogne -->' in s else '</head>', css + (js if nom == MARCHE else ''))
        if nom == MARCHE:
            s = devant(s, '<a href="#appartements">Appartements</a>', '<a href="#comparateur-dijon">Comparer les secteurs</a>')
            s = devant(s, '<section class="ga-section" aria-labelledby="appartements">', marche(root))
        elif nom == PORTRAIT:
            s = devant(s, '<section id="langues" class="pt-langues"', PLAN)
        else:
            s = devant(s, '<!-- films-actifs -->', FILM)
        if actuel != s:
            modifications[fichier] = s
    for fichier, contenu in modifications.items():
        fichier.write_text(contenu, encoding='utf-8')
    return len(modifications)


if __name__ == '__main__':
    print('Observatoire et méthodes, pages actualisées', appliquer(Path(__file__).resolve().parents[1]))
