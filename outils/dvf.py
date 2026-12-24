#!/usr/bin/env python3
"""Ventes réelles DVF de la Côte-d'Or, pour l'estimation en ligne (/estimer/) et pour les pages de prix.

Source : DVF géolocalisées d'Etalab (DGFiP, Licence Ouverte 2.0), publiées en avril et en octobre :
https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees
Un fichier national par année (l'année en cours : un semestre). Leur adresse change à chaque édition, on la lit donc dans
la fiche du jeu de données. L'ancien dossier files.data.gouv.fr/geo-dvf/latest/ est une archive arrêtée à décembre 2025.

Ventes retenues (« ventes simples ») : nature « Vente », un seul logement (un appartement OU une maison)
dans la mutation, avec au plus des dépendances (cave, garage) ; aucun local d'activité ; coordonnées connues ;
surface bâtie entre 9 et 1000 m² ; prix au m² entre 300 et 12 000 €.

Deux dossiers, au même format :
  donnees-estimation/   les 36 derniers mois publiés, année en cours comprise : l'estimation en ligne et ses PDF
  donnees-dvf/          les 3 dernières années complètes : les pages de prix (outils/seo/), qui comparent des années
                        entières. Refait seulement avec --pages, parce que les chiffres écrits dans ces pages en viennent.

  index.json            date des données, période, nombre de ventes, taille des tuiles, liste des tuiles
  t/<x>_<y>.json        une tuile de 0,05° × 0,05° (environ 4 × 5,5 km) :
                        [[lat, lon, type, surface, prix_m2, aaaamm, pieces, terrain], ...]
                        type : 0 = appartement, 1 = maison ; terrain en m² (0 pour un appartement)
  d/<x>_<y>.txt         le détail des mêmes ventes, une par ligne de texte (même ordre que la tuile), pour l'avis de valeur :
                        [prix, voie, commune, jour]  prix = valeur foncière en euros (le prix signé, tel que publié),
                        voie = nom de la voie sans le numéro, jour = jour du mois de la vente

Lancer : python3 outils/dvf.py  (ou --dossier <dossier contenant 21-<année>.csv.gz> pour travailler hors ligne)
À refaire deux fois par an, début mai et début novembre, quand la nouvelle édition est en ligne.
"""
import argparse
import csv
import gzip
import io
import json
import math
import os
import re
import shutil
import sys
import time
import urllib.request
from collections import defaultdict
from datetime import date

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ESTIMATION = os.path.join(RACINE, 'donnees-estimation')
PAGES = os.path.join(RACINE, 'donnees-dvf')
DEP = '21'
FICHE = 'https://www.data.gouv.fr/api/1/datasets/demandes-de-valeurs-foncieres-geolocalisees/'
ENTETES = {'User-Agent': 'shawez-immo.com (estimation en ligne)'}
TUILE = 0.05
MOIS = 36        # durée de la fenêtre de l'estimation
ESSAIS = 8       # data.gouv.fr coupe parfois la connexion : on recommence


def ouvrir(url, lire):
    """Ouvre une adresse et rend lire(réponse), en recommençant si la connexion est coupée."""
    for essai in range(1, ESSAIS + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=ENTETES), timeout=120) as r:
                return lire(r)
        except Exception as e:
            if essai == ESSAIS:
                raise
            print(f'  essai {essai} : {e}, on recommence', flush=True)
            time.sleep(2 * essai)


def fichiers_publies():
    """{année: [adresses]} : les fichiers nationaux de l'édition en ligne (« full-2025.csv.gz », « full-2026-s1.csv.gz »)."""
    fiche = ouvrir(FICHE, lambda r: json.load(r))
    par_annee = defaultdict(list)
    for f in fiche.get('resources', []):
        m = re.search(r'/full-(\d{4})(?:-s[12])?\.csv\.gz$', f.get('url') or '')
        if m:
            par_annee[int(m[1])].append(f['url'])
    return dict(par_annee)


def lignes_departement(url):
    """L'en-tête et les lignes du département d'un fichier national, lu au fil de l'eau (500 Mo une fois ouvert)."""
    repere = f',{DEP},'.encode()

    def trier(r):
        flux = gzip.GzipFile(fileobj=r)
        tete = next(flux)
        return [tete] + [l for l in flux if repere in l]
    return ouvrir(url, trier)


def lire(source):
    """Le texte CSV d'un fichier local du département, ou d'un fichier national en ligne."""
    if source.startswith('http'):
        return io.StringIO(b''.join(lignes_departement(source)).decode('utf-8'), newline='')
    with open(source, 'rb') as f:
        return io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(f.read())), encoding='utf-8', newline='')


def flottant(v):
    try:
        return float(v) if v not in ('', None) else None
    except ValueError:
        return None


def ventes(flux):
    """Regroupe les lignes par mutation et renvoie les ventes simples."""
    mutations = defaultdict(list)
    for l in csv.DictReader(flux):
        if l['code_departement'] == DEP:
            mutations[l['id_mutation']].append(l)
    for mid, lignes in mutations.items():
        l0 = lignes[0]
        if l0['nature_mutation'] != 'Vente':
            continue
        valeur = flottant(l0['valeur_fonciere'])
        if not valeur:
            continue
        locaux = {}       # (id_parcelle, type, surface, pieces, lot1) -> ligne : les lignes sont répétées par nature de culture
        terrains = set()  # (id_parcelle, nature_culture, surface_terrain)
        autre = False
        for l in lignes:
            t = l['type_local']
            if t in ('Appartement', 'Maison'):
                locaux[(l['id_parcelle'], t, l['surface_reelle_bati'], l['nombre_pieces_principales'], l['lot1_numero'])] = l
            elif t in ('Dépendance', ''):
                pass
            else:
                autre = True
            if l['surface_terrain']:
                terrains.add((l['id_parcelle'], l['nature_culture'], l['surface_terrain']))
        if autre or len(locaux) != 1:
            continue
        l = next(iter(locaux.values()))
        surf = flottant(l['surface_reelle_bati'])
        lat, lon = flottant(l['latitude']), flottant(l['longitude'])
        if not surf or lat is None or lon is None or not 9 <= surf <= 1000:
            continue
        pm2 = valeur / surf
        if not 300 <= pm2 <= 12000:
            continue
        maison = l['type_local'] == 'Maison'
        terrain = int(sum(float(s) for _, _, s in terrains)) if maison else 0
        d = l0['date_mutation']  # AAAA-MM-JJ
        try:
            pieces = int(float(l['nombre_pieces_principales'] or 0))
        except ValueError:
            pieces = 0
        detail = [int(round(valeur)), ' '.join((l.get('adresse_nom_voie') or '').split()), ' '.join((l.get('nom_commune') or '').split()), int(d[8:10])]
        yield [round(lat, 5), round(lon, 5), 1 if maison else 0, int(round(surf)), int(round(pm2)),
               int(d[:4] + d[5:7]), pieces, min(terrain, 999999)], d, detail


def debut_fenetre(derniere, mois):
    """Premier jour de la fenêtre : « mois » mois entiers qui finissent avec le mois de la dernière vente publiée."""
    n = int(derniere[:4]) * 12 + int(derniere[5:7]) - mois
    return f'{n // 12:04d}-{n % 12 + 1:02d}-01'


def ecrire(liste, sortie, annees, premiere):
    """Écrit les tuiles, leur détail et l'index d'une liste de ventes [(vente, date, détail), ...]."""
    # Garde-fou : si la source a changé de forme et ne donne presque rien, on ne remplace pas les données en place.
    if len(liste) < 3000:
        sys.exit(f'Seulement {len(liste)} ventes : données non remplacées.')
    tuiles = defaultdict(list)
    for v, _, detail in liste:
        tuiles[(math.floor(v[1] / TUILE), math.floor(v[0] / TUILE))].append((v, detail))
    derniere = max(d for _, d, _ in liste)

    tmp = sortie + '.tmp'
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(os.path.join(tmp, 't'))
    os.makedirs(os.path.join(tmp, 'd'))
    noms = []
    for (x, y), lst in sorted(tuiles.items()):
        lst.sort(key=lambda c: (c[0][0], c[0][1], c[0][5], c[1][3], c[1][0]))
        nom = f'{x}_{y}'
        noms.append(nom)
        with open(os.path.join(tmp, 't', nom + '.json'), 'w') as f:
            json.dump([c[0] for c in lst], f, separators=(',', ':'))
        # le détail, ligne pour ligne : lu seulement pour préparer un avis de valeur (l'estimation en ligne ne le charge pas)
        # une vente par ligne : l'API ne décode que les lignes dont elle a besoin (une douzaine), pas tout le fichier
        with open(os.path.join(tmp, 'd', nom + '.txt'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(json.dumps(c[1], ensure_ascii=False, separators=(',', ':')) for c in lst))
    index = {
        'source': 'DVF géolocalisées (Etalab, DGFiP), Licence Ouverte 2.0',
        'departement': DEP,
        'annees': annees,
        'premiere_vente': premiere,
        'derniere_vente': derniere,
        'genere_le': date.today().isoformat(),
        'ventes': len(liste),
        'tuile': TUILE,
        'tuiles': noms,
        'colonnes': ['lat', 'lon', 'type(0 appartement, 1 maison)', 'surface', 'prix_m2', 'aaaamm', 'pieces', 'terrain'],
        'detail': ['prix', 'voie', 'commune', 'jour'],
    }
    with open(os.path.join(tmp, 'index.json'), 'w') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    # ce qu'un autre outil a rangé dans le dossier (quartiers-dijon.json) reste en place
    if os.path.isdir(sortie):
        for nom in os.listdir(sortie):
            if nom not in ('t', 'd', 'index.json'):
                shutil.move(os.path.join(sortie, nom), os.path.join(tmp, nom))
    shutil.rmtree(sortie, ignore_errors=True)
    os.rename(tmp, sortie)
    print(f'{os.path.basename(sortie)} : {len(liste)} ventes, {len(noms)} tuiles, du {premiere} au {derniere}.')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dossier', help='dossier local contenant 21-<année>.csv.gz (sinon téléchargement)')
    ap.add_argument('--mois', type=int, default=MOIS, help="durée de la fenêtre de l'estimation")
    ap.add_argument('--annees', type=int, default=3, help='nombre d’années complètes pour les pages de prix')
    ap.add_argument('--pages', action='store_true', help='refait aussi donnees-dvf/, puis relancer outils/seo/')
    a = ap.parse_args()

    if a.dossier:
        sources = {int(n[3:7]): [os.path.join(a.dossier, n)] for n in os.listdir(a.dossier)
                   if re.fullmatch(DEP + r'-\d{4}\.csv\.gz', n)}
    else:
        sources = fichiers_publies()
    if not sources:
        sys.exit('Aucune année DVF trouvée.')
    # une année de plus que la durée demandée : la dernière année publiée s'arrête souvent en juin
    lues = sorted(sources)[-(max(math.ceil(a.mois / 12), a.annees if a.pages else 0) + 1):]

    toutes = []
    for an in lues:
        k = len(toutes)
        for src in sorted(sources[an]):
            print('Lecture', src, flush=True)
            toutes += ventes(lire(src))
        print(f'  {an} : {len(toutes) - k} ventes simples', flush=True)
    if not toutes:
        sys.exit('Aucune vente lue : données non remplacées.')

    derniere = max(d for _, d, _ in toutes)
    premiere = debut_fenetre(derniere, a.mois)
    fenetre = [x for x in toutes if x[1] >= premiere]
    ecrire(fenetre, ESTIMATION, sorted({int(d[:4]) for _, d, _ in fenetre}), premiere)

    if a.pages:
        completes = [an for an in lues if max((d for _, d, _ in toutes if d[:4] == str(an)), default='') >= f'{an}-12-15'][-a.annees:]
        ecrire([x for x in toutes if int(x[1][:4]) in completes], PAGES, completes, f'{completes[0]}-01-01')


if __name__ == '__main__':
    main()
