"""Rubrique « Mes biens en vente à … » des pages de prix par commune (/prix-immobilier-<commune>/).

prix_communes.py l'écrit quand il refait ces pages, une ou deux fois par an. build_biens.py la remet à jour à chaque passage,
pour qu'un bien retiré ou un ancien prix n'y reste jamais. Sans annonce, la rubrique et sa ligne du sommaire disparaissent.
"""
import html, os, re

from commun import chemin_fiche, slug

_RUBRIQUE = re.compile(r'<h2 id="en-vente">.*?(?=<h2 )', re.S)
_SOMMAIRE = re.compile(r'<li><a href="#en-vente">.*?</a></li>', re.S)
_SUITE = '<h2 id="votre-bien">'                 # la rubrique qui vient juste après
_SUITE_SOMMAIRE = '<li><a href="#votre-bien">'


def libelle(a):
    """« Maison, 5 pièces - 90 m², 235 000 € »"""
    prix = ('{:,}'.format(int(round(a['prix']))).replace(',', '\u202f') + ' €') if a.get('prix') else ''
    return ', '.join(x for x in (a.get('type') or 'Bien', a.get('compo_agence'), prix) if x)


def titre(nom):
    return 'Mes biens en vente à %s' % nom


def liste(biens, film=lambda a: ''):
    """« film(annonce) » rend l'adresse de la visite filmée, ou rien."""
    return ('<ul>%s</ul><p>Tous les biens : <a href="/biens-a-vendre-dijon/">biens à vendre</a>.</p>' % ''.join(
        '<li><a href="%s">%s</a>%s</li>' % (
            chemin_fiche(a), html.escape(libelle(a)),
            '<!-- offre-locale --> · <a href="%s">Visite filmée</a><!-- /offre-locale -->' % film(a) if film(a) else '')
        for a in biens))


def remettre_a_jour(racine, actifs):
    """Refait la rubrique dans chaque page de commune. Renvoie les pages changées."""
    par_commune = {}
    for a in actifs:
        par_commune.setdefault(slug(a['commune']), []).append(a)

    def film(a):
        adresse = chemin_fiche(a).replace('/biens/', '/videos/', 1)
        page = os.path.join(racine, adresse.strip('/'), 'index.html')
        if not os.path.isfile(page):
            return ''
        with open(page, encoding='utf-8') as f:
            return adresse if 'class="route sa-cinema"' in f.read() else ''

    changees = []
    for dossier in sorted(os.listdir(racine)):
        page = os.path.join(racine, dossier, 'index.html')
        if not dossier.startswith('prix-immobilier-') or not os.path.isfile(page):
            continue
        with open(page, encoding='utf-8') as f:
            avant = f.read()
        if avant.count(_SUITE) != 1 or avant.count(_SUITE_SOMMAIRE) != 1:
            continue                              # Dijon, la Côte-d'Or et les redirections n'ont pas cette rubrique
        biens = par_commune.get(dossier[len('prix-immobilier-'):], [])
        apres = _SOMMAIRE.sub('', _RUBRIQUE.sub('', avant))
        if biens:
            nom = html.escape(titre(biens[0]['commune']))
            apres = apres.replace(_SUITE, '<h2 id="en-vente">%s</h2>\n        %s\n\n        %s' % (nom, liste(biens, film), _SUITE))
            apres = apres.replace(_SUITE_SOMMAIRE, '<li><a href="#en-vente">%s</a></li>%s' % (nom, _SUITE_SOMMAIRE))
        if apres != avant:
            with open(page, 'w', encoding='utf-8') as f:
                f.write(apres)
            changees.append('/%s/' % dossier)
    return changees
