"""La liste que lit la bulle de discussion (assets/chat/biens.json) dit la même chose que les fiches du site."""
import json
import re
import sys
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / 'outils' / 'biens'))

from bulle import euros
from confidentialite import nettoyer_texte


class Bulle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.biens = json.loads((RACINE / 'assets' / 'chat' / 'biens.json').read_text(encoding='utf-8'))['biens']

    def test_chaque_bien_a_sa_page_et_son_prix(self):
        self.assertGreater(len(self.biens), 20)
        self.assertEqual(len(self.biens), len({b['ref'] for b in self.biens}))
        for b in self.biens:
            with self.subTest(ref=b['ref']):
                page = (RACINE / b['chemin'].strip('/') / 'index.html').read_text(encoding='utf-8')
                self.assertIn('shawez-immo.com' + b['chemin'], b['ligne'])
                self.assertIn(b['etat'], ('en vente', 'sous offre', 'sous compromis'))
                for etat in ('sous offre', 'sous compromis'):
                    self.assertEqual(b['etat'] == etat, etat in b['ligne'])
                if b['prix']:
                    self.assertIn(euros(b['prix']), b['ligne'])
                    self.assertIn(euros(b['prix']).replace(' ', ''), re.sub(r'\s|&nbsp;', '', page))

    def test_rien_de_prive(self):
        for b in self.biens:
            for champ in ('ligne', 'fiche'):
                with self.subTest(ref=b['ref'], champ=champ):
                    self.assertEqual(b[champ], nettoyer_texte(b[champ]))
                    self.assertNotRegex(b[champ], r"(?i)honoraires[^.]*vendeur|chiffre d['’]affaires|[()—]")


if __name__ == '__main__':
    unittest.main()
