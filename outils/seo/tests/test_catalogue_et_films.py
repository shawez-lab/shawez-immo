"""Contrôles communs au catalogue et à la synchronisation."""
import json
from pathlib import Path
import re
import sys
import unittest
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from outils.seo import finition


class CatalogueEtFilms(unittest.TestCase):
    def test_dates_publication(self):
        editions = finition._ARTICLES['editions']
        pages = finition._ARTICLES['pages']
        self.assertEqual(len(editions), 17)
        self.assertEqual(len(pages), 402)
        for url, ident in pages.items():
            instant = editions[ident]['heure']
            jour = instant[:10]
            chemin = url[1:] + 'index.html'
            self.assertRegex(instant, r'T\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$')
            def script(date, modif):
                article = {'@type': 'Article', 'datePublished': date, 'dateModified': modif}
                return '<script type="application/ld+json">' + json.dumps({'@graph': [article]}) + '</script>'
            for ancien, nouveau in [(script(jour, jour), script(instant, instant)),
                                    (script(jour, '2026-12-01'), script(instant, '2026-12-01')),
                                    (script(instant, instant), script(instant, instant)),
                                    (script('2020-12-01', jour), script('2020-12-01', jour))]:
                self.assertEqual(finition.dates_redaction(ancien, chemin), nouveau, url)
                self.assertEqual(finition.dates_redaction(ancien, 'autre/index.html'), ancien)

    def test_portee_des_filtres(self):
        motifs = re.findall(r'^Disallow: (.+)$', (ROOT/'robots.txt').read_text(), re.M)
        def bloque(url):
            return any(re.match(re.escape(x).replace(r'\*', '.*'), url) for x in motifs)
        for loc in ET.parse(ROOT/'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
            self.assertFalse(bloque(urlsplit(loc.text).path), loc.text)
        catalogue = '/biens-a-vendre-dijon/'
        self.assertFalse(bloque(catalogue+'?utm_source=site'))
        for filtre in ('commune','type','prix_min','prix_max','surface_min','tri'):
            for debut in ('?', '?utm_source=site&'):
                self.assertTrue(bloque(catalogue+debut+filtre+'=valeur'))

    def test_pages_avec_film(self):
        for dossier in ['conseils-vendeurs/mesurer-interet-film-immobilier-vues-acheteurs',
                        'conseils-vendeurs/film-longere-pierre-analyse-plans',
                        'en/property-film-measure-views-buyer-enquiries']:
            nom = dossier + '/index.html'
            contenu = (ROOT/nom).read_text(encoding='utf-8')
            self.assertEqual(contenu, finition.film_article(contenu, nom))
            self.assertIn('href="/videos/longere-en-pierre/"', contenu)
            graphe = [o for m in finition._SCRIPT.finditer(contenu) for o in json.loads(m[2]).get('@graph', [])]
            film, = [o for o in graphe if o.get('@type') == 'VideoObject']
            article, = [o for o in graphe if o.get('@type') == 'Article']
            self.assertEqual(article['video']['@id'], film['@id'])
            self.assertIn('src="' + urlsplit(film['contentUrl']).path + '"', contenu)
            self.assertNotIn('mainEntityOfPage', film)

    def test_coherence_des_visites(self):
        for url in ET.parse(ROOT/'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
            chemin = urlsplit(url.text).path.lstrip('/') + 'index.html'
            if not chemin.startswith('biens/'):
                continue
            doc = (ROOT/chemin).read_text(encoding='utf-8')
            self.assertEqual(doc, finition.film_annonce(doc, chemin))
