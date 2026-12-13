"""Les communes actuelles et les noms historiques ont des rôles différents."""
from pathlib import Path
import re
import sys
import unittest

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RACINE / 'outils'))
from seo import geographie
import territoire, villages


class Territoire(unittest.TestCase):
    def test_communes_et_fiches(self):
        page=(RACINE / 'secteurs-dijon-nuits-saint-georges-beaune/index.html').read_text()
        self.assertEqual(territoire.appliquer(page), page)
        self.assertEqual(page.count('class="terr-periode"'), 1)
        self.assertEqual(page.count('id="prix-commune"'), 1)
        bloc=page.split('<!-- liens-communes -->')[1].split('<!-- /liens-communes -->')[0]
        codes=re.findall(r'<li><a href="/prix-immobilier-([a-z-]+)/">',bloc)
        self.assertCountEqual(codes,villages._DOSSIERS)
        for cle in codes:
            with self.subTest(commune=cle):
                d=villages._DOSSIERS[cle]
                self.assertGreaterEqual(d['serie'][1],30)
                texte=(RACINE / ('prix-immobilier-'+cle) / 'index.html').read_text()
                self.assertIn('id="ventes-et-trajets"',texte)
                self.assertIn(d['exemple'],texte)
                self.assertNotIn('Mis à jour le 18 novembre 2026',texte)

    def test_noms_historiques_et_adresses(self):
        for chemin in (geographie._GUIDE,geographie._COLLONGES):
            page=(RACINE / chemin[1:] / 'index.html').read_text()
            self.assertEqual(geographie.appliquer(page,chemin), page)
            self.assertIn('rel="canonical" href="https://shawez-immo.com'+chemin+'"',page)
            if chemin==geographie._GUIDE:
                self.assertIn('la réunion de Neuilly-lès-Dijon et de Crimolois',page)
            else:
                self.assertIn('Prix immobilier à Collonges-et-Premières',page)
                self.assertIn('Collonges-lès-Premières et Premières, réunies en 2019',page)
        self.assertIn('Votre acte mentionne Neuilly-lès-Dijon ou Crimolois',
                      (RACINE / 'conseils/feed.xml').read_text())
