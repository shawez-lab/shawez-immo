#!/usr/bin/env python3
"""Réappliquer les portraits du journal. Les JPG se préparent avec visuels_conseils.cjs."""
import sys
if __package__:
    from .journal import tout
else:
    from journal import tout

if __name__ == '__main__':
    blanc = '--blanc' in sys.argv
    print(tout(not blanc), 'pages à mettre à jour' if blanc else 'pages mises à jour')
