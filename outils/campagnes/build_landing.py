#!/usr/bin/env python3
"""Pages d'atterrissage des vidéos publicitaires (bouton « En savoir plus »), demande de Shawez du 19/12/2026.

Relançable, depuis la racine du dépôt : python3 outils/campagnes/build_landing.py

- /vendre-en-60-jours/ : vidéos V1, V2, V3 (le plan de vente sur 60 jours).
- /second-avis/ : vidéos V4, V5, V6 (le bien est déjà en vente et ne part pas).

Chaque page trie avant de laisser passer : trois questions en un clic chacune. Un vendeur sérieux (propriétaire,
projet dans les 6 mois, bien en Côte-d'Or ou en Bourgogne ; ou bien déjà en vente) part vers /estimer/ avec
?origine=<la page> et ses réponses : la demande arrive dans /admin/ marquée « Pub vidéo », l'alerte le dit, et
seul un vendeur sérieux reçoit un rappel dans l'agenda (functions/_lib/campagnes.js). Les autres reçoivent une
réponse honnête et des liens utiles, sans formulaire.

Règles du site respectées : aucun chiffre d'activité de Shawez (seulement la note Google relevée dans avis.json),
« offert » et jamais « gratuit », aucune promesse de délai ni de prix, aucun honoraire affiché.
Ajouter une page : un bloc de plus dans PAGES, puis l'origine dans functions/_lib/campagnes.js.
"""
import html
import json
import os
import sys

RACINE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if __package__:
    from ..seo import entites
    from ..seo.search_reponses import MAP
else:
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from seo import entites
    from seo.search_reponses import MAP

SITE = entites.SITE
TEL = '+33767579228'
TEL_LISIBLE = '07 67 57 92 28'
WA = 'https://wa.me/33767579228'

AVIS = json.load(open(os.path.join(RACINE, 'avis.json'), encoding='utf-8'))['fiche']
NOTE = f"{AVIS['note']:.1f}".replace('.', ',')
NB_AVIS = AVIS['nombre']
LIEN_AVIS = AVIS['lien_avis']

PAGES = [
    {
        'slug': 'vendre-en-60-jours',
        'titre': 'Vendre à Dijon avec un plan de vente sur 60 jours',
        'description': 'À Dijon, je vous propose un plan écrit sur 60 jours. Du choix du prix aux visites, vous savez ce que je fais et quand on fait le point.',
        'surtitre': 'Propriétaires à Dijon et en Côte-d\'Or',
        'h1': 'Votre bien en vente,<br><em>avec un plan écrit</em> dès le premier jour.',
        'intro': "Une vente qui traîne, c'est rarement le bien : c'est un prix posé au hasard, une annonce qui ne donne pas envie, des acheteurs qu'on attend au lieu d'aller les chercher. Avant de signer quoi que ce soit, vous savez ce qui sera fait, et quand.",
        'video': 'vendre-en-60-jours',
        'publication_film': '2026-12-19T21:32:34+01:00',  # ajout du MP4, 9968856f8
        'video_alt': "Shawez Ali présente son plan de vente sur 60 jours, dans les rues de Dijon",
        'etapes_titre': 'Le plan, étape par étape',
        'etapes': [
            ('Jour 1', 'Le prix juste', "Fixé sur les ventes réellement signées autour de chez vous (données publiques DVF), pas sur une envie. C'est lui qui fait venir les acheteurs dès la première semaine."),
            ('Jour 3', 'Photos et film', "Photos professionnelles, film du bien, drone quand ça s'y prête. Une annonce qui donne envie de visiter."),
            ('Jour 7', 'Mise en ligne et acheteurs du fichier', "Diffusion de l'annonce, et appel direct des acheteurs déjà inscrits qui cherchent ce type de bien."),
            ('Jour 15', 'Visites qualifiées', "Des acheteurs triés avant de venir : budget, financement, projet. Moins de visites pour rien chez vous."),
            ('Ensuite', 'Point chaque semaine', "Vous savez ce qui se passe : visites, retours, offres. Si quelque chose bloque, on le dit et on corrige."),
        ],
        'pour': ["Vous êtes propriétaire (ou co-propriétaire) du bien.", "Vous voulez vendre dans les 6 prochains mois.", "Le bien est à Dijon, en Côte-d'Or ou en Bourgogne."],
        'pas_pour': ["Vous voulez seulement « un prix pour voir », sans projet.", "Vous cherchez à acheter ou à louer (voyez plutôt les biens à vendre)."],
        'questions': [
            {'cle': 'proprietaire', 'q': 'Vous êtes propriétaire du bien ?', 'choix': [('oui', 'Oui'), ('non', 'Non')]},
            {'cle': 'quand', 'q': 'Vous voulez vendre quand ?', 'choix': [('asap', 'Dès que possible'), ('6mois', 'Dans les 6 mois'), ('tard', 'Plus tard'), ('info', 'Je me renseigne')]},
            {'cle': 'ou', 'q': 'Où se trouve le bien ?', 'choix': [('dijon', 'Dijon et alentours'), ('cotedor', "Ailleurs en Côte-d'Or"), ('bourgogne', 'Ailleurs en Bourgogne'), ('ailleurs', 'Hors Bourgogne')]},
        ],
        'faq': [
            ("L'estimation est-elle payante ?", "Non. L'estimation en ligne et la visite d'estimation chez vous sont offertes, sans engagement."),
            ("Est-ce que je m'engage en remplissant le formulaire ?", "Non. Vous recevez une première fourchette fondée sur les ventes réelles autour de chez vous, puis Shawez vous appelle pour en parler. Vous décidez ensuite."),
            ("Vendre en 60 jours, c'est promis ?", "Personne d'honnête ne peut promettre une date. Ce qui est promis, c'est le plan : chaque étape, à sa date, et un point chaque semaine pour corriger ce qui bloque."),
            ("Qui vient chez moi ?", "Shawez Ali, agent immobilier chez GRAVELIN IMMO, à Dijon. Pas un centre d'appels, pas un sous-traitant."),
        ],
        'cta': 'Faire mon estimation (2 minutes)',
    },
    {
        'slug': 'second-avis',
        'titre': 'Bien en vente à Dijon sans offre ? Un second avis',
        'description': 'Votre bien à Dijon reçoit peu de visites ou aucune offre ? Je reprends avec vous le prix, les photos et l’annonce pour repérer ce qui bloque.',
        'surtitre': 'Votre bien est déjà en vente',
        'h1': 'Il ne se vend pas ?<br><em>Avant de baisser le prix</em>, trouvez ce qui bloque.',
        'intro': "Baisser trop vite coûte de l'argent. Ne rien changer coûte du temps. Souvent, le problème n'est pas là où on le cherche : un regard extérieur voit ce que vous ne voyez plus.",
        'video': 'second-avis',
        'publication_film': '2026-12-19T21:32:34+01:00',  # ajout du MP4, 9968856f8
        'video_alt': "Shawez Ali explique le second avis pour un bien déjà en vente à Dijon",
        'etapes_titre': 'Ce que le second avis regarde',
        'etapes': [
            ('1', 'Le prix', "Comparé aux ventes réellement signées autour de chez vous, pas aux annonces. On voit tout de suite si l'écart fait fuir les acheteurs."),
            ('2', "L'annonce et les photos", "Ce que l'acheteur voit en premier. Une annonce qui promet plus que la réalité fait venir des visites… et repartir les gens."),
            ('3', 'La présentation du bien', "Ce qui fait peur en visite (travaux apparents, pièces sombres, désordre) et ce qui se corrige sans gros budget."),
            ('4', 'Les acheteurs', "Qui visite, et pourquoi ils ne font pas d'offre. Puis les acheteurs du fichier qui cherchent ce type de bien."),
        ],
        'pour': ["Votre bien est en vente, avec une agence ou seul, et il ne part pas.", "Vous êtes propriétaire et vous voulez vraiment vendre.", "Le bien est à Dijon, en Côte-d'Or ou en Bourgogne."],
        'pas_pour': ["Votre bien n'est pas encore en vente : voyez plutôt le plan de vente sur 60 jours.", "Vous cherchez à acheter ou à louer."],
        'questions': [
            {'cle': 'statut', 'q': 'Votre bien est déjà en vente ?', 'choix': [('agence', 'Oui, avec une agence'), ('seul', 'Oui, je vends seul'), ('pas_en_vente', 'Pas encore')]},
            {'cle': 'depuis', 'q': 'Depuis combien de temps ?', 'choix': [('moins3', 'Moins de 3 mois'), ('3a6', '3 à 6 mois'), ('plus6', 'Plus de 6 mois')]},
            {'cle': 'proprietaire', 'q': 'Vous êtes propriétaire du bien ?', 'choix': [('oui', 'Oui'), ('non', 'Non')]},
        ],
        'faq': [
            ("C'est vraiment offert ?", "Oui. Le second avis est offert et sans engagement : vous repartez avec ce qui bloque et ce qu'il faudrait changer."),
            ("Je suis sous mandat avec une autre agence.", "Aucun problème : demander un avis n'engage à rien et ne rompt rien. On regarde ensemble votre situation et les dates de votre mandat, sans rien vous demander de casser."),
            ("Je vends seul, sans agence.", "Vous gardez la main et vous évitez des frais : c'est un choix qui se respecte. Si ça n'avance pas, le second avis vous dit pourquoi, et vous décidez de la suite."),
            ("Qui fait le second avis ?", "Shawez Ali, agent immobilier chez GRAVELIN IMMO, à Dijon. Il vient voir le bien lui-même."),
        ],
        'cta': 'Demander mon second avis',
    },
]

E = html.escape


def gate_js(p):
    """Le tri, côté page. Rien n'est envoyé ici : la page construit seulement le lien vers /estimer/."""
    return """
(function(){
  var P=%s, R={}, box=document.getElementById('tri'), ok=document.getElementById('tri-ok'), non=document.getElementById('tri-non'), go=document.getElementById('tri-go');
  var video=(new URLSearchParams(location.search).get('video')||'').toLowerCase();
  if(!/^v[1-6]$/.test(video)) video='';
  function etat(){
    var qs=box.querySelectorAll('.q');
    var fini=P.q.every(function(k){return R[k];});
    var res=P.verdict(R,fini);
    var stop=res&&!res.ok;
    for(var i=0;i<qs.length;i++){qs[i].hidden=i>0&&(!R[P.q[i-1]]||(stop&&!R[P.q[i]]));}
    ok.hidden=!(res&&res.ok); non.hidden=!(res&&!res.ok);
    if(res&&!res.ok){document.getElementById('tri-non-txt').innerHTML=res.txt;}
    if(res&&res.ok){
      var u=new URLSearchParams(); u.set('origine','/'+P.slug+'/');
      Object.keys(res.params).forEach(function(k){if(res.params[k])u.set(k,res.params[k]);});
      if(video)u.set('video',video);
      go.href='/estimer/?'+u.toString();
      ok.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
  }
  box.addEventListener('click',function(e){
    var b=e.target.closest('button[data-k]'); if(!b)return;
    R[b.getAttribute('data-k')]=b.getAttribute('data-v');
    var grp=b.parentNode.querySelectorAll('button');
    for(var i=0;i<grp.length;i++)grp[i].setAttribute('aria-pressed',grp[i]===b?'true':'false');
    etat();
  });
  etat();
})();
""" % (VERDICTS[p['slug']])


VERDICTS = {
    'vendre-en-60-jours': """{slug:'vendre-en-60-jours',q:['proprietaire','quand','ou'],verdict:function(R,fini){
      if(R.proprietaire==='non')return{ok:false,txt:"Ce plan de vente est réservé aux propriétaires. Si vous cherchez un bien, voyez les <a href='/biens-a-vendre-dijon/'>biens à vendre</a>. Si vous aidez un proche à vendre, faites-lui suivre cette page."};
      if(R.ou==='ailleurs')return{ok:false,txt:"Shawez travaille à Dijon, en Côte-d'Or et en Bourgogne : il ne pourra pas venir voir votre bien. Un agent de votre secteur vous servira mieux."};
      if(R.quand==='tard'||R.quand==='info')return{ok:false,txt:"Merci pour votre franchise. Tant que le projet n'est pas là, regardez les <a href='/prix-immobilier-cote-d-or/'>prix réellement signés dans votre commune</a> : c'est la meilleure base. Revenez sur cette page le jour où vous décidez de vendre."};
      if(!fini)return null;
      return{ok:true,params:{proprietaire:'oui'}};}}""",
    'second-avis': """{slug:'second-avis',q:['statut','depuis','proprietaire'],verdict:function(R,fini){
      if(R.proprietaire==='non')return{ok:false,txt:"Le second avis est réservé aux propriétaires. Si vous aidez un proche dont le bien ne se vend pas, faites-lui suivre cette page."};
      if(R.statut==='pas_en_vente')return{ok:false,txt:"Votre bien n'est pas encore en vente : le bon point de départ, c'est <a href='/vendre-en-60-jours/'>le plan de vente sur 60 jours</a>, pour bien démarrer dès le premier jour."};
      if(!fini)return null;
      return{ok:true,params:{proprietaire:'oui',statut:R.statut,depuis:R.depuis}};}}""",
}


def page(p):
    url = f"{SITE}/{p['slug']}/"
    poster = f"/assets/campagnes/{p['video']}-poster.webp"
    film = f"/assets/campagnes/{p['video']}.mp4"
    etapes = ''.join(f'<li><span class="j">{E(j)}</span><div><h3>{E(t)}</h3><p>{E(x)}</p></div></li>' for j, t, x in p['etapes'])
    pour = ''.join(f'<li>{E(x)}</li>' for x in p['pour'])
    pas_pour = ''.join(f'<li>{x}</li>' for x in [E(y).replace('biens à vendre', "<a href='/biens-a-vendre-dijon/'>biens à vendre</a>").replace('plan de vente sur 60 jours', "<a href='/vendre-en-60-jours/'>plan de vente sur 60 jours</a>") for y in p['pas_pour']])
    qs = ''
    for i, q in enumerate(p['questions']):
        btn = ''.join(f'<button type="button" data-k="{q["cle"]}" data-v="{v}" aria-pressed="false">{E(l)}</button>' for v, l in q['choix'])
        qs += f'<div class="q"{" hidden" if i else ""}><p class="ql"><span>{i + 1}/{len(p["questions"])}</span> {E(q["q"])}</p><div class="qc" role="group" aria-label="{E(q["q"])}">{btn}</div></div>'
    faq = ''.join(f'<details><summary>{E(q)}</summary><p>{E(r)}</p></details>' for q, r in p['faq'])
    personne = entites._personne()
    if MAP not in personne['sameAs']:
        personne['sameAs'].append(MAP)
    jsonld = {
        '@context': 'https://schema.org',
        '@graph': [
            {'@type': 'WebPage', '@id': url + '#page', 'url': url, 'name': p['titre'], 'description': p['description'], 'inLanguage': 'fr-FR',
             'isPartOf': {'@id': SITE + '/#site'}, 'author': {'@id': entites.PERSONNE}},
            {'@type': 'WebSite', '@id': SITE + '/#site', 'url': SITE + '/',
             'name': 'Shawez Ali — Agent immobilier à Dijon et en Bourgogne', 'inLanguage': 'fr-FR',
             'publisher': {'@id': entites.PERSONNE}},
            personne, entites._agence(),
            {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': r}} for q, r in p['faq']]},
            {'@type': 'VideoObject', 'name': p['titre'], 'description': p['video_alt'], 'thumbnailUrl': SITE + poster, 'contentUrl': SITE + film, 'uploadDate': p['publication_film']},
        ],
    }
    # « depuis » ne s'affiche pas si le bien n'est pas encore en vente (second avis)
    saut = ''
    if p['slug'] == 'second-avis':
        pass
    return f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{E(p['titre'])}</title>
<meta name="description" content="{E(p['description'])}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#FAF7F1">
<link rel="icon" href="/favicon.ico" sizes="16x16 24x24 32x32 48x48 64x64 128x128 256x256">
<link rel="icon" href="/favicon.png?v=vin" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png?v=vin">
<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/maison/icone.svg?v=vin">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Shawez Ali — Agent immobilier à Dijon et en Bourgogne">
<meta property="og:title" content="{E(p['titre'])}">
<meta property="og:description" content="{E(p['description'])}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}{poster}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="{SITE}{poster}">
<link rel="preload" href="/assets/fonts/familjen.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False)}</script>
<style>
@font-face{{font-family:'Familjen Grotesk';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/familjen.woff2) format('woff2');}}
@font-face{{font-family:'Familjen Grotesk';font-style:italic;font-weight:400 700;font-display:swap;src:url(/assets/fonts/familjen-italic.woff2) format('woff2');}}
@font-face{{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/schibsted.woff2) format('woff2');}}
:root{{--ground:#FAF7F1;--stone:#F1EBE0;--line:rgba(42,29,25,.12);--ink:#251E1A;--ink-2:#453A32;--muted:#685C54;--accent:#79293F;--accent-text:#641E32;--accent-soft:rgba(100,30,50,.10);--night:#251E1A;--gold:#EBCEAA;
--fd:'Familjen Grotesk',Arial,sans-serif;--ft:'Schibsted Grotesk',-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;}}
*,*::before,*::after{{box-sizing:border-box}}
html{{-webkit-text-size-adjust:100%;scroll-behavior:smooth}}
body{{margin:0;background:var(--ground);color:var(--ink);font-family:var(--ft);font-size:17px;line-height:1.6;-webkit-font-smoothing:antialiased}}
img,video{{display:block;max-width:100%}}
a{{color:var(--accent-text)}}
.wrap{{max-width:1120px;margin:0 auto;padding:0 clamp(18px,5vw,48px)}}
header{{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px clamp(18px,5vw,48px);border-bottom:1px solid var(--line);background:var(--ground)}}
header img{{height:26px;width:auto}}
.tel{{font-weight:600;text-decoration:none;color:var(--ink);font-size:15px;white-space:nowrap}}
.hero{{display:grid;gap:clamp(24px,4vw,56px);align-items:center;padding:clamp(28px,5vw,64px) 0}}
@media(min-width:880px){{.hero{{grid-template-columns:1.1fr .9fr}}}}
.sur{{text-transform:uppercase;letter-spacing:.12em;font-size:13px;font-weight:600;color:var(--accent-text);margin:0 0 12px}}
h1{{font-family:var(--fd);font-weight:600;font-size:clamp(34px,5.4vw,60px);line-height:1.04;letter-spacing:-.02em;margin:0 0 18px}}
h1 em,h2 em{{font-style:italic;color:var(--accent)}}
.intro{{font-size:clamp(17px,1.6vw,19px);color:var(--ink-2);max-width:40em;margin:0 0 24px}}
.note{{display:inline-flex;gap:8px;align-items:center;font-size:15px;color:var(--muted);text-decoration:none}}
.note b{{color:var(--ink)}}
.film{{position:relative;max-width:360px;margin:0 auto;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px -20px rgba(37,30,26,.45);background:#000;aspect-ratio:9/16}}
.film video{{width:100%;height:100%;object-fit:cover}}
.son{{position:absolute;right:12px;bottom:12px;border:0;border-radius:999px;padding:9px 14px;font:600 14px var(--ft);background:rgba(255,255,255,.92);color:var(--ink);cursor:pointer}}
.btn{{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 26px;border-radius:999px;background:var(--accent);color:#fff;font-weight:600;font-size:17px;text-decoration:none;border:0;cursor:pointer}}
.btn:hover{{background:#641E32}}
.btn:focus-visible,button:focus-visible{{outline:3px solid var(--accent);outline-offset:3px}}
section{{padding:clamp(36px,6vw,80px) 0;border-top:1px solid var(--line)}}
h2{{font-family:var(--fd);font-weight:600;font-size:clamp(26px,3.4vw,40px);line-height:1.1;letter-spacing:-.015em;margin:0 0 24px}}
.etapes{{list-style:none;margin:0;padding:0;display:grid;gap:14px}}
@media(min-width:880px){{.etapes{{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}}}}
.etapes li{{background:#fff;border:1px solid var(--line);border-radius:14px;padding:20px}}
.etapes .j{{display:inline-block;font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent-text);background:var(--accent-soft);padding:4px 10px;border-radius:999px}}
.etapes h3{{font-family:var(--fd);font-size:20px;margin:12px 0 6px}}
.etapes p{{margin:0;color:var(--ink-2);font-size:16px}}
.deux{{display:grid;gap:16px}}
@media(min-width:760px){{.deux{{grid-template-columns:1fr 1fr}}}}
.deux div{{border-radius:14px;padding:22px 24px;border:1px solid var(--line);background:#fff}}
.deux h3{{font-family:var(--fd);font-size:20px;margin:0 0 10px}}
.deux ul{{margin:0;padding-left:20px}}
.deux li{{margin:6px 0}}
.deux .non{{background:var(--stone)}}
#tri{{background:var(--night);color:#fff;border-radius:22px;padding:clamp(22px,4vw,44px)}}
#tri h2{{color:#fff}}
#tri h2 em{{color:var(--gold)}}
.q{{margin:0 0 22px}}
.ql{{font-family:var(--fd);font-size:20px;margin:0 0 12px}}
.ql span{{font:600 13px var(--ft);color:var(--gold);letter-spacing:.08em;margin-right:6px}}
.qc{{display:flex;flex-wrap:wrap;gap:10px}}
.qc button{{min-height:48px;padding:0 18px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;font:500 16px var(--ft);cursor:pointer}}
.qc button[aria-pressed=true]{{background:var(--gold);border-color:var(--gold);color:var(--ink);font-weight:600}}
.verdict{{border-top:1px solid rgba(255,255,255,.18);padding-top:22px;margin-top:6px}}
.verdict p{{margin:0 0 16px;color:#EFE6DB}}
.verdict a{{color:var(--gold)}}
.verdict .btn{{background:var(--gold);color:var(--ink)}}
.petit{{font-size:14px;color:#D9CCBD;margin-top:12px}}
details{{border-bottom:1px solid var(--line);padding:14px 0}}
summary{{font-weight:600;cursor:pointer;font-size:18px}}
details p{{margin:10px 0 0;color:var(--ink-2)}}
footer{{padding:36px 0 120px;font-size:14px;color:var(--muted);border-top:1px solid var(--line)}}
.barre{{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:rgba(250,247,241,.96);border-top:1px solid var(--line);display:flex;justify-content:center;z-index:5}}
.barre .btn{{width:100%;max-width:520px}}
.barre[hidden],[hidden]{{display:none!important}}
@media(min-width:880px){{.barre{{display:none}}footer{{padding-bottom:36px}}}}
@media(prefers-reduced-motion:reduce){{html{{scroll-behavior:auto}}}}
</style>
</head>
<body>
<header><a href="/" aria-label="Shawez Ali — accueil"><img src="/assets/maison/shawez-encre.svg?v=vin" alt="Shawez Ali" width="127" height="26"></a><a class="tel" href="tel:{TEL}">{TEL_LISIBLE}</a></header>
<main>
<div class="wrap">
  <div class="hero">
    <div>
      <p class="sur">{E(p['surtitre'])}</p>
      <h1>{p['h1']}</h1>
      <p class="intro">{E(p['intro'])}</p>
      <p><a class="btn" href="#tri">{E(p['cta'])} →</a></p>
      <p><a class="note" href="{E(LIEN_AVIS)}" rel="noopener" target="_blank"><b>{NOTE} / 5</b> sur Google · {NB_AVIS} avis</a></p>
    </div>
    <div class="film">
      <video id="film" src="{film}" poster="{poster}" autoplay muted loop playsinline preload="metadata" aria-label="{E(p['video_alt'])}"></video>
      <button class="son" type="button" id="son" aria-pressed="false">Activer le son</button>
    </div>
  </div>
</div>
<section><div class="wrap">
  <h2>{E(p['etapes_titre'])}</h2>
  <ol class="etapes">{etapes}</ol>
</div></section>
<section><div class="wrap deux">
  <div><h3>C'est pour vous si…</h3><ul>{pour}</ul></div>
  <div class="non"><h3>Ce n'est pas pour vous si…</h3><ul>{pas_pour}</ul></div>
</div></section>
<section><div class="wrap">
  <div id="tri">
    <h2>Trois questions, <em>un clic chacune</em>.</h2>
    {qs}
    <div class="verdict" id="tri-ok" hidden>
      <p>Parfait. Décrivez votre bien en deux minutes : vous voyez tout de suite une première fourchette, fondée sur les ventes réelles autour de chez vous, et Shawez vous appelle pour caler la visite.</p>
      <a class="btn" id="tri-go" href="/estimer/">{E(p['cta'])} →</a>
      <p class="petit">Offert, sans engagement. Seul Shawez vous recontacte, et seulement pour ce bien.</p>
    </div>
    <div class="verdict" id="tri-non" hidden><p id="tri-non-txt"></p></div>
  </div>
</div></section>
<section><div class="wrap">
  <h2>Questions fréquentes</h2>
  {faq}
</div></section>
</main>
<footer><div class="wrap">Shawez Ali, agent immobilier chez GRAVELIN IMMO, Dijon · <a href="/honoraires/">Honoraires</a> · <a href="/mentions-legales/">Mentions légales</a> · <a href="/politique-de-confidentialite/">Confidentialité</a> · <a href="{WA}" rel="noopener">WhatsApp</a></div></footer>
<div class="barre"><a class="btn" href="#tri">{E(p['cta'])} →</a></div>
<script>
{gate_js(p)}
{saut}
(function(){{var t=document.getElementById('tri'),br=document.querySelector('.barre');if('IntersectionObserver' in window&&t&&br){{new IntersectionObserver(function(e){{br.hidden=e[0].isIntersecting;}}).observe(t);}}}})();
(function(){{var v=document.getElementById('film'),b=document.getElementById('son');b.addEventListener('click',function(){{v.muted=!v.muted;if(!v.muted){{v.currentTime=0;v.play();}}b.textContent=v.muted?'Activer le son':'Couper le son';b.setAttribute('aria-pressed',String(!v.muted));}});}})();
</script>
<script>function loadScript(a){{var b=document.getElementsByTagName("head")[0],c=document.createElement("script");c.type="text/javascript",c.src="https://tracker.metricool.com/resources/be.js",c.onreadystatechange=a,c.onload=a,b.appendChild(c)}}loadScript(function(){{beTracker.t({{hash:"33710f67a0c16d7cbb94d1b2ba10e7a8"}})}});</script>
</body>
</html>
'''


if __name__ == '__main__':
    for p in PAGES:
        d = os.path.join(RACINE, p['slug'])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(page(p))
        print(f"/{p['slug']}/ construite.")
