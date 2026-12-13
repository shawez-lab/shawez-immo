"""Couche de marque : couleurs converties, bloc de style en dernier, accueil conforme aux règles de Shawez.

Si un test « site » échoue après l'ajout ou la régénération d'une page : python3 outils/marque.py
"""
import html
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'outils'))
import marque  # noqa: E402

PAGE = '''<!doctype html><html lang="fr"><head>
<meta name="theme-color" content="#F7F6F2">
<link rel="preload" href="/assets/fonts/familjen.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/schibsted.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/familjen-italic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/favicon.ico">
<style>:root{--ground:#F7F6F2;--ink:#0f0e0c;--font-display:'Familjen Grotesk',Arial,sans-serif;}
.a{background:rgba(15,14,12,.55);color:#E3B341;border-color:rgba( 243 , 239 , 230 ,.14)}</style>
<style id="typo-v9">.display{font-weight:600!important}</style>
</head><body><p style="color:#0F0E0C">Texte #0F0E0C</p></body></html>'''


def pages():
    return marque.pages(str(ROOT))


class Conversion(unittest.TestCase):
    def test_table_relancable(self):
        # Aucune couleur d'arrivée n'est une couleur de départ : convertir deux fois ne change plus rien.
        self.assertFalse({v.upper() for v in marque.COULEURS.values()} & set(marque.COULEURS))
        self.assertFalse(set(marque.TRIPLETS.values()) & set(marque.TRIPLETS))
        self.assertTrue(all(k == k.upper() and re.fullmatch(r'#[0-9A-F]{6}', k) for k in marque.COULEURS))

    def test_couleurs_hex_et_rgb(self):
        css = '.a{color:#0f0e0c;background:#F7F6F2;border:1px solid rgba(15,14,12,.12)}.b{fill:rgb(227, 179, 65)}'
        attendu = '.a{color:#0E1A4F;background:#F5F7FC;border:1px solid rgba(14,26,79,.12)}.b{fill:rgb(142, 197, 255)}'
        self.assertEqual(marque.couleurs(css), attendu)
        self.assertEqual(marque.couleurs(attendu), attendu)

    def test_couleurs_etrangeres_intactes(self):
        # Rouge d'erreur, vert de réussite, étiquettes énergie : rien à voir avec la charte.
        css = '.err{color:#A23B2A}.ok{color:#2F7A4F}.dpe{background:#009C6D}.x{color:#0F0E0C80;box-shadow:0 0 0 rgba(0,0,0,.2)}'
        self.assertEqual(marque.couleurs(css), css)

    def test_contrastes_de_la_charte(self):
        def lum(h):
            c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
            c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
            return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]

        def contraste(a, b):
            la, lb = sorted((lum(a), lum(b)), reverse=True)
            return (la + .05) / (lb + .05)
        T = marque.COULEURS
        for texte, fond, mini in ((marque.NUIT, marque.BRUME, 7), (T['#6B655C'], marque.BRUME, 4.5), (T['#8A6614'], marque.BRUME, 4.5),
                                  (marque.BLANC, marque.NUIT, 7), (marque.CIEL, marque.NUIT, 7), (T['#A9A297'], marque.NUIT, 4.5),
                                  (T['#6F6A61'], marque.NUIT, 4.5), (marque.BLANC, T['#B5891F'], 4.5)):
            with self.subTest(texte=texte, fond=fond):
                self.assertGreaterEqual(contraste(texte, fond), mini)


class Page(unittest.TestCase):
    def test_page_marquee(self):
        s = marque.appliquer(PAGE, 'exemple/index.html')
        self.assertIn('<meta name="theme-color" content="#F5F7FC">', s)
        self.assertIn('--ground:#F5F7FC;--ink:#0E1A4F;', s)
        self.assertIn('background:rgba(14,26,79,.55);color:#8EC5FF;border-color:rgba( 255 , 255 , 255 ,.14)', s)
        # Le texte de la page et les attributs ne sont pas des feuilles de style : on n'y touche pas.
        self.assertIn('<p style="color:#0F0E0C">Texte #0F0E0C</p>', s)
        # Polices : les trois préchargements de marque remplacent les anciens, au même endroit.
        self.assertNotRegex(s, r'fonts/(familjen|schibsted)')
        self.assertEqual(re.findall(r'<link rel="preload" href="/assets/fonts/([^"]+)\.woff2"', s), list(marque.POLICES))
        self.assertLess(s.index('instrument-sans.woff2'), s.index('<link rel="icon"'))
        # Le bloc de marque est le dernier élément de <head> : il passe après tous les autres styles.
        self.assertRegex(s, re.compile(r'<style id="marque-v1">.*?</style>\n</head>', re.S))
        self.assertEqual(s.count('<style id="marque-v1">'), 1)
        self.assertLess(s.index('<style id="typo-v9">'), s.index('<style id="marque-v1">'))

    def test_relancable(self):
        s = marque.appliquer(PAGE, 'exemple/index.html')
        self.assertEqual(marque.appliquer(s, 'exemple/index.html'), s)

    def test_bloc_remis_en_dernier(self):
        # Un outil pose un style après le bloc de marque : au passage suivant, la marque repasse en dernier.
        s = marque.appliquer(PAGE, 'exemple/index.html').replace('</head>', '<style id="avis-css">.stars{color:#B5891F}</style>\n</head>')
        s = marque.appliquer(s, 'exemple/index.html')
        self.assertLess(s.index('<style id="avis-css">'), s.index('<style id="marque-v1">'))
        self.assertIn('.stars{color:#2B6BE6}', s)

    def test_pages_de_l_agence_intactes(self):
        for chemin in ('estimation-en-ligne/index.html', 'biens-a-vendre/index.html', 'outils/espace-estimation-gravelin/demo.html'):
            self.assertEqual(marque.appliquer(PAGE, chemin), PAGE)

    def test_page_sans_style_du_site(self):
        # Outil interne sans les variables du site : couleurs converties si elles s'y trouvent, mais ni polices ni bloc.
        s = marque.appliquer('<html><head><style>body{color:#0F0E0C}</style></head><body></body></html>', 'admin/outil/index.html')
        self.assertEqual(s, '<html><head><style>body{color:#0E1A4F}</style></head><body></body></html>')

    def test_bloc_de_marque(self):
        css = marque.bloc()
        self.assertNotIn('/*', css)
        for police in ('instrument-serif-italic', 'instrument-sans', 'instrument-sans-400-italic', 'montserrat-300-italic'):
            self.assertIn('/assets/fonts/%s.woff2' % police, css)
            self.assertTrue((ROOT / 'assets/fonts' / (police + '.woff2')).is_file(), police)
        # Le bloc ne contient aucune couleur de l'ancienne charte : la conversion ne le modifie pas.
        self.assertEqual(marque.couleurs(css), css)


class Site(unittest.TestCase):
    """L'état du dépôt : toutes les pages portent la marque. Si ce n'est plus vrai : python3 outils/marque.py"""

    def test_toutes_les_pages_sont_a_jour(self):
        en_retard = []
        for f in pages():
            s = (ROOT / f).read_text(encoding='utf-8')
            if marque.appliquer(s, f) != s:
                en_retard.append(f)
        self.assertEqual(en_retard, [], 'Pages sans la couche de marque à jour : lancer python3 outils/marque.py')

    def test_fichiers_de_style_a_jour(self):
        for f in marque.FICHIERS:
            s = (ROOT / f).read_text(encoding='utf-8')
            self.assertEqual(marque.couleurs(s), s, f)

    def test_pages_du_site_avec_polices_de_marque(self):
        avec = [f for f in pages() if '--font-display' in (ROOT / f).read_text(encoding='utf-8')]
        self.assertGreater(len(avec), 500)
        for f in avec:
            s = (ROOT / f).read_text(encoding='utf-8')
            tete = s[:s.index('</head>')]
            with self.subTest(page=f):
                self.assertTrue(tete.rstrip().endswith('</style>') and tete.rfind('<style') == tete.rfind('<style id="marque-v1">'))
                self.assertNotRegex(tete, r'rel="preload" href="/assets/fonts/(familjen|schibsted)')


class Accueil(unittest.TestCase):
    def setUp(self):
        self.page = (ROOT / 'index.html').read_text(encoding='utf-8')
        corps = self.page[self.page.index('<main'):self.page.index('</main>')]
        self.texte = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style)\b.*?</\1>', ' ', corps, flags=re.S))))

    def test_vocabulaire_de_shawez(self):
        # « agent immobilier », jamais « mandataire » ; « offert », jamais « gratuit » ; aucun superlatif invérifiable.
        for interdit in (r'\bmandataires?\b', r'\bgratuit(e|s|es|ement)?\b', r'\bn°\s?1\b', r'\ble meilleur\b', r'intelligence artificielle', r'\bIA\b'):
            with self.subTest(interdit=interdit):
                self.assertNotRegex(self.texte, re.compile(interdit, re.I if 'IA' not in interdit else 0))
        self.assertIn('agent immobilier', self.texte)
        self.assertIn('Offert et sans engagement', self.texte)

    def test_preuve_google_sourcee(self):
        # Seule preuve chiffrée de l'accueil : la fiche Google, avec la date du relevé (outils/avis.py la tient à jour).
        preuves = re.findall(r'\d,\d/5 sur \d+ avis Google \(relevé du [^)]+\)', self.texte)
        self.assertGreaterEqual(len(preuves), 2)
        self.assertRegex(self.page, r'<p class="hero-assure[^"]*">.*?\d,\d/5 sur \d+ avis Google \(relevé du [^<]+\)')
        self.assertRegex(self.page, r'<p class="cmp-proof[^"]*">')

    def test_reperes_des_outils_conserves(self):
        # Les outils qui tiennent l'accueil à jour retrouvent leurs repères, chacun une seule fois.
        for repere in ('<!-- estimation-secteurs -->', '<!-- /estimation-secteurs -->', '<!-- dijon-quartiers-accueil -->',
                       '<!-- /dijon-quartiers-accueil -->', '<!-- avis:accueil -->', '<!-- /avis:accueil -->',
                       '<!-- search-liens -->', '<!-- CE QUE VOUS AVEZ AVEC SHAWEZ'):
            with self.subTest(repere=repere):
                self.assertEqual(self.page.count(repere), 1)

    def test_un_seul_titre_principal_et_liens_de_reference(self):
        self.assertEqual(len(re.findall(r'<h1\b', self.page[self.page.index('<main'):])), 1)
        for lien in ('/estimer/', '/estimation-immobiliere-dijon/', '/vendre-bien-immobilier-dijon/', '/vendre-commerce-dijon/',
                     '/biens-a-vendre-dijon/', '/videos-immobilier-dijon/', '/avis/', '/conseils-vendeurs/', '/podcast/',
                     '/prix-immobilier-dijon/', '/agent-immobilier-dijon/', '/shawez-ali-agent-immobilier-dijon/',
                     '/secteurs-dijon-nuits-saint-georges-beaune/', '/simulateur-pret-immobilier-dijon/', '/location-immobiliere-dijon/'):
            with self.subTest(lien=lien):
                self.assertRegex(self.page, r'href="%s[#?"]' % re.escape(lien))

    def test_images_presentes_et_dimensionnees(self):
        corps = self.page[self.page.index('<main'):self.page.index('</main>')]
        for img in re.findall(r'<img\b[^>]*>', corps):
            if 'class="ma-vue"' in img:
                # Les autres photos de l’arche attendent le premier geste du visiteur.
                src = re.search(r'\bdata-image="(/[^"?]+)', img).group(1)
                self.assertIn('data-image-set="',img)
                self.assertNotIn(' src=',img)
            else:
                src = re.search(r'\bsrc="(/[^"?]+)', img).group(1)
            with self.subTest(image=src):
                self.assertTrue((ROOT / src.lstrip('/')).is_file())
                self.assertRegex(img, r'\bwidth="\d+"')
                self.assertRegex(img, r'\bheight="\d+"')
                self.assertRegex(img, r'\balt="')

    def test_film_tourne_par_l_equipe(self):
        # Shawez ne filme pas lui-même : ce sont Robin et Jason.
        self.assertIn('Robin et Jason', self.texte)
        self.assertNotRegex(self.texte, r'\bje (filme|tourne|monte)\b')


if __name__ == '__main__':
    unittest.main()
