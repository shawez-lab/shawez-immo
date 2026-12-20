"""Questions publiées dans l'encart d'estimation et dans son unique FAQPage."""
from html import escape
import json
import re

QUESTIONS = (
    ('Quel est le prix au m² à Dijon en 2026 ?',
     'Au premier semestre 2026, le prix médian à Dijon était de 2 687 €/m² pour 1 151 appartements et de 2 973 €/m² pour 156 maisons. '
     'Ces calculs portent sur les ventes simples de la base DVF géolocalisée du 20 octobre 2026.',
     ('base DVF géolocalisée', 'https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees')),
    ('Combien vaut un T3 à Dijon ?',
     'De janvier à juin 2026, les 331 appartements de trois pièces vendus à Dijon ont atteint un prix médian de 155 000 €. '
     'La moitié des ventes se situe entre 119\u202f000 et 189\u202f000 €. Pour situer votre T3, consultez les ventes de T3 de 55 à 65 m² par quartier de 2023 à 2025. Comparez ensuite les biens à surface et état proches.',
     ('consultez les ventes de T3 de 55 à 65 m² par quartier de 2023 à 2025','#t3-dijon')),
    ('Quel délai prévoir pour recevoir mon avis de valeur ?',
     'Je vous précise le délai lors de notre premier échange. Il dépend des caractéristiques du bien, des documents disponibles et de la nécessité d’une visite. '
     'Les deux minutes indiquées sur la page concernent le questionnaire. Après étude, je vous envoie mon avis écrit par e-mail.', None),
    ('L’estimation m’engage-t-elle à vendre avec vous ?',
     'Non. Je vous remets un avis de valeur offert, sans engagement. Vous décidez ensuite si vous souhaitez vendre et à qui confier la vente.',None),
    ('Que dois-je préparer avant la visite ?',
     'Indiquez-moi la surface, le nombre de pièces et les travaux récents. Si vous les avez, gardez le diagnostic de performance énergétique et le plan à portée de main. '
     'En copropriété, les charges et les travaux votés aident à comparer deux appartements.',None),
    ('Une estimation en ligne est-elle fiable ?',
     'Le simulateur peut proposer une fourchette si les ventes autour de votre adresse sont assez nombreuses et comparables. '
     'Il ne connaît pas la lumière d’un séjour, la vue ou l’état de la toiture. Je vérifie ces points avant de fixer un prix avec vous.',
     ('Le simulateur','/estimer/')),
    ('Pourquoi le simulateur ne me donne-t-il pas de prix ?',
     'Certaines adresses ou certains biens ont trop peu de ventes comparables. Dans ce cas, vous pouvez demander une étude à partir de votre dossier. '
     'Les six étapes du simulateur sont suivies d’un écran de contact avant le résultat.',
     ('demander une étude','#formulaire')),
    ('Faut-il toujours prévoir une visite ?',
     'Les modalités dépendent du bien et des informations disponibles. Une visite permet d’examiner son état, sa lumière et les travaux éventuels. Contactez-moi pour en discuter.',None),
    ('Comment faire estimer un local ou un commerce ?',
     'Choisissez « Local ou commerce » dans le formulaire. Précisez si votre projet concerne les murs, le fonds de commerce ou les deux. '
     'Les ventes de logements présentées ici ne servent pas à chiffrer un fonds.',
     ('fonds de commerce','/vendre-commerce-dijon/')),
)

def appliquer(s):
    if '<div class="faq">' not in s or 'id="r-estimation"' not in s:
        return s
    def contenu(q, a, lien):
        corps=escape(a)
        if lien:
            mot, url=lien
            if mot not in a:
                raise ValueError('Texte de lien absent')
            corps=corps.replace(escape(mot), '<a class="link" href="'+escape(url)+'">'+escape(mot)+'</a>',1)
        return '<details><summary>'+escape(q)+'</summary><div class="a"><p>'+corps+'</p></div></details>'
    bloc='\n        '.join(contenu(*question) for question in QUESTIONS)
    avant, apres=s.split('<div class="faq">',1)
    fin=re.match(r'(?:\s*<details>.*?</details>)+(?=\s*</div>)',apres,re.S)
    if not fin:
        raise ValueError('Structure de la FAQ de Dijon à vérifier')
    if 'id="faq"' not in avant:
        avant+='<h2 id="faq">Vos questions sur l’estimation</h2>\n      '
    s=avant+'<div class="faq">'+bloc+apres[fin.end():]
    def donnees(m):
        d=json.loads(m[1])
        faq=next((x for x in d.get('@graph',[]) if x.get('@type')=='FAQPage'),None)
        if not faq:
            return m[0]
        faq['mainEntity']=[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}}
                           for q,a,_ in QUESTIONS]
        return '<script type="application/ld+json">'+json.dumps(d,ensure_ascii=False).replace('</','<\\/')+'</script>'
    return re.sub(r'<script type="application/ld\+json">(.*?)</script>',donnees,s,flags=re.S)
