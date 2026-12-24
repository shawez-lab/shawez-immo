#!/usr/bin/env python3
"""Alarme : les biens affichés sur shawez-immo.com sont-ils les mêmes que ceux de l'agence ?

    python3 outils/controle_annonces.py        # code 0 = tout concorde, 10 = écart, 2 = lecture impossible

Pourquoi : la copie automatique s'est arrêtée le 17/12/2026 et personne ne l'a su avant le 24/12. Ce contrôle ne
dépend pas de la copie : il lit les deux sites tels qu'un visiteur les voit et les compare. Lecture seule, aucun
module à installer, aucun fichier du dépôt nécessaire (il peut tourner depuis n'importe quel dossier).
"""
import datetime as dt, html, json, re, sys, time, urllib.error, urllib.request

AGENCE = 'https://www.gravelin-immo.com'
SITE = 'https://shawez-immo.com'
DEPOT = 'https://raw.githubusercontent.com/shawez-lab/shawez-immo/main/'
RETARD_MAX = 2          # jours sans copie avant l'alarme, même si rien n'a bougé
STATUTS = (('vendu', 'vendu'), ('compromis', 'sous compromis'), ('offre', 'sous offre'))
T = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


def lire(url, essais=4):
    for k in range(essais):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'controle-annonces/1.0'}), timeout=40) as r:
                return r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ''
            erreur = e
        except Exception as e:
            erreur = e
        time.sleep(4 * (k + 1))
    raise SystemExit('LECTURE IMPOSSIBLE : %s (%s). Rien à conclure, refaire plus tard.' % (url, erreur)) from None


def statut(texte):
    t = texte.lower()
    return next((s for mot, s in STATUTS if mot in t), 'en vente')


def nombre(s):
    m = re.search(r'\d+', re.sub(r'[\s\u00a0\u202f]', '', s or ''))
    return int(m[0]) if m else None


def agence():
    """{ref: (prix, statut)}. L'ordre des pages change d'une lecture à l'autre : deux lectures, réunies."""
    vus = {}
    for _ in range(2):
        for n in range(1, 9):
            blocs = re.findall(r'<article class="property-listing-v3__item[ "].*?</article>', lire('%s/vente/%d' % (AGENCE, n)), re.S)
            if not blocs:
                break
            for b in blocs:
                ref = re.search(r'Ref\s*:\s*([A-Za-z0-9_-]+)', b)
                if ref:
                    prix = re.search(r'price-value">(.*?)</span>', b, re.S)
                    mentions = ' '.join(T(x) for x in re.findall(r'property-status__content">(.*?)</span>', b, re.S))
                    vus.setdefault(ref[1].lower(), (nombre(T(prix[1])) if prix else None, statut(mentions)))
            time.sleep(1)
    return vus


def site(refs):
    """{ref: (prix, statut)} d'après la page publique des biens. La référence est le début de l'adresse de la fiche."""
    page = lire('%s/biens-a-vendre-dijon/?controle=%d' % (SITE, time.time()))
    vus = {}
    for prix, bloc in re.findall(r'<li class="bl-card"[^>]*data-prix="(\d*)[^"]*"[^>]*>(.*?)</li>', page, re.S):
        adresse = re.search(r'href="/biens/([^"/]+)/"', bloc)
        if adresse:
            trouve = [r for r in refs if adresse[1].startswith(r + '-')]
            vus[max(trouve, key=len) if trouve else adresse[1]] = (int(prix) if prix else None, statut(T(bloc)))
    return vus


def main():
    depot = {n: json.loads(lire(DEPOT + f) or '{}') for n, f in
             (('annonces', 'annonces.json'), ('pauses', 'outils/annonces-en-pause.json'),
              ('manuels', 'outils/biens/manuels.json'), ('masques', 'outils/biens/masques.json'))}
    jour = dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date()
    pauses = {r.lower() for r, p in depot['pauses'].items() if dt.date.fromisoformat(p['jusqu_au']) >= jour}
    manuels = {r.lower() for r in depot['manuels'].get('annonces', {})}
    masques = {r.lower() for r in depot['masques'].get('annonces', {})}
    connus = {r.lower() for r in depot['annonces'].get('annonces', {})}
    la = agence()
    ici = site(set(la) | connus | manuels)
    if len(la) < 10 or len(ici) < 10:
        print('LECTURE DOUTEUSE : %d biens à l\'agence, %d sur le site. Une page a peut-être changé de forme.' % (len(la), len(ici)))
        return 2
    ecarts = []
    for r in sorted(set(la) - set(ici) - masques):
        if la[r][1] != 'vendu':
            ecarts.append('%s : en vente à l\'agence, absent de shawez-immo.com' % r.upper())
    for r in sorted(set(ici) - set(la) - pauses - manuels):
        if ici[r][1] != 'vendu':
            ecarts.append('%s : affiché sur shawez-immo.com, plus à l\'agence' % r.upper())
    for r in sorted(set(la) & set(ici)):
        if la[r][0] and la[r][0] != ici[r][0]:
            ecarts.append('%s : %s € à l\'agence, %s € sur shawez-immo.com' % (r.upper(), la[r][0], ici[r][0]))
        if la[r][1] != ici[r][1]:
            ecarts.append('%s : « %s » à l\'agence, « %s » sur shawez-immo.com' % (r.upper(), la[r][1], ici[r][1]))
    maj = depot['annonces'].get('maj') or '2000-01-01'
    age = (jour - dt.date.fromisoformat(maj[:10])).days
    if age > RETARD_MAX:
        ecarts.append('dernière copie des annonces il y a %d jours (%s)' % (age, maj[:10]))
    if ecarts:
        print('ALARME ANNONCES : %d écart(s)' % len(ecarts))
        print('\n'.join('- ' + e for e in ecarts))
        return 10
    print('ANNONCES OK : %d biens à l\'agence, %d sur shawez-immo.com, dernière copie le %s' % (len(la), len(ici), maj[:10]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
