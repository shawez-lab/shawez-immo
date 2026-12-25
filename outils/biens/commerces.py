"""Fonds de commerce : ce que leur fiche montre, et la liste des commerces à vendre de la page des fonds.

Qui reprend un fonds achète une activité et son bail. Il compare un loyer, une salle et la durée qui reste, pas un prix au
mètre carré ni une mensualité sur vingt-cinq ans. build_biens.py appelle ce module quand une annonce a le type
« Fonds de commerce ». Ces annonces sont dans outils/biens/manuels.json, car annonces.json ne les reçoit pas.

Champ « fonds » d'une annonce :
- chiffres  : couples [libellé, valeur] en tête de fiche, six au plus ;
- bail      : couples [libellé, valeur] de la section « Le bail » ;
- bail_note : la phrase qui suit ;
- bouton    : le texte du bouton de visite ;
- visite    : ce que Shawez demande à qui veut visiter ;
- projet    : exemple écrit en gris dans le champ « Votre projet » ;
- resume    : la phrase de la page des fonds ;
- film      : page du film sur le site, s'il existe ;
- message   : le message WhatsApp d'un fonds sans fiche.

Un fonds sans photo n'a pas de fiche. La page des fonds le cite avec un lien WhatsApp : ses comptes et sa visite viennent
après un engagement de confidentialité. Comme sur tout le site, jamais d'adresse exacte, de nom de vendeur ni de chiffre
d'affaires.
"""
import html, os, re, urllib.parse

TYPE = 'Fonds de commerce'
PAGE = '/fonds-de-commerce-a-vendre-dijon/'
VENDEURS = '/vendre-commerce-dijon/'     # cite l'annonce la plus récente en exemple
GUIDE = '/conseils-vendeurs/acheter-fonds-de-commerce-dijon/'
DROITS = 'https://entreprendre.service-public.gouv.fr/vosdroits/F32581'     # droits d'enregistrement, page officielle
WA = '33767579228'

E = lambda s: html.escape(str(s if s is not None else ''), quote=True)
euros = lambda n: '{:,}'.format(int(round(n))).replace(',', '\u00a0') + '\u00a0€'


def est_fonds(a):
    return a.get('type') == TYPE


def _lie(s):
    """Un nombre ne se sépare pas de son unité en fin de ligne."""
    return re.sub(r'(?<=\d) (?=€|m²|%|\d{3}\b)', '\u00a0', s)


def droits(prix):
    """Droits d'enregistrement payés par le repreneur : 3 % de 23 000 à 200 000 €, 5 % au-dessus, 25 € au moins."""
    return max(25, round(max(0, min(prix, 200000) - 23000) * .03 + max(0, prix - 200000) * .05))


# ------------------------------------------------------------------------------------------------ fiche d'un fonds
def chiffres(a):
    return [(k, _lie(v)) for k, v in a['fonds']['chiffres']][:6]


def bouton(a):
    return a['fonds'].get('bouton') or 'Recevoir le dossier'


def message(a, titre, url):
    return 'Bonjour Shawez, ce commerce m\'intéresse, réf. %s (%s) : %s' % (a['ref'], titre, url)


def bail(a):
    f = a['fonds']
    if not f.get('bail'):
        return ''
    return ('<section class="bf-sec" aria-labelledby="h-bail"><h2 id="h-bail">Le bail</h2><dl class="bf-dl">%s</dl>%s</section>'
            % (''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (E(k), E(_lie(v))) for k, v in f['bail']),
               '<p class="bf-note" style="margin-top:16px">%s</p>' % E(_lie(f['bail_note'])) if f.get('bail_note') else ''))


def frais(a, honoraires):
    """Le prix, puis ce que le repreneur paie en plus."""
    prix = a.get('prix')
    if not prix:
        return ('<section class="bf-sec" aria-labelledby="h-prix"><h2 id="h-prix">Prix et frais d\'achat</h2>'
                '<p>Le prix vous est donné avec le dossier.</p></section>')
    regle = 'soit 3\u00a0% de la part qui dépasse 23\u00a0000\u00a0€'
    if prix > 200000:
        regle = 'soit 3\u00a0% de 23\u00a0000 à 200\u00a0000\u00a0€, puis 5\u00a0% au-dessus'
    elif droits(prix) == 25:
        regle = 'le minimum'
    return ('<section class="bf-sec" aria-labelledby="h-prix"><h2 id="h-prix">Prix et frais d\'achat</h2>'
            '<p>%s pour le fonds de commerce. %s</p>'
            '<p>À ce prix, comptez %s de droits d\'enregistrement, %s. Le stock, le dépôt de garantie du bail et l\'acte '
            'de vente sont à prévoir en plus.</p>'
            '<p class="bf-note"><a class="link" href="%s" target="_blank" rel="noopener">Barème officiel des droits d\'enregistrement</a> · '
            '<a class="link" href="/honoraires/">Honoraires de l\'agence GRAVELIN IMMO</a></p></section>'
            % (euros(prix), E(honoraires), euros(droits(prix)), regle, DROITS))


def localisation(a, lieu):
    return ('<section class="bf-sec" aria-labelledby="h-loc"><h2 id="h-loc">Localisation</h2>'
            '<p>%s. L\'adresse vous est donnée avec le dossier.</p>'
            '<p class="bf-note">Les informations sur les risques auxquels ce bien est exposé sont disponibles sur le site Géorisques : '
            '<a class="link" href="https://www.georisques.gouv.fr" target="_blank" rel="noopener">www.georisques.gouv.fr</a>.</p></section>'
            % E(lieu))


def invitation(a):
    """Titre et texte au-dessus du formulaire. L'heure se choisit avec le vendeur, pas dans l'agenda du site."""
    return ('<section class="bf-sec" id="visite" aria-labelledby="h-vis"><h2 id="h-vis">%s</h2><p>%s</p>'
            % (E(bouton(a)), E(a['fonds'].get('visite') or 'Dites-moi quels jours vous êtes libre. Je vous envoie le dossier, puis on fixe la visite.')))


def ailleurs():
    return ('<p style="margin-top:28px"><a class="link" href="%s">Les autres commerces à vendre à Dijon et autour</a></p>' % PAGE)


# ------------------------------------------------------------------------------------------------ page des fonds
CSS = """
.fc-bien{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:clamp(20px,3vw,34px);align-items:center;margin:26px 0 34px;}
.fc-photo{display:block;aspect-ratio:4/3;border-radius:var(--r-l);overflow:hidden;background:var(--stone);}
.article .fc-photo picture,.article .fc-photo img{display:block;width:100%;height:100%;object-fit:cover;border-radius:0;}
.article .fc-bien h3{font-family:var(--font-display);font-weight:420;font-size:1.36rem;line-height:1.22;margin:0;text-wrap:balance;}
.fc-bien h3 a{color:inherit;text-decoration:none;}
.article .fc-bien p{margin:10px 0 0;font-size:1rem;line-height:1.6;}
.article .fc-bien .fc-prix{font-family:var(--font-display);font-size:1.6rem;line-height:1.1;color:var(--ink);}
.fc-bien .btn{margin-top:18px;}
.fc-bien.fc-simple{display:block;margin:0;padding:22px 0;border-top:1px solid var(--line);}
.fc-bien.fc-simple:last-child{border-bottom:1px solid var(--line);margin-bottom:30px;}
.article .fc-simple h3{font-size:1.16rem;}
.fc-liens{display:flex;flex-wrap:wrap;gap:2px 24px;}
.fc-liens a{display:inline-flex;align-items:center;min-height:44px;}
@media(max-width:720px){.fc-bien{grid-template-columns:1fr;gap:16px;}.fc-bien .btn{width:100%;}}
"""
_STYLE = re.compile(r'<style id="commerces-css">.*?</style>\n?', re.S)


def _carte(a, titre, chemin, photo):
    f = a['fonds']
    etat = {'sous offre': ' · sous offre', 'sous compromis': ' · sous compromis'}.get(a['status'], '')
    return ('<div class="fc-bien"><a class="fc-photo" href="%s" tabindex="-1" aria-hidden="true">%s</a>'
            '<div><h3><a href="%s">%s</a></h3>%s<p>%s</p><a class="btn btn-primary" href="%s">Voir l\'annonce et les photos</a></div></div>'
            % (chemin, photo, chemin, E(titre), '<p class="fc-prix">%s%s</p>' % (euros(a['prix']), etat) if a.get('prix') else '',
               E(_lie(f['resume'])), chemin))


def _ligne(a, titre):
    f = a['fonds']
    liens = '<a class="link" href="https://wa.me/%s?text=%s" target="_blank" rel="noopener">Demander le dossier sur WhatsApp</a>' % (WA, urllib.parse.quote(f['message']))
    if f.get('film'):
        liens += '<a class="link" href="%s">Voir le film</a>' % E(f['film'])
    return ('<div class="fc-bien fc-simple"><h3>%s</h3><p>%s</p><p class="fc-liens">%s</p></div>'
            % (E(titre), E(_lie(f['resume'])), liens))


def liste(fonds, vue):
    """« vue(annonce) » rend (titre, adresse de la fiche, photo) ; adresse et photo vides pour un fonds sans fiche."""
    cartes, lignes = [], []
    for a in sorted(fonds, key=lambda a: a['first_seen'], reverse=True):
        titre, chemin, photo = vue(a)
        if chemin:
            cartes.append(_carte(a, titre, chemin, photo))
        else:
            lignes.append(_ligne(a, titre))
    if not cartes and not lignes:
        return ('<p>Aucun commerce n\'est affiché ici en ce moment. Dites-moi l\'activité et le secteur que vous cherchez, '
                'je vous préviens dès qu\'une affaire correspond.</p>')
    suite = ('<p>Pour %s, vous signez d\'abord un engagement de confidentialité. Vous recevez ensuite les comptes, puis vous visitez.</p>'
             % ('les affaires suivantes' if len(lignes) > 1 else 'l\'affaire suivante') if lignes else '')
    return ''.join(cartes) + suite + ''.join(lignes)


def exemple(fonds, vue):
    """La phrase de la page des vendeurs : comment un commerce est présenté en ce moment. Vide s'il n'y a aucune fiche."""
    for a in sorted(fonds, key=lambda a: a['first_seen'], reverse=True):
        titre, chemin, _ = vue(a)
        if chemin and a['status'] == 'en vente':
            return ('<p class="body rv">Un exemple en ligne en ce moment, <a class="link" href="%s">%s</a>. L\'annonce montre les lieux, '
                    'dit ce que permet le bail et chiffre les frais du repreneur.</p>' % (chemin, E(titre)))
    return ''


def _refaire(racine, page, repere, contenu, style=''):
    """Remplace ce qui est entre <!-- repere --> et <!-- /repere --> dans une page du site."""
    chemin = os.path.join(racine, page.strip('/'), 'index.html')
    with open(chemin, encoding='utf-8') as f:
        avant = f.read()
    debut, fin = '<!-- %s -->' % repere, '<!-- /%s -->' % repere
    if avant.count(debut) != 1 or avant.count(fin) != 1:
        raise ValueError('Repère « %s » absent ou en double dans %s' % (repere, page))
    apres = avant[:avant.index(debut) + len(debut)] + contenu + avant[avant.index(fin):]
    if style:
        # La couche de marque reste la dernière du <head> (outils/marque.py) : ce style se pose juste avant elle.
        suite = '<!-- maison-bourgogne -->' if '<!-- maison-bourgogne -->' in apres else '</head>'
        apres = _STYLE.sub('', apres).replace(suite, '<style id="commerces-css">%s</style>\n%s' % (style, suite), 1)
    if apres != avant:
        with open(chemin, 'w', encoding='utf-8') as f:
            f.write(apres)


def remplir_pages(racine, fonds, vue, finition=lambda s: s):
    """Refait la liste de la page des fonds et l'exemple de la page des vendeurs."""
    _refaire(racine, PAGE, 'commerces-en-vente', finition(liste(fonds, vue)), CSS)
    _refaire(racine, VENDEURS, 'commerce-exemple', exemple(fonds, vue))
