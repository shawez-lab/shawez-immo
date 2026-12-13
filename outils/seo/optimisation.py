"""Compiler sur la machine de préparation et contrôler à chaque publication.

Les sources lisibles sont dans sources-web. Les sorties versionnées permettent à
Cloudflare et au Mac de servir les mêmes fichiers sans installer de dépendances.
À chaque publication, les sources modifiées sont recompilées avec esbuild et Pillow.
Pour refaire toutes les sorties : python3 outils/seo/optimisation.py --compiler /chemin/esbuild
Pour ajouter de nouveaux visuels fixes : python3 outils/seo/tailles_web.py (Pillow).
Les galeries des nouvelles annonces sont traitées par le générateur des biens.
"""
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import os
import shutil
import subprocess
import sys

if __package__:
    from . import tailles_web
else:
    import tailles_web

ROOT = tailles_web.ROOT
SOURCES = Path(__file__).with_name('sources-web')
CACHE = SOURCES.with_name('ressources-web.json')
VERSION = '0.28.1'
OPTIONS = ['--minify-whitespace', '--charset=utf8', '--legal-comments=inline']
LIEN = re.compile(r'((?:href|src)="/assets/([a-zA-Z0-9_./-]+\.(?:css|js)))(?:\?v=[0-9a-f]{12})?(?=")')


def empreinte(donnees):
    return hashlib.sha256(donnees).hexdigest()


def sources():
    return {f.relative_to(SOURCES).as_posix(): f for f in sorted(SOURCES.rglob('*'))
            if f.suffix in ('.css', '.js')}


def compiler(executable):
    if subprocess.check_output([executable, '--version'], text=True).strip() != VERSION:
        raise ValueError(f'Utiliser esbuild {VERSION}')
    manifeste = {}
    for nom, f in sources().items():
        code = f.read_bytes()
        sortie = subprocess.check_output([executable, *OPTIONS, '--loader=' + f.suffix[1:]], input=code)
        if not sortie:
            raise ValueError(nom)
        cible = ROOT / 'assets' / nom
        cible.parent.mkdir(parents=True, exist_ok=True)
        cible.write_bytes(sortie)
        manifeste[nom] = [empreinte(code), empreinte(sortie)]
    CACHE.write_text(json.dumps(manifeste, indent=1, sort_keys=True) + '\n', encoding='utf-8')


def preparer():
    """Ne solliciter les outils de compilation que si la source a changé."""
    versions = json.loads(CACHE.read_text(encoding='utf-8'))
    fichiers = sources()
    if versions.keys() - fichiers.keys():
        raise ValueError('Suppression de source à vérifier avant publication')
    if any(nom not in versions or empreinte(f.read_bytes()) != versions[nom][0]
           for nom, f in fichiers.items()):
        exe = os.environ.get('ESBUILD_BINARY_PATH') or shutil.which('esbuild')
        if not exe and sys.platform == 'darwin':
            local = Path.home() / 'Library/Application Support/Shawez-Immo/dependances/node_modules/.bin/esbuild'
            if local.is_file():
                exe = str(local)
        if not exe:
            raise ValueError('esbuild ' + VERSION + ' requis pour ces nouvelles sources')
        compiler(exe)
    tailles_web.actualiser()
    verifier.cache_clear()
    return verifier()


@lru_cache(maxsize=1)
def verifier():
    versions = json.loads(CACHE.read_text(encoding='utf-8'))
    fichiers = sources()
    if not versions or fichiers.keys() != versions.keys():
        raise ValueError('Inventaire des sources à reconstruire')
    for nom, f in fichiers.items():
        dest = ROOT / 'assets' / nom
        if [empreinte(f.read_bytes()), empreinte(dest.read_bytes())] != versions[nom]:
            raise ValueError(f'Recompiler la source {nom} avec optimisation.py')
    images = json.loads(tailles_web.MANIFESTE.read_text(encoding='utf-8'))
    manquants = set()
    for nom, (origine, rendus) in images.items():
        for chemin, somme in [(nom, origine)] + [(r, h) for r, _, h in rendus]:
            p = ROOT / chemin
            if not p.is_file():
                manquants.add(chemin)
            elif empreinte(p.read_bytes()) != somme:
                raise ValueError(f'Variante à reconstruire pour {nom}')
    if manquants:
        # Une extraction partielle peut laisser des originaux hors du disque.
        omis = {t[2:] for t in subprocess.check_output(['git', 'ls-files', '-t'], cwd=ROOT,
                                                       text=True).splitlines() if t.startswith('S ')}
        if manquants - omis:
            raise ValueError('Images absentes de la publication ' + str(sorted(manquants - omis)[:3]))
    return versions, images


def appliquer(s, chemin):
    if not chemin.endswith('index.html') or chemin.startswith(
            ('outils/', 'admin/', 'mon-espace/', 'de-claude/', 'assets/', 'trial/')):
        return s
    versions, images = verifier()
    def lien(m):
        return m[1]+'?v='+versions[m[2]][1][:12] if m[2] in versions else m[0]
    return tailles_web.adapter(LIEN.sub(lien, s), images)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--compiler':
        compiler(sys.argv[2])
    elif len(sys.argv) != 1:
        raise SystemExit('Utilisation : optimisation.py [--compiler chemin_esbuild]')
    codes, photos = verifier()
    print(len(codes), 'scripts et styles minifiés,', len(photos), 'images déclinées')
