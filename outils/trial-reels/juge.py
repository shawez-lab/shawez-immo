#!/usr/bin/env python3
"""Juge des Trial Reels : il mesure, il calcule, il décide.

Demande de Shawez (29/10/2026) : « style de vidéo qui marche pas, vous publiez pas. Absolument pas. »
Ce script lit les vues de chaque Trial Reel, donne un verdict par version, par style et par bien,
et écrit outils/trial-reels/juge.json. Le Monteur, l'agent Croissance et Codex obéissent à ce fichier.

Usage :
  python3 outils/trial-reels/juge.py --mesures /tmp/mesures.tsv [--leads /tmp/leads.tsv] [--maintenant 2026-10-30T06:47]
  python3 outils/trial-reels/juge.py --classer "texte de l'accroche ou de la légende"

Fichiers :
  outils/trial-reels/registre.json  une entrée par Trial Reel programmé : écrite par le Monteur au moment
                                    de la programmation, complétée par le Juge (adresse, vues, verdict).
  outils/trial-reels/juge.json      le verdict, réécrit à chaque passage du Juge.
  mesures.tsv (écrit par le Juge à partir de Metricool, une ligne par vidéo, séparateur tabulation) :
      cle  vues  duree_moy  partages  enregistrements  commentaires  [reseau]
      cle = adresse de la vidéo, id du registre (TR-...) ou uuid Metricool de la diffusion ;
            reseau = instagram (défaut), tiktok, youtube, facebook, threads, linkedin, pinterest, bluesky ou gmb.
      Depuis le 03/11/2026 les NEUF réseaux sont mesurés. Avant, cinq d'entre eux publiaient à l'aveugle :
      on nourrissait Threads, LinkedIn, Pinterest, Bluesky et la fiche Google sans jamais savoir si ça servait.
  Depuis le 29/10/2026 (Shawez : « 50 réels par jour », impossible sur Instagram seul), chaque Trial Reel est aussi
  diffusée sur TikTok, YouTube Shorts et Facebook Reels par l'agent Diffuseur, qui note dans l'entrée du registre
  « diffusions » : {"tiktok": {"uuid", "url", "date", "heure"}, "youtube": {...}, "facebook": {...}}.
  Le Juge juge chaque réseau avec sa propre médiane : une version est gagnante dès qu'elle gagne sur un réseau,
  perdante seulement si elle perd partout où elle a été mesurée. Les styles et les biens sont jugés sur ce verdict global.
  leads.tsv (facultatif) : ref  nombre_de_messages_prives   (table D1 dm_instagram, fenêtre de 14 jours)

Rien n'est jamais « dé-interdit » automatiquement : un style interdit le reste tant que Shawez
ou le Boss ne le retire pas à la main de « interdits » dans juge.json.
"""
import argparse
import datetime as dt
import json
import math
import os
import re
import statistics
import sys
from zoneinfo import ZoneInfo

ICI = os.path.dirname(os.path.abspath(__file__))
REGISTRE = os.path.join(ICI, 'registre.json')
JUGE = os.path.join(ICI, 'juge.json')

FENETRE_JOURS = 14      # on juge les Trial Reels des 14 derniers jours
AGE_MIN_H = 24          # un Trial Reel est jugé 24 h après sa publication
GAGNANT_MIN = 30        # gagnant Instagram : au moins 30 vues…
GAGNANT_X = 3           # … et au moins 3 fois la médiane
PERDANT_MIN = 0         # pas de plancher absolu : seule la médiane compte
PERDANT_X = 0.5         # perdant : moins de la moitié de la médiane du réseau
REACTIONS_GAGNANT = 2   # partages + enregistrements + commentaires : à partir de 2, la vidéo gagne
RESEAUX = ['instagram', 'tiktok', 'youtube', 'facebook',
           'threads', 'linkedin', 'pinterest', 'bluesky', 'gmb']   # les 9, depuis le 03/11/2026
MEDIANE_MIN_N = 4        # médiane d'un réseau calculée à partir de 4 vidéos mûres
MINIMUMS = {             # (gagnant : vues au moins, perdant : vues en dessous) par réseau, en plus de la médiane
    # 18/11/2026 : les seuils absolus (1 000 / 300 vues) jugeaient perdante TOUTE vidéo, la médiane Instagram réelle
    # étant de 3 vues. Résultat : 9 styles interdits, 10 biens en pause, aucun gagnant, donc rien à multiplier.
    # Désormais on juge contre la médiane du compte : gagnant à 3 fois la médiane (au moins 30 vues), perdant sous la
    # moitié de la médiane. Et une vidéo qui fait réagir (partage, enregistrement, commentaire) gagne quelles que soient
    # ses vues : c'est ce qui mène au message privé.
    'instagram': (30, 0), 'tiktok': (60, 0), 'youtube': (60, 0), 'facebook': (30, 0),
    # Cinq comptes neufs, ouverts fin octobre 2026 et partis de zéro abonné. Le seuil « gagnant » est bas parce
    # qu'une vidéo qui perce sur un compte neuf est une vraie information ; le seuil « perdant » est quasi nul
    # exprès, pour qu'une audience encore inexistante ne fasse PAS interdire un style qui marche ailleurs.
    # Seule une vidéo qui n'a vraiment rien fait y est comptée perdante. À relever quand les comptes auront grandi.
    'threads': (300, 20), 'linkedin': (300, 20), 'pinterest': (200, 10), 'bluesky': (100, 5), 'gmb': (100, 5)}
STYLE_BAN_N = 2         # style interdit dès 2 versions jugées sans gagnant, avec 2/3 de perdants
BIEN_PAUSE_N = 4        # bien en pause après 4 versions jugées sans gagnant ni message privé
PAUSE_JOURS = 14
TESTS_MAX = 20          # au plus 20 % des versions du jour dans un style à tester
QUOTA_GAGNANTS = 80     # au moins 80 % des versions du jour dans un style gagnant

STYLES = {
    'chiffre_choc': "le prix ou un chiffre fort dès le premier mot (« 2 500 000 € derrière cette porte », « 18 pièces, 520 m², un étang »)",
    'lieu_exception': "le bien d'exception annoncé d'emblée, en une phrase courte (« Château du XVIIIe à 15 min de Beaune », « Marrakech, en plein centre de Dijon »)",
    'revelation': "une porte, un placard ou une pièce cachée qu'on ouvre (« Tu pensais que c'était un placard ? », « Derrière cette porte… »)",
    'defi_1pourcent': "défi pause avec la statistique « Seul 1 % y arrive » ou « 99 % ratent ce moment »",
    'question': "l'accroche est une question posée au spectateur (« Tu choisis quoi ? », « Un week-end ici, tu dis oui ? »)",
    'detail_surprenant': "un équipement inattendu (« Une baignoire balnéo dans 19 m², oui c'est possible »)",
    'business': "rentabilité ou chiffres d'exploitation (« déjà loué en courte durée », « 1,8 M€ encaissés »)",
    'descriptif': "visite guidée : « je te montre », « je commence par », « je te propose », liste de pièces ou d'équipements",
    'pov': "« POV : … »",
    'defi_autre': "défi pause sans la statistique du 1 % (réflexes, chute, pari, « impossible »)",
    'autre': "rien de ce qui précède",
}

PRIX = r"\d[\d\s .,]*\s?(?:€|euros?\b|m€|k€)|\bmillions?\b|\bcent mille\b|\bmille euros\b"


def classer(texte):
    """Style d'une accroche ou d'une légende, d'après son début. Le Monteur écrit le style lui-même ;
    ceci sert pour les Trial Reels programmés par quelqu'un d'autre."""
    t = (texte or '').strip()
    bas = t.lower().replace('’', "'")
    debut = bas.split('\n')[0][:160]
    tete = debut[:40]
    zone = bas[:300]
    if re.match(r"\s*pov\b", debut):
        return 'pov'
    if re.search(r"\b(1|99)\s?%", debut) and re.search(r"pause|ratent|\brate|arrive|réussi|moment|essai", zone):
        return 'defi_1pourcent'
    if re.search(r"\bpause\b|réflexe|reflexe|\bdéfi\b|\bdefi\b|\bpari\b|\bparie\b", zone):
        return 'defi_autre'
    if re.search(PRIX, tete):
        return 'chiffre_choc'
    if re.match(r"\s*\d[\d\s.,]*\s*(pièces|pieces|m²|m2|chambres|hectares|ha\b|appartements|lots)", tete) and not re.match(r"\s*\d{1,2}\s*m²\s*(rénov|renov)", tete):
        return 'chiffre_choc'
    if re.search(r"je (te )?(montre|commence|propose|fais (entrer|découvrir|decouvrir))|un aperçu|voilà les espaces|voici quelques|je voulais te le montrer|^(le|la|les) .{0,40}(puis|ensuite)", debut):
        return 'descriptif'
    if re.search(r"derrière (cette|la) porte|tu pensais|regarde bien|attends (la fin|de voir)|\bcache\b|caché|cachée|secret|porte.{0,60}derrière|pièce derrière", debut):
        return 'revelation'
    if re.match(r"[^:?]{0,60}:\s*[^,]+,[^,]+,", debut):
        return 'descriptif'
    if re.search(r"déjà loué|rentab|chiffre d'affaires|rapporte|investiss|courte durée|bilan", debut):
        return 'business'
    if re.search(r"oui c'est possible|dans \d+\s?m²", debut):
        return 'detail_surprenant'
    if re.match(r"\s*(ce |cet |un |une )?(château|chateau|hôtel particulier|hotel particulier|manoir|villa|loft|maison d'architecte)|.{0,30}en plein (centre|cœur|coeur)", debut):
        return 'lieu_exception'
    premiere_phrase = re.split(r"(?<=[.!?…])\s", debut)[0]
    if '?' in premiere_phrase:
        return 'question'
    if re.search(r"je te montre|je commence|visite", debut):
        return 'descriptif'
    return 'autre'


def lire_json(chemin, defaut):
    try:
        with open(chemin, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return defaut


def ecrire_json(chemin, donnees):
    with open(chemin, 'w', encoding='utf-8') as f:
        json.dump(donnees, f, ensure_ascii=False, indent=1)
        f.write('\n')


def nombre(x):
    x = str(x).strip().replace(' ', '').replace(' ', '') if x is not None else ''
    if not x:
        return None
    valeur = float(x.replace(',', '.'))
    if not math.isfinite(valeur) or valeur < 0:
        raise ValueError('Mesure négative ou non finie')
    return valeur


def format_mesure(x):
    return format(x, 'g').replace('.', ',')


def entier_ou_none(x):
    valeur = nombre(x)
    return int(valeur) if valeur is not None else None


def mesure_verifiee(v, reseau):
    """The historical JSON format is kept; absent provenance is not a zero view."""
    m = v if reseau == 'instagram' else (v.get('reseaux') or {}).get(reseau)
    if not isinstance(m, dict) or not m.get('mesure_le'):
        return None
    vues = m.get('vues')
    if isinstance(vues, bool) or not isinstance(vues, (int, float)):
        return None
    if not math.isfinite(vues) or vues < 0:
        return None
    return m


def age_observation_h(v, reseau, maintenant):
    """Age at measurement, not time elapsed since an early stale observation."""
    m = mesure_verifiee(v, reseau)
    if m is None:
        return None
    try:
        mesure_le = dt.datetime.fromisoformat(m['mesure_le'])
        if mesure_le.tzinfo is not None:
            mesure_le = mesure_le.astimezone(ZoneInfo('Europe/Paris')).replace(tzinfo=None)
        if mesure_le > maintenant:
            return None
        publie_le = quand_reseau(v, reseau)
        age = (mesure_le - publie_le).total_seconds() / 3600
        return age if age >= 0 else None
    except (ValueError, TypeError, KeyError):
        return None


def reactions_fortes(m, reseau):
    champs = ['partages', 'commentaires']
    # Audit 02/12: historical TikTok/YouTube 'enregistrements' actually contain
    # Likes. Preserve raw evidence but do not treat them as native Saves.
    if reseau not in ('tiktok', 'youtube'):
        champs.append('enregistrements')
    return sum(m[k] for k in champs if isinstance(m.get(k), (int, float))
               and not isinstance(m.get(k), bool) and math.isfinite(m[k]) and m[k] >= 0)


def cle_normale(cle, reseau='instagram'):
    """Ramène une adresse à une forme unique par réseau (même vidéo, même clé)."""
    cle = (cle or '').strip()
    m = re.search(r"instagram\.com/reels?/([A-Za-z0-9_-]+)", cle)
    if m:
        return 'https://www.instagram.com/reel/%s/' % m.group(1)
    m = re.search(r"tiktok\.com/.*?/video/(\d+)", cle)
    if m:
        return 'tiktok:%s' % m.group(1)
    m = re.search(r"(?:youtu\.be/|youtube\.com/(?:shorts/|watch\?v=|embed/))([A-Za-z0-9_-]{6,})", cle)
    if m:
        return 'youtube:%s' % m.group(1)
    m = re.search(r"facebook\.com/.*?(?:reel|videos)/(\d+)", cle)
    if m:
        return 'facebook:%s' % m.group(1)
    m = re.search(r"threads\.(?:net|com)/@[^/]+/post/([A-Za-z0-9_-]+)", cle)
    if m:
        return 'threads:%s' % m.group(1)
    m = re.search(r"bsky\.app/profile/[^/]+/post/([A-Za-z0-9]+)", cle)
    if m:
        return 'bluesky:%s' % m.group(1)
    m = re.search(r"pinterest\.[a-z.]+/pin/(\d+)", cle)
    if m:
        return 'pinterest:%s' % m.group(1)
    m = re.search(r"linkedin\.com/.*?(?:urn:li:(?:share|ugcPost|activity):)(\d+)", cle)
    if m:
        return 'linkedin:%s' % m.group(1)
    return cle


def lire_mesures(chemin):
    """{reseau: {cle: mesure}} ; une 7e colonne facultative donne le réseau (instagram par défaut)."""
    mesures = {r: {} for r in RESEAUX}
    with open(chemin, encoding='utf-8') as f:
        for ligne in f:
            ligne = ligne.rstrip('\n')
            if not ligne.strip() or ligne.startswith('#') or ligne.lower().startswith('cle'):
                continue
            c = ligne.split('\t')
            c += [''] * (7 - len(c))
            reseau = (c[6].strip().lower() or 'instagram')
            if reseau not in mesures:
                continue
            mesures[reseau][cle_normale(c[0], reseau)] = {
                'vues': entier_ou_none(c[1]), 'duree_moy': nombre(c[2]), 'partages': entier_ou_none(c[3]),
                'enregistrements': entier_ou_none(c[4]), 'commentaires': entier_ou_none(c[5]),
            }
    return mesures


def lire_leads(chemin):
    leads = {}
    if not chemin:
        return leads
    with open(chemin, encoding='utf-8') as f:
        for ligne in f:
            c = ligne.rstrip('\n').split('\t')
            if len(c) >= 2 and c[0].strip() and not c[0].lower().startswith('ref'):
                n = entier_ou_none(c[1])
                if n is not None:
                    leads[c[0].strip()] = leads.get(c[0].strip(), 0) + n
    return leads


def quand(v):
    return dt.datetime.strptime('%s %s' % (v['date'], v.get('heure', '00:00')), '%Y-%m-%d %H:%M')


def quand_reseau(v, reseau):
    # Le registre récent distingue la fabrication de la publication Instagram.
    # Un horaire explicite invalide ne doit pas retomber sur une fabrication
    # plus ancienne et rendre artificiellement la vidéo mûre.
    if reseau == 'instagram':
        for champ in ('publication_instagram', 'publication'):
            if v.get(champ) is not None:
                texte = v[champ]
                if not isinstance(texte, str) or 'T' not in texte:
                    raise ValueError('Horodatage de publication incomplet')
                publication = dt.datetime.fromisoformat(texte)
                if publication.tzinfo is not None:
                    publication = publication.astimezone(ZoneInfo('Europe/Paris')).replace(tzinfo=None)
                return publication
    d = (v.get('diffusions') or {}).get(reseau) or {}
    if not d:
        return quand(v)
    if not d.get('date'):
        raise ValueError('Date de diffusion manquante pour ce réseau')
    return dt.datetime.strptime('%s %s' % (d['date'], d.get('heure', '00:00')), '%Y-%m-%d %H:%M')


def verdict_reseau(vues, age_h, mediane, reseau, reactions=0, baseline_valide=True):
    if age_h is None:
        return 'donnees_insuffisantes'
    if age_h < AGE_MIN_H:
        return 'en_cours'
    if not baseline_valide:
        return 'donnees_insuffisantes'
    g_min, p_min = MINIMUMS[reseau]
    seuil_g = max(g_min, GAGNANT_X * mediane)
    seuil_p = max(p_min, PERDANT_X * mediane)
    if vues >= seuil_g or reactions >= REACTIONS_GAGNANT:
        return 'gagnant'
    if vues < seuil_p:
        return 'perdant'
    return 'moyen'


def juger(args):
    maintenant = (dt.datetime.strptime(args.maintenant, '%Y-%m-%dT%H:%M') if args.maintenant
                  else dt.datetime.now(ZoneInfo('Europe/Paris')).replace(tzinfo=None, second=0, microsecond=0))
    registre = lire_json(REGISTRE, {'versions': []})
    precedent = lire_json(JUGE, {})
    mesures = lire_mesures(args.mesures)
    leads = lire_leads(args.leads)
    debut = maintenant - dt.timedelta(days=FENETRE_JOURS)

    # 1. Rattacher les mesures au registre : Instagram par id, uuid ou adresse ; les autres réseaux par
    #    l'adresse ou l'uuid notés dans « diffusions », ou par l'id du registre.
    horodatage = maintenant.strftime('%Y-%m-%dT%H:%M')
    for v in registre['versions']:
        mi = mesures['instagram']
        m = mi.get(v['id']) or (mi.get(cle_normale(v.get('url'))) if v.get('url') else None) or mi.get(str(v.get('uuid', '')))
        if m and m.get('vues') is not None:
            v.update(m)
            v['mesure_le'] = horodatage
        for reseau in RESEAUX[1:]:
            d = (v.get('diffusions') or {}).get(reseau) or {}
            mr = mesures[reseau]
            m = (mr.get(cle_normale(d.get('url'), reseau)) if d.get('url') else None) or mr.get(str(d.get('uuid', ''))) or mr.get(v['id'])
            if m and m.get('vues') is not None:
                v.setdefault('reseaux', {})[reseau] = dict(m, mesure_le=horodatage)

    def mesure(v, reseau):
        return mesure_verifiee(v, reseau)

    def mediane_ig(versions):
        valeurs = [m['vues'] for v in versions if (m := mesure(v, 'instagram')) is not None
                   and (age_observation_h(v, 'instagram', maintenant) or 0) >= AGE_MIN_H]
        return statistics.median(valeurs) if valeurs else None

    jugeables = [v for v in registre['versions']
                 if v.get('statut', 'publie') == 'publie' and debut <= quand(v) <= maintenant
                 and any(mesure(v, r) for r in RESEAUX)]
    medianes = {}
    effectifs_murs = {}
    for reseau in RESEAUX:
        murs = [mesure(v, reseau)['vues'] for v in jugeables if mesure(v, reseau)
                and (age_observation_h(v, reseau, maintenant) or 0) >= AGE_MIN_H]
        effectifs_murs[reseau] = len(murs)
        # Keep existing thresholds; withhold verdict if their baseline is unknown.
        medianes[reseau] = statistics.median(murs) if len(murs) >= MEDIANE_MIN_N else 0
    mediane = medianes['instagram']
    seuil_g = max(GAGNANT_MIN, GAGNANT_X * mediane)
    seuil_p = max(PERDANT_MIN, PERDANT_X * mediane)

    # 2. Verdict par version : par réseau, puis global (gagnant quelque part = gagnant ;
    #    perdant partout où c'est mûr = perdant ; rien de mûr = en cours).
    for v in jugeables:
        verdicts = {}
        for reseau in RESEAUX:
            m = mesure(v, reseau)
            if not m:
                continue
            age_h = age_observation_h(v, reseau, maintenant)
            verdicts[reseau] = verdict_reseau(m['vues'], age_h, medianes[reseau], reseau,
                                              reactions_fortes(m, reseau), effectifs_murs[reseau] >= MEDIANE_MIN_N)
            if reseau != 'instagram':
                m['verdict'] = verdicts[reseau]
        v['verdicts'] = verdicts
        v['vues_total'] = sum(mesure(v, r)['vues'] for r in RESEAUX if mesure(v, r))
        # Do not manufacture an Instagram measurement from another network.
        murs = [x for x in verdicts.values() if x not in ('en_cours', 'donnees_insuffisantes')]
        if 'gagnant' in verdicts.values():
            v['verdict'] = 'gagnant'
        elif not murs:
            v['verdict'] = 'en_cours' if 'en_cours' in verdicts.values() else 'donnees_insuffisantes'
        elif all(x == 'perdant' for x in murs):
            v['verdict'] = 'perdant'
        else:
            v['verdict'] = 'moyen'

    juges = [v for v in jugeables if v['verdict'] not in ('en_cours', 'donnees_insuffisantes')]

    # 3. Verdict par style.
    interdits = dict(precedent.get('interdits', {}))
    styles = {}
    for nom, definition in STYLES.items():
        vs = [v for v in juges if v.get('style') == nom]
        g = sum(1 for v in vs if v['verdict'] == 'gagnant')
        p = sum(1 for v in vs if v['verdict'] == 'perdant')
        n = len(vs)
        if nom not in interdits and n >= STYLE_BAN_N and g == 0 and p >= math.ceil(2 * n / 3):
            interdits[nom] = {'depuis': maintenant.strftime('%Y-%m-%d'), 'source': 'juge',
                              'raison': '%d versions jugées, %d perdantes, aucune gagnante' % (n, p)}
        if nom in interdits:
            statut = 'interdit'
        elif g >= 1 and g >= p:
            statut = 'gagnant'
        elif n < STYLE_BAN_N:
            statut = 'a_tester'
        else:
            statut = 'neutre'
        meilleure = max(vs, key=lambda x: x.get('vues_total', x.get('vues', 0))) if vs else None
        styles[nom] = {
            'definition': definition, 'statut': statut, 'versions_jugees': n, 'gagnants': g, 'perdants': p,
            'mediane_vues': mediane_ig(vs),
            'meilleure': {'id': meilleure['id'], 'vues': meilleure.get('vues_total', meilleure.get('vues'))} if meilleure else None,
        }

    # 4. Verdict par bien.
    pauses = {ref: p for ref, p in precedent.get('biens_en_pause', {}).items()
              if p.get('jusqu_au', '') >= maintenant.strftime('%Y-%m-%d')}
    biens = {}
    for ref in sorted({v.get('ref') for v in juges if v.get('ref') and v.get('ref') != 'defi'}):
        vs = [v for v in juges if v.get('ref') == ref]
        g = sum(1 for v in vs if v['verdict'] == 'gagnant')
        nl = leads.get(ref)  # absent file/row means unavailable, not zero
        if ref not in pauses and len(vs) >= BIEN_PAUSE_N and g == 0 and nl == 0:
            pauses[ref] = {'jusqu_au': (maintenant + dt.timedelta(days=PAUSE_JOURS)).strftime('%Y-%m-%d'),
                           'source': 'juge', 'raison': '%d versions jugées, aucune gagnante, aucun message privé' % len(vs)}
        biens[ref] = {
            'versions_jugees': len(vs), 'gagnants': g, 'messages_prives': nl,
            'mediane_vues': mediane_ig(vs),
            'statut': 'en_pause' if ref in pauses else ('fort' if g >= 1 else 'actif'),
        }

    recents = sorted([v for v in jugeables if v['verdict'] == 'gagnant' and (maintenant - quand(v)).days <= 3],
                     key=lambda x: -x.get('vues_total', x.get('vues', 0)))
    gagnants_styles = [s for s, d in styles.items() if d['statut'] == 'gagnant']
    a_tester = [s for s, d in styles.items() if d['statut'] in ('a_tester', 'neutre') and s != 'autre']

    juge = {
        'maj': maintenant.strftime('%Y-%m-%dT%H:%M'),
        'regles': {
            'fenetre': 'Trial Reels publiés depuis %d jours, jugés %d h après publication' % (FENETRE_JOURS, AGE_MIN_H),
            'gagnant': 'au moins %d fois la médiane du réseau (plancher %d vues sur Instagram), ou au moins %d réactions' % (GAGNANT_X, GAGNANT_MIN, REACTIONS_GAGNANT),
            'perdant': 'moins de %s fois la médiane du réseau et aucune réaction suffisante' % PERDANT_X,
            'style_interdit': 'dès %d versions jugées sans aucune gagnante et au moins 2/3 de perdantes ; jamais levé automatiquement' % STYLE_BAN_N,
            'bien_en_pause': '%d versions jugées sans gagnante ni message privé : pause de %d jours' % (BIEN_PAUSE_N, PAUSE_JOURS),
            'quota_du_jour': 'au moins %d %% des versions du jour dans un style gagnant, au plus %d %% dans un style à tester, zéro dans un style interdit ; cadence et budget selon CONSIGNE-VIDEO.md et le plafond explicite max_par_jour' % (QUOTA_GAGNANTS, TESTS_MAX),
        },
        'seuils': {'mediane_vues': mediane if effectifs_murs['instagram'] >= MEDIANE_MIN_N else None,
                   'gagnant_des': seuil_g if effectifs_murs['instagram'] >= MEDIANE_MIN_N else None,
                   'perdant_sous': seuil_p if effectifs_murs['instagram'] >= MEDIANE_MIN_N else None,
                   'versions_jugees': len(juges), 'versions_en_cours': sum(v['verdict'] == 'en_cours' for v in jugeables),
                   'versions_donnees_insuffisantes': sum(v['verdict'] == 'donnees_insuffisantes' for v in jugeables),
                   'par_reseau': {r: {'mediane_vues': medianes[r] if effectifs_murs[r] >= MEDIANE_MIN_N else None,
                                      'gagnant_des': max(MINIMUMS[r][0], GAGNANT_X * medianes[r]) if effectifs_murs[r] >= MEDIANE_MIN_N else None,
                                      'perdant_sous': max(MINIMUMS[r][1], PERDANT_X * medianes[r]) if effectifs_murs[r] >= MEDIANE_MIN_N else None,
                                      'versions_mures_mesurees': effectifs_murs[r],
                                      'baseline_valide': effectifs_murs[r] >= MEDIANE_MIN_N,
                                      'versions_mesurees': sum(1 for v in jugeables if mesure(v, r))} for r in RESEAUX}},
        'styles_gagnants': gagnants_styles,
        'styles_a_tester': a_tester,
        'styles_interdits': sorted(interdits),
        'interdits': interdits,
        'biens_en_pause': pauses,
        'styles': styles,
        'biens': biens,
        'gagnants_recents': [{'id': v['id'], 'ref': v.get('ref'), 'style': v.get('style'), 'vues': mesure(v, 'instagram')['vues'] if mesure(v, 'instagram') else None,
                              'vues_total': v.get('vues_total', v.get('vues', 0)), 'gagnant_sur': [r for r, x in v.get('verdicts', {}).items() if x == 'gagnant'],
                              'url': v.get('url'), 'date': v['date']} for v in recents],
        'consigne_monteur': ("Chaque version porte un « style » de la liste. Jamais un style de styles_interdits, jamais un bien de biens_en_pause. "
                             "Au moins %d %% des versions du jour dans styles_gagnants (sur les biens les plus forts), au plus %d %% dans styles_a_tester. "
                             "Chaque Trial Reel programmé est ajouté à registre.json. "
                             "BOUCLE DU JOUR (Shawez, 18/11/2026 : « dès que ça marche pas, le lendemain on change ; quand ça marche on ne touche pas, on multiplie ») : "
                             "1. chaque Reel de gagnants_recents de moins de 72 h est refait en 3 versions le lendemain, même style et même accroche, "
                             "en ne changeant qu'UNE chose à la fois (autre bien, ou autres premiers plans, ou autre heure) ; "
                             "2. un style reste gagnant tant qu'il reste devant : on ne l'abandonne jamais sur une seule vidéo ; "
                             "3. chaque jour, une version au moins teste une accroche jamais publiée ; "
                             "4. jamais deux jours de suite la même accroche quand elle a fait zéro réaction. Respecter la cadence et le budget de CONSIGNE-VIDEO.md et le plafond explicite max_par_jour." % (QUOTA_GAGNANTS, TESTS_MAX)),
        'consigne_codex': ("Ne livre plus aucun Trial Reel dans un style de styles_interdits : il sera refusé. "
                           "Livre d'abord des variantes des gagnants_recents (même accroche, autre musique, autres premiers plans)."),
    }
    # Les décisions opérationnelles de Boss ne sont pas recalculées à partir
    # des statistiques : conserver exactement ses consignes et son plafond.
    for champ in ('max_par_jour', 'consigne_monteur', 'consigne_codex'):
        if champ in precedent:
            juge[champ] = precedent[champ]
    juge['qualite_donnees'] = {
        'instagram_sans_preuve_exclus': sum('vues' in v and not mesure(v, 'instagram') for v in registre['versions']),
        'mesures_ignorees_sans_vues': sum(m.get('vues') is None for rows in mesures.values() for m in rows.values()),
        'leads_fournis': bool(args.leads),
        'saves_tiktok_youtube_utilises': False,
    }
    ecrire_json(JUGE, juge)
    registre['versions'] = [v for v in registre['versions'] if quand(v) >= maintenant - dt.timedelta(days=30)]
    ecrire_json(REGISTRE, registre)

    # Résumé lisible, recopié par l'agent dans le doc Croissance pour Codex.
    jj = maintenant.strftime('%d/%m')
    lignes = ['=== JUGE %s ===' % jj,
              'Médiane des Trial Reels Instagram sur %d jours : %s vues. Gagnant dès %s vues, perdant sous %s vues après %d h. %d versions jugées.'
              % (FENETRE_JOURS, format_mesure(mediane), format_mesure(seuil_g), format_mesure(seuil_p), AGE_MIN_H, len(juges))]
    if effectifs_murs['instagram'] < MEDIANE_MIN_N:
        lignes[-1] = 'Instagram : base indisponible (%d observations mûres vérifiées), aucun verdict de performance.' % effectifs_murs['instagram']
    for r in RESEAUX[1:]:
        n = sum(1 for v in jugeables if mesure(v, r))
        if n and effectifs_murs[r] < MEDIANE_MIN_N:
            lignes.append('%s : données insuffisantes, %d observations mûres vérifiées.' % (r.capitalize(), effectifs_murs[r]))
        elif n:
            lignes.append('%s : %d vidéos mesurées, médiane %s vues, gagnant dès %s, perdant sous %s.' % (
                r.capitalize(), n, format_mesure(medianes[r]), format_mesure(max(MINIMUMS[r][0], GAGNANT_X * medianes[r])), format_mesure(max(MINIMUMS[r][1], PERDANT_X * medianes[r]))))
    lignes.append('STYLES GAGNANTS : ' + (', '.join('%s (%d/%d gagnants)' % (s, styles[s]['gagnants'], styles[s]['versions_jugees']) for s in gagnants_styles) or 'aucun encore'))
    lignes.append('À TESTER, 2 par jour au plus : ' + (', '.join(a_tester) or 'aucun'))
    lignes.append('INTERDITS, plus jamais publiés : ' + (', '.join('%s (%s)' % (s, interdits[s]['raison']) for s in sorted(interdits)) or 'aucun'))
    lignes.append('BIENS EN PAUSE : ' + (', '.join('%s jusqu\'au %s' % (r, p['jusqu_au']) for r, p in sorted(pauses.items())) or 'aucun'))
    for v in recents[:5]:
        lignes.append('GAGNANT %s : %d vues (%s), style %s, %s' % (v['id'], v.get('vues_total', v.get('vues', 0)),
                      ', '.join('%s %d' % (r, mesure(v, r)['vues']) for r in RESEAUX if mesure(v, r)), v.get('style'), v.get('url') or ''))
    print('\n'.join(lignes))


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--mesures')
    a.add_argument('--leads')
    a.add_argument('--maintenant', help='AAAA-MM-JJTHH:MM, heure de Paris (par défaut : maintenant)')
    a.add_argument('--classer', help="donne le style d'un texte")
    args = a.parse_args()
    if args.classer is not None:
        print(classer(args.classer))
        return
    if not args.mesures:
        a.error('--mesures est obligatoire (ou --classer)')
    juger(args)


if __name__ == '__main__':
    main()


