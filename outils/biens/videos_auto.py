"""Vidéo automatique des nouveaux biens (règle de Shawez, 12/12/2026, « pour toujours ») :
« dès qu'une nouvelle maison apparaît sur le site, il faut absolument mettre sa vidéo à côté, s'il y en a une ».

À chaque synchronisation (outils/sync_annonces.py, juste avant build_biens.py), ce script :
1. lit le flux public de la chaîne YouTube @gravelinimmo (les 15 dernières vidéos, titre + description) ;
2. pour chaque bien actif (en vente, sous offre, sous compromis) qui n'a encore AUCUNE vidéo
   (ni « video », ni « video_de », ni « youtube », ni « instagram » dans medias.json / youtube.json),
   cherche une vidéo dont le texte donne le PRIX DU JOUR du bien, à l'euro près ;
3. ne rattache que si c'est sûr : ce prix n'appartient qu'à un seul bien actif, une seule vidéo le donne,
   et la vidéo a été publiée au plus 60 jours avant l'arrivée du bien sur le site ;
4. écrit le rattachement dans outils/biens/youtube.json (lu par build_biens.py) et l'historique dans « _auto » ;
5. tient à jour de-claude/videos-biens.md : les biens actifs sans vidéo et les cas à regarder à la main.

Un prix ancien dans la vidéo ne correspond jamais au prix du jour : une telle vidéo n'est donc jamais posée
automatiquement (règle des fiches : aucun ancien prix à l'écran). Le texte de la vidéo n'est pas recopié sur le site.
Sans réseau ou si YouTube ne répond pas, rien ne bouge (le site se construit comme avant).

    python3 outils/biens/videos_auto.py            # rattache et écrit le rapport
    python3 outils/biens/videos_auto.py --essai    # montre ce qu'il ferait, n'écrit rien
"""
import datetime as dt, json, os, re, sys, urllib.request
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import P, ACTIFS, charge_annonces, charge_medias, charge_youtube, charge_manuels

CHAINE = 'UCcp2Kghejm9MAud1BPpeRdQ'          # youtube.com/@gravelinimmo
FLUX = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + CHAINE
YOUTUBE = P('outils', 'biens', 'youtube.json')
RAPPORT = P('de-claude', 'videos-biens.md')
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015',
      'media': 'http://search.yahoo.com/mrss/'}


def lire_flux(url=FLUX, timeout=20):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (site shawez-immo.com)'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return analyser_flux(r.read())


def analyser_flux(xml):
    racine = ET.fromstring(xml)
    out = []
    for e in racine.findall('a:entry', NS):
        vid = (e.findtext('yt:videoId', '', NS) or '').strip()
        titre = e.findtext('a:title', '', NS) or ''
        desc = e.findtext('media:group/media:description', '', NS) or ''
        date = (e.findtext('a:published', '', NS) or '')[:10]
        if vid:
            out.append({'id': vid, 'titre': titre, 'texte': titre + '\n' + desc, 'date': date})
    return out


def prix_cites(texte):
    """Montants en euros cités dans un texte : « 450 000 € », « 450 000€ », « 450000 € », « 1 600 000 € », « 2,5 M€ »."""
    t = texte.replace(' ', ' ').replace('\xa0', ' ')
    vus = set()
    for m in re.finditer(r'(?<![\d,.])(\d{1,3}(?:[ .]\d{3})+|\d{4,7})\s*(?:€|euros?\b)', t, re.I):
        vus.add(int(re.sub(r'[ .]', '', m.group(1))))
    for m in re.finditer(r'(\d+(?:[,.]\d+)?)\s*(?:M€|millions?\s*(?:d.)?\s*(?:€|euros?))', t, re.I):
        vus.add(int(round(float(m.group(1).replace(',', '.')) * 1_000_000)))
    return vus


def a_une_video(ref, medias, yt):
    m = medias.get(ref) or {}
    return bool(m.get('video') or m.get('video_de') or m.get('youtube') or m.get('instagram') or yt.get(ref))


def rattacher(videos, annonces, medias, yt):
    """Renvoie (rattachements {ref: video}, a_regarder [(ref, raison)], sans_video [annonce])."""
    actifs = [a for a in annonces if a.get('status') in ACTIFS and a.get('prix')]
    par_prix = {}
    for a in actifs:
        par_prix.setdefault(int(a['prix']), []).append(a)
    deja = set(yt.values())
    liens, regarder, sans = {}, [], []
    for a in actifs:
        ref = str(a['ref'])
        if a_une_video(ref, medias, yt):
            continue
        prix = int(a['prix'])
        cand = [v for v in videos if prix in prix_cites(v['texte']) and v['id'] not in deja]
        if a.get('first_seen') and cand:
            limite = (dt.date.fromisoformat(a['first_seen']) - dt.timedelta(days=60)).isoformat()
            cand = [v for v in cand if not v['date'] or v['date'] >= limite]
        if not cand:
            sans.append(a)
        elif len(par_prix[prix]) > 1:
            regarder.append((ref, 'prix %s partagé par %d biens actifs ; vidéo(s) %s' % (prix, len(par_prix[prix]), ', '.join(v['id'] for v in cand))))
            sans.append(a)
        elif len(cand) > 1:
            regarder.append((ref, 'plusieurs vidéos donnent ce prix : %s' % ', '.join(v['id'] for v in cand)))
            sans.append(a)
        else:
            liens[ref] = cand[0]
    return liens, regarder, sans


def ecrire(liens, regarder, sans, annonces):
    d = json.load(open(YOUTUBE, encoding='utf-8'))
    d.setdefault('videos', {})
    auto = d.setdefault('_auto', {})
    jour = dt.date.today().isoformat()
    for ref, v in liens.items():
        d['videos'][ref] = v['id']
        auto[ref] = {'id': v['id'], 'titre': v['titre'][:120], 'publiee': v['date'], 'rattachee': jour, 'par': 'videos_auto.py (prix du jour)'}
    with open(YOUTUBE, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write('\n')
    lignes = ['# Vidéos des biens du site', '',
              'Règle de Shawez (12/12/2026) : chaque bien qui a une vidéo l\'affiche dans sa fiche. Fichier tenu par '
              '`outils/biens/videos_auto.py` à chaque synchronisation (%s).' % jour, '']
    if liens:
        lignes += ['## Rattachées automatiquement ce passage', '']
        lignes += ['- réf. %s → youtube.com/shorts/%s (« %s »)' % (r, v['id'], v['titre'][:80]) for r, v in sorted(liens.items())] + ['']
    if regarder:
        lignes += ['## À regarder à la main', ''] + ['- réf. %s : %s' % x for x in regarder] + ['']
    lignes += ['## Biens actifs encore sans vidéo', '',
               'Si une vidéo existe (Instagram, Drive, YouTube avec un ancien prix), la poser à la main : '
               'README, « Vidéo de la fiche ». Sinon, en tourner une.', '']
    lignes += ['- réf. %s : %s %s, %s €' % (a['ref'], a.get('type', ''), a.get('commune', ''), '{:,}'.format(int(a['prix'])).replace(',', ' '))
               for a in sorted(sans, key=lambda a: str(a['ref']))]
    os.makedirs(os.path.dirname(RAPPORT), exist_ok=True)
    with open(RAPPORT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lignes) + '\n')


def main(essai=False, etat=None):
    try:
        videos = lire_flux()
    except Exception as e:                     # pas de réseau, YouTube indisponible : on ne touche à rien
        print('videos_auto : flux YouTube illisible (%s), rien ne change' % e)
        return {}
    etat = etat or charge_annonces()
    medias = charge_medias().get('biens', {})
    annonces = list(etat['annonces'].values()) + list(charge_manuels(etat, medias).values())
    liens, regarder, sans = rattacher(videos, annonces, medias, charge_youtube())
    for r, v in liens.items():
        print('videos_auto : réf. %s ← %s (%s)' % (r, v['id'], v['titre'][:70]))
    print('videos_auto : %d rattachée(s), %d à regarder, %d bien(s) actif(s) sans vidéo' % (len(liens), len(regarder), len(sans)))
    if not essai:
        ecrire(liens, regarder, sans, annonces)
    return liens


if __name__ == '__main__':
    main(essai='--essai' in sys.argv)
