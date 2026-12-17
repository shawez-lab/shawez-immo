import json
from pathlib import Path
import re
import sys
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'outils'))
import ventes_dijon
from preuve_estimation import VENTES


class ReperesDijon(unittest.TestCase):
    def page(self, path):
        return (ROOT / path.strip('/') / 'index.html').read_text()

    def test_regeneration_stable(self):
        for path in (ventes_dijon.AGENT, ventes_dijon.ESTIMATION):
            page = self.page(path)
            self.assertEqual(ventes_dijon.appliquer(page, path, ROOT), page)
            self.assertEqual(len(re.findall(r'<h1\b', page)), 1)
            self.assertIn('rel="canonical" href="https://shawez-immo.com' + path + '"', page)

    def test_liens_et_service(self):
        page = self.page(ventes_dijon.AGENT)
        graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])['@graph']
        service = next(x for x in graph if x['@type']=='Service')
        web = next(x for x in graph if x['@type']=='WebPage')
        self.assertEqual(web['mainEntity']['@id'],service['@id'])
        for bloc in ('choix-local', 'exemple-visite'):
            partie = page.split('<!-- '+bloc+' -->')[1].split('<!-- /'+bloc+' -->')[0]
            for href in re.findall(r'href="([^"]+)"',partie):
                url = urlsplit(href)
                cible = self.page(url.path) if url.path else page
                if url.fragment:
                    self.assertIn('id="'+url.fragment+'"',cible)

    def test_grille_et_interactions(self):
        page = self.page(ventes_dijon.ESTIMATION)
        self.assertEqual(page.count('id="prix-dijon-direct"'),1)
        self.assertEqual(page.count('id="rd-formulaire"'),1)
        donnees = json.loads(re.search(r'const ventes = (\[\[.*?\]\]);',page)[1])
        self.assertEqual(donnees,[list(x) for x in VENTES])
        self.assertEqual(sum(x[2] for x in donnees),927)
        self.assertEqual(len({(x[0],x[1]) for x in donnees}),12)
        for _,_,n,q1,med,q3 in donnees:
            self.assertTrue(n>=30 and 0<q1<=med<=q3)
        code = page.split('<script id="repere-appartements">')[1].split('</script>')[0]
        self.assertNotRegex(code,r'fetch\(|XMLHttpRequest|sendBeacon|localStorage|innerHTML|form.submit')

    def test_liens_du_simulateur(self):
        for source in ('estimer/index.html','outils/espace/estimer-personnel.html'):
            html = (ROOT/source).read_text()
            for path,ident in ((ventes_dijon.ESTIMATION,'prix-dijon-direct'), (ventes_dijon.AGENT,'vente-centre-dijon')):
                self.assertEqual(html.count('href="'+path+'#'+ident+'"'),1)
                self.assertEqual(self.page(path).count('id="'+ident+'"'),1)
            self.assertIn('href="#ee-form"',html)
            self.assertIn('?origine=%2Festimer%2F#formulaire',html)
