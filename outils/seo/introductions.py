"""Ouvertures des pages et liens vers le guide de comparaison des T3."""
import hashlib
import html
import json
from pathlib import Path
import re

TEXTES = json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
LIEN = '/estimation-immobiliere-dijon/#t3-dijon'


def _reprendre(s, texte):
    # Seul le paragraphe relu est remplacé. Une modification ultérieure gagne.
    empreinte, nouveau = texte

    def adapter(m):
        ancien = ' '.join(html.unescape(m[2]).split())
        if hashlib.sha256(ancien.encode()).hexdigest() != empreinte:
            return m[0]
        cible = re.sub(r'(?<=\d) (?=€|%|m²)', '&nbsp;', html.escape(nouveau))
        return m[1] + cible + '</p>'
    return re.sub(r'(<p\b[^>]*>)([^<]+)</p>', adapter, s)


def _annonce(s):
    if 'class="bf-resume"' in s or 'id="h-lecture-bien"' not in s:
        return s
    # Déplacer le premier paragraphe relu sans recopier la transcription du film
    # ni séparer les éléments de prix ou les réserves de la fiche.
    bloc = re.search(r'(<h2 id="h-lecture-bien">[^<]+</h2>)(<p>([^<]+)</p>)(?=<p>)', s)
    ref = re.search(r'<div class="bf-title">(?:(?!</div><dl).)*?<p class="where">[^<]+</p>', s, re.S)
    if not bloc or not ref or ref.end() > bloc.start():
        return s
    return (s[:ref.end()] + '<p class="bf-resume">' + bloc[3] + '</p>'
            + s[ref.end():bloc.start(2)] + s[bloc.end(2):])


def appliquer(s, chemin):
    page = '/' + chemin.removesuffix('index.html').lstrip('/')
    if page in TEXTES:
        s = _reprendre(s, TEXTES[page])
    if page == '/':
        ancre = '<h2 id="titre-recit">Visites vidéo de biens <em>à Dijon et en Bourgogne</em></h2>'
        if 'id="repere-visites"' not in s:
            s = s.replace(ancre, ancre + '<p id="repere-visites" style="color:inherit;line-height:1.55;max-width:48ch">'
                          'Shawez Ali accompagne les ventes immobilières à Dijon et en Bourgogne avec GRAVELIN IMMO. '
                          'Découvrez les biens en vidéo ou demandez un avis de valeur après visite.</p>', 1)
    elif page == '/cookies/':
        ancre = "<p>Ce site ne dépose aucun cookie"
        if 'id="repere-cookies"' not in s and 'id="oai-retirer"' in s:
            s = s.replace(ancre, '<p id="repere-cookies">Cette page décrit les données conservées dans votre navigateur pendant une visite. '
                          'Pour revenir sur votre choix de mesure des annonces, utilisez le bouton <a class="link" href="#oai-retirer">Retirer mon accord</a>.</p>' + ancre, 1)
    elif page == '/mentions-legales/':
        ancre = '<h2>Éditeur du site</h2>'
        if 'id="repere-editeur"' not in s:
            s = s.replace(ancre, '<p id="repere-editeur">Shawez Ali édite ce site en qualité d’agent commercial en immobilier à Dijon. '
                          'Les mentions ci-dessous distinguent son activité de celle de l’agence GRAVELIN IMMO.</p>' + ancre, 1)
    elif page.startswith('/biens/'):
        s = s.replace('Shawez Ali</b>, agent immobilier<br>Je vous fais visiter, du lundi au samedi.',
                      'Shawez Ali</b>, agent immobilier<br>Visites sur rendez-vous.')
        if '<meta name="robots" content="noindex' not in s:
            s = _annonce(s)
    elif page == '/prix-immobilier-fenay/':
        s = s.replace('pour les maisons, sur 51 ventes simples de 2023 à 2025 (',
                      'pour les maisons. Le calcul porte sur 51 ventes simples de 2023 à 2025 (')
    elif page == '/estimation-immobiliere-dijon/':
        s = s.replace('Au premier semestre 2026 à Dijon, le prix médian atteint <strong>2&#8239;687&nbsp;€/m²</strong> pour un appartement et <strong>',
                      'À Dijon, les appartements se sont vendus à un prix médian de <strong>2&#8239;687&nbsp;€/m²</strong> au premier semestre 2026. La médiane DVF atteint <strong>')
        s = s.replace('2&#8239;973&nbsp;€/m²</strong> pour une maison.</p>',
                      '2&#8239;973&nbsp;€/m²</strong> pour les maisons à Dijon sur la même période.</p>')
    elif page == '/plan-du-site/':
        s = re.sub(r'Parcourez (\d+) pages classées par thème, des prix au m² en Côte-d’Or aux visites vidéo des biens en Bourgogne\.',
                   r'Ce plan regroupe \1 pages par thème. Retrouvez les prix au m² en Côte-d’Or, les conseils de vente et les visites vidéo en Bourgogne.', s)
    elif page == '/prix-immobilier-dijon/' and LIEN not in s:
        s = re.sub(r'(<h2 id="secteur-par-secteur">[^<]+</h2>)',
                   r'\1<p><a class="link" href="' + LIEN + '">Comparer les ventes de T3 de 55 à 65&nbsp;m² par quartier</a></p>', s, count=1)
    elif page == '/agent-immobilier-dijon/':
        s = s.replace('Les visites des biens se font du lundi au samedi.', 'Les visites se font sur rendez-vous.')
        debut = '<h2 id="agence-immobiliere-dijon">Une agence immobilière au centre de Dijon</h2>'
        if LIEN not in s:
            s = s.replace(debut, debut + '<p>Pour préparer une estimation avec Shawez Ali, apportez le plan du logement et, en copropriété, le dernier procès-verbal d’assemblée générale si vous l’avez. '
                          'Pour un trois-pièces, le <a class="link" href="' + LIEN + '">comparatif de 842 ventes à Dijon</a> permet de situer les prix dans votre quartier avant la visite.</p>', 1)
    return s
