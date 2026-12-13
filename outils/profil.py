"""Cohérence des deux identifiants JSON-LD partagés par les pages du site."""
import json
from functools import lru_cache
from pathlib import Path

if __package__:
    from .seo.fraicheur import SCRIPT, SITE
else:
    from seo.fraicheur import SCRIPT, SITE


NOM_SITE = "Shawez Ali — Agent immobilier à Dijon et en Bourgogne"
AGENCES = (SITE + '/#agent', SITE + '/#gravelin')


@lru_cache(maxsize=1)
def _profils_accueil():
    """Source unique des coordonnées publiques pour cette construction."""
    principal=(Path(__file__).resolve().parents[1]/'index.html').read_text(encoding='utf-8')
    profils={}
    for m in SCRIPT.finditer(principal):
        bloc=json.loads(m['json'])
        if isinstance(bloc,dict):
            for n in bloc.get('@graph',[bloc]):
                if isinstance(n,dict) and (n.get('@id') == SITE+'/#site' or
                        (n.get('@id') in AGENCES and n.get('@type') == 'RealEstateAgent')):
                    profils[n['@id']]=n
    return profils


def _adresse_agence(noeud):
    """Compléter les définitions de l’agence, jamais les biens ni les renvois @id."""
    if not isinstance(noeud, dict):
        return False
    identifiant = noeud.get('@id')
    if noeud.get('@type') != 'RealEstateAgent' or identifiant not in AGENCES:
        return False
    adresse = _profils_accueil().get(identifiant, {}).get('address')
    champs = ('@type', 'streetAddress', 'postalCode', 'addressLocality', 'addressCountry')
    if not isinstance(adresse, dict) or adresse.get('@type') != 'PostalAddress' or not all(
            adresse.get(k) for k in champs):
        return False
    actuelle = noeud.get('address')
    if isinstance(actuelle, dict) and all(actuelle.get(k) == adresse[k] for k in champs):
        return False
    noeud['address'] = adresse.copy()
    return True


def _prestataire(noeuds):
    """Reprendre le prestataire et l’éditeur publics de l’accueil sur le simulateur."""
    service = next((n for n in noeuds if isinstance(n,dict) and
                    n.get('@id')==SITE+'/estimer/#service' and n.get('@type')=='Service'),None)
    if not service or service.get('provider',{}).get('@id')!=SITE+'/#agent' or (
            service['provider'].get('@type') != 'RealEstateAgent'):
        return False
    profils = _profils_accueil()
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
        profil_public = SITE + '/#site' in bloc or SITE + '/#shawez' in bloc
        if not profil_public and not any(i in bloc for i in AGENCES):
            return match[0]
        donnees = json.loads(bloc)
        noeuds = donnees.get('@graph', [donnees]) if isinstance(donnees, dict) else donnees
        modifie = _prestataire(noeuds) if profil_public and '/estimer/#service' in bloc else False
        for n in noeuds:
            if not isinstance(n, dict):
                continue
            if _adresse_agence(n):
                modifie = True
            if n.get('@type') == 'Service' and _adresse_agence(n.get('provider')):
                modifie = True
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
