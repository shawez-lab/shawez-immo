"""Données fictives uniquement ; aucun accès réseau ni construction du site."""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'biens'))
from build_biens import carac


class CaracteristiquesTests(unittest.TestCase):
    def test_null_ne_change_pas_les_decimales_ni_la_source(self):
        cas = [
            ('1,59,null', '1,59'),
            ('600,50 €,null', '600,50 €'),
            ('Interne,null', 'Interne'),
            ('1,59 ha', '1,59 ha'),
            ('600,50 €', '600,50 €'),
            ('Nullarbor', 'Nullarbor'),
            ('null', None),
        ]
        for brut, attendu in cas:
            with self.subTest(brut=brut):
                annonce = {'caracteristiques': {'valeur': brut}}
                avant = copy.deepcopy(annonce)
                self.assertEqual(carac(annonce).get('valeur'), attendu)
                self.assertEqual(annonce, avant)


if __name__ == '__main__':
    unittest.main()
