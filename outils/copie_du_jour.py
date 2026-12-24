#!/usr/bin/env python3
"""Copie quotidienne des annonces de l'agence vers shawez-immo.com, sans GitHub Actions.

    python3 outils/copie_du_jour.py            # copie, garde-fous, enregistrement et mise en ligne
    python3 outils/copie_du_jour.py --essai    # la même chose, sans enregistrer ni mettre en ligne

GitHub refuse les passages automatiques depuis le 12/12/2026 (compte impayé). Une tâche planifiée lance ce script
chaque matin depuis une copie à jour du dépôt. Il s'arrête sans rien publier dès qu'un garde-fou n'est pas respecté.
Il ne lance pas outils/build.py : la reconstruction complète réécrit des pages retouchées à la main.
Il faut Pillow 11.3 ou plus (AVIF) et tesseract (lecture des étiquettes énergie). Compter 5 à 6 minutes.
La variable SIGNATURE_COMMIT, si elle existe, est ajoutée à la fin du message d'enregistrement.

Codes de sortie : 0 = en ligne ou rien à changer, 1 = arrêt par un garde-fou, rien n'est publié.
"""
import json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
ACTIFS = ('en vente', 'sous compromis', 'sous offre')
RETRAITS_MAX = 6        # plus de retraits d'un coup : l'agence a sûrement changé son site, un humain regarde
ALERTE = P('de-claude', 'alerte-sync.md')
EMPREINTE = 'de-claude/empreinte-agence.json'   # change à chaque passage (heure de lecture)


def arret(raison):
    print('COPIE ARRÊTÉE, RIEN N\'EST PUBLIÉ : ' + raison)
    raise SystemExit(1)


def lance(*commande, delai=540):
    r = subprocess.run(list(commande), cwd=ROOT, capture_output=True, text=True, timeout=delai)
    if r.returncode:
        arret('%s a échoué.\n%s' % (' '.join(commande[:3]), (r.stdout + r.stderr)[-1500:]))
    return r.stdout


def git(*a):
    return lance('git', *a)


def actives():
    with open(P('annonces.json'), encoding='utf-8') as f:
        return {r for r, a in json.load(f)['annonces'].items() if a['status'] in ACTIFS}


def liens_casses():
    """Images et pages du site citées par les pages modifiées, mais absentes du dépôt."""
    casses = set()
    for f in git('diff', '--name-only', '--', '*.html').split():
        with open(P(f), encoding='utf-8') as o:
            page = o.read()
        cites = re.findall(r'(?:href|src)="(/[^"#?]*)', page)
        for jeu in re.findall(r'srcset="([^"]*)"', page):
            cites += [x.split()[0].split('?')[0] for x in jeu.split(',') if x.strip().startswith('/')]
        for u in set(cites):
            if not u.startswith(('//', '/api', '/cdn-cgi')) and not (os.path.isfile(P(u[1:])) or os.path.isfile(P(u[1:], 'index.html'))):
                casses.add('%s dans %s' % (u, f))
    return sorted(casses)


def mettre_en_ligne():
    """Pousse sur main. Si quelqu'un a publié entre-temps, on se place après son travail et on recommence."""
    for _ in range(3):
        r = subprocess.run(['git', 'push', 'origin', 'HEAD:main'], cwd=ROOT, capture_output=True, text=True, timeout=300)
        if not r.returncode:
            return
        git('fetch', 'origin', 'main')
        if subprocess.run(['git', 'rebase', 'origin/main'], cwd=ROOT, capture_output=True, timeout=300).returncode:
            subprocess.run(['git', 'rebase', '--abort'], cwd=ROOT, capture_output=True)
            arret('quelqu\'un a modifié les mêmes pages pendant la copie. Refaire un passage depuis une copie neuve du dépôt.')
    arret('l\'envoi vers GitHub est refusé.\n' + r.stderr[-800:])


def main():
    essai = '--essai' in sys.argv
    from PIL import features
    if not features.check('avif'):
        arret('Pillow ne sait pas écrire les photos AVIF (pip install "pillow>=11.3").')
    if not shutil.which('tesseract'):
        arret('tesseract manque (apt-get install -y tesseract-ocr).')
    if git('status', '--porcelain').strip():
        arret('le dossier contient des changements non enregistrés.')
    git('pull', '--ff-only', 'origin', 'main')
    avant = actives()
    print(lance(sys.executable, 'outils/sync_annonces.py').strip().splitlines()[-1])
    if os.path.exists(ALERTE):
        with open(ALERTE, encoding='utf-8') as f:
            arret(re.sub(r'\s+', ' ', f.read())[:600])
    apres = actives()
    parties, venues = sorted(avant - apres), sorted(apres - avant)
    if len(parties) > RETRAITS_MAX:
        arret('%d biens retirés d\'un coup (%s).' % (len(parties), ', '.join(parties)))
    casses = liens_casses()
    if casses:
        arret('%d lien(s) cassé(s) : %s' % (len(casses), ' ; '.join(casses[:5])))
    lance(sys.executable, 'outils/sentinelle.py', '--poser')
    print('Nouveaux : %s. Retirés : %s.' % (', '.join(venues) or 'aucun', ', '.join(parties) or 'aucun'))
    if essai:
        print('Essai : %d fichier(s) changé(s), rien n\'est enregistré.' % len(git('status', '--porcelain').splitlines()))
        return
    git('add', '-A')
    if set(git('diff', '--cached', '--name-only').split()) <= {EMPREINTE}:
        git('checkout', 'HEAD', '--', EMPREINTE)
        print('Rien n\'a changé depuis le dernier passage.')
        return
    message = ['-m', 'Annonces : copie du jour (nouveaux : %s ; retirés : %s)'
               % (', '.join(venues) or 'aucun', ', '.join(parties) or 'aucun')]
    if os.environ.get('SIGNATURE_COMMIT'):
        message += ['-m', os.environ['SIGNATURE_COMMIT']]
    git('commit', '-q', *message)
    mettre_en_ligne()
    print('Mis en ligne : ' + git('log', '-1', '--format=%h %s').strip())


if __name__ == '__main__':
    main()
