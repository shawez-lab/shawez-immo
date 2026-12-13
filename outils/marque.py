"""Normalisation des anciens modèles et application de l'identité Bourguignonne.

Couleurs : nuit #0E1A4F, ciel #8EC5FF, blanc. Polices : Instrument Serif italique (ligne élégante des titres),
Instrument Sans (texte, mots forts en capitales grasses), Montserrat léger italique (sous-titres et sources).

Deux gestes, relançables, lancés en dernier par outils/build.py :
1. les couleurs de l'ancienne charte (noir chaud, crème, or) sont converties dans chaque bloc <style> des pages
   et dans quelques fichiers de /assets/ ; les règles restent à leur place, donc rien ne change dans leur ordre ;
2. le bloc <style id="marque-v1"> (outils/marque/marque.css) est posé en dernier dans <head>, avec le
   préchargement des polices de marque et la couleur de la barre du navigateur.

Les pages affichées dans le site de l'agence gardent la charte de l'agence : elles ne sont pas touchées.

    python3 outils/marque.py
"""
import os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'outils', 'marque', 'marque.css')

NUIT, CIEL, BLANC, BRUME = '#0E1A4F', '#8EC5FF', '#FFFFFF', '#F5F7FC'

# Ancienne couleur -> couleur de marque. Aucune valeur d'arrivée n'est une clé : la conversion est relançable.
COULEURS = {
    # fonds clairs
    '#F7F6F2': BRUME, '#ECE8E0': '#E8EDF8', '#E1DCD2': '#DAE2F2', '#F0EEE8': '#EDF1F9', '#FAF8F3': BLANC, '#FFFAF0': BLANC,
    # textes sur fond clair
    '#0F0E0C': NUIT, '#3A3630': '#2C3766', '#2B2824': '#2C3766', '#5E5850': '#4B5680', '#6B655C': '#566089',
    '#655F54': '#566089', '#8A8378': '#7882A6',
    # fonds nuit
    '#1A1815': '#16235F', '#26221D': '#212F73', '#29251E': NUIT, '#181612': NUIT, '#191713': NUIT, '#0B0A09': '#0A133D',
    # textes sur fond nuit
    '#F3EFE6': BLANC, '#D9D3C7': '#DCE4FA', '#C9C2B5': '#C3CDE8', '#D8D1C4': '#CBD5EE', '#A9A297': '#B3BFE8',
    '#6F6A61': '#7F8CC2', '#F3EBDC': '#DCE6FF',
    # accents : l'or devient azur sur fond clair, ciel sur fond nuit
    '#B5891F': '#2B6BE6', '#8A6614': '#1C54CA', '#896718': '#1C54CA', '#E3B341': CIEL, '#E7D5A9': CIEL,
    '#D5C08B': BLANC, '#F2DFAC': '#D6E8FF',
    # vert sombre du parcours d'estimation (06/12/2026)
    '#283A2E': NUIT, '#202B22': NUIT, '#26372C': NUIT, '#25352C': NUIT,
    # bulle de discussion (assets/chat/chat.js), en clair puis en sombre
    '#2F2A24': NUIT, '#FBF8F4': BRUME, '#FFFDFB': BLANC, '#E6DFD5': '#DAE2F2', '#EFE9E1': '#E8EDF8', '#E2DACE': '#CBD5EE',
    '#F1EBE3': '#E8EDF8', '#F4EFE8': '#EDF1F9', '#F0EAE2': '#E8EDF8', '#7D7366': '#566089', '#A99C8B': '#7882A6',
    '#211D18': NUIT, '#1A1713': '#0A133D', '#2C2721': '#16235F', '#38322A': '#212F73', '#413A31': '#212F73',
}
# Mêmes couleurs écrites en rgb()/rgba() : seul le triplet change, la transparence reste.
TRIPLETS = {
    (15, 14, 12): (14, 26, 79), (10, 9, 8): (10, 19, 61), (22, 22, 26): (14, 26, 79),
    (243, 239, 230): (255, 255, 255), (247, 246, 242): (245, 247, 252),
    (181, 137, 31): (43, 107, 230), (227, 179, 65): (142, 197, 255), (47, 42, 36): (14, 26, 79),
}

# Pages montrées dans le site de l'agence (cadre) et outils internes : charte laissée telle quelle.
EXCLUES = ('estimation-en-ligne/', 'biens-a-vendre/', 'outils/', 'de-claude/', 'cahier')
# Fichiers de /assets/ qui portent des couleurs en dur.
FICHIERS = ('assets/dijon-quartiers.css', 'assets/rdv.js', 'assets/oai-mesure.js', 'assets/chat/chat.js')

POLICES = ('instrument-serif-italic', 'instrument-sans')    # les deux fichiers du premier écran ; les autres se chargent à l'usage
PRECHARGE = '\n'.join('<link rel="preload" href="/assets/fonts/%s.woff2" as="font" type="font/woff2" crossorigin>' % n
                      for n in POLICES)

_HEX = re.compile(r'#[0-9a-fA-F]{6}\b')
_RGB = re.compile(r'(rgba?\(\s*)(\d{1,3})(\s*[, ]\s*)(\d{1,3})(\s*[, ]\s*)(\d{1,3})')
_STYLE = re.compile(r'(<style\b[^>]*>)(.*?)(</style>)', re.S)
_BLOC = re.compile(r'<style id="marque-v1">.*?</style>\n?', re.S)
_PRELOAD = re.compile(r'<link rel="preload" href="/assets/fonts/[^"]+\.woff2"[^>]*>\n?')
_THEME = re.compile(r'(<meta name="theme-color" content=")([^"]+)(")')


def couleurs(texte):
    """Convertit les couleurs de l'ancienne charte dans un texte CSS (ou un script qui contient du CSS)."""
    texte = _HEX.sub(lambda m: COULEURS.get(m.group(0).upper(), m.group(0)), texte)

    def triplet(m):
        n = TRIPLETS.get((int(m.group(2)), int(m.group(4)), int(m.group(6))))
        if not n:
            return m.group(0)
        return '%s%d%s%d%s%d' % (m.group(1), n[0], m.group(3), n[1], m.group(5), n[2])
    return _RGB.sub(triplet, texte)


_bloc = None


def bloc():
    """Le bloc de style de marque, tiré de outils/marque/marque.css (commentaires et blancs retirés)."""
    global _bloc
    if _bloc is None:
        with open(SOURCE, encoding='utf-8') as f:
            s = f.read()
        s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
        s = re.sub(r'\s+', ' ', s)
        s = re.sub(r' ?([{};,]) ?', r'\1', s).replace(';}', '}')
        _bloc = '<style id="marque-v1">\n' + s.replace('}', '}\n').strip() + '\n</style>'
    return _bloc


def appliquer(s, chemin=''):
    """Une page : couleurs converties, barre du navigateur, polices préchargées, bloc de marque en dernier dans <head>."""
    if chemin.startswith(EXCLUES) or '</head>' not in s:
        return s
    if ('id="nav"' in s or 'class="dq-header"' in s) and not chemin.startswith('admin/'):
        if __package__:
            from .maison import appliquer as habiller
        else:
            from maison import appliquer as habiller
        # couleurs d'origine des générateurs (ex. #E3B341 de build_biens.py) converties d'abord, puis teintées par maison.py :
        # sans ça, une fiche /biens/ reconstruite par la synchronisation sortait dans l'ancienne palette (12/12/2026)
        s = _STYLE.sub(lambda m: m.group(1) + couleurs(m.group(2)) + m.group(3), s)
        return habiller(s, chemin)
    s = _BLOC.sub('', s)
    s = _STYLE.sub(lambda m: m.group(1) + couleurs(m.group(2)) + m.group(3), s)
    s = _THEME.sub(lambda m: m.group(1) + COULEURS.get(m.group(2).upper(), m.group(2)) + m.group(3), s)
    if '--font-display' not in s:        # page sans le style du site (outil interne) : rien d'autre
        return s
    m = _PRELOAD.search(s)
    if m:
        debut = m.start()
        s = _PRELOAD.sub('', s)
        s = s[:debut] + PRECHARGE + '\n' + s[debut:]
    return s.replace('</head>', bloc() + '\n</head>', 1)


def pages(root=ROOT):
    return [f for f in subprocess.check_output(['git', 'ls-files', '*.html'], cwd=root).decode().split()
            if not f.startswith(EXCLUES) and os.path.isfile(os.path.join(root, f))]


def tout(root=ROOT, noms=None):
    """Toutes les pages et les fichiers de /assets/ concernés. Rend le nombre de fichiers réécrits
    (et leurs noms dans la liste `noms`, si elle est donnée)."""
    if __package__:
        from .seo.finition import traiter, finaliser
    else:
        from seo.finition import traiter, finaliser
    faits = []
    def page(s, chemin):
        valeur = appliquer(s, chemin)
        if 'id="nav"' in s or 'class="dq-header"' in s:
            return valeur  # maison.appliquer assure déjà la finition.
        return traiter(valeur, chemin)
    for f in pages(root):
        if _reecrire(os.path.join(root, f), lambda s: page(s, f)):
            faits.append(f)
    for f in FICHIERS:
        if os.path.exists(os.path.join(root, f)) and _reecrire(os.path.join(root, f), couleurs):
            faits.append(f)
    if noms is not None:
        noms.extend(faits)
    finaliser(root)
    return len(faits)


def _reecrire(chemin, transformer):
    with open(chemin, encoding='utf-8') as f:
        s = f.read()
    t = transformer(s)
    if t == s:
        return 0
    with open(chemin, 'w', encoding='utf-8') as f:
        f.write(t)
    return 1


if __name__ == '__main__':
    from seo.optimisation import preparer
    preparer()
    print('marque :', tout(), 'fichiers mis à jour')
