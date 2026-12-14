"""Contrôles des résumés à la publication, sans appel externe."""
from hashlib import sha256
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

OUTILS = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(OUTILS))
from seo import introductions as intro
import prix_pieces


class Entrees(unittest.TestCase):
    def test_premiere_version_seulement(self):
        ref = sha256('Une maison à Dijon.'.encode()).hexdigest()
        with patch.dict(intro.TEXTES, {'/dijon/': [ref, 'Une maison à Dijon. Deux chambres.']}):
            for src in ('<p>Une maison à Beaune.</p>', '<p>Une <a href="/">maison</a> à Dijon.</p>'):
                self.assertEqual(intro.appliquer(src, 'dijon/index.html'), src)
            page = intro.appliquer('<p>Une maison à Dijon.</p>', 'dijon/index.html')
            self.assertIn('Deux chambres.', page)
            self.assertEqual(intro.appliquer(page, 'dijon/index.html'), page)

    def test_resume_annonce(self):
        origine = ('<div class="bf-title"><h1>Maison</h1><p class="where">Dijon</p></div>'
                   '<h2 id="h-lecture-bien">Détails</h2><p>Une cour.</p><p>Autre détail.</p>')
        page = intro.appliquer(origine, 'biens/maison/index.html')
        self.assertIn('<p class="bf-resume">Une cour.</p></div>', page)
        self.assertEqual(page.count('Une cour.'),1)
        self.assertEqual(intro.appliquer(page, 'biens/maison/index.html'), page)
        self.assertEqual(intro._annonce(origine.replace('<p>Autre détail.</p>','')), origine.replace('<p>Autre détail.</p>',''))

    def test_trois_pieces(self):
        guide = prix_pieces.guide_t3()
        self.assertEqual(guide.count('<th scope="row"'), 9)
        self.assertEqual(guide.count('<td>—</td>'), 1)
        self.assertIn('842 ventes', guide)
        self.assertIn('2023 à 2025', guide)
        self.assertIn('16 ventes', guide)
        self.assertIn('148&#8239;000', guide)
