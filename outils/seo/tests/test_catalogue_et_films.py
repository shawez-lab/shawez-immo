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
