"""Préserver les dates réelles des études DVF quand les pages sont reconstruites."""
import datetime
import json
from pathlib import Path
import sys
import unittest

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0,str(RACINE / 'outils'))
from seo.dates_prix import appliquer, _DATES, SCRIPT


class DatesPrix(unittest.TestCase):
    def test_dates_source_avec_fuseau(self):
        for commune, (debut, maj) in _DATES['articles'].items():
            with self.subTest(commune=commune):
                chemin = 'prix-immobilier-'+commune+'/index.html'
                page = (RACINE/chemin).read_text(encoding='utf-8')
                self.assertEqual(appliquer(page,chemin), page)
                (article,) = [a for m in SCRIPT.finditer(page) for a in json.loads(m['json']).get('@graph',[])
                              if a.get('@type')=='Article']
                dates = [datetime.datetime.fromisoformat(article[k]) for k in ('datePublished','dateModified')]
                self.assertTrue(all(d.tzinfo for d in dates))
                self.assertLessEqual(*dates)
                self.assertEqual(dates[0].isoformat(),_DATES['editions'][debut])
                self.assertGreaterEqual(dates[1],datetime.datetime.fromisoformat(_DATES['editions'][maj]))

    def test_ne_pas_redater_une_revision_ulterieure(self):
        chemin = 'prix-immobilier-quetigny/index.html'
        page = (RACINE/chemin).read_text(encoding='utf-8')
        page = page.replace(_DATES['editions']['0fd2241'],'2027-01-03')
        self.assertIn('2027-01-03',page)
        self.assertEqual(appliquer(page,chemin),page)
        self.assertEqual(appliquer(page,'autre/index.html'),page)
