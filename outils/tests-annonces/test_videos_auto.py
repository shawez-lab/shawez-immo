"""Vidéo automatique des nouveaux biens (outils/biens/videos_auto.py) : on ne pose une vidéo que si c'est sûr."""
import pathlib
import sys
import unittest

OUTILS = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(OUTILS / 'biens'))
import videos_auto as va

FLUX = '''<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>Maison à vendre à Dijon : 450 000 €, 4 chambres</title>
  <published>2026-12-10T15:04:49+00:00</published><media:group><media:description>Montchapet</media:description></media:group></entry>
 <entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>129 000 € : un studio à Dijon</title>
  <published>2026-12-12T17:00:27+00:00</published><media:group><media:description>studio</media:description></media:group></entry>
 <entry><yt:videoId>CCCCCCCCCCC</yt:videoId><title>Maison à 350 000 € (ancien prix)</title>
  <published>2026-12-01T17:00:27+00:00</published><media:group><media:description>x</media:description></media:group></entry>
</feed>'''.encode()


def bien(ref, prix, status='en vente', vu='2026-12-09'):
    return {'ref': ref, 'prix': prix, 'status': status, 'type': 'Maison', 'commune': 'Dijon', 'first_seen': vu}


class VideosAuto(unittest.TestCase):
    def setUp(self):
        self.videos = va.analyser_flux(FLUX)

    def test_lit_les_prix_ecrits_de_plusieurs_facons(self):
        self.assertEqual(va.prix_cites('450 000 € ou 450000€ ou 1 600 000 euros'), {450000, 1600000})
        self.assertEqual(va.prix_cites('2,5 M€ à Beaune'), {2500000})

    def test_rattache_la_video_qui_donne_le_prix_du_jour(self):
        liens, regarder, sans = va.rattacher(self.videos, [bien('535', 450000)], {}, {})
        self.assertEqual(liens['535']['id'], 'AAAAAAAAAAA')

    def test_ancien_prix_jamais_pose(self):
        liens, _, sans = va.rattacher(self.videos, [bien('529', 329000)], {}, {})
        self.assertEqual(liens, {})
        self.assertEqual([a['ref'] for a in sans], ['529'])

    def test_prix_partage_a_regarder_a_la_main(self):
        liens, regarder, _ = va.rattacher(self.videos, [bien('461', 129000), bien('513', 129000)], {}, {})
        self.assertEqual(liens, {})
        self.assertEqual(len(regarder), 2)

    def test_bien_qui_a_deja_une_video_intouche(self):
        liens, _, _ = va.rattacher(self.videos, [bien('535', 450000)], {'535': {'video': {'fichier': 'video.mp4'}}}, {})
        self.assertEqual(liens, {})

    def test_bien_retire_ignore(self):
        liens, _, sans = va.rattacher(self.videos, [bien('535', 450000, status='retirée')], {}, {})
        self.assertEqual((liens, sans), ({}, []))


if __name__ == '__main__':
    unittest.main()
