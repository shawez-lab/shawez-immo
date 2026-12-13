"""Textes propres aux neuf quartiers : DVF et guides déjà publiés, sans extrapolation."""
import re
import statistics

# Chaque entrée garde le lien vers le guide qui documente les repères du quartier.
GUIDES = {
    'centre-ville': (
        'centre-ville-dijon-distribution-copropriete-appartement',
        'Dans le centre historique de Dijon, deux appartements de même surface peuvent avoir des plans très différents. Dans un ancien hôtel particulier, par exemple, faut-il traverser une chambre pour rejoindre la suivante ? Je vérifie avec vous quelles pièces ont leur propre accès.',
        'Pour préparer la visite, réunissez le plan, le relevé de charges et les derniers procès-verbaux de copropriété. Nous pourrons situer la cave et les annexes, puis distinguer les travaux déjà votés de ceux qui restent en discussion.',
        'Préparer la vente d’un appartement dans le centre historique'),
    'montchapet': (
        'montchapet-marmuzots-estimation-maison-differences',
        'Une maison de Jouvence, une villa du secteur Victor-Hugo et une maison des Marmuzots peuvent afficher la même surface. Pour les comparer, je commence par le plan. Le séjour ouvre-t-il de plain-pied sur le jardin ? Peut-on rejoindre la dépendance sans traverser la maison ?',
        'Si vous avez agrandi la maison, un ancien plan et les documents des travaux aident à comprendre ce qui a changé. Je regarde aussi les accès à la parcelle et la place que prend réellement le stationnement sur le terrain.',
        'Comparer les maisons de Montchapet et des Marmuzots'),
    'gresilles': (
        'gresilles-dijon-dossier-immeuble-vendre-logement',
        'Aux Grésilles, la rénovation des immeubles a suivi des calendriers différents. Pour estimer votre appartement, je reprends avec vous ce qui a été fait dans le bâtiment, puis dans le logement lui-même.',
        'Les derniers procès-verbaux d’assemblée générale et vos factures permettent de répondre à deux questions concrètes. Quels travaux sont terminés ? Lesquels restent à financer ? Pendant la visite, je regarde aussi la vue depuis les pièces de vie et les accès aux espaces extérieurs.',
        'Préparer le dossier de copropriété aux Grésilles'),
    'universite': (
        'universite-dijon-vendre-maison-appartement-usages',
        'Du côté de Porte-Neuve, de Mirande ou de Montmuzard, la distance au campus ne suffit pas pour comparer deux logements. Pour un petit appartement, je regarde notamment si le coin nuit est séparé, où se trouvent les rangements et quelle place reste disponible une fois le logement meublé.',
        'Pour une maison, je vérifie le passage entre les pièces de vie et le jardin, ainsi que l’accès aux annexes. Si vous vendez un logement loué, préparez aussi le bail pour que nous puissions examiner les conditions d’occupation.',
        'Vendre une maison ou un appartement dans le quartier Université'),
    'chevreul-parc': (
        'chevreul-parc-jardin-balcon-cour-vendre-dijon',
        'Entre les allées du Parc, la Colombière, le Petit-Cîteaux et le Jardin des Maraîchers, les extérieurs prennent des formes très différentes. Un jardin accessible depuis la cuisine et une cour que l’on rejoint par les parties communes ne s’utilisent pas de la même façon.',
        'Je vérifie avec vous les dimensions de l’extérieur, son accès et les pièces qui donnent dessus. Sur un balcon, par exemple, la profondeur disponible permet de voir si l’on peut installer une table tout en gardant un passage.',
        'Présenter un jardin, une cour ou un balcon à Chevreul-Parc'),
    'maladiere-drapeau-clemenceau': (
        'maladiere-drapeau-clemenceau-trois-histoires-vendre',
        'Le conseil de quartier rassemble les pavillons de la Maladière, le secteur des anciennes casernes du Drapeau, dont Junot, et les constructions plus récentes de Clemenceau. Je cherche d’abord des ventes de biens proches du vôtre par leur emplacement et leur époque de construction.',
        'Dans un pavillon agrandi, les plans avant et après travaux aident à situer l’extension et les dépendances. Dans un appartement, je regarde notamment l’étage, la lumière et la vue depuis les pièces principales. Une visite permet de préciser ce qu’on ne voit pas sur un plan.',
        'Comparer les secteurs Maladière, Drapeau et Clemenceau'),
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': (
        'bourroches-port-canal-valendons-montagne-sainte-anne-vendre',
        'Au Port du Canal, une vue sur l’eau depuis le séjour et une promenade accessible à pied sont deux atouts différents. Je vérifie avec vous ce que l’on voit depuis chaque pièce pour le montrer dans les photos et le film de visite.',
        'Aux Bourroches, aux Valendons ou à la Montagne Sainte-Anne, je repars de l’adresse exacte et du type de logement. Pour une maison, je regarde comment on rejoint le jardin et le garage. Pour un appartement, je vérifie le trajet depuis le stationnement jusqu’à l’entrée et l’accès aux annexes.',
        'Préparer la vente entre les Bourroches et le Port du Canal'),
    'varennes-toison-d-or-joffre': (
        'varennes-toison-or-joffre-dijon-localisation-vendre',
        'Un pavillon des Varennes et un appartement près de la Toison d’Or figurent dans les chiffres du même conseil de quartier. Si votre bien se trouve près du boulevard Joffre, je resserre la comparaison autour de votre adresse et de logements de même type.',
        'À la visite, je regarde sur quoi donnent les fenêtres, où l’on stationne et comment on rejoint le logement. Pour une maison, le plan du terrain permet aussi de situer les extensions et de voir quelle partie du jardin reste accessible depuis le séjour.',
        'Situer votre bien aux Varennes, à la Toison d’Or ou près du boulevard Joffre'),
}

# Un mandat, un film et une estimation ne sont pas des ventes conclues.
DOSSIERS = {
    'centre-ville': 'Dans le centre de Dijon, j’ai accompagné la mise en vente d’un loft meublé en mandat exclusif.',
    'montchapet': 'À Montchapet, mon équipe a filmé un studio rénové.',
    'gresilles': 'Aux Grésilles, j’ai estimé un T2 avec terrasse et jardin.',
    'maladiere-drapeau-clemenceau': 'Dans le secteur Drapeau-Maladière, j’ai estimé un T4 avec une grande terrasse.',
}

# Questions pratiques liées aux caractéristiques abordées par les guides.
# Le générateur réutilise la même réponse dans la page et dans le JSON-LD.
QUESTIONS = {
    'centre-ville': (
        'Comment présenter un appartement avec des pièces en enfilade dans le centre de Dijon ?',
        'Dessinez le trajet depuis l’entrée jusqu’à chaque chambre et indiquez les portes sur le plan. Si une pièce sert aussi de passage, les visiteurs pourront juger si elle leur convient comme chambre, bureau ou salon.'),
    'montchapet': (
        'Comment tenir compte d’une extension pour estimer ma maison à Montchapet ?',
        'Je distingue la surface ajoutée de celle de la maison d’origine. Nous vérifions ensemble la date des travaux, la qualité des finitions et la façon dont les nouvelles pièces communiquent avec les anciennes. Une véranda et une chambre aménagée ne se comparent pas de la même façon.'),
    'gresilles': (
        'Quels justificatifs présenter pour un appartement rénové aux Grésilles ?',
        'Rassemblez les factures datées pour les fenêtres, le chauffage ou l’isolation, selon les travaux réalisés. Si la copropriété est intervenue sur la façade ou la toiture, ajoutez les documents du syndic. Cela permet de préciser les améliorations dont votre logement bénéficie réellement.'),
    'universite': (
        'Comment comparer deux studios proches du campus de Dijon ?',
        'Je regarde la surface disponible une fois le lit, le bureau et la cuisine installés. Un plan coté aide à apprécier la place utile. Je vérifie aussi l’étage, la lumière et le montant des charges avant de retenir une vente comme référence.'),
    'chevreul-parc': (
        'Un jardin et un balcon se valorisent-ils au même prix au m² à Chevreul-Parc ?',
        'Il n’existe pas de coefficient unique que j’appliquerais à tous les extérieurs. Pour comparer des ventes, je regarde la profondeur, l’exposition, le vis-à-vis et la facilité d’accès. Une terrasse étroite et un jardin de plain-pied offrent des usages différents.'),
    'maladiere-drapeau-clemenceau': (
        'Comment choisir des ventes de référence pour un appartement du secteur Junot ?',
        'Je cherche en priorité des logements dont la construction ou la rénovation est comparable. Je vérifie ensuite l’étage, l’orientation et les annexes. Une place de stationnement ou une terrasse incluse dans un prix signé peut expliquer une partie de l’écart entre deux ventes.'),
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': (
        'Comment montrer la vue sur le canal depuis mon appartement ?',
        'Une photo prise depuis la pièce concernée permet de voir ce qui est visible au quotidien. Si la vue est partielle ou limitée à un balcon, précisez-le. Le film peut ensuite montrer le trajet depuis l’entrée de l’immeuble jusqu’aux quais.'),
    'varennes-toison-d-or-joffre': (
        'Mon appartement près de la Toison d’Or est vendu avec un garage. Comment le prendre en compte ?',
        'Je vérifie d’abord ce qui est inclus dans les transactions retenues. Un prix signé peut couvrir à la fois le logement et ses annexes. Les dimensions du garage, sa porte et l’espace de manœuvre aident ensuite à le comparer avec un simple emplacement de stationnement.'),
    'fontaine-d-ouche-faubourg-raines-larrey-motte-giron': (
        'La médiane du quartier suffit-elle pour estimer un appartement à Larrey ?',
        'Elle inclut aussi des ventes à Fontaine d’Ouche, au Faubourg Raines et à la Motte Giron. Pour votre appartement, je recherche des ventes à proximité, avec un nombre de pièces et une surface proches. Je vérifie ensuite l’état du logement et de la copropriété.'),
}


def passage(q, an):
    from dijon_quartiers import e, fr, stats
    ventes = [v for v in q['ventes'] if v['mois'] // 100 == an]
    ap = [v for v in ventes if v['type'] == 0]
    ma = [v for v in ventes if v['type'] == 1]

    # Ne pas confondre la médiane de l’ensemble du quartier et celle de chaque type.
    chiffres = []
    for nom, selection in [('appartements', ap), ('maisons', ma)]:
        prix = stats(selection)['median_m2']
        if prix is not None:
            surface = statistics.median(v['surface'] for v in selection)
            chiffres.append(f'Pour les {fr(len(selection))} {nom}, le prix médian atteint '
                            f'<strong>{fr(prix)} €/m²</strong> et la surface bâtie médiane {fr(surface)} m².')
    if chiffres:
        intro = (f'Les ventes DVF de {an} permettent de comparer les logements du secteur {e(q["nom"])} à Dijon. '
                 + ' '.join(chiffres))
    else:
        intro = f'En {an}, les ventes DVF de ce quartier sont trop peu nombreuses pour publier un prix médian par type de logement.'

    textes = GUIDES.get(q['slug'])
    if textes:
        guide, a, b, lien = textes
        corps = f'<p>{e(a)}</p><p>{e(b)}</p><p><a href="/conseils-vendeurs/{guide}/">{e(lien)}</a></p>'
    else:
        # Fontaine d’Ouche : aucun guide existant. Les chiffres viennent exclusivement du jeu DVF.
        dominant = ap if len(ap) >= len(ma) else ma
        genre = 'appartements' if dominant is ap else 'maisons'
        pieces = {}
        for v in dominant:
            if v['pieces'] > 0:
                pieces[v['pieces']] = pieces.get(v['pieces'], 0) + 1
        mode = max(pieces, key=pieces.get) if pieces else None
        corps = ('<p>Les ventes de Fontaine d’Ouche, du Faubourg Raines, de Larrey et de la Motte Giron sont regroupées dans un seul conseil de quartier. '
                 'Pour estimer votre logement, je commence par rechercher des biens comparables autour de votre adresse.</p>')
        if mode:
            corps += (f'<p>Sur les {len(ventes)} ventes simples recensées en {an}, '
                      f'{len(dominant)} concernaient des {genre}, dont {pieces[mode]} de {mode} pièce{"s" if mode > 1 else ""}. '
                      'La répartition des ventes par taille de logement peut changer d’une année à l’autre et faire varier la médiane du quartier.</p>')
        corps += ('<p>Vous pouvez déjà repérer dans le tableau des ventes les surfaces les plus proches de la vôtre. '
                  'À la visite, je prends aussi en compte l’état du bien, la lumière et les travaux à prévoir.</p>')
    if q['slug'] in DOSSIERS:
        corps += ('<p>' + e(DOSSIERS[q['slug']]) + ' <a href="/secteurs-dijon-nuits-saint-georges-beaune/">'
                  'Découvrir mes autres interventions dans la région</a></p>')
    return '<p class="dq-intro lede">' + intro + '</p><section class="dq-section"><h2>Comprendre ce quartier avant de fixer votre prix</h2>' + corps + '</section>'


def autres(quartiers, courant):
    from dijon_quartiers import e, url
    return '<ul>' + ''.join(f'<li><a href="{url(q)}">{e(q["nom"])}</a></li>' for q in quartiers if q['slug'] != courant) + '</ul>'


def secteurs(root, quartiers, an):
    from dijon_quartiers import bloc, e, ecrire, url
    p = root / 'secteurs-dijon-nuits-saint-georges-beaune/index.html'
    if not p.exists():
        return
    lignes = ''.join(f'<li><a href="{url(q)}">{e(q["nom"])}</a><span>{e(DOSSIERS.get(q["slug"], "Ventes DVF et repères pour votre estimation"))}</span></li>' for q in quartiers)
    s = re.sub(r'(<ul class="terr-list">).*?(</ul>)', lambda m: m[1] + lignes + m[2], p.read_text(), count=1, flags=re.S)
    s = s.replace('Neuilly-lès-Dijon', 'Neuilly-Crimolois')
    ecrire(p, s)
