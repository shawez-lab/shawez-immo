"""Cohérence des deux identifiants JSON-LD partagés par les pages du site."""
import json

if __package__:
    from .seo.fraicheur import SCRIPT, SITE
else:
    from seo.fraicheur import SCRIPT, SITE


NOM_SITE = "Shawez Ali — Agent immobilier à Dijon et en Bourgogne"


def appliquer(source):
    """Conserver les zones desservies sur le ContactPoint de Shawez, pas sur Person."""
    def accorder(match):
        bloc = match['json']
        if SITE + '/#site' not in bloc and SITE + '/#shawez' not in bloc:
            return match[0]
        donnees = json.loads(bloc)
        noeuds = donnees.get('@graph', [donnees]) if isinstance(donnees, dict) else donnees
        modifie = False
        for n in noeuds:
            if not isinstance(n, dict):
                continue
            if n.get('@id') == SITE + '/#site' and n.get('@type') == 'WebSite' and n.get('name') != NOM_SITE:
                n['name'] = NOM_SITE
                modifie = True
            if n.get('@id') != SITE + '/#shawez' or n.get('@type') != 'Person':
                continue
            contact = n.get('contactPoint')
            if 'areaServed' in n and isinstance(contact, dict) and contact.get('@type') == 'ContactPoint':
                contact.setdefault('areaServed', n.pop('areaServed'))
                modifie = True
        if not modifie:
            return match[0]
        corps = json.dumps(donnees, ensure_ascii=False).replace('</', '<\\/')
        return match['ouvre'] + corps + match['ferme']

    return SCRIPT.sub(accorder, source)
