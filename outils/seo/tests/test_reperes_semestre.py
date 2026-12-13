from pathlib import Path
import json
import re
import sys
import unittest
from html import unescape

OUTILS = Path(__file__).resolve().parents[2]
ROOT = OUTILS.parent
sys.path.insert(0,str(OUTILS))
import reperes_semestre as rs
import profil

def noeuds(page):
    for match in profil.SCRIPT.finditer(page):
        bloc=json.loads(match['json'])
        if isinstance(bloc,dict):
            yield from bloc.get('@graph',[bloc])

class VentesQuartiers(unittest.TestCase):
    def test_groupes_semestre(self):
        groupes=[g for _,_,_,_,serie in rs._FOCUS.values() for g in serie]
        self.assertEqual(len(groupes),15)
        self.assertEqual(sum(r[1] for r in groupes),717)
        self.assertTrue(all(g[1]>=30 for g in groupes))
        self.assertEqual(rs._FOCUS['gresilles'][-1],[])

    def test_liens_et_ancien_millesime(self):
        for slug in rs._FOCUS:
            page=(ROOT/'estimation-immobiliere-dijon'/slug/'index.html').read_text()
            with self.subTest(slug=slug):
                self.assertEqual(rs.appliquer(page,slug),page)
                self.assertEqual(page.count('id="detail-semestre"'),1)
                self.assertEqual(page.count('class="sq-passe"'),1)
                self.assertEqual(page.count('id="methode"'),1)
                self.assertIn('href="/estimation-immobiliere-dijon/#prix-par-pieces"',page)
                donnees=next(n for n in noeuds(page) if n.get('@type')=='WebPage')
                self.assertEqual(donnees['name'],unescape(re.search(r'<title>(.*?)</title>',page)[1]))
                self.assertEqual(donnees['description'],unescape(re.search(r'<meta name="description" content="(.*?)"',page)[1]))

    def test_identite_simulateur(self):
        page=(ROOT/'estimer/index.html').read_text()
        accueil=(ROOT/'index.html').read_text()
        agent=next(n for n in noeuds(accueil) if n.get('@id')==profil.SITE+'/#agent')
        prestataire=next(n for n in noeuds(page) if n.get('@id')==profil.SITE+'/estimer/#service')['provider']
        for cle in ('@type','@id','name','url','sameAs','knowsLanguage'):
            self.assertEqual(agent[cle],prestataire[cle])
        self.assertEqual(sum(n.get('@id')==profil.SITE+'/#site' for n in noeuds(page)),1)
        self.assertEqual(profil.appliquer(page),page)
