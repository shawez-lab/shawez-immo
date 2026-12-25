"""Dernier passage commun au build intégral et à la synchronisation des annonces."""
import html
import json
from pathlib import Path
import re
import hashlib
from . import entites, medias_site, contenu_local, fraicheur

_SCRIPT = re.compile(r'(<script\b[^>]*type="application/ld\+json"[^>]*>)(.*?)(</script>)', re.S)
_TITRES = {'vendre-commerce-dijon/index.html','conseils-vendeurs/index.html','avis/index.html','agent-immobilier-beaune/index.html'}
_SOURCES = re.compile(r'(/assets/maison/(?:accueil\.js|estimation\.css|galerie\.css|visites\.css|journal\.css|identite\.css)\?v=)[a-f0-9]{12}')

def simple(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', '',s)).split())

def texte(t,patron):
    m=re.search(patron,t,re.S)
    return simple(m[1]) if m else ''

def titres(s,chemin):
    if chemin not in _TITRES:
        return s
    def section(m):
        cor = m[0]
        if '<h3' not in cor:
            return cor
        return re.sub(r'<h3\b([^>]*)>(.*?)</h3>',r'<h2 class="sa-niveau"\1>\2</h2>',cor, flags=re.S)
    s = re.sub(r'</h1>.*?(?=<h2\b|</main>)',section,s,count=1,flags=re.S)
    if 'class="sa-niveau"' in s:
        def css(m):
            return re.sub(r'(\.(?:block|post|card|article)\s+)h3\b',r'\1:is(h3,h2.sa-niveau)',m[0])
        s = re.sub(r'<style\b[^>]*>.*?</style>',css,s,flags=re.S)
    return s

def aligner(s,chemin):
    h1=texte(s,r'<h1\b[^>]*>(.*?)</h1>')
    title=texte(s,r'<title>(.*?)</title>')
    desc=texte(s,r'<meta name="description" content="([^"]*)"')
    if not h1:
        return s
    def script(m):
        bloc=json.loads(m[2])
        avant=json.dumps(bloc,ensure_ascii=False)
        objets=bloc.get('@graph',[bloc]) if isinstance(bloc,dict) else bloc
        for obj in objets:
            if not isinstance(obj,dict):continue
            t=obj.get('@type')
            if t=='ProfilePage' and chemin=='shawez-ali-agent-immobilier-dijon/index.html' and obj.get('dateModified','')<'2026-12-14T17:33:10+01:00':
                obj['dateModified']='2026-12-14T17:33:10+01:00'
            if t=='Article' and obj.get('headline') and obj['headline']!=h1:
                obj['headline']=h1
            if t in ('WebPage','CollectionPage','ProfilePage') and obj.get('name'):
                if title and obj['name'] not in (h1,title):
                    obj['name']=title
                if desc and obj.get('description') and obj['description']!=desc:
                    obj['description']=desc
            if t=='VideoObject' and chemin=='videos/longere-en-pierre/index.html':
                obj['name']=h1
        apres=json.dumps(bloc,ensure_ascii=False)
        return m[0] if apres==avant else m[1]+apres.replace('</','<\\/')+m[3]
    return _SCRIPT.sub(script,s)

_EXTRAITS = json.loads(Path(__file__).with_name('extraits-recherche.json').read_text(encoding='utf-8'))

def extraits(s,chemin):
    """Réduire uniquement un texte relu, jamais tronquer ni restaurer un ancien prix."""
    if not chemin.endswith('index.html'):
        return s
    for cle,(original,redaction) in _EXTRAITS.get('/'+chemin[:-10],{}).items():
        champ = 'title' if cle=='titre' else 'description'
        motif = r'(<meta (?:name|property)="(?:twitter:|og:)?'+champ+r'" content=")([^"]+)(")'
        if cle=='titre':
            s = re.sub(r'(<title>)(.*?)(</title>)',lambda m:m[1]+html.escape(redaction)+m[3] if " ".join(html.unescape(m[2]).split())==" ".join(original.split()) else m[0],s,count=1)
        s = re.sub(motif,lambda m:m[1]+html.escape(redaction)+m[3] if " ".join(html.unescape(m[2]).split())==" ".join(original.split()) else m[0],s)
    return s


def questions_visibles(s, chemin):
    """Les questions de l’accueil et du profil suivent le texte des panneaux."""
    if chemin not in ('index.html', 'shawez-ali-agent-immobilier-dijon/index.html'):
        return s
    corps = s.partition('<main')[2].partition('</main>')[0]
    paires = re.findall(r'<details(?: open)?><summary>([^<]+\?)</summary><p>(.*?)</p></details>',corps,re.S)
    questions = [{'@type':'Question','name':simple(q),
                  'acceptedAnswer':{'@type':'Answer','text':simple(rep)}} for q,rep in paires]
    url = entites.SITE + '/' + chemin[:-10]
    def maj(m):
        doc = json.loads(m[2])
        graphe = doc.get('@graph', []) if isinstance(doc,dict) else []
        if not any(n.get('@id')==url+'#page' for n in graphe):
            return m[0]
        faq = url+'#questions'
        graphe[:] = [n for n in graphe if n.get('@id') != faq]
        if questions and not any(n.get('@type')=='FAQPage' for n in graphe):
            graphe.append({'@type':'FAQPage','@id':faq,'url':url,'mainEntity':questions})
        return m[1]+json.dumps(doc,ensure_ascii=False).replace('</','<\\/')+m[3]
    return _SCRIPT.sub(maj,s)

def presentation(s, chemin):
    if chemin == 'shawez-ali-agent-immobilier-dijon/index.html':
        references = ('GRAVELIN IMMO détient la carte professionnelle de transaction CPI 2102 2016 000 014 831, valable jusqu’au 6 décembre 2029. Le registre de la CCI indique Groupama comme assureur de l’agence.</p>'
                      '<p style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin-top:8px">'
                      '<a class="link" style="display:inline-flex;align-items:center;min-height:44px" '
                      'href="/mentions-legales/">Statut de Shawez Ali</a>'
                      '<a class="link" style="display:inline-flex;align-items:center;min-height:44px" '
                      'href="https://www.gravelin-immo.com/mentions-legales">Mentions de l’agence</a><a class="link" style="display:inline-flex;align-items:center;min-height:44px" href="https://www.cci.fr/ressources/formalites-en-ligne/fichier-des-professionnels-de-limmobilier/recherche-dune-carte-dagent-immobilier">Vérifier la carte auprès de la CCI</a>')
        s = s.replace('La carte professionnelle est celle de l’agence. '
                      '<a class="link" href="/mentions-legales/">Consulter les mentions légales et les garanties</a>',
                      references, 1)
    if chemin == 'shawez-ali-agent-immobilier-dijon/index.html' and 'id="pt-profils"' not in s:
        bloc = ('<nav id="pt-profils" aria-label="Profils de Shawez et de l’agence" class="shell" '
                'style="padding-block:26px;line-height:1.55">'
                '<h2 style="font-size:clamp(1.7rem,4vw,2.4rem)">Retrouver Shawez Ali</h2>'
                '<p style="margin-top:12px">Shawez Ali exerce comme agent commercial auprès de GRAVELIN IMMO, '
                'à Dijon. ' + references + '</p>')
        for label,liens in [('Shawez Ali', [('Instagram','https://www.instagram.com/shawez_immo'),
                ('LinkedIn','https://www.linkedin.com/in/shawez-ali'),('TikTok','https://www.tiktok.com/@shawez_immo')]),
                ('GRAVELIN IMMO', [('YouTube',entites.RESEAUX_AGENCE[0]), ('Facebook',entites.RESEAUX_AGENCE[3])])]:
            bloc += '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 20px;margin-top:12px"><strong>'+label+'</strong>'
            bloc += ''.join('<a class="link" style="line-height:44px" href="'+u+'">'+k+'</a>' for k,u in liens)+'</div>'
        s=s.replace('<!-- maillage -->',bloc+'</nav><!-- maillage -->',1)
    if chemin=='contact/index.html':
        s=s.replace('<img src="/assets/biens/shawez-ali-96.webp" alt="" width="64" height="64" ',
                    '<img src="/assets/shawez-ali-agent-immobilier-dijon.webp" '
                    'srcset="/assets/shawez-ali-portrait-sourire-720.webp 720w, /assets/shawez-ali-agent-immobilier-dijon.webp 1280w" '
                    'sizes="76px" alt="" width="76" height="76" ')
    s=s.replace('<img class="logo-partenaire" src=', '<img class="logo-partenaire" loading="eager" src=')
    if 'class="byline"' in s:
        # Un portrait de signature seulement si l’article n’a pas déjà de portrait.
        contenu=s.partition('<main')[2].partition('</main>')[0]
        imgs=re.findall(r'<img\b[^>]+>',contenu)
        if not any('shawez' in img.lower() and '/partages/' not in img for img in imgs):
            s=s.replace('<div class="byline"><span>', '<div class="byline"><span>'
                        '<img src="/assets/biens/shawez-ali-96.webp" alt="" width="36" height="36" '
                        'style="display:inline-block;vertical-align:middle;border-radius:50%;margin-right:8px" '
                        'loading="lazy" decoding="async">',1)
    if chemin in ('conseils-vendeurs/index.html','en/guides/index.html','nl/gidsen/index.html'):
        s=s.replace('.posts{grid-template-columns:1fr;}', '.posts{grid-template-columns:minmax(0,1fr);}.post{min-width:0;overflow-wrap:anywhere;}')
        def premier(m):
            tag=re.sub(r' (?:loading|fetchpriority)="[^"]+"','',m[2])
            return m[1]+tag.replace('<img ','<img fetchpriority="high" ',1)
        s=re.sub(r'(<div class="post-img">)(<img [^>]+>)',premier,s,count=1)
    return questions_visibles(s, chemin)

def film_annonce(s, chemin):
    """Aligner la vidéo du bien sur le montage exact de la page de lecture."""
    if not chemin.startswith('biens/') or '<video' not in s or 'class="sa-reperes"' not in s:
        return s
    page = medias_site.ROOT / ('videos/' + chemin[len('biens/'):])
    if not page.is_file():
        return s
    films = {f.get('contentUrl'): f for m in _SCRIPT.finditer(page.read_text(encoding='utf-8'))
             for f in json.loads(m[2]).get('@graph', []) if f.get('@type') == 'VideoObject' and f.get('contentUrl')}
    def mettre_a_jour(m):
        doc = json.loads(m[2])
        for annonce in doc.get('@graph', []):
            if annonce.get('@type') != 'RealEstateListing':
                continue
            video = annonce.get('subjectOf')
            if not isinstance(video, dict) or video.get('@type') != 'VideoObject':
                continue
            film = films.get(video.get('contentUrl'))
            if not film or film.get('duration') != video.get('duration'):
                continue
            for champ in ('@id','url','name','description','duration','uploadDate','thumbnailUrl','inLanguage'):
                if champ in film:
                    video[champ] = film[champ]
        return m[1]+json.dumps(doc,ensure_ascii=False).replace('</','<\\/')+m[3]
    return _SCRIPT.sub(mettre_a_jour, s)


def film_article(s, chemin):
    """Réutiliser les métadonnées du film dont l’article affiche le lecteur."""
    if chemin not in (
        'conseils-vendeurs/mesurer-interet-film-immobilier-vues-acheteurs/index.html',
        'conseils-vendeurs/film-longere-pierre-analyse-plans/index.html',
        'en/property-film-measure-views-buyer-enquiries/index.html',
    ) or '<source src="/longere-pierre-cour.mp4"' not in s:
        return s
    parcours = '/videos/longere-en-pierre/'
    page = medias_site.ROOT / parcours.strip('/') / 'index.html'
    if not page.is_file():
        return s
    film = next((node for bloc in _SCRIPT.finditer(page.read_text(encoding='utf-8'))
                 for node in json.loads(bloc[2]).get('@graph', [])
                 if node.get('@type') == 'VideoObject' and
                 node.get('contentUrl') == entites.SITE + '/longere-pierre-cour.mp4'), None)
    if not film:
        return s
    if 'href="' + parcours + '"' not in s:
        libelle = ('Watch the stone farmhouse tour' if chemin.startswith('en/')
                   else 'Voir la visite de la longère en quatre plans')
        s = re.sub(r'(<figcaption[^>]*>[^<]*)<a href="https://shawez-immo.com/videos-immobilier-dijon/">[^<]*</a>',
                   lambda m: m[1] + '<a href="' + parcours + '">' + libelle + '</a>', s, count=1)
    def ajouter(m):
        doc = json.loads(m[2])
        graphe = doc.get('@graph', []) if isinstance(doc, dict) else []
        article = next((n for n in graphe if n.get('@type') == 'Article'), None)
        if article is None:
            return m[0]
        article['video'] = {'@id': film['@id']}
        graphe[:] = [n for n in graphe if n.get('@id') != film['@id']]
        graphe.append({k: v for k, v in film.items() if k not in ('mainEntityOfPage', 'hasPart')})
        return m[1]+json.dumps(doc,ensure_ascii=False).replace('</','<\\/')+m[3]
    return _SCRIPT.sub(ajouter, s)


_ARTICLES = json.loads(Path(__file__).with_name('publications-articles.json').read_text(encoding='utf-8'))


def dates_redaction(s, chemin):
    """Heure de première publication éditoriale sur main, si le jour publié concorde.

    L’heure de déploiement technique n’est pas une mise à jour éditoriale.
    Une correction ultérieure ou une date déjà précise reste prioritaire.
    """
    if not chemin.endswith('/index.html'):
        return s
    url = '/' + chemin[:-10]
    edition = _ARTICLES['pages'].get(url)
    if not edition:
        return s
    instant = _ARTICLES['editions'][edition]['heure']
    jour = instant[:10]
    def dater(m):
        bloc = json.loads(m[2])
        graphe = bloc.get('@graph', []) if isinstance(bloc, dict) else []
        change = False
        for article in graphe:
            if article.get('@type') != 'Article' or article.get('datePublished') != jour:
                continue
            article['datePublished'] = instant
            if article.get('dateModified') == jour:
                article['dateModified'] = instant
            change = True
        if not change:
            return m[0]
        return m[1]+json.dumps(bloc, ensure_ascii=False).replace('</','<\\/')+m[3]
    return _SCRIPT.sub(dater, s)


_PARUTIONS = json.loads(Path(__file__).with_name('parutions-verifiees.json').read_text(encoding='utf-8'))


def dates_verifiees(s, chemin):
    """Ne compléter que les dates recoupées avec les publications.

    Les heures initiales proviennent du premier ajout de la page, si la date
    concorde en UTC ou à Paris. Les textes revus ensemble ont été mis en
    ligne le 13 décembre à 16 h 16 sur Cloudflare, version e4172677.
    """
    premier = _PARUTIONS['publication'].get(chemin)
    mention = _PARUTIONS['revision'].get(chemin)
    if not premier and not mention:
        return s
    heure = '2026-12-13T16:16:05+01:00'
    libelle = 'Updated 13 December 2026' if chemin.startswith('en/') else 'Mis à jour le 13 décembre 2026'
    visible = f'<time datetime="{heure}">{libelle}</time>'
    if mention:
        s = s.replace(f'<span>{mention}</span>', f'<span>{visible}</span>', 1)

    def dater(m):
        bloc = json.loads(m[2])
        for o in bloc.get('@graph', []) if isinstance(bloc, dict) else []:
            if o.get('@type') not in ('Article', 'WebPage'):
                continue
            if premier:
                for champ in ('datePublished', 'dateModified'):
                    if o.get(champ) == premier[:10]:
                        o[champ] = premier
            if mention and visible in s and o.get('dateModified', '') < heure:
                o['dateModified'] = heure
        return m[1]+json.dumps(bloc, ensure_ascii=False).replace('</','<\\/')+m[3]
    return _SCRIPT.sub(dater, s)


def traiter(s, chemin):
    if chemin.startswith(('admin/','mon-espace/','outils/','trial/','assets/','de-claude/','merci/')):
        return s
    s=medias_site.appliquer(s,chemin)
    if 'class="lede"' in s or 'class="sq-repere"' in s:
        s=contenu_local.applicable(s,chemin)
        s=contenu_local.semestre_local(s,chemin)
    s=entites.appliquer(s,chemin)
    if chemin.endswith('index.html'):
        s=fraicheur.appliquer_page(s,'/'+chemin[:-10],medias_site.ROOT)
    if chemin in ('prix-immobilier-dijon/index.html','biens-a-vendre-dijon/index.html','simulateur-pret-immobilier-dijon/index.html') and 'id="guides-acheteur"' not in s:
        bloc = ('<nav id="guides-acheteur" class="shell" aria-label="Préparer son achat" '
                'style="display:flex;flex-wrap:wrap;gap:8px 28px;padding-block:24px 48px">'
                '<a class="link" style="line-height:44px" href="/acheter-a-dijon/">Acheter à Dijon, étape par étape</a>'
                '<a class="link" style="line-height:44px" href="/lexique-immobilier/">Lexique immobilier</a></nav>')
        s=s.replace('</main>',bloc+'</main>',1)
    if chemin=='contact/index.html' and 'id="contact-portrait"' not in s:
        signature = ('<a class="link" id="contact-portrait" href="/shawez-ali-agent-immobilier-dijon/" '
                     'style="display:inline-flex;align-items:center;gap:16px;margin-top:24px">'
                     '<img src="/assets/biens/shawez-ali-96.webp" alt="" width="64" height="64" '
                     'style="object-fit:cover;border-radius:50%" decoding="async" fetchpriority="high">'
                     'Shawez Ali · Agent immobilier à Dijon</a>')
        s=re.sub(r'(<div class="page-head shell">.*?</p></div>)',lambda m:m[1][:-6]+signature+'</div>',s,1,re.S)
    if chemin in ('biens-a-vendre-dijon/index.html','estimation-immobiliere-dijon/index.html') or 'class="ga-signature"' in s:
        def differer(m):
            if 'loading=' in m[0] or 'fetchpriority=' in m[0]:
                return m[0]
            return m[0].replace('<img ','<img loading="lazy" ',1)
        s=re.sub(r'<img [^>]*?src="/assets/(?:biens/(?:CHATEAU/|TEMPLE/|shawez-ali-96\.webp)|shawez-ali-portrait-fond-bleu\.webp)[^>]*>',differer,s)
    if chemin in ('acheter-a-dijon/index.html','vendre-bien-immobilier-dijon/index.html',
                  'lexique-immobilier/index.html','conseils-vendeurs/index.html') and 'id="guides-pratiques"' not in s:
        bloc = ('<nav id="guides-pratiques" class="shell" aria-label="Guides pratiques à Dijon" '
                'style="display:flex;flex-wrap:wrap;gap:6px 26px;padding-block:22px 48px">'
                '<a class="link" style="line-height:44px" href="/dpe-2027-dijon/">DPE 2027</a>'
                '<a class="link" style="line-height:44px" href="/frais-acquisition-dijon/">Frais d’acquisition</a>'
                '<a class="link" style="line-height:44px" href="/plus-value-immobiliere-dijon/">Plus-value immobilière</a>'
                '<a class="link" style="line-height:44px" href="/viager-dijon/">Viager</a>'
                '<a class="link" style="line-height:44px" href="/vente-divorce-dijon/">Vente et divorce</a></nav>')
        s=s.replace('</main>',bloc+'</main>',1)
    if (chemin in ('acheter-a-dijon/index.html','estimation-loyer-dijon/index.html','prix-immobilier-dijon/index.html',
                   'location-etudiante-dijon/index.html','location-meublee-dijon/index.html')
            or chemin.startswith('estimation-immobiliere-dijon/') and chemin.count('/')==2):
        if 'href="/investir-a-dijon/"' not in s:
            lien=('<nav class="shell" aria-label="Investissement locatif" style="padding-block:20px 36px">'
                  '<a class="link" style="line-height:2" href="/investir-a-dijon/">'
                  'Investir à Dijon · Simuler un rendement par quartier</a></nav>')
            s=s.replace('</main>',lien+'</main>',1)
    if chemin in ('prix-immobilier-dijon/index.html','estimation-immobiliere-dijon/index.html',
                  'prix-immobilier-cote-d-or/index.html','investir-a-dijon/index.html',
                  'acheter-a-dijon/index.html','vendre-appartement-dijon/index.html',
                  'vendre-maison-dijon/index.html','conseils-vendeurs/index.html'):
        if 'id="lecture-marche"' not in s:
            cible = 'maisons' if chemin.startswith('vendre-maison-') else 'appartements'
            if chemin in ('prix-immobilier-dijon/index.html','prix-immobilier-cote-d-or/index.html'):
                cible = 'mois'
            labels = {'maisons': 'Maisons à Dijon, comparer les prix et les surfaces vendues',
                      'appartements': 'Appartements à Dijon, quelle évolution des prix par trimestre ?',
                      'mois': 'À Dijon, comparer les ventes mois par mois en 2025 et 2026'}
            lien = ('<nav class="shell" id="lecture-marche" aria-label="Évolution du marché" style="padding-block:14px 28px">'
                    '<a class="link" style="display:inline-block;line-height:1.55;padding-block:12px" '
                    'href="/marche-immobilier-dijon/#'+cible+'">'+labels[cible]+'</a></nav>')
            ancre = '<nav id="guides-acheteur"'
            if ancre in s:
                s=s.replace(ancre,lien+ancre,1)
            else:
                s=s.replace('</main>',lien+'</main>',1)
    s=presentation(s,chemin)
    s=film_article(s,chemin)
    s=film_annonce(s,chemin)
    s=extraits(s,chemin)
    from . import entrees
    s=entrees.appliquer(s,chemin)
    from . import lectures
    s=lectures.appliquer(s,chemin)
    from . import fiches_relues
    s=fiches_relues.appliquer(s,chemin)
    s=titres(s,chemin)
    s=aligner(s,chemin)
    s=dates_redaction(s,chemin)
    s=dates_verifiees(s,chemin)
    s=fiches_relues.revision(s, chemin, _SCRIPT)
    if chemin in ('index.html','estimation-immobiliere-dijon/index.html','estimer/index.html'):
        def actualiser(m):
            fichier=medias_site.ROOT/m[1].split('?')[0][1:]
            return m[1]+hashlib.sha256(fichier.read_bytes()).hexdigest()[:12]
        s=_SOURCES.sub(actualiser,s)
    from . import partages_conseils
    s=partages_conseils.appliquer(s,chemin)
    from .optimisation import appliquer as optimiser
    from .icones import appliquer as icones_site
    from . import introductions
    s=introductions.appliquer(s,chemin)
    return medias_site.versionner_galerie(optimiser(icones_site(s), chemin))

def finaliser(root):
    root=Path(root)
    if not (root/'sitemap.xml').exists():return
    from .prestige import construire as lier_prestige
    lier_prestige(root)
    medias_site.plan_images(root)
    flux=root/'conseils/feed.xml'
    if flux.is_file():
        source=flux.read_text(encoding='utf-8')
        cible=medias_site.urls(source)
        from . import entrees
        cible=entrees.flux(cible)
        from . import fiches_relues
        cible=fiches_relues.appliquer(cible,"conseils/feed.xml")
        if cible!=source:flux.write_text(cible,encoding='utf-8')
