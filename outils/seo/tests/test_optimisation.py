"""Vérifier le contrat entre les compilations locales et la publication."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from seo import optimisation, tailles_web


class Publication(unittest.TestCase):
    def test_empreintes(self):
        codes, photos = optimisation.verifier()
        self.assertIn('maison/identite.css', codes)
        self.assertIn('chat/chat.js', codes)
        for src, (_, tailles) in photos.items():
            largeurs = [w for chemin, w, sha in tailles]
            self.assertEqual(largeurs, sorted(set(largeurs)))
            self.assertTrue(all(chemin.endswith('.webp') for chemin, _, _ in tailles))
            if src.startswith('assets/journal/partages/'):
                self.assertGreaterEqual(len(tailles), 2)

    def test_conserver_les_originaux(self):
        image = '<img width="1080" alt="" src="/images/vue.jpg">'
        avant = '<a download href="/images/vue.jpg">'+image+'</a>'
        variantes = {'images/vue.jpg': ['hash', [('assets/apercus/vue-320.webp', 320, 'hash')]]}
        rendu = tailles_web.adapter(avant, variantes)
        self.assertIn('srcset="/assets/apercus/vue-320.webp 320w"', rendu)
        self.assertIn('href="/images/vue.jpg"', rendu)
        self.assertIn('src="/images/vue.jpg"', rendu)
        self.assertEqual(tailles_web.adapter(rendu, variantes), rendu)
        self.assertEqual(tailles_web.adapter(rendu, {}), avant)
        picture = '<picture><source srcset="/a.avif">'+image+'</picture>'
        self.assertEqual(tailles_web.adapter(picture, variantes), picture)

    def test_invalidation_du_cache(self):
        for chemin in ('dijon-quartiers.css', 'estimation-provenance.js', 'oai-mesure.js',
                       'origine-publique.js', 'search-reponses.css'):
            tag = f'src="/assets/{chemin}"'
            apres = optimisation.appliquer(tag, 'index.html')
            self.assertIn('?v=', apres)
            self.assertEqual(apres, optimisation.appliquer(apres, 'index.html'))

    def test_version_compilee(self):
        tag = '<script src="/assets/chat/chat.js?v=000000000000"></script>'
        resultat = optimisation.appliquer(tag, 'index.html')
        self.assertNotEqual(tag, resultat)
        self.assertEqual(resultat, optimisation.appliquer(resultat, 'index.html'))
        self.assertEqual(tag, optimisation.appliquer(tag, 'admin/index.html'))
