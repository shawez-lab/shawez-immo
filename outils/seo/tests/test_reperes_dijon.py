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

    def test_fiche_et_rendez_vous_a_domicile(self):
        from html import unescape
        from seo.search_reponses import MAP
        for path in (ventes_dijon.AGENT, ventes_dijon.ESTIMATION, '/contact/'):
            page = self.page(path)
            self.assertEqual(ventes_dijon.appliquer(page,path,ROOT),page)
            self.assertEqual(unescape(page).count('href="'+MAP+'"'),1)
            if path != '/contact/':
                self.assertIn('href="/contact/#rdv"',page)
                self.assertIn('45 minutes',page)
            else:
                self.assertEqual(page.count('id="rdv" data-rdv'),1)
                self.assertIn('Demander une estimation <em>à domicile</em>', page)

    def test_faq_bureau_distincte_des_horaires_telephoniques(self):
        from seo.piliers_spec import JOINDRE_DIJON
        page = self.page(ventes_dijon.AGENT)
        graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',page,re.S)[1])['@graph']
        faq = next(n for n in graph if n['@type']=='FAQPage')
        rep = [q['acceptedAnswer']['text'] for q in faq['mainEntity'] if q['name']=='Comment vous joindre ?']
        self.assertEqual(rep,[JOINDRE_DIJON])
        self.assertIn('<p>'+JOINDRE_DIJON+'</p>',page)
        self.assertIn('lundis, mardis, jeudis et vendredis de 9 h 30 à 18 h',JOINDRE_DIJON)
        self.assertNotIn('du lundi au samedi',page)
