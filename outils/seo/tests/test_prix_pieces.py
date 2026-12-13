from pathlib import Path
import sys
import unittest

OUTILS = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(OUTILS))
import prix_pieces as pp


class PrixDijon(unittest.TestCase):
    def test_groupes_retenus(self):
        self.assertEqual(sum(r[2] for r in pp.SERIES if r[0]=='Appartement'),1150)
        self.assertEqual(sum(r[2] for r in pp.SERIES if r[0]=='Maison'),117)
        self.assertEqual(pp.chiffre(257791.5),'257\u202f792')
        self.assertEqual(pp.chiffre(2922.5),'2\u202f923')

    def test_refus_petits_groupes_et_quartiles_incoherents(self):
        for n,q1 in ((29,110000),(52,170000)):
            with self.assertRaises(ValueError):
                pp.panneau('Maison',4,n,q1,155000,190000,2450,63)

    def test_lecture_sans_script_et_double_generation(self):
        page=(OUTILS.parent/'estimation-immobiliere-dijon/index.html').read_text()
        resultat=pp.appliquer(page)
        self.assertEqual(resultat,pp.appliquer(resultat))
        self.assertEqual(resultat.count('id="prix-par-pieces"'),1)
        self.assertEqual(resultat.count('class="dp-vente"'),7)
        self.assertIn('155\u202f000&nbsp;€',resultat)
        self.assertIn(pp.SOURCE,resultat)
        self.assertGreater(resultat.index('id="prix-par-pieces"'),resultat.index('</aside>',resultat.index('class="est-side"')))
