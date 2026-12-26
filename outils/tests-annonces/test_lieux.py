"""Un bien dont la commune reste discrète (outils/biens/lieux-discrets.json).

Les communes de ces essais sont inventées : le vrai nom d'un bien discret ne s'écrit nulle part dans ce dépôt public.
"""
import json
import pathlib
import re
import sys
import unittest
from unittest import mock

RACINE = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / 'outils' / 'biens'))
import lieux

CARTE = {'ref': '900', 'commune': 'Saint-Exemple-lès-Vérité', 'cp': '99123', 'prix': 1600000,
         'chemin': '/vente/598-saint-exemple-les-verite/chateau/t18/602-bien/'}


class LieuDiscret(unittest.TestCase):
    def setUp(self):
        essai = mock.patch.dict(lieux.DISCRETS, {'900': 'Près de Beaune'}, clear=True)
        essai.start()
        self.addCleanup(essai.stop)

    def test_la_carte_de_l_agence_perd_sa_commune(self):
        carte = lieux.carte_discrete(dict(CARTE))
        self.assertEqual((carte['commune'], carte['cp']), ('Près de Beaune', ''))
        self.assertEqual(carte['chemin'], '/vente/598-bourgogne/chateau/t18/602-bien/')
        self.assertEqual(carte['prix'], 1600000)
        self.assertNotIn('exemple', json.dumps(carte).lower())

    def test_un_autre_bien_garde_la_sienne(self):
        carte = dict(CARTE, ref='901')
        self.assertEqual(lieux.carte_discrete(dict(carte)), carte)
        self.assertEqual(lieux.texte_discret('901', 'À Saint-Exemple-lès-Vérité.', CARTE['commune']),
                         'À Saint-Exemple-lès-Vérité.')

    def test_les_textes_de_l_agence_ne_la_disent_plus(self):
        for texte, attendu in (
                ('Situé à Saint-Exemple-lès-Vérité, il regarde la côte.', 'Situé près de Beaune, il regarde la côte.'),
                ('SAINT EXEMPLE LES VERITE (99123) : château', 'Près de Beaune : château'),
                ('Le château de Saint-Exemple-lès-Vérité', 'Le château près de Beaune'),
                ('Au calme, à St Exemple les Verite.', 'Au calme, près de Beaune.'),
                ('Saint-Romain est à dix minutes.', 'Saint-Romain est à dix minutes.')):
            with self.subTest(texte):
                self.assertEqual(lieux.texte_discret('900', texte, CARTE['commune']), attendu)

    def test_on_dit_pres_de_sans_a_devant(self):
        self.assertEqual(lieux.a_lieu('Près de Beaune'), 'près de Beaune')
        self.assertEqual(lieux.a_lieu('Près de Beaune', majuscule=True), 'Près de Beaune')
        self.assertEqual(lieux.a_lieu('Talant'), 'à Talant')

    def test_l_adresse_pour_google_s_arrete_a_la_region(self):
        discrete = lieux.adresse_ld({'commune': 'Près de Beaune', 'cp': ''})
        self.assertNotIn('addressLocality', discrete)
        self.assertNotIn('postalCode', discrete)
        self.assertEqual(lieux.adresse_ld({'commune': 'Talant', 'cp': '21240'})['postalCode'], '21240')


class BiensDuSite(unittest.TestCase):
    """Ce qui est vraiment publié pour chaque bien discret."""

    def test_ni_commune_ni_code_postal_dans_les_donnees(self):
        annonces = json.loads((RACINE / 'annonces.json').read_text(encoding='utf-8'))['annonces']
        self.assertTrue(lieux.DISCRETS)
        for ref, lieu in lieux.DISCRETS.items():
            if ref not in annonces:
                continue
            a = annonces[ref]
            with self.subTest(ref):
                self.assertTrue(lieux.discret(lieu))
                self.assertEqual((a['commune'], a.get('cp') or ''), (lieu, ''))
                self.assertFalse({'cp', 'codepostal', 'ville', 'commune'} & set(a.get('caracteristiques') or {}))
                self.assertRegex(a['chemin'], r'^/vente/\d+-bourgogne/')

    def test_la_fiche_ne_donne_ni_code_postal_ni_commune_a_google(self):
        for ref, lieu in lieux.DISCRETS.items():
            for fiche in (RACINE / 'biens').glob('%s-*/index.html' % ref):
                page = fiche.read_text(encoding='utf-8')
                bien = [b for bloc in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
                        for b in (json.loads(bloc).get('@graph') or [])
                        if '/biens/%s-' % ref in str(b.get('url') or '')]
                with self.subTest(fiche.parent.name):
                    self.assertIn(lieu.lower(), page.lower())
                    self.assertNotIn("L'adresse exacte est communiquée lors de la prise de rendez-vous", page)
                    self.assertNotIn('à Près de', page)
                    self.assertTrue(bien)
                    self.assertNotIn('addressLocality', json.dumps(bien))
                    self.assertNotIn('postalCode', json.dumps(bien))


if __name__ == '__main__':
    unittest.main()
