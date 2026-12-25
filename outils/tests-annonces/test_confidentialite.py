import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"biens"))
"""Tests sur données créées pour le test, sans réseau ni lecture du site."""
import copy
import unittest

from confidentialite import contacts_site, export_public, nettoyer_texte, assainir_annonce


class Confidentialite(unittest.TestCase):
    def test_amenagement_virtuel(self):
        sortie = nettoyer_texte('1ere photo : aménagement IA.')
        self.assertEqual(sortie, 'Première photo avec aménagement virtuel.')
        self.assertEqual(nettoyer_texte(sortie), sortie)

    def test_telephones(self):
        for premier in '123456789':
            for n in ('0' + premier + '00000000', '0' + premier + ' 00 00 00 00',
                      '0' + premier + '.00.00.00.00', '0' + premier + '-00-00-00-00',
                      '+33 (0)' + premier + ' 00 00 00 00', '+33' + premier + '00000000',
                      '0033 ' + premier + ' 00 00 00 00', '0' + premier + '\u202f00\xa000 00 00',
                      '0' + premier + '&nbsp;00 00 00 00'):
                self.assertEqual('DPE C. 185 000 €.', nettoyer_texte('DPE C. Contact : ' + n + '. 185 000 €.'))

    def test_courriels(self):
        for x in ('essai@exemple.test', 'a.b+logement@eu.exemple.test', 'exemple&#64;exemple.test'):
            self.assertEqual('DPE D.', nettoyer_texte('Courriel : ' + x + '. DPE D.'))
        self.assertEqual('DPE A.', nettoyer_texte('Infos & visites : 03 00 00 00 00 ou essai@exemple.test. DPE A.'))

    def test_numero_de_diagnostic(self):
        for avant, apres in (
                ('DPE réalisé le 2 décembre 2026, n° 2199E1234567X, actif à l’Observatoire de l’ADEME.',
                 'DPE réalisé le 2 décembre 2026, actif à l’Observatoire de l’ADEME.'),
                ('Le diagnostic du 2 décembre 2026 porte la référence ADEME 2199E1234567X et indique une classe E.',
                 'Le diagnostic du 2 décembre 2026 indique une classe E.'),
                ('DPE C (numéro 2199E1234567X), 139 kWh/m²/an.', 'DPE C, 139 kWh/m²/an.'),
                ('DPE n°2199e1234567x et audit A99211234567B faits en 2026.', 'DPE et audit faits en 2026.'),
                ('Référence ADEME : 2199E1234567X', '')):
            self.assertEqual(apres, nettoyer_texte(avant))
            self.assertEqual(apres, nettoyer_texte(apres))
            self.assertEqual(apres, assainir_annonce({'description_expurgee': avant})['description_expurgee'])

    def test_chiffres(self):
        for x in ('DPE C, 139 kWh/m²/an. GES A, 3 kg CO₂/m²/an.',
                  '1 140 000 € et 300 000 € sur 83,50 m². Charges de 1 270 € en 2025.',
                  'DPE 2221E0123456789A du 09/03/2026. Lot 12345.',
                  'Prix de 205 000 € dont 5,4 % d’honoraires acquéreur.',
                  'Visites possibles sur demande. 17/11/2025, 09 h 15.',
                  'Honoraires à la charge de l’acquéreur.'):
            self.assertEqual(x, nettoyer_texte(x))

    def test_honoraires(self):
        for x in ('Honoraires à la charge du vendeur.', 'Honoraires TTC charge vendeur',
                  'Frais d’agence payés par le vendeur.', 'Commission de 2.5% supportée par le vendeur.',
                  'Le vendeur règle les honoraires de l’agence.'):
            v = nettoyer_texte('DPE C. ' + x + ' Maison de 78 m².')
            self.assertNotIn('vendeur', v)
            self.assertIn('DPE C.',v)
            self.assertIn('78 m².',v)
        a = assainir_annonce({'caracteristiques': {'honoraires_vendeur': '8 %'}, 'honoraires_texte': None})
        self.assertNotIn('honoraires_vendeur', a['caracteristiques'])
        self.assertIn('à votre charge', a['honoraires_texte'])

    def test_liste_autorisee(self):
        site = '<a href="tel:+33300000000"></a><a href="mailto:pro@exemple.test?subject=info"></a>'
        tels, mails = contacts_site(site)
        original = 'Contact : 03 00 00 00 00. Courriel : PRO@exemple.test.'
        self.assertEqual(original, nettoyer_texte(original, tels, mails))
        self.assertIn('03 00 00 00 00', nettoyer_texte('Contact : 03 00 00 00 00 ou 09 00 00 00 00', tels, mails))

    def test_masques_et_invariants(self):
        etat = {'maj': '2026-12-13', 'annonces': {
            'ABC': {'ref': 'ABC', 'prix': 200000, 'photos': {'sources': {'source': None}, 'fichiers': ['1.jpg']},
                    'dpe': 'C', 'dpe_kwh_m2_an': 133, 'id': '0300000000',
                    'mentions_agence': ['Essai : test@exemple.test'], 'caracteristiques': {'vue': 'Tel : 07 00 00 00 00'}},
            'DEF': {'ref': 'DEF'}, 'GHI': {'ref': 'dEf'}},
            'posts': [{'ref': 'ABC', 'action': 'publier', 'texte': 'Contact : 04 00 00 00 00'},
                      {'ref': 'DEF', 'action': 'publier'}]}
        avant = copy.deepcopy(etat)
        for masques in ({'annonces': {'def': {}}}, ['DEF'], {'def'}):
            copie = export_public(etat, masques)
            self.assertEqual(avant, etat)
            self.assertEqual(['ABC'], list(copie['annonces']))
            self.assertEqual(1, len(copie['posts']))
            self.assertEqual('', copie['posts'][0]['texte'])
            self.assertEqual('', copie['annonces']['ABC']['caracteristiques']['vue'])
            self.assertNotIn('@', str(copie))
            for champ in ('id', 'prix', 'photos', 'dpe', 'dpe_kwh_m2_an'):
                self.assertEqual(etat['annonces']['ABC'][champ], copie['annonces']['ABC'][champ])
            self.assertEqual(copie, export_public(copie, masques))
        with self.assertRaises(ValueError):
            export_public(etat, None)


if __name__ == '__main__':
    unittest.main()
