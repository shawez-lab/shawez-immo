"""Contrôles des repères publics, des pistes de voix et des questions visibles."""
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from outils.seo import films, finition


class VisitesEtProfil(unittest.TestCase):
    def test_galeries_communes(self):
        import tempfile
        from unittest.mock import patch
        from outils.biens import build_biens as biens
        def annonce(ref, surface, commune='Dijon', status='en vente'):
            return dict(ref=ref, surface=surface, commune=commune, type='Appartement', status=status)
        a, b = annonce('x', 25), annonce('y', 40)
        photos = {ref: [(i, [(640, 427)]) for i in range(4)] for ref in ('x', 'y')}
        with tempfile.TemporaryDirectory() as d:
            for i in range(8):
                (Path(d) / str(i)).write_text(str(i))
            def fichier(ref, nom):
                return Path(d) / str(int(nom.split('-')[0]))
            with patch.object(biens, 'chemin_media', fichier):
                self.assertEqual(biens.galeries_communes([a, b], photos), {'x': [(4, b)], 'y': [(4, a)]})
                for autre in [annonce('y', 40, 'Chenôve'), annonce('y', 25), annonce('y', 40, status='retirée')]:
                    self.assertFalse(biens.galeries_communes([a, autre], photos))
                photos['x'] = [(i, [(640, 427)]) for i in range(2, 6)]
                self.assertFalse(biens.galeries_communes([a, b], photos))

    def test_prix_de_la_visite(self):
        def titre(prix, etat='InStock', devise='EUR'):
            offre = {'price': prix, 'priceCurrency': devise, 'availability': 'https://schema.org/' + etat}
            doc = {'@graph': [{'@type': 'RealEstateListing', 'offers': offre}]}
            fiche = '<script type="application/ld+json">' + json.dumps(doc) + '</script>'
            return films.titre_visite('469', fiche)

        self.assertIn('235\u202f000 €', titre(235000))
        self.assertNotIn('235', titre(225000))
        for nom in [titre(None), titre(0), titre(235000,'LimitedAvailability'),
                    titre(235000,'OutOfStock'), titre(235000,devise='USD')]:
            self.assertNotIn('€', nom)

    def test_variante_suit_le_montant_disponible(self):
        offre = {'price': 178500, 'priceCurrency': 'EUR'}
        doc = {'@graph': [{'@type': 'RealEstateListing', 'offers': offre}]}
        for etat, attendu in [('InStock', ' · 178\u202f500 €'), ('OutOfStock', ''), ('LimitedAvailability', '')]:
            offre['availability'] = 'https://schema.org/' + etat
            fiche = '<script type="application/ld+json">' + json.dumps(doc) + '</script>'
            self.assertEqual(films.titre_visite('loft-483', fiche, 'Loft à Dijon'), 'Loft à Dijon'+attendu)

    def test_longueurs_des_pages_indexables(self):
        from html import unescape
        from urllib.parse import urlsplit
        from xml.etree import ElementTree as ET
        for loc in ET.parse(ROOT / 'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
            page = ROOT / urlsplit(loc.text).path.strip('/') / 'index.html'
            source = page.read_text(encoding='utf-8')
            titre = re.search(r'<title>(.*?)</title>',source,re.S|re.I)
            desc = re.search(r'<meta\s+name="description"\s+content="([^"]*)"',source,re.I)
            for valeur,limite in ((titre,60),(desc,155)):
                self.assertIsNotNone(valeur,loc.text)
                self.assertLess(len(' '.join(unescape(valeur[1]).split())),limite,loc.text)

    def test_questions_du_profil_et_de_l_accueil(self):
        for k, nb in [('index.html',6), ('shawez-ali-agent-immobilier-dijon/index.html',5)]:
            s=(ROOT/k).read_text(encoding='utf-8')
            self.assertEqual(s, finition.presentation(s,k))
            questions = [n for m in finition._SCRIPT.finditer(s)
                         for n in json.loads(m[2]).get('@graph',[]) if n.get('@type')=='FAQPage']
            self.assertEqual(len(questions),1)
            paires=questions[0]['mainEntity']
            self.assertEqual(len(paires),nb)
            contenu = finition.simple(s.partition('<main')[2].partition('</main>')[0])
            for q in paires:
                self.assertIn(q['name'],contenu)
                self.assertIn(q['acceptedAnswer']['text'],contenu)

    def test_pistes_publiees(self):
        for f in films.COLLECTION.values():
            if not f.get('piste'):
                continue
            with self.subTest(film=f['slug']):
                p = (ROOT/f['piste'].lstrip('/')).read_text(encoding='utf-8')
                self.assertTrue(p.startswith('WEBVTT'))
                self.assertIn('-->',p)
                s = (ROOT/'videos'/f['slug']/'index.html').read_text(encoding='utf-8')
                self.assertIn('src="'+f['piste']+'"',s)
                self.assertIn('srclang="'+f.get('langue','fr')+'"',s)
                v = next(n for m in finition._SCRIPT.finditer(s) for n in json.loads(m[2])['@graph']
                         if n.get('@type')=='VideoObject')
                self.assertEqual(v['caption']['contentUrl'],films.SITE+f['piste'])
                if f.get('partiel'):
                    self.assertNotIn('transcript',v)
                else:
                    self.assertEqual(v['transcript'],f['transcription'])
