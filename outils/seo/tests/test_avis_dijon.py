"""Vérifier la réponse affichée, les liens locaux et les données de l’avis de valeur."""
import html
import json
from pathlib import Path
import re
import sys
import unittest

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RACINE / 'outils' / 'seo'))
import avis_dijon


def texte(s):
    return ' '.join(html.unescape(re.sub('<[^>]*>', '', s)).split())


class AvisDijon(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.page = (RACINE / 'estimation-immobiliere-dijon' / 'index.html').read_text(encoding='utf-8')
        cls.corps = cls.page.split('<main', 1)[1].split('</main>', 1)[0]

    def test_questions_et_liens(self):
        self.assertEqual(avis_dijon.appliquer(self.page), self.page)
        for ancre in ('faq', 'quartiers', 'prix-par-pieces', 'estimation-texte', 'formulaire'):
            self.assertEqual(self.corps.count('id="'+ancre+'"'), 1)
            self.assertIn('href="#'+ancre+'"', self.corps)
        cartes = re.findall(r'<article class="dq-card">.*?href="(/estimation-immobiliere-dijon/[^/#?]+/)"', self.corps, re.S)
        self.assertEqual(len(set(cartes)), 9)
        for url in cartes:
            self.assertTrue((RACINE / url[1:] / 'index.html').is_file(), url)
        faq = [n for s in re.findall(r'<script type="application/ld\+json">(.*?)</script>', self.page, re.S)
               for n in json.loads(s).get('@graph', []) if n.get('@type') == 'FAQPage']
        self.assertEqual(len(faq), 1)
        paires = [(q['name'], q['acceptedAnswer']['text']) for q in faq[0]['mainEntity']]
        self.assertEqual(len(paires), 9)
        self.assertEqual(paires, [(q, a) for q, a, _ in avis_dijon.QUESTIONS])
        visible = texte(self.corps.split('<div class="faq">', 1)[1])
        for q, a in paires:
            self.assertIn(texte(q) + texte(a), visible)

    def test_reponse_et_provenance(self):
        entree = self.corps.split('<div class="estimation-actions">', 1)[0]
        self.assertIn('id="prix-median"', entree)
        self.assertIn('https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees', entree)
        self.assertIn('/prix-immobilier-dijon/#ventes-semestre', entree)
        prix = texte(entree)
        faq = texte(avis_dijon.QUESTIONS[0][1])
        for valeur in ('premier semestre 2026', '2 687 €/m²', '2 973 €/m²', '1 151 appartements', '156 maisons'):
            self.assertIn(valeur, prix)
            self.assertIn(valeur, faq)
        self.assertIn('délai', prix)
        self.assertIn('premier échange', prix)
        self.assertIn('deux minutes pour le questionnaire', texte(self.corps))

    def test_structure_inattendue(self):
        with self.assertRaises(ValueError):
            avis_dijon.appliquer('<main id="r-estimation"><div class="faq"><p>Texte à conserver</p></div></main>')
