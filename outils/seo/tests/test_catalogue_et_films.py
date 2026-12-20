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

    def test_liens_medias_et_organisations(self):
        plan = ET.parse(ROOT / 'sitemap.xml')
        chemins = {urlsplit(u.text).path[1:] + 'index.html' for u in plan.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')}
        for chemin in chemins:
            page = (ROOT / chemin).read_text(encoding='utf-8')
            graphe = [o for m in finition._SCRIPT.finditer(page) for o in json.loads(m[2]).get('@graph', [])]
            sites = [o for o in graphe if o.get('@type') == 'WebSite']
            self.assertEqual(len(sites), 1, chemin)
            self.assertEqual(sites[0]['@id'], finition.entites.SITE + '/#site')
            agence, = [o for o in graphe if o.get('@id') == finition.entites.AGENCE and o.get('@type') == 'RealEstateAgent']
            self.assertEqual(agence.get('logo'), finition.entites.LOGO_AGENCE, chemin)
        for chemin in (ROOT / 'biens').glob('*/index.html'):
            page = chemin.read_text(encoding='utf-8')
            if 'noindex,follow' not in page:
                continue
            self.assertNotIn(chemin.relative_to(ROOT).as_posix(), chemins)
            for url in re.findall(r'/(assets/biens/[a-zA-Z0-9]+/[a-zA-Z0-9-]+[.](?:webp|avif|jpg))', page):
                self.assertNotIn(url, finition.medias_site.NOMS, chemin)
            self.assertNotRegex(page, r'alt="[^"]+, photo 1(?: sur 1)?"')

    def test_recherche_sur_le_plan_public(self):
        plan = (ROOT / 'plan-du-site/index.html').read_text(encoding='utf-8')
        self.assertIn('id="recherche-plan"', plan)
        liens = re.findall(r'<li><a class="link" href="([^"]+)"', plan)
        attendus = {urlsplit(u.text).path for u in ET.parse(ROOT / 'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')}
        self.assertEqual(set(liens), attendus - {'/plan-du-site/'})
        for page in [plan, (ROOT / 'index.html').read_text(encoding='utf-8')]:
            graphe = [o for m in finition._SCRIPT.finditer(page) for o in json.loads(m[2]).get('@graph', [])]
            site, = [o for o in graphe if o.get('@type') == 'WebSite']
            action = site['potentialAction']
            self.assertEqual(action['@type'], 'SearchAction')
            self.assertEqual(action['target']['urlTemplate'], finition.entites.SITE + '/plan-du-site/#recherche={query}')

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

    def test_lien_de_la_galerie_et_du_film(self):
        from outils.seo import films
        urls = {urlsplit(u.text).path for u in ET.parse(ROOT/'sitemap.xml').iter(
            '{http://www.sitemaps.org/schemas/sitemap/0.9}loc')}
        variantes = {'483': films.COLLECTION['loft-483']['slug'],
                     '525': films.COLLECTION['maison-525']['slug'],
                     '527': 'beaune-hotel-particulier-anglais'}
        for annonce in sorted(x for x in urls if x.startswith('/biens/')):
            ref = annonce.split('/')[2].split('-')[0]
            cible = annonce.replace('/biens/', '/videos/', 1)
            if ref not in films.FILMS or cible not in urls:
                continue
            with self.subTest(fiche=annonce):
                page = (ROOT / annonce[1:] / 'index.html').read_text(encoding='utf-8')
                visite = (ROOT / cible[1:] / 'index.html').read_text(encoding='utf-8')
                self.assertEqual(page.count('href="'+cible+'"'), 1)
                self.assertIn('cinema.css', page)
                self.assertTrue(any(v.get('url') == films.SITE+cible
                                    and v.get('@id', '').startswith(films.SITE+cible)
                                    and any(v['contentUrl'] == f['contentUrl'] for f in films.videos(visite))
                                    for v in films.videos(page)))
                if ref in variantes and '/videos/'+variantes[ref]+'/' in urls:
                    self.assertEqual(page.count('href="/videos/'+variantes[ref]+'/"'), 1)
                if ref == '469':
                    self.assertIn('neuilly-469.vtt', page)
                    self.assertIn('data-texte-visite', page)

    def test_versions_des_photos(self):
        from outils.seo.medias_site import versionner_galerie
        page = (ROOT/'biens-a-vendre-dijon/index.html').read_text(encoding='utf-8')
        self.assertEqual(page, versionner_galerie(page))
        self.assertEqual(versionner_galerie('/assets/biens/543/video.mp4'), '/assets/biens/543/video.mp4')
