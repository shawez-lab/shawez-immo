"""Provenance des films hébergés par le site et publication cohérente en JSON-LD.
La date est celle de l'ajout du MP4 à main, avec son fuseau Git, ou la date
de publication horodatée déjà connue pour le film anglais de Beaune. Chaque
durée vient de l'en-tête mvhd du fichier qui est réellement servi.
"""
from pathlib import Path
from urllib.parse import urlsplit
import json
import re

MEDIAS = json.loads(Path(__file__).with_name('medias-dates.json').read_text(encoding='utf-8'))
_LANGUES = {'/assets/videos/hotel-particulier-beaune-anglais.mp4':'en',
            '/assets/biens/Mandat/maison-neuilly-crimolois-90-m2-hd.mp4':'fr-FR'}
_SCRIPT = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)


def ajuster(video):
    url = urlsplit(video.get('contentUrl') or '')
    asset = MEDIAS.get(url.path)
    if not asset or url.netloc != 'shawez-immo.com':
        return False
    video['uploadDate'] = asset['date']
    # Le plan vidéo, les repères et le lecteur utilisent des secondes entières.
    total = max(1, int(asset['secondes']))
    video['duration'] = f'PT{total}S'
    if url.path in _LANGUES:
        video['inLanguage'] = _LANGUES[url.path]
    else:
        video.pop('inLanguage', None)
    clips = video.get('hasPart') or []
    for i,clip in enumerate(clips):
        end = clips[i+1]['startOffset'] if i+1<len(clips) else total
        if not (0 <= clip['startOffset'] < end <= total):
            raise ValueError('Fin du chapitre hors du film')
        clip['endOffset'] = end
    return True


def appliquer(s, chemin=''):
    def parcourir(obj):
        if isinstance(obj, list):
            for value in obj:
                parcourir(value)
        elif isinstance(obj, dict):
            if obj.get('@type')=='VideoObject':
                ajuster(obj)
            for value in obj.values():
                parcourir(value)
    def bloc(m):
        if 'VideoObject' not in m[2]:
            return m[0]
        obj=json.loads(m[2])
        avant=json.dumps(obj,ensure_ascii=False)
        parcourir(obj)
        apres=json.dumps(obj,ensure_ascii=False)
        if avant==apres:
            return m[0]
        return m[1]+apres.replace('</','<\\/')+m[3]
    return _SCRIPT.sub(bloc,s) if 'VideoObject' in s else s
