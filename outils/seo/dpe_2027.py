"""Page /dpe-2027-dijon/ : la lettre du DPE à partir du 1er janvier 2027.

Le calcul est fait dans le navigateur (assets/dpe-2027/lettre.js et formulaire.js). Les chiffres par commune sont figés
dans dpe-2027.json : base publique des DPE des logements existants de l'ADEME, dernier diagnostic de chaque logement.
"""
from pathlib import Path
import hashlib
import json
import re

DOSSIER = Path(__file__).parent
SLUG = 'dpe-2027-dijon'
CHEMIN = '/' + SLUG + '/'
ASSETS = '/assets/dpe-2027/'
CSV = 'dpe-2027-cote-d-or.csv'
INSTANT = '2026-12-25T06:30:00+01:00'
TITRE = 'DPE 2027 à Dijon : votre nouvelle lettre au 1er janvier'
DESCRIPTION = ('À Dijon, plus d’un DPE sur quatre change de lettre au 1er janvier 2027. Tapez le numéro du vôtre '
               'et lisez la nouvelle, avec les chiffres par commune.')
H1 = 'DPE 2027 à Dijon'
BASE_ADEME = 'https://data.ademe.fr/datasets/dpe03existant'
OBSERVATOIRE = 'https://observatoire-dpe-audit.ademe.fr/'
SP_2027 = 'https://www.service-public.gouv.fr/particuliers/actualites/A18446'
SP_DPE = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F16096'
SP_LOUER = 'https://www.service-public.gouv.fr/particuliers/actualites/A17975'
# Texte pas encore voté définitivement au 25/12/2026. Le jour où il est promulgué, relire le bloc « louer » et les douze autres pages listées dans MODELES.md.
LOI_LOGEMENT = 'https://www.assemblee-nationale.fr/dyn/17/dossiers/DLR5L17N54608'
SP_AUDIT = 'https://www.service-public.gouv.fr/particuliers/vosdroits/F37110'
ARRETE = 'https://aida.ineris.fr/node/46366'
SEUILS = 'https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049446315'
LETTRES = 'ABCDEFG'


def nb(n):
    return f'{n:,}'.replace(',', '\u202f')


def pct(a, b):
    return f'{100 * a / b:.0f}\u202f%'


def charger():
    d = json.loads((DOSSIER / 'dpe-2027.json').read_text(encoding='utf-8'))
    for zone in (d['dijon'], d['cote_dor']):
        passages = zone['passages']
        change = sum(n for k, n in passages.items() if k[0] != k[1])
        if sum(passages.values()) != zone['n'] or change != zone['change'] or any(k[1] > k[0] for k in passages):
            raise ValueError('Totaux des DPE à vérifier')
    if d['communes'][0]['nom'] != 'Dijon' or d['communes'][0]['change'] != d['dijon']['change']:
        raise ValueError('Communes à vérifier')
    return d


def puce(lettre):
    return f'<b class="dp-lettre dp-{lettre}">{lettre}</b>'


def tableau_electrique(d):
    avant, en2026 = d['tableau']['avant_2026'], d['tableau']['en_2026']

    def tranche(limites, i):
        if i == 0:
            return f'jusqu’à {limites[0]}'
        return f'{limites[i - 1] + 1} à {limites[i]}' if i < 6 else f'dès {limites[5] + 1}'
    lignes = ''.join(f'<tr><th scope="row">{puce(c)}</th><td>{tranche(avant, i)}</td><td>{tranche(en2026, i)}</td></tr>'
                     for i, c in enumerate(LETTRES))
    return ('<table class="dp-table"><caption>Logement tout électrique de 40 m² ou plus. Consommation imprimée sur le DPE, '
            'en kWh/m²/an</caption><thead><tr><th scope="col">Lettre dès 2027</th><th scope="col">DPE fait avant 2026</th>'
            '<th scope="col">DPE fait en 2026</th></tr></thead><tbody>' + lignes + '</tbody></table>')


def tableau_dijon(d):
    passages, lignes = d['dijon']['passages'], ''
    for c in LETTRES[1:]:
        total = sum(n for k, n in passages.items() if k[0] == c)
        gagnent = sum(n for k, n in passages.items() if k[0] == c and k[1] != c)
        lignes += (f'<tr><th scope="row">{puce(c)}</th><td>{nb(total)}</td><td>{nb(gagnent)}</td>'
                   f'<td>{pct(gagnent, total)}</td></tr>')
    return ('<table class="dp-table"><caption>Logements de Dijon selon la lettre imprimée sur leur DPE</caption>'
            '<thead><tr><th scope="col">Sur le DPE</th><th scope="col">Logements</th><th scope="col">Changent</th>'
            '<th scope="col">Part</th></tr></thead><tbody>' + lignes + '</tbody></table>')


def tableau_communes(d):
    lignes = ''.join(f'<tr><th scope="row">{c["nom"]}</th><td>{nb(c["n"])}</td><td>{nb(c["change"])}</td>'
                     f'<td>{pct(c["change"], c["n"])}</td></tr>' for c in d['communes'] if c['n'] >= 500)
    return ('<table class="dp-table"><caption>Communes où au moins 500 logements ont un DPE publié</caption>'
            '<thead><tr><th scope="col">Commune</th><th scope="col">Logements</th><th scope="col">Changent</th>'
            '<th scope="col">Part</th></tr></thead><tbody>' + lignes + '</tbody></table>')


OUTIL = f'''<aside class="ga-index" id="dpe-outil" aria-labelledby="dpe-titre"><h2 id="dpe-titre">Et votre logement ?</h2>
<form id="dpe-recherche" novalidate><label for="dpe-numero">Numéro de votre DPE</label>
<input id="dpe-numero" name="numero" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="24" aria-describedby="dpe-aide">
<p id="dpe-aide" class="dp-aide">13 caractères, en haut à droite de la première page.</p>
<button type="submit">Voir ma lettre</button></form>
<div id="dpe-resultat" role="status" aria-live="polite"></div>
<details id="dpe-papier"><summary>Je n’ai pas le numéro</summary><form novalidate>
<label for="dp-date">Date du DPE</label><select id="dp-date" name="date"><option value="2024-01-01">De juillet 2021 à juin 2024</option><option value="2025-01-01">De juillet 2024 à décembre 2025</option><option value="2026-06-01">En 2026</option></select>
<label for="dp-energie">Chauffage et eau chaude</label><select id="dp-energie" name="energie"><option value="electrique">Tout est électrique</option><option value="autre">Gaz, fioul, bois ou réseau</option></select>
<div class="dp-deux"><div><label for="dp-surface">Surface, en m²</label><input id="dp-surface" name="surface" type="text" inputmode="decimal" autocomplete="off"></div>
<div><label for="dp-ges">Émissions, en kg</label><input id="dp-ges" name="emissions" type="text" inputmode="decimal" autocomplete="off"></div></div>
<label for="dp-conso">Consommation à côté de la lettre, en kWh/m²/an</label><input id="dp-conso" name="primaire" type="text" inputmode="decimal" autocomplete="off">
<div id="dpe-finale" hidden><label for="dp-finale">Énergie finale, en kWh/m²/an</label><input id="dp-finale" name="finale" type="text" inputmode="decimal" autocomplete="off" aria-describedby="dp-finale-aide">
<p id="dp-finale-aide" class="dp-aide">Le petit chiffre sous la consommation. S’il n’y est pas, divisez par la surface le total « é.f. » de la page des dépenses.</p></div>
<button type="submit">Calculer</button></form></details>
<noscript><p>Sans JavaScript, le tableau plus bas donne la lettre d’un logement tout électrique. La fiche officielle est sur l’<a href="{OBSERVATOIRE}">Observatoire de l’ADEME</a>.</p></noscript>
<p class="dp-note">Le numéro part de votre navigateur vers la base publique de l’ADEME. Ce site ne garde rien.</p></aside>'''


def contenu(partie, lien):
    d = charger()
    dijon, dep, tab = d['dijon'], d['cote_dor'], d['tableau']
    elec, petits, maisons = dijon['electrique'], dijon['petits'], dep['maisons']
    g = {k: sum(n for p, n in dijon['passages'].items() if p[0] == 'G' and (k == 'tous' or p[1] != 'G')) for k in ('tous', 'changent')}
    assert round(10 * dijon['g_sortis_petits'] / g['changent']) == 8, 'la phrase « huit sur dix » de la partie location est à revoir'

    def liens(*x):
        return '<div class="ga-liens">' + ''.join(lien(*v) for v in x) + '</div>'
    calcul = (
        '<p>Pour 100 kWh d’électricité, un DPE en comptait 230 jusqu’à fin 2025. Il en compte 190 en 2026, '
        'puis 170 à partir du 1er janvier 2027. Pour 100 kWh de gaz, de fioul ou de bois, il en compte toujours 100.</p>'
        '<p>Vos radiateurs n’ont pas changé, votre facture non plus. C’est la lettre qui bouge.</p>'
        '<p>Si le chauffage et l’eau chaude sont électriques, ce tableau suffit. Cherchez le chiffre imprimé à côté de la lettre, '
        'puis lisez la ligne.</p>' + tableau_electrique(d) +
        f'<p>Je l’ai essayé sur {nb(tab["logements"])} logements tout électriques de Côte-d’Or. Il donne la bonne lettre plus de 99 fois sur 100, '
        'et les écarts viennent presque tous d’un chiffre pile sur une limite. Sous 40 m², les limites sont plus hautes. '
        'Passez alors par le numéro.</p>' + liens((SP_2027, 'Lire l’annonce de Service Public')))
    ville = (
        f'<p>{nb(dijon["n"])} logements de Dijon ont un diagnostic publié. Un F sur deux change de lettre, et presque autant de E.</p>'
        + tableau_dijon(d) +
        f'<p>Le chauffage fait presque toute la différence. Quand tout est électrique, {nb(elec["change"])} logements sur {nb(elec["n"])} changent, '
        f'soit près de trois sur quatre. Pour les autres, c’est moins d’un sur dix.</p>'
        f'<p>Les studios sont les premiers concernés. Sous 40 m², un logement sur deux n’a plus la bonne lettre, parce que les limites '
        'des petites surfaces ont aussi été relevées en juillet 2024.</p>'
        f'<p>{nb(dijon["fg"])} logements sont imprimés F ou G. {nb(dijon["fg_sortis"])} n’y sont plus, et pour {nb(dijon["fg_sortis_2026"])} '
        'd’entre eux c’est vrai depuis janvier 2026.</p>')
    communes = (
        f'<p>En Côte-d’Or, {nb(dep["change"])} logements sur {nb(dep["n"])} changent de lettre, soit un sur quatre. '
        'À Chenôve, où trois appartements sur quatre sont au réseau de chaleur, c’est moins d’un sur dix. '
        'À Saulieu, plus d’un sur trois.</p>' + tableau_communes(d) +
        f'<div class="ga-liens"><a href="{ASSETS}{CSV}" download data-document-public>Les 144 communes en tableau (CSV)</a></div>')
    vendre = (
        '<p>Demandez l’attestation avant de publier l’annonce. Elle remplace l’étiquette de votre DPE, sans nouvelle visite du diagnostiqueur, '
        'et vaut jusqu’à la fin du diagnostic. Il suffit du numéro.</p>'
        '<p>Regardez ensuite l’audit énergétique. Pour vendre une maison classée E, F ou G, il est obligatoire et se remet dès la première visite. '
        f'En Côte-d’Or, {nb(maisons["e_mieux"])} maisons dont le DPE dit E passent en D ou au-dessus. Elles quittent donc les classes concernées. '
        'Faites-le confirmer par votre notaire avant d’annuler un rendez-vous.</p>'
        + liens((OBSERVATOIRE, 'Télécharger l’attestation'), (SP_AUDIT, 'Vérifier les règles de l’audit')))
    louer = (
        '<p>Depuis le 1er janvier 2025, un logement classé G ne peut plus être mis en location. La règle vaut aussi quand un bail est renouvelé '
        'ou reconduit. Les F suivront le 1er janvier 2028, puis les E en 2034.</p>'
        '<p>Une loi en discussion donnerait un délai au propriétaire qui signe un contrat de travaux, trois ans pour une maison et cinq ans '
        'en copropriété. Les députés l’ont votée le 16 décembre 2026 et le Sénat la reprend en janvier 2027. D’ici là, la règle ne change pas.</p>'
        f'<p>À Dijon, {nb(g["changent"])} des {nb(g["tous"])} logements imprimés G n’y sont plus. Huit sur dix font moins de 40 m². '
        'Avant de commander des travaux ou de vendre un studio vide, '
        'regardez sa vraie lettre.</p>'
        + liens((SP_LOUER, 'Lire le calendrier officiel'), (LOI_LOGEMENT, 'Suivre la loi en discussion'),
                ('/estimation-loyer-dijon/', 'Estimer un loyer à Dijon')))
    questions = (
        '<h3>Faut-il refaire le diagnostic ?</h3><p>Non, s’il date de juillet 2021 ou après et s’il a moins de dix ans. '
        'Les DPE plus anciens ne sont plus valables.</p>'
        f'<h3>Peut-on perdre une lettre ?</h3><p>Non. Sur les {nb(dep["n"])} logements de Côte-d’Or que j’ai recalculés, aucun ne recule.</p>'
        '<h3>Je me chauffe au gaz, est-ce que ça compte ?</h3><p>Rarement. Il ne reste d’électrique que l’éclairage, la ventilation et parfois l’eau chaude. '
        'Essayez quand même, certains logements sont juste au bord d’une limite.</p>'
        '<h3>Puis-je mettre cette lettre dans mon annonce ?</h3><p>Pas à partir de cette page. Le document qui compte est l’attestation de l’ADEME. '
        'Ici, vous savez en dix secondes s’il faut la demander.</p>')
    methode = (
        '<p>Les chiffres viennent de la base publique des DPE des logements existants, tenue par l’ADEME et relevée le 23 décembre 2026. '
        'Je garde le dernier diagnostic de chaque logement, du 1er juillet 2021 au 8 décembre 2026. '
        'Un logement sans DPE publié n’est pas compté.</p>'
        '<p>La lettre imprimée est retrouvée avec les règles du jour du diagnostic, la nouvelle avec le coefficient de 2027 et les limites officielles. '
        'Avec les règles de 2026, ce calcul retombe sur la lettre publiée dans 99,7\u202f% des cas. Les autres fiches sont écartées.</p>'
        '<p>Vous pouvez reprendre ces chiffres en citant l’ADEME et shawez-immo.com.</p>'
        + liens((BASE_ADEME, 'Ouvrir la base de l’ADEME'), (ARRETE, 'Lire l’arrêté du 19 août 2026'),
                (SEUILS, 'Voir les limites par surface'), (SP_DPE, 'Tout savoir sur le DPE')))
    return (partie('calcul', 'Pourquoi la lettre change', calcul)
            + partie('dijon', 'Quelles lettres changent à Dijon ?', ville)
            + partie('communes', 'Et dans votre commune ?', communes)
            + partie('vendre', 'Si vous vendez', vendre)
            + partie('louer', 'Si vous louez', louer)
            + partie('questions', 'Les questions qui reviennent', questions)
            + partie('methode', 'D’où viennent ces chiffres ?', methode))


STYLE = """<style>
#r-dpe-2027-dijon .ga-ouverture{align-items:start}
#r-dpe-2027-dijon .ga-index{background:#391822;color:#fff9ed;border-radius:4px}
#r-dpe-2027-dijon .ga-index :is(h2,p,a,label,summary){color:#fff9ed}
#r-dpe-2027-dijon .ga-index a{color:#f3d9ac;padding-right:0}
#r-dpe-2027-dijon .ga-index h2{margin:0 0 14px}
#dpe-outil label{display:block;font-weight:600;font-size:1rem;margin:16px 0 8px}
#dpe-recherche label{margin-top:0}
#dpe-outil :is(input,select){width:100%;min-height:52px;padding:0 14px;border:1px solid #fff9ed;border-radius:4px;background:#fffdf8;color:#251e1a;font:500 17px/1.2 var(--font-text,Manrope,Arial,sans-serif)}
#dpe-numero{letter-spacing:.06em}
#dpe-outil :is(input,select):focus-visible,#dpe-outil :is(button,summary,a):focus-visible{outline:3px solid #f3d9ac;outline-offset:2px}
#dpe-outil input[aria-invalid=true]{border-color:#f3d9ac;box-shadow:0 0 0 2px #f3d9ac}
#dpe-outil button{width:100%;min-height:52px;margin-top:16px;border:0;border-radius:4px;background:#f3d9ac;color:#2c111a;font:600 17px/1.2 var(--font-text,Manrope,Arial,sans-serif);cursor:pointer}
#dpe-outil button:hover{background:#fbe8c6}
#dpe-outil button:disabled{opacity:.65;cursor:progress}
#dpe-outil .dp-aide{font-size:.925rem;line-height:1.5;margin:8px 0 0}
#dpe-outil .dp-note{font-size:.875rem;line-height:1.5;margin:18px 0 0;opacity:.88}
#dpe-outil .dp-deux{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#dpe-papier{margin-top:14px;border-top:1px solid rgba(255,249,237,.28)}
#dpe-papier summary{min-height:52px;display:flex;align-items:center;cursor:pointer;font-weight:600;text-decoration:underline;text-underline-offset:5px;list-style:none}
#dpe-papier summary::-webkit-details-marker{display:none}
#dpe-papier form{padding-bottom:8px}
#dpe-papier form>label:first-child{margin-top:4px}
#dpe-resultat:not(:empty){margin-top:18px;padding-top:18px;border-top:1px solid rgba(255,249,237,.28);scroll-margin:90px}
#dpe-resultat p{margin:0 0 10px;line-height:1.55}
#dpe-resultat .dp-cartes{display:flex;gap:12px;margin-bottom:16px}
#dpe-resultat .dp-carte{flex:1;margin:0;padding:14px;border-radius:4px;background:#fffdf8;display:grid;justify-items:start;gap:8px}
#dpe-resultat .dp-carte span{color:#453a32;font-size:.875rem;line-height:1.3}
#dpe-resultat .dp-gros{font:500 1.55rem/1.25 var(--font-serif,Newsreader,Georgia,serif)}
#dpe-resultat .dp-liens{display:flex;flex-wrap:wrap;gap:4px 24px;margin:6px 0 0}
#dpe-resultat a{display:inline-flex;align-items:center;min-height:44px}
.dp-lettre{display:inline-grid;place-items:center;width:2.1em;height:1.75em;border-radius:3px;font:700 1rem/1 Arial,sans-serif;color:#1c1613}
.dp-carte .dp-lettre{font-size:2.1rem}
.dp-A{background:#009c6d}.dp-B{background:#52b153}.dp-C{background:#78bd76}.dp-D{background:#f4e70f}.dp-E{background:#f0b50f}.dp-F{background:#eb8235}.dp-G{background:#d7221f;color:#fff}
.dp-table{width:100%;margin:1.6rem 0;border-collapse:collapse;font-variant-numeric:tabular-nums;line-height:1.35}
.dp-table caption{text-align:left;font-size:.925rem;font-weight:600;color:#662139;padding-bottom:12px}
.dp-table :is(th,td){border-block:1px solid #d5c8bc;padding:11px 8px;text-align:right;font-size:1rem}
.dp-table thead th{font-size:.875rem;font-weight:600;vertical-align:bottom}
.dp-table th:first-child{text-align:left;padding-left:0;font-weight:500}
.dp-table :is(td,th):last-child{background:#f1e9df;padding-right:12px;color:#681e36;font-weight:600}
#r-dpe-2027-dijon .ga-section p+p{margin-top:1em}
#r-dpe-2027-dijon .ga-section h3{font-size:1.12rem;font-weight:600;margin:1.5em 0 .4em}
#r-dpe-2027-dijon .ga-section h3:first-child{margin-top:0}
@media(max-width:900px){#r-dpe-2027-dijon .ga-index{padding:22px 18px}}
@media(max-width:420px){.dp-table :is(th,td){padding:10px 5px;font-size:.94rem}.dp-table thead th{font-size:.8rem}}
@media print{#dpe-outil{display:none}}
</style>"""


def scripts(root):
    def balise(nom):
        cle = hashlib.sha256((Path(root) / 'assets' / 'dpe-2027' / nom).read_bytes()).hexdigest()[:12]
        return f'<script src="{ASSETS}{nom}?v={cle}" defer></script>'
    return balise('lettre.js') + balise('formulaire.js')


def donnees(site, page):
    d = charger()
    return {'@type': 'Dataset', '@id': page + '#donnees-dpe', 'url': page + '#communes',
            'name': 'Logements de Côte-d’Or dont la lettre du DPE change au 1er janvier 2027',
            'description': 'Par commune, logements dont le DPE est publié, logements dont la lettre imprimée diffère de celle du 1er janvier 2027, '
                           'logements imprimés F ou G et logements qui quittent ces classes. Calcul à partir de la base des DPE de l’ADEME.',
            'inLanguage': 'fr-FR', 'creator': {'@id': site + '/#shawez'}, 'isBasedOn': BASE_ADEME,
            'license': 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
            'spatialCoverage': {'@type': 'Place', 'name': 'Côte-d’Or, France'}, 'temporalCoverage': d['du'] + '/' + d['au'],
            'variableMeasured': ['Logements avec un DPE publié', 'Logements dont la lettre change', 'Logements imprimés F ou G',
                                 'Logements qui quittent F et G'],
            'distribution': {'@type': 'DataDownload', 'encodingFormat': 'text/csv', 'contentUrl': site + ASSETS + CSV}}


def produire(root, modele, base):
    from html import escape
    d = charger()['dijon']
    url = base.SITE + CHEMIN
    s = modele.replace('data-route="/acheter-a-dijon"', f'data-route="/{SLUG}"')
    s = s.replace(base.SITE + '/acheter-a-dijon/', url)
    s = re.sub(r'<title>.*?</title>', lambda m: '<title>' + escape(TITRE) + '</title>', s, count=1)
    for cle, val in [('description', DESCRIPTION), ('og:title', TITRE), ('og:description', DESCRIPTION),
                     ('twitter:title', TITRE), ('twitter:description', DESCRIPTION)]:
        s = re.sub(r'(<meta (?:name|property)="' + re.escape(cle) + r'" content=")[^"]*(")',
                   lambda m: m[1] + escape(val) + m[2], s, count=1)
    g = json.loads(base.LD.search(s)[1])
    for node in g['@graph']:
        kind = node['@type']
        if kind in ('WebPage', 'Article'):
            node.update(name=TITRE if kind == 'WebPage' else H1, description=DESCRIPTION, datePublished=INSTANT, dateModified=INSTANT)
        if kind == 'WebPage':
            node['hasPart'] = {'@id': url + '#donnees-dpe'}
        if kind == 'Article':
            node.update(headline=H1, citation=[SP_2027, ARRETE, SEUILS, BASE_ADEME])
            node.pop('articleBody', None)
        if kind == 'BreadcrumbList':
            node['itemListElement'][-1].update(item=url, name=H1)
    g['@graph'].append(donnees(base.SITE, url))
    ld = json.dumps(g, ensure_ascii=False).replace('</', '<\\/')
    s = base.LD.sub(lambda m: '<script type="application/ld+json">' + ld + '</script>', s, count=1)
    a = base.l
    main = f'''<main id="main"><section class="route sa-guide" data-route="/{SLUG}" id="r-{SLUG}">
<div class="page-head shell"><ol class="crumb" aria-label="Fil d’Ariane"><li><a href="/">Accueil</a></li><li aria-current="page">{H1}</li></ol>
<div class="ga-ouverture"><div><p class="label">Diagnostic énergie · Décembre 2026</p><h1 class="display">DPE 2027 <em>à Dijon</em></h1>
<p class="ga-intro">À partir du 1er janvier 2027, <strong>{nb(d['change'])} logements</strong> de Dijon ont un diagnostic dont la lettre n’est plus la bonne. C’est plus d’un logement diagnostiqué sur quatre. Tous gagnent au moins une lettre.</p>
<div class="ga-signature"><img src="/assets/biens/shawez-ali-96.webp" width="48" height="48" alt="Shawez Ali" decoding="async"><div>Par {a(base.PROFIL, 'Shawez Ali')}, agent immobilier<time datetime="{INSTANT}">Publié le 25 décembre 2026</time></div></div></div>
{OUTIL}</div></div>
<div class="shell">{contenu(base.partie, a)}<div class="ga-liens">{a('/estimation-immobiliere-dijon/', 'Faire estimer mon bien à Dijon')}{a('/vendre-bien-immobilier-dijon/', 'Préparer ma vente')}{a('/marche-immobilier-dijon/', 'Voir les prix à Dijon')}</div></div></section></main>'''
    s = re.sub(r'<main id="main">.*?</main>', lambda m: main, s, count=1, flags=re.S)
    if len(TITRE) >= 60 or len(DESCRIPTION) >= 155 or f'id="r-{SLUG}"' not in s:
        raise ValueError('Page DPE à vérifier')
    return s.replace('</head>', STYLE + '\n' + scripts(root) + '\n</head>', 1)
