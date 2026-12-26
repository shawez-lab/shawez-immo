"""Dates du plan du site : une fiche garde sa date tant que son texte ne change pas. Dossier provisoire, aucune construction."""
import datetime as dt
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'biens'))
import build_biens
import sync_annonces

SITE = build_biens.SITE
FICHE = ('<html><body><main id="main"><h1>Studio de %s</h1><script>var jour="%s"</script>'
         '<section class="bf-sec" aria-labelledby="h-sim2"><h2 id="h-sim2">À voir aussi</h2><ul><li>%s</li></ul></section></main></body></html>')


def ligne(chemin, date):
    return '  <url><loc>%s%s</loc><lastmod>%s</lastmod><priority>0.7</priority></url>\n' % (SITE, chemin, date)


class DatesDuPlan(unittest.TestCase):
    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        self.racine = Path(dossier.name)
        for module, jour in ((build_biens, dt.date(2027, 1, 5)), (sync_annonces, dt.date(2027, 1, 5))):
            for nom, valeur in (('P', lambda *a: str(self.racine.joinpath(*a))), ('AUJ', jour)):
                p = patch.object(module, nom, valeur)
                p.start()
                self.addCleanup(p.stop)
        self.plan(ligne('/biens-a-vendre-dijon/', '2026-12-25') + ligne('/biens/1-studio-dijon/', '2026-12-25'))
        self.fiche('20 m²', 'lundi', 'Maison')

    def plan(self, lignes=None):
        f = self.racine / 'sitemap.xml'
        if lignes is not None:
            f.write_text('<urlset>\n%s</urlset>' % lignes, encoding='utf-8')
        return f.read_text(encoding='utf-8')

    def fiche(self, *valeurs):
        f = self.racine / 'biens' / '1-studio-dijon' / 'index.html'
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(FICHE % valeurs, encoding='utf-8')

    def date_apres(self, *valeurs):
        avant = {'/biens/1-studio-dijon/': build_biens.texte_du_bien('/biens/1-studio-dijon/')}
        self.fiche(*valeurs)
        build_biens.avancer_les_dates(avant)
        return build_biens.dates_du_plan()['/biens/1-studio-dijon/']

    def test_le_texte_change_la_date_avance(self):
        self.assertEqual(self.date_apres('19,15 m²', 'lundi', 'Maison'), '2027-01-05')

    def test_un_autre_bien_ou_un_script_change_la_date_reste(self):
        self.assertEqual(self.date_apres('20 m²', 'mardi', 'Appartement'), '2026-12-25')

    def test_une_fiche_nouvelle_ou_retiree_ne_bloque_rien(self):
        self.assertEqual(build_biens.texte_du_bien('/biens/2-studio-dijon/'), '')
        self.plan(ligne('/biens-a-vendre-dijon/', '2026-12-25'))
        build_biens.avancer_les_dates({'/biens/1-studio-dijon/': 'ancien texte'})
        self.assertEqual(build_biens.dates_du_plan(), {})

    def test_la_date_de_la_liste_ne_recule_pas(self):
        for changement, attendue in (('2026-12-24', '2026-12-25'), ('2026-12-27', '2026-12-27')):
            with self.subTest(changement=changement):
                sync_annonces.sitemap({'annonces': {'1': {'first_seen': '2026-12-01', 'status_changed': changement}}, 'posts': []})
                self.assertIn(ligne('/biens-a-vendre-dijon/', attendue).replace('0.7', '0.8'), self.plan())


if __name__ == '__main__':
    unittest.main()
