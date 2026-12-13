"""Le plan vidéo, les chapitres HTML et les extraits structurés restent synchronisés."""
from html import unescape
import json
from pathlib import Path
import re
import unittest
from urllib.parse import urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[3]
BASE = 'https://shawez-immo.com'


class Visites(unittest.TestCase):
    def test_sommaires_et_liens_directs(self):
        plan = ElementTree.parse(ROOT / 'sitemap-videos.xml')
        adresses = [n.text for n in plan.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        self.assertIn(BASE+'/videos/longere-en-pierre/', adresses)
        self.assertEqual(len(adresses), len(set(adresses)))
        for url in adresses:
            with self.subTest(page=url):
                self.assertTrue(url.startswith(BASE+'/videos/'))
                page = (ROOT / urlsplit(url).path.strip('/') / 'index.html').read_text(encoding='utf-8')
                contenu = page.split('<main', 1)[1].split('</main>', 1)[0]
                self.assertEqual(len(re.findall('<video\\b', contenu)), 1)
                (video,) = [t for bloc in re.findall(r'<script type="application/ld\+json">(.*?)</script>',page,re.S)
                            for t in json.loads(bloc)['@graph'] if t['@type']=='VideoObject']
                media=urlsplit(video['contentUrl'])
                self.assertEqual(media.netloc, 'shawez-immo.com')
                self.assertIn('data-film-direct><a href="'+media.path+'"',contenu)
                self.assertRegex(contenu, r'<video\b[^>]*\scontrols(?=[\s=>])')
                self.assertIn('src="'+media.path+'"',contenu)
                duree = int(re.fullmatch(r'PT(\d+)S',video['duration'])[1])
                reperes = re.findall(r'<a href="([^"]+)" data-debut="([0-9]+)"[^>]*>.*?</(?:b|time)>\s*([^<]+)</a>',contenu)
                self.assertTrue(reperes)
                debuts=[int(t) for _,t,_ in reperes]
                self.assertEqual(debuts,sorted(set(debuts)))
                self.assertLess(debuts[-1],duree)
                for lien,t,_ in reperes:
                    self.assertTrue(lien.startswith('?t='+t+'#'))
                    self.assertIn('id="'+urlsplit(lien).fragment+'"',contenu)
                if duree>=30:
                    attendus=[(url+l,int(t),unescape(n)) for l,t,n in reperes]
                    self.assertEqual(attendus,[(c['url'],c['startOffset'],c['name']) for c in video['hasPart']])
                    self.assertEqual(debuts[1:]+[duree],[c['endOffset'] for c in video['hasPart']])

    def test_periode_des_quartiers(self):
        pages=list((ROOT/'estimation-immobiliere-dijon').glob('*/index.html'))
        self.assertTrue(pages)
        for f in pages:
            page=f.read_text(encoding='utf-8')
            if 'id="detail-semestre"' not in page:
                continue
            with self.subTest(page=f.parent.name):
                self.assertNotIn('dernières ventes publiées, sans les adresses',page)
                self.assertIn('2023-01-01/2026-06-30',page)
