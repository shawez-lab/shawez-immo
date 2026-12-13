"""Conservation des URL d'illustrations partagées quand la galerie de l'agence change."""
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import sync_annonces as sync

class OrdrePhotos(unittest.TestCase):
    def test_insertion_et_retrait(self):
        image = io.BytesIO()
        Image.new('RGB',(16,16),'navy').save(image,'JPEG')
        with tempfile.TemporaryDirectory() as dossier, patch.object(sync,'P',lambda *p:str(Path(dossier,*p))), patch.object(sync,'get',return_value=image.getvalue()):
            racine=Path(dossier,'annonces','exemple')
            racine.mkdir(parents=True)
            (racine/'1.jpg').write_bytes(b'premiere')
            (racine/'8.jpg').write_bytes(b'ancienne')
            deja={'sources':{'a':'1.jpg','ancienne':'8.jpg','document':None}}
            r=sync.photos('exemple',['nouvelle','a','document'],deja)
            self.assertEqual(r['fichiers'],['9.jpg','1.jpg'])
            self.assertEqual((racine/'1.jpg').read_bytes(),b'premiere')
            self.assertEqual((racine/'8.jpg').read_bytes(),b'ancienne')
            self.assertIsNone(r['sources']['document'])
            self.assertEqual(sync.photos('exemple',['a','nouvelle'],r)['fichiers'],['1.jpg','9.jpg'])
