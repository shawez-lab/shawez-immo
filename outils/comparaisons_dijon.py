"""Ventes publiées par le site. Ne jamais croiser des médianes issues de groupes distincts."""
import csv
import json
import re
import unicodedata
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FICHIER = '/assets/observatoire-dijon/dvf-dijon-s1-2025-2026.csv'
SEUIL = 30
CHEMIN = '/estimation-immobiliere-dijon/'
TITRE = 'Comparer les ventes à Dijon'


def slug(nom):
    cle = unicodedata.normalize('NFKD', nom).encode('ascii', 'ignore').decode().lower()
    return re.sub('[^a-z0-9]+', '-', cle).strip('-')


def groupes(root):
    """Une clé par périmètre, type et nombre de pièces. Aucun prix sous le seuil."""
    resultat = {}
    with (root / FICHIER[1:]).open(encoding='utf-8-sig', newline='') as flux:
        lignes = csv.reader(flux, delimiter=';')
        if next(lignes)[10:] != ['Prix médian €', 'Surface médiane m²']:
            raise ValueError('Contrôler les colonnes du relevé DVF')
        for an, zone, nom, type_bien, axe, groupe, nombre, _, pm2, _, prix, surface in lignes:
            if an != '2026' or not (zone == 'Conseil de quartier' or (zone == 'Commune' and nom == 'Dijon')):
                continue
            if groupe == 'Inconnu' or axe not in ('Ensemble', 'Pièces') or type_bien not in ('Appartement', 'Maison'):
                continue
            ident = slug(nom)
            if ident != 'dijon' and not (root / CHEMIN[1:] / ident / 'index.html').is_file():
                raise ValueError('Fiche de quartier introuvable ' + ident)
            secteur = resultat.setdefault(ident, {'nom': nom.replace(' - ', ' – '), 'Appartement': {}, 'Maison': {}})
            logements = secteur[type_bien]
            key = {'Tous': '0', '5 et plus': '5'}.get(groupe, groupe)
            if key in logements or key not in ('0','1','2','3','4','5'):
                raise ValueError('Groupe de ventes inattendu')
            n = int(nombre)
            if n >= SEUIL:
                if not (int(prix) > 0 and float(surface.replace(',', '.')) > 0 and int(pm2) > 0):
                    raise ValueError('Données de prix incomplètes')
                logements[key] = [n, int(prix), surface, int(pm2)]
            else:
                logements[key] = [n]
    if len(resultat) != 10 or [resultat['dijon'][t]['0'][0] for t in ('Appartement','Maison')] != [1151,156]:
        raise ValueError('Période ou périmètre des ventes à vérifier')
    return resultat


def montant(n):
    return f'{n:,}'.replace(',', '\u202f') + '\u00a0€'


def territoires(root):
    data = groupes(root)
    lignes = []
    for ident, q in sorted(data.items()):
        if ident == 'dijon':
            continue
        stats = q['Appartement']['0']
        prix = montant(stats[3]) + '/m²' if len(stats) > 1 else 'Moins de 30 ventes'
        lignes.append(f'<li><a href="{CHEMIN}{ident}/">{escape(q["nom"])}</a>'
                      f'<span>{stats[0]} ventes</span><strong>{prix}</strong></li>')
    return ('<div id="secteurs-agent"><h3>Votre quartier à Dijon</h3>'
            '<p>À Montchapet, les 85 trois-pièces vendus au premier semestre 2026 avaient une surface médiane de 67 m², '
            'contre 63 m² pour les 331 trois-pièces de Dijon. Cet écart compte quand on compare les prix de vente.</p>'
            '<p>Prix médians au m² des appartements, toutes surfaces et tous nombres de pièces confondus, '
            'de janvier à juin 2026.</p><ul>' + ''.join(lignes) +
            '</ul><p class="secteurs-source">Source DVF · <a href="'+FICHIER+'">Télécharger les ventes agrégées (CSV)</a>. '
            'Je publie une médiane à partir de 30 ventes.</p>'
            '<p><a class="link" href="'+CHEMIN+'#prix-dijon-direct">Comparer les ventes de maisons et d’appartements</a></p></div>')


def preuve_maps(root, lien):
    fiche = json.loads((root/'avis.json').read_text())['fiche']
    if fiche['nom'] != 'Shawez Ali' or escape(fiche['lien_avis'], quote=True) not in lien:
        raise ValueError('Vérifier la fiche personnelle')
    an, mois, jour = fiche['releve_le'].split('-')
    note = str(fiche['note']).replace('.', ',')
    return (f'<div class="avis-personnels"><span>{note}/5 sur {fiche["nombre"]} avis Google</span> '
            f'<small>au {jour}/{mois}/{an}</small> · {lien}</div>')


def interface(root, panneau, script):
    secteurs = groupes(root)
    options = ''.join(f'<option value="{ident}">{escape(q["nom"])}</option>'
                      for ident, q in sorted(secteurs.items()) if ident != 'dijon')
    return (panneau.replace('__SECTEURS__', options),
            script.replace('__COMPARAISONS__', json.dumps(secteurs, ensure_ascii=False, separators=(',', ':')).replace('<','\\u003c')))


STYLE = """
#secteurs-agent{margin:1.4rem 0 2rem;scroll-margin-top:100px}
#secteurs-agent ul{list-style:none;margin:.85rem 0;padding:0}
#secteurs-agent li{display:grid;grid-template-columns:minmax(0,1fr) minmax(5.5em,auto) minmax(7em,auto);align-items:center;gap:.75rem;border-bottom:1px solid var(--line);padding:.8rem 0;font-variant-numeric:tabular-nums}
#secteurs-agent li::before{content:none}
#secteurs-agent li span,#secteurs-agent li strong{font-size:.92rem;text-align:right}
#secteurs-agent a,.avis-personnels a{text-decoration:underline;text-underline-offset:.22em;color:inherit}
#secteurs-agent .secteurs-source{font-size:.89rem}
.avis-personnels{font-size:.92rem;margin:.85rem 0;line-height:1.6}
.avis-personnels span{font-weight:600}
@media(max-width:680px){#secteurs-agent li{grid-template-columns:1fr 1fr;gap:.28rem}#secteurs-agent li a{grid-column:1/-1}#secteurs-agent li span{text-align:left}}
"""
