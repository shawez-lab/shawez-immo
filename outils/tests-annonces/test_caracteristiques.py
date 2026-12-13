"""Données fictives uniquement ; aucun accès réseau ni construction du site."""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'biens'))
from build_biens import carac, dimensions_logement


class CaracteristiquesTests(unittest.TestCase):
    def test_surface_et_pieces_uniquement_pour_les_logements(self):
        offre = {'pieces': 3, 'surface': 63}
        for type_bien in ('Place', 'Residence', 'Apartment', 'SingleFamilyResidence'):
            for fiche in (True, False):
                with self.subTest(type_bien=type_bien, fiche=fiche):
                    bien = {'@type': type_bien}
                    dimensions_logement(bien, offre, fiche)
                    logement = type_bien in ('Apartment', 'SingleFamilyResidence')
                    self.assertEqual('floorSize' in bien, logement)
                    self.assertEqual('numberOfRooms' in bien, logement and fiche)
                    if logement:
                        self.assertEqual(bien['floorSize']['unitCode'], 'MTK')
                        self.assertEqual(bien['floorSize']['value'], 63)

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
