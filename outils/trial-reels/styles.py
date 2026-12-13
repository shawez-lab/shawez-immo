#!/usr/bin/env python3
"""Quatre styles propres à partir d'une vidéo de la vidéothèque (outils/trial-reels/videotheque.json).

Aucun texte ajouté, aucun bandeau, coupes nettes, 1080x1920, H.264 haute qualité.
Le son d'origine est retiré par défaut (souvent une musique sous droits venue d'Instagram) :
on met le son de la plateforme au moment de publier. --garder-son seulement pour une vidéo
où Shawez parle et dont le son ne contient que sa voix.

  styles.py <cle> originale                       -> la vidéo entière
  styles.py <cle> meilleur --debut 41 --fin 47    -> le meilleur moment d'abord, puis la visite
  styles.py <cle> fort --debut 30 --fin 48        -> le moment fort seul (15 à 20 s)
  styles.py <cle> duel --autre <cle2> [--debut a --fin b --debut2 c --fin2 d]
                                                 -> deux biens l'un au-dessus de l'autre
Options : --sortie <dossier> (défaut trial/<AAAA-MM-JJ>/styles), --garder-son
Refuse toute vidéo qui n'est pas dans « pretes », dont le bien n'est plus en vente ou dont le prix a changé.
Refuse aussi toute source trop compressée (29/11 : Beaune sortie floue sur TikTok, fabriquée depuis la copie
du dépôt à 2 Mb/s alors que le Mac avait la même vidéo à 4,9 Mb/s) : rapatrier d'abord le fichier du Mac.
"""
import argparse, datetime, json, os, subprocess, sys

ICI = os.path.dirname(os.path.abspath(__file__))
DEPOT = os.path.abspath(os.path.join(ICI, '..', '..'))
VIDEOTHEQUE = os.path.join(ICI, 'videotheque.json')
ANNONCES = os.path.join(DEPOT, 'annonces.json')
FORMAT = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30'
PLAFOND_OCTETS = 23 * 1024 * 1024  # Cloudflare Pages refuse un fichier de plus de 25 Mio
# débit vidéo minimal d'une source 1080x1920 pour qu'elle ne sorte pas floue après la recompression des réseaux
# 13/12 : h264 abaissé de 4000 à 2000 kb/s, la source du dépôt de Beaune (527, 2 055 kb/s) est celle du Reel à 23 100 vues ; à 4000 seuls 4 biens passaient et le Monteur tournait en boucle.
SEUILS_KBPS = {'h264': 2000, 'hevc': 2500, 'vp9': 2500, 'av1': 2000}


def qualite(f):
    j = json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,bit_rate,width,height',
         '-show_entries', 'format=bit_rate', '-of', 'json', f]).decode())
    s = j['streams'][0]
    br = s.get('bit_rate') or j.get('format', {}).get('bit_rate') or 0
    return s.get('codec_name'), int(int(br) / 1000), int(s.get('width') or 0), int(s.get('height') or 0)


def codec(duree_s):
    # qualité maximale qui tient sous le plafond : CRF 16, débit plafonné selon la durée
    kbps = int(min(9000, PLAFOND_OCTETS * 8 / 1000 / max(duree_s, 1) * 0.92 - 200))
    return ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-maxrate', f'{kbps}k',
            '-bufsize', f'{kbps * 2}k', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
            '-movflags', '+faststart']


def charger(cle):
    vt = json.load(open(VIDEOTHEQUE, encoding='utf-8'))
    v = next((x for x in vt['pretes'] if x['cle'] == cle), None)
    if not v:
        sys.exit(f'REFUS {cle} : pas dans « pretes » de videotheque.json')
    annonces = json.load(open(ANNONCES, encoding='utf-8'))['annonces']
    a = annonces.get(v['ref'])
    if not a or a.get('status') != 'en vente':
        sys.exit(f'REFUS {cle} : le bien {v["ref"]} n’est plus en vente ({(a or {}).get("status")})')
    if v.get('prix_du_jour') and float(a.get('prix') or 0) != float(v['prix_du_jour']):
        sys.exit(f'REFUS {cle} : prix noté {v["prix_du_jour"]} ≠ prix du jour {a.get("prix")}')
    refus = []
    for chemin in (os.path.expanduser(v.get('fichier_mac') or ''), os.path.join(DEPOT, v.get('fichier_depot') or '')):
        if chemin and os.path.isfile(chemin):
            c, kbps, w, h = qualite(chemin)
            if min(w, h) < 1080 or kbps < SEUILS_KBPS.get(c, 4000):
                refus.append(f'{chemin} ({c}, {w}x{h}, {kbps} kb/s)')
                continue
            return v, chemin
    if refus:
        sys.exit(f'REFUS {cle} : source trop compressée, la vidéo sortirait floue : ' + ' ; '.join(refus)
                 + '. Rapatrier d’abord le meilleur fichier du Mac (device_stage_files) puis recommencer.')
    sys.exit(f'REFUS {cle} : aucun fichier source trouvé')


def duree(f):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                                          '-of', 'csv=p=0', f]).decode())


def lancer(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'ÉCHEC ffmpeg ({r.returncode}) : ' + (r.stderr[-1500:] or 'aucun message, mémoire ?'))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('cle'); p.add_argument('style', choices=['originale', 'meilleur', 'fort', 'duel'])
    p.add_argument('--debut', type=float); p.add_argument('--fin', type=float)
    p.add_argument('--autre'); p.add_argument('--debut2', type=float); p.add_argument('--fin2', type=float)
    p.add_argument('--sortie'); p.add_argument('--garder-son', action='store_true')
    a = p.parse_args()
    v, src = charger(a.cle)
    D = duree(src)
    sortie = a.sortie or os.path.join(DEPOT, 'trial', datetime.date.today().isoformat(), 'styles')
    os.makedirs(sortie, exist_ok=True)
    nom = f'{a.cle}-{a.style}' + (f'-{a.autre}' if a.style == 'duel' else '') + '.mp4'
    out = os.path.join(sortie, nom)
    son = a.garder_son and v.get('famille') == 'parole'
    audio = ['-c:a', 'aac', '-b:a', '192k'] if son else ['-an']

    if a.style == 'originale':
        lancer(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', FORMAT, *codec(D), *audio, out])
    elif a.style == 'fort':
        if a.debut is None or a.fin is None or not 12 <= a.fin - a.debut <= 22:
            sys.exit('fort : --debut et --fin obligatoires, 12 à 22 s')
        lancer(['ffmpeg', '-v', 'error', '-y', '-ss', str(a.debut), '-to', str(a.fin), '-i', src,
                '-vf', FORMAT, *codec(a.fin - a.debut), *audio, out])
    elif a.style == 'meilleur':
        if a.debut is None or a.fin is None or not 1.5 <= a.fin - a.debut <= 8:
            sys.exit('meilleur : --debut et --fin obligatoires, 1,5 à 8 s')
        # le moment fort, puis toute la visite depuis le début, coupes franches (deux lectures du fichier)
        fc = (f'[0:v]{FORMAT}[a];[1:v]{FORMAT}[b];'
              + (f'[a][0:a][b][1:a]concat=n=2:v=1:a=1[v][s]' if son else '[a][b]concat=n=2:v=1:a=0[v]'))
        maps = ['-map', '[v]'] + (['-map', '[s]'] if son else [])
        lancer(['ffmpeg', '-v', 'error', '-y', '-ss', str(a.debut), '-to', str(a.fin), '-i', src, '-i', src,
                '-filter_complex', fc, *maps, *codec(D + a.fin - a.debut), *audio, out])
    else:  # duel
        if not a.autre:
            sys.exit('duel : --autre obligatoire')
        v2, src2 = charger(a.autre)
        d1 = a.debut or 0; d2 = a.debut2 or 0
        L = min((a.fin or duree(src)) - d1, (a.fin2 or duree(src2)) - d2, 20)
        moitie = 'scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960,setsar=1,fps=30'
        fc = (f'[0:v]{moitie}[h];[1:v]{moitie}[b];[h][b]vstack[v]')
        lancer(['ffmpeg', '-v', 'error', '-y', '-ss', str(d1), '-t', str(L), '-i', src,
                '-ss', str(d2), '-t', str(L), '-i', src2, '-filter_complex', fc,
                '-map', '[v]', *codec(L), '-an', out])
    print(json.dumps({'fichier': out, 'duree': round(duree(out), 1), 'style': a.style, 'cle': a.cle,
                      'ref': v['ref'], 'son': 'garde' if son else 'retire : ajouter le son de la plateforme'},
                     ensure_ascii=False))


if __name__ == '__main__':
    main()
