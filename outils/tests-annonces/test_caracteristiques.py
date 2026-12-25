"""Données fictives uniquement ; aucun accès réseau ni construction du site."""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'biens'))
import terrains
from build_biens import (atouts, carac, chiffres, combles_a_amenager, copro, desc_seo, description, dimensions_logement, fr,
                         honoraires, mention_energivore)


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

    def test_surfaces_non_residentielles_et_terrains(self):
        for kind, nature, nombre in [('Place', 'Terrain', 1), ('Residence', 'Immeuble', 2)]:
            obj = {'@type': kind}
            dimensions_logement(obj, {'type': nature, 'surface': 75, 'pieces': 3}, True)
            self.assertNotIn('floorSize', obj)
            self.assertEqual(len(obj['additionalProperty']), nombre)
            self.assertEqual(obj['additionalProperty'][0]['value'], 75)
            self.assertEqual(obj['additionalProperty'][0]['unitCode'], 'MTK')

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


class TerrainEtPiecesTests(unittest.TestCase):
    def setUp(self):
        self.bien = {
            'ref': '349A', 'type': 'Maison', 'commune': 'Bèze', 'surface': 132.37,
            'description_expurgee': 'Terrain de la maison 427m2 + Terrain parking privé en face de la maison 254 m²',
            'caracteristiques': {'surfterrn': '856 m²', 'terrain_arbore': 'OUI'},
        }

    def test_la_surface_entiere_remplace_les_deux_parcelles(self):
        for ref in ('349A', 'Combottes'):
            a = dict(self.bien, ref=ref)
            copie = copy.deepcopy(a)
            self.assertEqual(dict(chiffres(a))['Terrain'], '856 m²')
            self.assertEqual(dict(chiffres(a))['Surface'], '132,37 m²')
            self.assertEqual(atouts(a)[0], 'Terrain de 856 m², arboré')
            texte = ' '.join(description(a))
            self.assertIn('856 m² en tout, dont 254 m² de parking privé', texte)
            self.assertNotRegex(texte, r'\b(?:427|681)\b')
            self.assertEqual(a, copie)

    def test_si_la_source_change_sa_phrase_est_gardee(self):
        desc = self.bien['description_expurgee']
        for changement in ({'ref': '530'},
                            {'description_expurgee': desc.replace('254', '255')},
                            {'description_expurgee': desc.replace('427', '428')},
                            {'caracteristiques': {'surfterrn': '681 m²'}}):
            a = dict(self.bien, **changement)
            self.assertIn('Terrain', dict(chiffres(a)))
            self.assertEqual(' '.join(description(a)), a['description_expurgee'])

    def test_libelle_collectif_uniquement_si_deux_categories(self):
        for contenu, attendu in (({'nbsdb': '1', 'nbse': '1'}, [('Salles de bains et d’eau', '2')]),
                                 ({'nbsdb': '2', 'nbse': '1'}, [('Salles de bains et d’eau', '3')]),
                                 ({'nbse': '1'}, [("Salles d'eau", '1')]), ({}, [])):
            self.assertEqual(chiffres({'type': 'Maison', 'caracteristiques': contenu}), attendu)


class TerrainEnHectaresTests(unittest.TestCase):
    def test_la_case_garde_son_unite(self):
        for case, attendu in (('856 m²', 856), ('5\u202f039 m²', 5039), ('1,59 ha', 15900), ('15,88\u00a0ha', 158800),
                              ('2 hectares', 20000), ('352', 352), ('12 habitants', 12), ('', None), (None, None), ('null', None)):
            with self.subTest(case=case):
                self.assertEqual(terrains.en_m2(case), attendu)

    def test_un_domaine_se_lit_en_hectares(self):
        a = {'ref': '900', 'type': 'Château', 'caracteristiques': {'surfterrn': '15,88 ha', 'terrain_arbore': 'OUI'}}
        self.assertEqual(dict(chiffres(a))['Terrain'], '15,88 hectares')
        self.assertEqual(atouts(a)[0], 'Terrain de 15,88 hectares, arboré')
        self.assertEqual(terrains.en_clair(15900, fr), '1,59 hectare')
        self.assertEqual(terrains.en_clair(9999, fr), '%s m²' % fr(9999))

    def test_la_case_relue_s_efface_quand_la_source_change(self):
        for case, attendu in (('1,59 ha', '15,88 ha'), ('1,59\u00a0ha', '15,88 ha'), ('15,88 ha', '15,88 ha'), ('16 ha', '16 ha')):
            with self.subTest(case=case):
                source = {'surfterrn': case, 'nbchambres': '7'}
                self.assertEqual(terrains.relire('438', source), {'surfterrn': attendu, 'nbchambres': '7'})
                self.assertEqual(source['surfterrn'], case)
        self.assertEqual(terrains.relire('469', {'surfterrn': '1,59 ha'}), {'surfterrn': '1,59 ha'})
        self.assertEqual(terrains.relire('469', {'surfterrn': '352 m²'}), {'surfterrn': '339 m²'})

    def test_une_case_absente_s_ajoute_au_tableau_seulement(self):
        self.assertEqual(terrains.relire('516', {'cp': '21000'}), {'cp': '21000'})
        self.assertEqual(terrains.relire('516', {'cp': '21000'}, tableau=True), {'cp': '21000', 'copropriete_nb_lot': '32'})
        self.assertEqual(terrains.relire('516', {'copropriete_nb_lot': '33'}, tableau=True), {'copropriete_nb_lot': '33'})
        self.assertEqual(terrains.relire('900', {'cp': '21000'}, tableau=True), {'cp': '21000'})


class EtiquetteTests(unittest.TestCase):
    def test_l_etiquette_relue_s_efface_quand_la_source_change(self):
        self.assertEqual(terrains.relire('349A', {'dpe': 'D', 'dpe_kwh_m2_an': 185, 'ges': 'B'}), {'dpe': 'C', 'dpe_kwh_m2_an': 153, 'ges': 'B'})
        self.assertEqual(terrains.relire('349A', {'dpe': 'B', 'dpe_kwh_m2_an': 120}), {'dpe': 'B', 'dpe_kwh_m2_an': 120})
        self.assertEqual(terrains.relire('349A', {'dpe': None, 'dpe_kwh_m2_an': None}), {'dpe': None, 'dpe_kwh_m2_an': None})

    def test_l_annee_des_prix_suit_le_montant_lu(self):
        for ref, montant, attendu in (('516', 'entre 550 € et 780 €', 'au 1er janvier 2021'),
                                      ('516', 'entre 550\u00a0€ et 780\u202f€', 'au 1er janvier 2021'),
                                      ('530', 'entre 410 € et 610 €', 'des années 2021, 2022 et 2023')):
            with self.subTest(ref=ref, montant=montant):
                phrase = terrains.annee_des_prix({'ref': ref, 'energie': montant})
                self.assertTrue(phrase.startswith(', abonnements compris, aux prix '))
                self.assertTrue(phrase.endswith(attendu))
        for a in ({'ref': '516', 'energie': 'entre 560 € et 790 €'}, {'ref': '900', 'energie': 'entre 550 € et 780 €'}, {'ref': '516'}):
            with self.subTest(a=a):
                self.assertEqual(terrains.annee_des_prix(a), '')

    def test_la_mention_imposee_aux_logements_f_et_g(self):
        for lettre in 'FG':
            self.assertIn('Logement à consommation énergétique excessive : classe %s.' % lettre, mention_energivore(lettre))
        for lettre in ('A', 'E', None):
            self.assertEqual(mention_energivore(lettre), '')

    def test_la_copropriete_affiche_ses_lots(self):
        self.assertEqual(copro({'ref': '534', 'type': 'Appartement', 'description_expurgee': 'Copropriété de 5 lots seulement',
                                'caracteristiques': {'copropriete': 'OUI', 'copropriete_nb_lot': '10'}})[0], 'Copropriété de 10 lots')


class ComblesTests(unittest.TestCase):
    def test_les_combles_se_montrent_sans_entrer_dans_la_surface(self):
        a = {'ref': '900', 'type': 'Maison', 'surface': 74.18, 'caracteristiques': {'surfterrn': '510 m²', 'nb_garage': '1'},
             'description_expurgee': "A l'étage, des combles à aménager de 50m2. Garage attenant de 23m2."}
        self.assertEqual(atouts(a), ['Terrain de 510 m²', '50 m² de combles à aménager', 'Garage'])
        self.assertEqual(dict(chiffres(a))['Surface'], '74,18 m²')

    def test_seuls_les_combles_chiffres_sont_comptes(self):
        for texte, attendu in (('des combles à aménager de 50 m²', 50), ('elle dispose de combles aménageables', None),
                               ('un plateau à aménager de 26,5m²', None), ('', None), (None, None)):
            with self.subTest(texte=texte):
                self.assertEqual(combles_a_amenager({'description_expurgee': texte}), attendu)


class TexteDeLaFicheTests(unittest.TestCase):
    def test_les_honoraires_ne_disent_jamais_que_l_annonce_est_incomplete(self):
        texte, complet = honoraires({'caracteristiques': {'prix_honoraires_inclus': 'OUI'}})
        self.assertEqual((texte.startswith("Prix honoraires d'agence inclus."), complet), (True, False))
        self.assertNotIn("l'annonce", texte)
        self.assertIn('aucun honoraire à votre charge', honoraires({'caracteristiques': {'honoraires_vendeur': 'OUI'}})[0])

    def test_la_phrase_d_apercu_garde_le_prix_du_jour(self):
        phrase = 'Le clocher depuis le salon. Appartement de 94,90 m² à Dijon.'
        self.assertEqual(desc_seo('Appartement', 329900, [], '543', phrase), phrase + ' %s €. Réf. 543.' % fr(329900))
        self.assertEqual(desc_seo('Maison', None, [], '349A', phrase), phrase + ' Prix sur demande. Réf. 349A.')
        self.assertTrue(desc_seo('Maison', 1, [], '1', 'x' * 170).startswith('Maison : 1 €.'))

    def test_une_vue_interne_ne_se_vante_pas(self):
        self.assertFalse([x for x in atouts({'type': 'Appartement', 'caracteristiques': {'vue': 'Interne'}}) if 'Vue' in x])
        self.assertTrue([x for x in atouts({'type': 'Appartement', 'caracteristiques': {'vue': 'sur le parc'}}) if 'Vue' in x])


if __name__ == '__main__':
    unittest.main()
