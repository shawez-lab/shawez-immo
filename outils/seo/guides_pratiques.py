"""Guides pratiques rédigés le 13 décembre 2026. Horodatage éditorial fixe."""
import json
import re
from html import escape
from pathlib import Path
if __package__:
    from . import guides_achat as base
else:
    import guides_achat as base

DATE = '2026-12-13T11:07:30+01:00'
SP = 'https://www.service-public.gouv.fr/particuliers/vosdroits/'
DROIT = ('https://cdad-cotedor.justice.fr/les-points-justice/', 'Trouver un point-justice en Côte-d’Or')
PRIX = ('/prix-immobilier-dijon/#ventes-semestre', 'Consulter les ventes à Dijon')
ESTIM = ('/estimation-immobiliere-dijon/', 'Estimer un logement à Dijon')
ANIL = 'https://www.anil.org/outil-mise-en-location-simulation-investissement-immobilier-rendement/'
DVF = 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees'
GUIDES = {
'investir-a-dijon': (
    'Investir à Dijon | Rendement locatif par quartier',
    'Comparez les prix de vente des appartements dans neuf quartiers de Dijon et simulez le rendement brut avec votre loyer et vos frais.',
    'Investir à Dijon',
    'Au premier semestre 2026, le prix médian d’un appartement vendu à Dijon atteint <strong>130 000 €</strong> sur 1 151 ventes retenues dans les <a href="'+DVF+'">données DVF</a>. Pour calculer un rendement brut, il manque une information que les actes de vente ne donnent pas : le loyer hors charges.',
    'Quel loyer retenir ?',
    'Pour un logement occupé, relevez le loyer hors charges sur le bail à jour et la dernière quittance. Pour un logement vide, comparez des appartements de même surface, dans le même secteur et avec le même équipement.',
    [
        ('choix','Comparer deux appartements', 'À Montchapet et dans le secteur Maladière, Drapeau et Clemenceau, la surface médiane des deux-pièces vendus de janvier à juin 2026 est identique : 45,5 m². Le prix médian atteint 130 650 € pour les 62 ventes de Montchapet et 122 500 € pour les 30 ventes du second secteur. Le montant des travaux peut changer la comparaison.',1),
        ('calcul','Du loyer au rendement brut', 'Multipliez le loyer mensuel hors charges par douze. Divisez ce total par le coût du projet, puis multipliez par cent. Le coût inclut le prix, les frais d’acquisition et les travaux que vous indiquez. Ne comptez chaque dépense qu’une fois.',0),
        ('charges','Ce que le taux brut laisse de côté', 'Le calcul suppose douze mois loués. Il ne déduit ni la taxe foncière, ni les frais de gestion, ni les charges non récupérables, les intérêts ou la fiscalité. Vérifiez le dernier décompte de copropriété et les travaux votés avant de comparer deux projets.',0)
    ],
    [(ANIL,'Approfondir la simulation avec l’ANIL'),(DVF,'Consulter les données de vente de la DGFiP')], [('/estimation-loyer-dijon/','Estimer un loyer'),('/frais-acquisition-dijon/','Calculer les frais d’acquisition'),PRIX,ESTIM]),
'frais-acquisition-dijon': (
    'Frais d’acquisition à Dijon | Simuler son budget',
    'Comment estimer les frais d’un achat en Côte-d’Or ? Choix du département, nature du bien et dépenses à ajouter au prix de vente.',
    'Frais d’acquisition à Dijon',
    'Les frais dits « de notaire » réunissent les impôts et taxes, les débours engagés pour les formalités et la rémunération du notaire. Leur montant dépend notamment du bien acheté et de sa localisation.',
    'Quel montant saisir ?',
    'Pour un appartement ancien à Dijon, choisissez la Côte-d’Or (21), puis renseignez le prix d’achat convenu. Si une cave est comprise dans ce prix, ne l’ajoutez pas une seconde fois.',
    [
        ('simuler','Deux appartements au même prix', 'Un appartement ancien à Montchapet et un logement neuf dans la même rue peuvent entraîner des frais différents. Faites une simulation par bien. En cas de doute sur la catégorie du logement, faites-la préciser par le notaire.',0),
        ('budget','Du prix affiché au budget total', 'Sur une feuille, séparez le prix, les frais d’acquisition estimés, les frais éventuels du prêt et les travaux prévus. Vérifiez ce que chaque devis inclut avant de faire la somme. Le notaire peut établir un décompte adapté au dossier.',1)
    ],
    [('https://www.anil.org/outils/outils-de-calcul/frais-dacquisition-dits-frais-de-notaire/', 'Simuler les frais avec l’ANIL'),
     ('https://www.economie.gouv.fr/particuliers/gerer-mon-argent/investir-dans-limmobilier/achat-dun-bien-immobilier-quels-frais-de-notaire-devez-vous-payer','Comprendre les frais avec le ministère de l’Économie')],
    [('/acheter-a-dijon/','Préparer un achat à Dijon'),PRIX]),
'plus-value-immobiliere-dijon': (
    'Plus-value immobilière à Dijon | Préparer le calcul',
    'Résidence principale, bien loué, travaux et emprunt en cours à Dijon. Les documents pour simuler une plus-value avec les Notaires de France.',
    'Plus-value immobilière à Dijon',
    'Pour un particulier, le calcul part de la différence entre le prix de cession et le prix d’acquisition, corrigés selon les règles fiscales. La vente de la résidence principale habituelle et effective est en principe exonérée.',
    'Quel prix retenir ?',
    'Pour un appartement acheté dans le centre de Dijon, retrouvez le prix figurant dans votre acte. La médiane actuelle du quartier ne le remplace pas.',
    [
        ('usage','Le logement a changé d’usage', 'Si vous avez déménagé ou loué le logement avant sa vente, notez les dates de départ, de location et de mise en vente. Elles permettront au notaire de vérifier les conditions d’une exonération éventuelle.',1),
        ('justificatifs','Quels documents préparer ?', 'Réunissez l’acte d’achat, le projet de vente et les factures détaillées des entreprises. Tous les travaux ne sont pas retenus. Gardez à part le décompte du prêt restant à rembourser. Il sert à évaluer la somme que vous conserverez après la vente.',0)
    ],
    [('https://plus-values.notaires.fr/','Simuler une plus-value avec les Notaires de France'),
     (SP+'F10864','Lire les règles de calcul sur Service Public')], [PRIX,ESTIM]),
'viager-dijon': (
    'Viager à Dijon | Occupation, bouquet et rente',
    'Différencier viager libre et occupé à Dijon. Vérifier le droit d’usage, la répartition des travaux en copropriété et la révision de la rente.',
    'Vendre en viager à Dijon',
    'En viager, l’acquéreur verse une rente périodique au vendeur sa vie durant. Un capital initial, le bouquet, peut être versé à la signature. Il est facultatif. Le montant total versé reste inconnu au départ.',
    'La question à poser en premier',
    'Qui pourra habiter le logement, et qui pourra le louer ? La réponse dépend du droit conservé par le vendeur dans l’acte.',
    [
        ('occupation','Libre ou occupé ?', 'En viager libre, l’acquéreur peut habiter le logement ou le louer dès la vente. En viager occupé, un droit d’usage et d’habitation permet au vendeur d’y vivre. Un usufruit lui permet aussi de le louer et de percevoir les loyers.',0),
        ('copropriete','Si la toiture doit être refaite', 'Pour un appartement en copropriété à Dijon, apportez les derniers procès-verbaux d’assemblée générale. Demandez au notaire de préciser dans l’acte qui supportera les travaux et les charges. Faites également expliquer le calendrier de versement et les modalités de révision de la rente.',1)
    ],
    [(SP+'F2762','Consulter le guide du viager sur Service Public'),DROIT],
    [ESTIM,('/lexique-immobilier/','Consulter le lexique immobilier')]),
'vente-divorce-dijon': (
    'Vente et divorce à Dijon | Logement et prêt commun',
    'En cas de divorce à Dijon, distinguer la valeur du logement, le remboursement du prêt et le partage. Les documents à réunir et les contacts publics.',
    'Vente et divorce à Dijon',
    'Le divorce ne met pas fin au prêt souscrit ensemble. Pour préparer la vente du logement, distinguez sa valeur sur le marché, la dette auprès de la banque et les droits de chacun dans le partage.',
    'Un dossier commun',
    'Rassemblez l’acte de propriété, le contrat de prêt, un décompte bancaire récent et une estimation datée du logement. Pour une maison avec garage, précisez si les deux sont compris dans l’estimation.',
    [
        ('banque','Que reste-t-il à rembourser ?', 'Demandez à la banque un décompte à la date envisagée pour la vente. Si l’un des époux envisage de garder le logement, un accord entre époux ne suffit pas à libérer l’autre du prêt. La désolidarisation nécessite l’accord du prêteur.',0),
        ('partage','Quelle somme pour chacun ?', 'Le prix de vente à lui seul ne permet pas de répondre. Le régime matrimonial, les biens, les dettes et les comptes entre les époux interviennent dans la liquidation. Faites examiner ces éléments par votre notaire et votre avocat avant de retenir un montant pour un nouvel achat.',1)
    ],
    [(SP+'F548','Vérifier le sort du prêt commun sur Service Public'),
     (SP+'F36328','Comprendre le partage des biens sur Service Public'),DROIT], [ESTIM,PRIX])
}

def pages(root):
    modele=base.pages(root)['acheter-a-dijon/index.html']
    result={}
    a=base.l
    for slug,(titre,desc,h1,intro,question,conseil,sections,sources,liens) in GUIDES.items():
        url=base.SITE+'/'+slug+'/'
        s=modele.replace('data-route="/acheter-a-dijon"',f'data-route="/{slug}"')
        s=s.replace(base.SITE+'/acheter-a-dijon/',url)
        s=re.sub(r'<title>.*?</title>',lambda m:'<title>'+escape(titre)+'</title>',s,count=1)
        for cle,val in [('description',desc),('og:title',titre),('og:description',desc),('twitter:title',titre),('twitter:description',desc)]:
            s=re.sub(r'(<meta (?:name|property)="'+re.escape(cle)+r'" content=")[^"]*(")',lambda m:m[1]+escape(val)+m[2],s,count=1)
        g=json.loads(base.LD.search(s)[1])
        for node in g['@graph']:
            kind=node['@type']
            if kind in ('WebPage','Article'):
                node.update(name=titre if kind=='WebPage' else h1,description=desc,datePublished=DATE,dateModified=DATE)
            if kind=='Article':
                node.update(headline=h1,citation=[u for u,_ in sources])
            if kind=='BreadcrumbList':
                node['itemListElement'][-1].update(item=url,name=h1)
        ld=json.dumps(g,ensure_ascii=False).replace('</','<\\/')
        s=base.LD.sub(lambda m:'<script type="application/ld+json">'+ld+'</script>',s,count=1)
        body=''.join(base.partie(k,t,'<p>'+p+'</p>'+a(*sources[i])) for k,t,p,i in sections)
        if slug=='investir-a-dijon':
            if __package__:
                from .investissement import simulateur
            else:
                from investissement import simulateur
            body=simulateur()+body
        if len(sources)>2:
            body+=base.partie('dijon','Où poser vos questions à Dijon ?',a(*DROIT))
        nav=''.join(a(*l) for l in liens)
        main=f'''<main id="main"><section class="route sa-guide" data-route="/{slug}" id="r-{slug}">
<div class="page-head shell"><ol class="crumb" aria-label="Fil d’Ariane"><li><a href="/">Accueil</a></li><li aria-current="page">{h1}</li></ol>
<div class="ga-ouverture"><div><p class="label">Guide pratique · Dijon</p><h1 class="display">{h1}</h1>
<p class="ga-intro">{intro}</p>
<div class="ga-signature"><img src="/assets/biens/shawez-ali-96.webp" width="48" height="48" alt="Shawez Ali" decoding="async"><div>Par {a(base.PROFIL,'Shawez Ali')}, agent immobilier<time datetime="{DATE}">Publié le 13 décembre 2026</time></div></div></div>
<aside class="ga-index"><h2>{question}</h2><p>{conseil}</p>{a(*sources[0])}</aside></div></div>
<div class="shell">{body}<div class="ga-liens">{nav}</div></div></section></main>'''
        s=re.sub(r'<main id="main">.*?</main>',lambda m:main,s,count=1,flags=re.S)
        if s.count('href="'+url+'"')<3 or f'id="r-{slug}"' not in s or len(titre)>=60 or len(desc)>=155:
            raise ValueError('Gabarit du guide à vérifier '+slug)
        result[slug+'/index.html']=s
    if __package__:
        from . import dpe_2027, marche
    else:
        import dpe_2027, marche
    result[marche.SLUG+'/index.html'] = marche.produire(root, modele, base)
    result[dpe_2027.SLUG+'/index.html'] = dpe_2027.produire(root, modele, base)
    return result


def construire(root):
    for relatif, source in pages(root).items():
        cible = Path(root) / relatif
        if not cible.is_file() or source != cible.read_text(encoding="utf-8"):
            cible.parent.mkdir(parents=True, exist_ok=True)
            cible.write_text(source, encoding="utf-8")
