"""Vérifier l’adresse publique des professionnels sans déplacer celle des biens."""
import json
from pathlib import Path
import sys
import unittest

OUTILS = Path(__file__).resolve().parents[2]
ROOT = OUTILS.parent
sys.path.insert(0, str(OUTILS))
import profil

AGENT = profil.SITE + '/#agent'
AGENCE = profil.SITE + '/#gravelin'


def graphes(page):
    for m in profil.SCRIPT.finditer(page):
        bloc = json.loads(m['json'])
        yield from bloc.get('@graph', [bloc]) if isinstance(bloc, dict) else bloc


def script(bloc):
    return '<script type="application/ld+json">' + json.dumps(bloc) + '</script>'


class AdresseProfil(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        accueil = (ROOT / 'index.html').read_text(encoding='utf-8')
        cls.adresses = {n['@id']: n['address'] for n in graphes(accueil)
                        if n.get('@type') == 'RealEstateAgent' and n.get('@id') in (AGENT, AGENCE)}

    def test_definitions_et_source(self):
        for identifiant in (AGENT, AGENCE):
            adresse = self.adresses[identifiant]
            self.assertEqual([adresse[k] for k in ('@type', 'streetAddress', 'postalCode',
                             'addressLocality', 'addressCountry')],
                             ['PostalAddress', '30 rue Bannelier', '21000', 'Dijon', 'FR'])
            definition = {'@type': 'RealEstateAgent', '@id': identifiant, 'name': 'Inchangé'}
            for bloc in (definition, [definition], {'@graph': [definition]}):
                page = profil.appliquer(script(bloc))
                self.assertEqual(list(graphes(page)), [{**definition, 'address': adresse}])
                self.assertEqual(profil.appliquer(page), page)

    def test_aucun_ajout_sur_les_annonces_et_references(self):
        source = script({'@graph': [
            {'@type': 'RealEstateListing', '@id': AGENT, 'offers': {'seller': {'@id': AGENCE}}},
            {'@type': 'Apartment', 'address': {'addressLocality': 'Beaune'}},
            {'@type': 'Person', '@id': AGENT},
            {'@type': 'RealEstateAgent', '@id': profil.SITE + '/#autre'},
            {'@id': AGENCE}, {'@id': AGENT},
            {'@type': 'Service', '@id': profil.SITE + '/estimer/#service', 'provider': {'@id': AGENT}},
            {'@type': 'WebSite', '@id': profil.SITE + '/#site', 'name': profil.NOM_SITE},
        ]})
        self.assertEqual(profil.appliquer(source), source)

    def test_prestataire_et_video(self):
        service = {'@type': 'Service', 'provider': {'@type': 'RealEstateAgent', '@id': AGENT}}
        video = {'@type': 'VideoObject', 'publisher': {'@id': AGENCE}}
        page = profil.appliquer(script([service, video]))
        service['provider']['address'] = self.adresses[AGENT]
        self.assertEqual(list(graphes(page)), [service, video])
        self.assertEqual(profil.appliquer(page), page)

    def test_neuf_quartiers_en_memoire(self):
        pages = sorted((ROOT / 'estimation-immobiliere-dijon').glob('*/index.html'))
        self.assertEqual(len(pages), 9)
        for chemin in pages:
            with self.subTest(quartier=chemin.parent.name):
                initial = chemin.read_text(encoding='utf-8')
                avant = list(graphes(initial))
                definition, = [n for n in avant if n.get('@id') == AGENT and n.get('@type') == 'RealEstateAgent']
                definition['address'] = self.adresses[AGENT]
                page = profil.appliquer(initial)
                self.assertEqual(list(graphes(page)), avant)
                self.assertEqual(profil.appliquer(page), page)
