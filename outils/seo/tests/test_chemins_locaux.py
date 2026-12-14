"""Vérifier les parcours guide → estimation et prix → annonces sans réseau."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'outils'))
import liens_secteurs
import parcours_guides


class CheminsLocaux(unittest.TestCase):
    def test_formulaire_et_simulation_distincts(self):
        chemin = 'conseils-vendeurs/ahuy/index.html'
        origine = quote('/conseils-vendeurs/ahuy/', safe='')
        cible = '/estimation-immobiliere-dijon/?origine=' + origine + '#formulaire'
        simulation = '<a href="/estimer/">Estimer en ligne</a>'
        for libelle in ('demandez une estimation offerte à', 'Sollicitez une estimation offerte auprès de'):
            for prefixe in ('', 'https://shawez-immo.com'):
                ancre = f'<a href="{prefixe}/estimer/">{libelle} Shawez Ali</a>'
                s = '<main>' + ancre + simulation + '</main>'
                rendu = parcours_guides.appliquer(s, chemin)
                self.assertEqual(rendu, s.replace(prefixe+'/estimer/', cible, 1))
                self.assertEqual(parcours_guides.appliquer(rendu, chemin), rendu)

    def test_prix_et_disponibilite(self):
        chemin = 'prix-immobilier-dijon/index.html'
        url = '/biens-a-vendre-dijon/?commune=Dijon'
        prix = '<main><h2 id="ce-qui-fait-varier-le-prix">Critères</h2></main>'
        vide = f'<main><a href="{url}">Dijon</a></main>'
        offre = vide.replace('</main>', '<ul><li data-commune="Dijon"></li></ul></main>')
        with patch.object(liens_secteurs, '_page', return_value=offre):
            rendu = liens_secteurs.appliquer(prix, chemin)
            self.assertEqual(rendu.count(url), 1)
            self.assertEqual(liens_secteurs.appliquer(rendu, chemin), rendu)
        with patch.object(liens_secteurs, '_page', return_value=vide):
            self.assertEqual(liens_secteurs.appliquer(rendu, chemin), prix)

    def test_comparaison_par_quartier(self):
        cible = '/prix-immobilier-dijon/#secteur-par-secteur'
        repli = '/estimation-immobiliere-dijon/#quartiers'
        quartier = 'estimation-immobiliere-dijon/universite/index.html'
        s = f'<main><a href="{repli}">Comparer les neuf quartiers de Dijon</a></main>'
        with patch.object(liens_secteurs, '_existe', return_value=True):
            rendu = liens_secteurs.appliquer(s, quartier)
            self.assertEqual(rendu, s.replace(repli, cible))
        with patch.object(liens_secteurs, '_existe', return_value=False):
            self.assertEqual(liens_secteurs.appliquer(rendu, quartier), s)

    def test_visites_et_prix_reciproques(self):
        for route, cible, repere, ancre in (
            ('/prix-immobilier-chenove/', '/videos/chenove-grands-crus-vue/',
             '<h2 id="la-fourchette">Prix</h2>', 'visite-film'),
            ('/videos/469-maison-neuilly-crimolois/', '/prix-immobilier-neuilly-crimolois/',
             '<p data-film-direct><a href="/film.mp4">MP4</a></p>', 'ventes-et-trajets'),
        ):
            with self.subTest(route=route):
                original = '<main>' + repere + '</main>'
                def rendu(source):
                    return liens_secteurs.appliquer(source, route + 'index.html')
                href = cible if ancre == 'visite-film' else cible + '#' + ancre
                with patch.object(liens_secteurs, '_existe', return_value=True) as verification:
                    page = rendu(original)
                    verification.assert_called_once_with(cible, ancre)
                    self.assertIn('href="' + href + '"', page)
                    self.assertIn(repere, page)
                    self.assertEqual(rendu(page), page)
                    existant = original.replace('<main>', '<main><a href="' + cible + '">Accès</a>')
                    self.assertEqual(rendu(existant), existant)
                with patch.object(liens_secteurs, '_existe', return_value=False):
                    self.assertEqual(rendu(page), original)
