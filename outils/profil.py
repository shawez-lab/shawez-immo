"""Cohérence des deux identifiants JSON-LD partagés par les pages du site."""
import json
from pathlib import Path

if __package__:
    from .seo.fraicheur import SCRIPT, SITE
else:
    from seo.fraicheur import SCRIPT, SITE


NOM_SITE = "Shawez Ali — Agent immobilier à Dijon et en Bourgogne"


def _prestataire(noeuds):
    """Reprendre le prestataire et l’éditeur publics de l’accueil sur le simulateur."""
    service = next((n for n in noeuds if isinstance(n,dict) and
                    n.get('@id')==SITE+'/estimer/#service' and n.get('@type')=='Service'),None)
    if not service or service.get('provider',{}).get('@id')!=SITE+'/#agent':
        return False
    principal=(Path(__file__).resolve().parents[1]/'index.html').read_text(encoding='utf-8')
    profils={}
    for m in SCRIPT.finditer(principal):
        bloc=json.loads(m['json'])
        if isinstance(bloc,dict):
            for n in bloc.get('@graph',[bloc]):
                if isinstance(n,dict) and n.get('@id') in (SITE+'/#agent',SITE+'/#site'):
                    profils[n['@id']]=n
    agent=profils.get(SITE+'/#agent')
    site=profils.get(SITE+'/#site')
    if not agent or not site:
        return False
    avant=service['provider']
    donnees={k:agent[k] for k in ('@type','@id','name','alternateName','url','image','telephone',
                    'address','sameAs','knowsLanguage') if k in agent}
    service['provider']=donnees
    if not any(n.get('@id')==SITE+'/#site' for n in noeuds if isinstance(n,dict)):
        noeuds.append(site)
        return True
    return avant!=donnees


def appliquer(source):
    """Conserver les zones desservies sur le ContactPoint de Shawez, pas sur Person."""
    def accorder(match):
        bloc = match['json']
        if SITE + '/#site' not in bloc and SITE + '/#shawez' not in bloc:
            return match[0]
        donnees = json.loads(bloc)
        noeuds = donnees.get('@graph', [donnees]) if isinstance(donnees, dict) else donnees
        modifie = _prestataire(noeuds) if '/estimer/#service' in bloc else False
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
