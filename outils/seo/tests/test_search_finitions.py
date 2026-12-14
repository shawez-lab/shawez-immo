import json
import pathlib
import re
import subprocess
import sys
import unittest

SEO = pathlib.Path(__file__).resolve().parents[1]
ROOT = SEO.parents[1]
sys.path.insert(0, str(SEO))
import search_finitions as sf
import search_reponses as sr


class SearchFinitions(unittest.TestCase):
    def test_accueil_editorial_survit_a_la_construction(self):
        accueil = (ROOT / 'index.html').read_text()
        self.assertEqual(sf.appliquer(accueil, '/'), accueil)
        subprocess.run(
            ['node', '--test', str(SEO / 'tests/test_hero_differe.mjs')],
            check=True,
            capture_output=True,
        )

    def test_honoraires_llms_contact_et_prestige(self):
        self.assertIn('Fiche Google : Shawez Ali', (ROOT / 'llms.txt').read_text())
        self.assertNotIn('Fiche Google : « Shawez Ali —', (ROOT / 'llms.txt').read_text())
        self.assertIn('<span>Mes horaires</span>', (ROOT / 'contact/index.html').read_text())
        h = (ROOT / 'honoraires/index.html').read_text()
        self.assertRegex(h, r'<h1[^>]*>Honoraires de vente et de location à Dijon')
        p = (ROOT / 'chateau-a-vendre-bourgogne/index.html').read_text()
        self.assertIn(sf.PRESTIGE, p)
        self.assertIn('Faire estimer ma propriété, offert', p)

    def test_profils_nom_langues_et_horaires_sur_toutes_pages_publiques(self):
        for p in ROOT.rglob('*.html'):
            rel = p.relative_to(ROOT)
            if rel.parts[0] in ('outils', 'de-claude', 'admin', 'mon-espace', '.git', 'node_modules'):
                continue
            for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', p.read_text(), re.S):
                data = json.loads(m[1])
                for n in data.get('@graph', [data]):
                    if n.get('@id') == sr.SITE + '/#agent':
                        self.assertEqual(n['name'], 'Shawez Ali', str(rel))
                        self.assertIn(sf.CYLEX, n['sameAs'], str(rel))
                    if n.get('@id') in (sr.SITE + '/#shawez', sr.SITE + '/#agent'):
                        self.assertEqual(n['knowsLanguage'], sr.LANGUES, str(rel))
                        self.assertFalse(any('@gravelinimmo' in u for u in n['sameAs']), str(rel))
                    if n.get('@id') == sr.SITE + '/#gravelin':
                        self.assertNotIn('openingHours', n, str(rel))
                        if rel.as_posix() != 'contact/index.html':
                            self.assertNotIn('openingHoursSpecification', n, str(rel))
                        else:
                            self.assertEqual(n.get('openingHoursSpecification'), [{
                                '@type': 'OpeningHoursSpecification',
                                'dayOfWeek': ['Monday', 'Tuesday', 'Thursday', 'Friday'],
                                'opens': '09:30', 'closes': '18:00',
                            }])

    def test_accueil_agence_distingue_des_disponibilites_personnelles(self):
        import entites
        texte = (ROOT / 'contact/index.html').read_text()
        self.assertIn('GRAVELIN IMMO vous accueille les lundis, mardis, jeudis et vendredis de 9 h 30 à 18 h.', texte)
        self.assertIn('L’agence est fermée le mercredi, le samedi et le dimanche.', texte)
        self.assertIn('Pour me rencontrer à l’agence, prenez rendez-vous.', texte)
        self.assertEqual(texte.count('<li data-horaires-agence>'), 1)
        self.assertIn('<span>Mes horaires</span><span>Du lundi au vendredi, 9 h–19 h.', texte)
        graphes = [json.loads(m[2]) for m in entites._SCRIPT.finditer(texte)]
        agence = [n for g in graphes for n in entites._definitions(g) if n.get('@id') == entites.AGENCE]
        self.assertEqual(len(agence), 1)
        self.assertEqual(agence[0]['address']['streetAddress'], '30 rue Bannelier')
        self.assertIn('openingHoursSpecification', agence[0])

        exemple = '<li><span>Mes horaires</span><span>Du lundi au vendredi, 9 h–19 h.</span></li>'
        ancien = {'@type': 'RealEstateAgent', '@id': entites.AGENCE,
                  'openingHours': 'Mo-Fr 09:00-19:00'}
        source = exemple + '<script type="application/ld+json">' + json.dumps(ancien) + '</script>'
        for fonction, chemin in [(sr.balisage, '/contact/'), (entites.appliquer, 'contact/index.html')]:
            rendu = fonction(source, chemin)
            self.assertEqual(fonction(rendu, chemin), rendu)
            self.assertIn('09:30', rendu)
            self.assertNotIn('Mo-Fr', rendu)
            self.assertNotIn('09:30', fonction(source, '/'))
            self.assertNotIn('09:30', fonction(source.replace(exemple, ''), chemin))
        for cible in [{'@id': entites.AGENCE}, {'@type': 'RealEstateAgent', '@id': entites.ACTIVITE},
                      {'@type': 'Person', '@id': entites.PERSONNE}]:
            copie = cible.copy()
            entites.horaires_agence(copie, True)
            self.assertEqual(copie, cible)


if __name__ == '__main__':
    unittest.main()
