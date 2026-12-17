"""Questions immobilières et orientations de contact sur les pages publiques existantes."""
from html import escape
import json
from pathlib import Path
import re
import sys

ORIENTATIONS = [
    ('Je prépare une vente maintenant', 'Indiquez-moi où se trouve le logement, sa surface et la date à laquelle vous aimeriez avoir remis les clés.', '/estimation-immobiliere-dijon/#formulaire', 'Demander un avis de valeur'),
    ('Je veux simplement connaître la valeur de mon bien', 'Vous pouvez commencer par une fourchette en ligne si les ventes disponibles le permettent. Pour un avis écrit, nous pourrons ensuite regarder les particularités du logement.', '/estimer/', 'Essayer la simulation'),
    ('J’hésite entre plusieurs agences', 'Demandez à chacune une vente comparable et une vente qu’elle écarte. Nous pouvons reprendre ensemble les écarts de prix et les prestations proposées.', '/conseils-vendeurs/choisir-agent-immobilier-dijon/', 'Comparer les méthodes'),
    ('J’ai déjà essayé de vendre seul', 'Gardez la première version de votre annonce. Si vous avez eu des visites, quelles questions sont revenues plusieurs fois ?', '/videos/offre-refusee-prix-depart/', 'Voir comment examiner une offre'),
    ('Mon bien reste en vente', 'Depuis quand est-il en ligne ? Une annonce qui donne peu de contacts et un appartement visité plusieurs fois sans offre appellent des vérifications différentes.', '/conseils-vendeurs/trois-premieres-semaines-vente/', 'Faire le point sur les premières semaines'),
    ('Je cherche à acheter', 'Précisez le trajet que vous voulez pouvoir faire au quotidien et ce qui compte dans le logement. Pour une maison, cela peut être une chambre de plain-pied ou une cuisine qui donne sur le jardin.', '/biens-a-vendre-dijon/', 'Parcourir les biens'),
    ('Je cherche un investissement', 'Pour un studio près des facultés, comparons le loyer envisageable, les charges et les travaux. Indiquez-moi aussi si vous pensez y loger un proche un jour.', '/investir-a-dijon/', 'Étudier un investissement à Dijon'),
    ('Je viens de regarder une visite vidéo', 'Indiquez-moi le titre du film ou la référence du bien et le passage que vous voulez revoir. Pour le T3 aux deux balcons, par exemple, est-ce la vue ou l’accès depuis le séjour qui vous intéresse ?', '/videos-immobilier-dijon/', 'Retrouver la visite'),
    ('Je souhaite transmettre vos coordonnées', 'Vous pouvez donner ce lien à votre proche. Il pourra me joindre directement quand il le souhaitera, sans que vous ayez à me communiquer ses coordonnées.', '/shawez-ali-agent-immobilier-dijon/', 'La page de Shawez Ali à partager'),
]
STYLE = """
.sa-reperes-dijon{color:var(--ink,#251e1a);font-family:var(--font-text);border-top:1px solid var(--line-strong);padding:clamp(28px,4vw,60px) 0;scroll-margin-top:110px;min-width:0;overflow-wrap:anywhere}
.sa-reperes-dijon [hidden]{display:none!important}.sa-reperes-dijon details{scroll-margin-top:110px;border-bottom:1px solid var(--line)}.sa-reperes-dijon h2{font:410 clamp(2rem,4vw,3.55rem)/1.07 var(--font-serif,Newsreader,Georgia,serif);letter-spacing:-.04em;text-wrap:balance;margin:0 0 15px}
.sa-reperes-dijon h2 em{color:#641e32}.sa-reperes-dijon summary{cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:14px;min-height:54px;padding:15px 3px;list-style:none;font:600 1rem/1.5 var(--font-text)}
.sa-reperes-dijon summary::-webkit-details-marker{display:none}.sa-reperes-dijon summary::after{content:"+";font:400 1.5rem/1 var(--font-text);color:#641e32}
.sa-reperes-dijon details[open]>summary::after{content:"−"}.sa-reperes-dijon .sa-theme>summary{font:435 clamp(1.43rem,2.1vw,1.98rem)/1.15 var(--font-serif,Newsreader,Georgia,serif);letter-spacing:-.025em;color:#641e32;padding:20px 3px}.sa-reperes-dijon .sa-theme>div{padding-left:clamp(10px,2.3vw,30px)}
.sa-reperes-dijon .sa-theme details:last-child{border-bottom:0}.sa-reperes-dijon .sa-theme details{border-top:1px solid var(--line);border-bottom:0}.sa-reperes-dijon .sa-answer{max-width:70ch;line-height:1.72;padding:0 4px 20px}
.sa-reperes-dijon .sa-answer p,.sa-reperes-dijon .sa-note{max-width:72ch;margin:0 0 12px;line-height:1.65;font-size:1rem}
.sa-reperes-dijon a{color:#641e32;text-decoration:underline;text-underline-offset:.2em}.sa-reperes-dijon .sa-label{font-size:.84rem;line-height:1.6;color:var(--ink-2);margin:0 0 14px}
.sa-reperes-dijon .sa-filter{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) auto;gap:12px;align-items:end;background:#f1ebe0;padding:clamp(14px,2.5vw,25px);margin:20px 0 14px}
.sa-reperes-dijon label{font:635 .91rem/1.45 var(--font-text);min-width:0}.sa-reperes-dijon :is(input,select,button){display:block;font:480 1rem/1.4 var(--font-text);border:1px solid #85766c;border-radius:3px;box-sizing:border-box;padding:10px 12px;min-height:48px;min-width:0;width:100%;margin-top:5px;color:#251e1a;background:white}
.sa-reperes-dijon button{background:#641e32;color:#faf7f1;border-color:#641e32;cursor:pointer;font-weight:625}.sa-reperes-dijon .sa-types{margin:12px 0;border-top:1px solid var(--line)}
.sa-reperes-dijon :focus-visible{outline:2px solid #641e32!important;outline-offset:3px}.sa-reperes-dijon input::placeholder{color:#685c54}
@media(max-width:900px){.sa-reperes-dijon .sa-filter{grid-template-columns:minmax(0,1fr)}}
"""
SCRIPT = """
(function(){
 const root=document.getElementById('questions-dijon');
 if(!root)return;
 const q=root.querySelector('input'),theme=root.querySelector('select'),count=root.querySelector('[role=status]');
 const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const groups=Array.from(root.querySelectorAll('.sa-theme'),node=>({node,items:Array.from(node.querySelectorAll('.sa-question'),el=>({el,search:norm(el.textContent+' '+node.firstElementChild.textContent)}))}));
 function refresh(){
  const words=norm(q.value).split(' ').filter(Boolean);
  let total=0;
  groups.forEach(({node,items},index)=>{
    let n=0;
    for(const {el,search} of items){
      const show=(!theme.value||theme.value===String(index+1))&&words.every(word=>search.includes(word));
      el.hidden=!show;
      if(show)n++;else el.open=false;
    }
    node.hidden=!n;node.open=n>0&&Boolean(words.length||theme.value);total+=n;
  });
  count.textContent=total===0?'Aucune réponse trouvée. Essayez un autre mot ou changez de thème.':total===1?'1 question trouvée':total+' questions';
 }
 root.querySelector('button').addEventListener('click',()=>{q.value='';theme.value='';root.querySelectorAll('details').forEach(el=>el.open=false);refresh();q.focus()});
 q.addEventListener('input',refresh);theme.addEventListener('change',refresh);root.querySelector('.sa-filter').hidden=false;
 function reveal(){
  const el=document.getElementById(location.hash.slice(1));
  if(!el||!root.contains(el)||!el.classList.contains('sa-question'))return;
  q.value='';theme.value='';refresh();el.closest('.sa-theme').open=true;el.open=true;
  el.scrollIntoView({block:'start'});
 }
 refresh();window.addEventListener('hashchange',reveal);reveal();
})();
"""

def lien(url, titre):
    if not re.fullmatch(r'/(?:[a-z0-9-]+/)+(?:#[a-z0-9-]+)?',url):
        raise ValueError(url)
    return '<a href="'+escape(url)+'">'+escape(titre)+'</a>'

def questions():
    groupes = json.loads(Path(__file__).with_suffix('.json').read_text(encoding='utf-8'))
    if sorted(r['numero'] for g in groupes for r in g['questions']) != list(range(1,101)):
        raise ValueError('Liste des 100 questions incomplète.')
    options = []
    contenu = []
    for num, groupe in enumerate(groupes, 1):
        theme = escape(groupe['theme'])
        options.append(f'<option value="{num}">{theme}</option>')
        contenu.append(f'<details class="sa-theme"><summary>{theme}</summary><div>')
        for r in groupe['questions']:
            contenu.append(f'<details class="sa-question" id="question-{r["numero"]:03d}"><summary>{escape(r["question"])}</summary>'
                 f'<div class="sa-answer"><p>{escape(r["texte"])}</p><p>{escape(r["exemple"])}</p>'
                 f'{lien(r["page"], r["lien"])}</div></details>')
        contenu.append('</div></details>')
    return ('''<section class="sa-reperes-dijon" id="questions-dijon" aria-labelledby="titre-questions-dijon">
<h2 id="titre-questions-dijon">Vos questions sur <em>l’immobilier à Dijon</em></h2>
<p class="sa-note">Comment estimer un trois-pièces à Montchapet ou comparer deux studios près des facultés ? Je vous propose de partir de votre situation.</p>
<div class="sa-filter" hidden role="search" aria-label="Dans les 100 questions"><label>Un mot ou un quartier<input type="search" autocomplete="off" placeholder="Montchapet, T3, DPE…" aria-controls="reponses-dijon"></label>
<label>Votre projet<select aria-controls="reponses-dijon"><option value="">Tous les thèmes</option>''' + ''.join(options) +
        '''</select></label><button type="button">Tout effacer</button></div>
<p class="sa-label" role="status" aria-live="polite">100 questions</p>
<div class="sa-types" id="reponses-dijon">''' + '\n'.join(contenu) + '''</div>
<p class="sa-label">Shawez Ali · 17 décembre 2026. Pour les prix, consultez <a href="/marche-immobilier-dijon/">les ventes et la méthode de calcul</a>. Pour votre situation, faites vérifier les conditions juridiques, fiscales ou de financement par le professionnel concerné.</p>
<a href="/contact/#votre-projet">Parler de mon projet avec Shawez</a></section>''')

def contact():
    contenu=''.join(f'<details><summary>{escape(titre)}</summary><div class="sa-answer"><p>{escape(texte)}</p>{lien(url,action)}</div></details>'
                    for titre,texte,url,action in ORIENTATIONS)
    return ('''<section id="votre-projet" class="sa-reperes-dijon" aria-labelledby="titre-projet-dijon">
<h2 id="titre-projet-dijon">Où en êtes-vous <em>dans votre projet ?</em></h2>
<p class="sa-note">Si vous souhaitez me parler d’un bien, quelques mots suffisent pour commencer. Pour une visite ou un appel, indiquez-moi vos disponibilités en semaine. Je vous confirmerai le créneau après vérification.</p>''' +
       '<div class="sa-types">'+contenu+'</div><a href="/lexique-immobilier/#questions-dijon">Consulter les questions sur l’immobilier à Dijon</a></section>')

def _placer(s,repere,nom,contenu,apres=False):
    a,b='<!-- guide-dijon-'+nom+' -->','<!-- /guide-dijon-'+nom+' -->'
    s=re.sub(re.escape(a)+r'.*?'+re.escape(b),'',s,flags=re.S)
    if s.count(repere)!=1:raise ValueError('Emplacement introuvable ou multiple pour '+nom)
    bloc=a+contenu+b
    i=s.index(repere)+(len(repere) if apres else 0)
    return s[:i]+bloc+s[i:]

def enrichir(s,chemin):
    if chemin=='lexique-immobilier/index.html':
        s=_placer(s,'<nav class="ga-index" aria-label="Accès aux définitions">','ancre','<a href="#questions-dijon">Les 100 questions immobilières</a>',True)
        s=_placer(s,'<section class="ga-section" aria-labelledby="sources">','questions',questions())
        s=_placer(s,'</body>','filtre','<script>'+SCRIPT+'</script>')
    elif chemin=='contact/index.html':
        s=_placer(s,'<figure class="map-static rv"','projets',contact())
    elif chemin=='conseils-vendeurs/index.html':
        return _placer(s,'<!-- rubriques-journal -->','renvoi','<p style="margin-top:18px"><a class="link" href="/lexique-immobilier/#questions-dijon">Chercher parmi 100 questions sur l’immobilier à Dijon</a></p>')
    else:return s
    return _placer(s,'<!-- maison-bourgogne -->' if '<!-- maison-bourgogne -->' in s else '</head>','style','<style>'+STYLE+'</style>')

def appliquer(root):
    changements=[]
    for chemin in ('lexique-immobilier/index.html','contact/index.html','conseils-vendeurs/index.html'):
        f=Path(root)/chemin
        source=f.read_text(encoding='utf-8')
        resultat=enrichir(source,chemin)
        if resultat!=source:changements.append((f,resultat))
    for f,txt in changements:f.write_text(txt,encoding='utf-8')
    return [str(f) for f,_ in changements]

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Utilisation : guide_reponses.py RACINE')
    print(len(appliquer(sys.argv[1])),'pages enrichies')
