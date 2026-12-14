"""Attacher les signatures au profil existant sans changer les identifiants JSON-LD.

Exécuter en fin de génération, après traduction et normalisation des graphes.
Les trois réseaux de l'agence sont les liens publics de www.gravelin-immo.com
(13 décembre 2026), sans le paramètre de gestion de la page Facebook.
"""
import json
import re

SITE = 'https://shawez-immo.com'
PROFIL = '/shawez-ali-agent-immobilier-dijon/'
PERSONNE = SITE + '/#shawez'
AGENCE = SITE + '/#gravelin'
ACTIVITE = SITE + '/#agent'
# Source déclarée par l’agence sur /notre-agence, vérifiée le 13 décembre 2026.
LOGO_AGENCE = 'https://www.gravelin-immo.com/images/logoSite.png'
RESEAUX_AGENCE = (
    'https://www.youtube.com/@gravelinimmo',
    'https://www.instagram.com/gravelin_immo',
    'https://www.linkedin.com/company/gravelin-immo',
    'https://www.facebook.com/gravelinimmo/',
)
_SCRIPT = re.compile(
    r'''(<script\b(?=[^>]*\btype\s*=\s*["']application/ld\+json["'])[^>]*>)(.*?)(</script\s*>)''',
    re.I | re.S,
)
_SIGNATURE = re.compile(
    r'(<div class="byline">\s*<span>\s*(?:Par|By|Door)\s+)Shawez Ali(?=\s*</span>)'
)
_QUARTIER = re.compile(r'estimation-immobiliere-dijon/[^/]+/index\.html')


# Fiche Google de GRAVELIN IMMO, 30 rue Bannelier à Dijon, vérifiée le 14/12/2026.
# Ces heures d'accueil de l'agence sont distinctes des disponibilités de Shawez.
_ACCUEIL = (
    '<li data-horaires-agence><span>Accueil de l’agence</span><span>'
    'GRAVELIN IMMO vous accueille les lundis, mardis, jeudis et vendredis de 9 h 30 à 18 h. '
    'L’agence est fermée le mercredi, le samedi et le dimanche. '
    'Pour me rencontrer à l’agence, prenez rendez-vous.</span></li>'
)


def accueil_agence(s, chemin):
    """Limiter le texte à la page Contact, près des horaires personnels déjà affichés."""
    if str(chemin).lstrip('/') not in ('contact/', 'contact/index.html'):
        return s, False
    if '<li data-horaires-agence>' in s:
        s = re.sub(r'<li data-horaires-agence>.*?</li>', lambda _: _ACCUEIL, s, count=1, flags=re.S)
    else:
        s = re.sub(r'<li><span>Mes horaires</span><span>[^<]+</span></li>',
                   lambda m: m[0] + '\n      ' + _ACCUEIL, s, count=1)
    return s, _ACCUEIL in s


def horaires_agence(n, visible):
    """Écarter les anciennes heures personnelles sans enrichir une simple référence."""
    if n.get('@id') != AGENCE or n.get('@type') != 'RealEstateAgent':
        return
    n.pop('openingHours', None)
    if visible:
        n['openingHoursSpecification'] = [{
            '@type': 'OpeningHoursSpecification',
            'dayOfWeek': ['Monday', 'Tuesday', 'Thursday', 'Friday'],
            'opens': '09:30', 'closes': '18:00',
        }]
    else:
        n.pop('openingHoursSpecification', None)


def _completer_reseaux(agence):
    """Éviter de dupliquer une URL existante simplement à cause du slash final."""
    liens = agence.get('sameAs', [])
    if not isinstance(liens, list):
        liens = [liens]
    connus = {url.rstrip('/') for url in liens if isinstance(url, str)}
    ajouts = [url for url in RESEAUX_AGENCE if url.rstrip('/') not in connus]
    if ajouts:
        agence['sameAs'] = liens + ajouts


def _personne():
    return {
        '@type': 'Person', '@id': PERSONNE, 'name': 'Shawez Ali',
        'url': SITE + PROFIL, 'telephone': '+33767579228',
        'image': SITE + '/assets/maison/shawez-dijon-1000.webp',
        'knowsLanguage': ['fr', 'en', 'hi', 'ur', 'pa', 'fa', 'el', 'ar'],
        'jobTitle': 'Agent immobilier', 'worksFor': {'@id': AGENCE},
        'sameAs': [
            'https://www.instagram.com/shawez_immo',
            'https://www.tiktok.com/@shawez_immo',
            'https://www.linkedin.com/in/shawez-ali',
            'https://www.cylex-locale.fr/entreprises/shawez-ali-%E2%80%94-agent-immobilier-34684176.html',
            # Profils de Shawez vérifiés le 14 décembre 2026, distincts des comptes de l’agence.
            'https://www.facebook.com/Shawez.ali.immobilier',
            'https://www.threads.com/@shawez_immo',
            'https://bsky.app/profile/shawez.bsky.social',
            'https://fr.pinterest.com/shawez0180/',
            'https://www.twitch.tv/shawez_immo',
        ],
    }


def _agence():
    return {
        '@type': 'RealEstateAgent', '@id': AGENCE, 'name': 'GRAVELIN IMMO',
        'url': 'https://www.gravelin-immo.com/', 'telephone': '+33345343531',
        'address': {'@type': 'PostalAddress', 'streetAddress': '30 rue Bannelier',
                    'postalCode': '21000', 'addressLocality': 'Dijon', 'addressCountry': 'FR'},
        'logo': LOGO_AGENCE, 'sameAs': list(RESEAUX_AGENCE),
    }


def _definitions(bloc):
    if isinstance(bloc, dict):
        return bloc.get('@graph', [bloc])
    return bloc if isinstance(bloc, list) else []


def appliquer(s, chemin):
    """Transforme une page HTML en mémoire, sans modifier les références @id seules."""
    chemin = str(chemin).lstrip('/')
    s, accueil_visible = accueil_agence(s, chemin)
    quartier = bool(_QUARTIER.fullmatch(chemin))
    special = quartier or chemin == 'estimer/index.html'
    blocs, presents = {}, set()
    for m in _SCRIPT.finditer(s):
        if not any(k in m[2] for k in (PERSONNE, AGENCE, ACTIVITE)):
            continue
        data = json.loads(m[2])
        blocs[m.start()] = data
        presents.update(n.get('@id') for n in _definitions(data)
                        if isinstance(n, dict) and n.get('@type') and isinstance(n.get('@id'), str))

    def corriger(m):
        data = blocs.get(m.start())
        if data is None:
            return m[0]
        avant = json.dumps(data, ensure_ascii=False)
        noeuds = _definitions(data)
        for n in noeuds:
            if not isinstance(n, dict):
                continue
            if chemin in ('index.html', 'plan-du-site/index.html') and n.get('@id') == SITE + '/#site' and n.get('@type') == 'WebSite':
                n['potentialAction'] = {
                    '@type': 'SearchAction',
                    'target': {'@type': 'EntryPoint', 'urlTemplate': SITE + '/plan-du-site/#recherche={query}'},
                }
            if n.get('@id') == PERSONNE and n.get('@type') == 'Person':
                n['url'] = SITE + PROFIL
                modele = _personne()
                n.setdefault('image', modele['image'])
                n.setdefault('knowsLanguage', modele['knowsLanguage'])
                n['sameAs'] = list(dict.fromkeys(n.get('sameAs', []) + modele['sameAs']))
            elif n.get('@id') == AGENCE and n.get('@type') == 'RealEstateAgent':
                _completer_reseaux(n)
                n.setdefault('logo', LOGO_AGENCE)
                horaires_agence(n, accueil_visible)
        if special and isinstance(data, dict) and isinstance(data.get('@graph'), list) and any(
                isinstance(n, dict) and n.get('@type') == 'WebPage'
                and n.get('@id') == SITE + '/' + chemin[:-len('index.html')] + '#page'
                for n in noeuds):
            # Sur ces pages, l’activité existe déjà, parfois dans Service.provider.
            # Ne jamais réécrire ce prestataire ou l'adresse d'un bien.
            for ident, fabrique in ((PERSONNE, _personne), (AGENCE, _agence)):
                if ident not in presents:
                    noeuds.append(fabrique())
                    presents.add(ident)
            if quartier and SITE + '/#site' not in presents:
                noeuds.append({
                    '@type': 'WebSite', '@id': SITE + '/#site', 'url': SITE + '/',
                    'name': 'Shawez Ali — Agent immobilier à Dijon et en Bourgogne',
                    'inLanguage': 'fr-FR', 'publisher': {'@id': PERSONNE},
                })
                presents.add(SITE + '/#site')
        apres = json.dumps(data, ensure_ascii=False)
        return m[0] if apres == avant else m[1] + apres.replace('</', '<\\/') + m[3]

    s = _SCRIPT.sub(corriger, s)
    if PERSONNE in presents:
        s = _SIGNATURE.sub(lambda m: m[1] + '<a href="' + PROFIL + '" rel="author">Shawez Ali</a>', s)
        if quartier:
            s = s.replace('<footer class="dq-shell dq-footer"><p>Shawez Ali ·',
                          '<footer class="dq-shell dq-footer"><p><a href="' + PROFIL + '">Shawez Ali</a> ·', 1)
    return s
