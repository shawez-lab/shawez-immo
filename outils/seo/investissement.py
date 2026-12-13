"""Simulateur sans requête réseau. Prix totaux médians, sans loyers préremplis."""
from html import escape
import json
from pathlib import Path

# DGFiP, livraison du 20/10/2026, ventes simples S1. Grésilles sous le seuil
# de 30, remplacement explicite par l'année complète 2025 de dijon_quartiers.
VENTES = {
    'centre-ville': (253, 131500),
    'montchapet': (242, 143500),
    'universite': (138, 115000),
    'maladiere-drapeau-clemenceau': (116, 124500),
    'chevreul-parc': (112, 127900),
    'fontaine-d-ouche-faubourg-raines-larrey-motte-giron': (108, 86850),
    'varennes-toison-d-or-joffre': (88, 148500),
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': (78, 130000),
    'gresilles': (42, 115500)
}

STYLE = """<style>
#sa-renta{border-top:1px solid var(--line);padding:36px 0}
#sa-renta p{max-width:72ch;line-height:1.6;margin:1em 0}
#sa-renta .sa-grille{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px;margin-block:26px}
#sa-renta article{display:flex;flex-direction:column;justify-content:space-between;gap:12px;padding:clamp(16px,2vw,27px);border:1px solid #d6cec3;background:#fffdf9;border-radius:4px;min-width:0}
#sa-renta h3{font-size:1.5rem;line-height:1.15;letter-spacing:-.02em}
#sa-renta label{display:block;font:500 .94rem/1.5 var(--sans, sans-serif);color:#4a3230}
#sa-renta input{margin:4px 0 8px;padding:9px 10px;width:100%;border:1px solid #90837a;border-radius:4px;font:inherit;font-size:1.06rem;min-height:44px;background:white;color:#271c17}
#sa-renta input:focus{outline:2px solid #631d31;outline-offset:1px}
#sa-renta output{display:block;color:#661c31;font-weight:600;line-height:1.5;margin:6px 0 0}
#sa-renta small{display:block;line-height:1.5;color:#664f43;margin-top:8px;font-size:.94rem}
#sa-renta .sa-source{font-size:.92rem;color:#664f43}
#sa-renta button{border:1px solid #662038;border-radius:24px;color:#662038;padding:12px 20px;min-height:46px;font:inherit}
</style>"""

SCRIPT = r"""<script>
(()=>{const s=document.querySelector('#sa-renta');
const lire=(x,def)=>{const a=x.value.trim().replace(/[ \u00a0\u202f]/g,'').replace(',','.');
if(!a)return def;
return /^[0-9]{1,9}(?:[.][0-9]{1,2})?$/.test(a)?Number(a):NaN};
const pct=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const calcul=b=>{const [p,l,f]=b.querySelectorAll('input'),prix=lire(p,0),loyer=lire(l,0),frais=lire(f,0);
const out=b.querySelector('output');
out.textContent=!(prix>0)?'Indiquez un prix positif.':!l.value.trim()?'Saisissez un loyer pour calculer le taux.':!(loyer>0)||!(frais>=0)?'Vérifiez le loyer et les frais.':'Rendement brut de '+pct.format(1200*loyer/(prix+frais))+' %'};
for(const b of s.querySelectorAll('article')){b.addEventListener('input',()=>calcul(b));calcul(b)}
s.querySelector('button').addEventListener('click',()=>{for(const x of s.querySelectorAll('input'))x.value=x.defaultValue;
for(const b of s.querySelectorAll('article'))calcul(b);s.querySelector('input').focus()});
})();
</script>"""

def simulateur():
    d=json.loads(Path(__file__).with_name('quartiers.json').read_text(encoding='utf-8'))
    cartes=[]
    for slug,(n,prix) in VENTES.items():
        nom=escape(d[slug][0])
        periode='Année 2025' if slug=='gresilles' else 'Janvier à juin 2026'
        montant=f'{prix:,}'.replace(',', ' ')
        champs=''.join(f'<label>{label}<input type="text" inputmode="decimal" value="{val}" autocomplete="off" maxlength="16" id="r-{slug}-{i}"></label>'
                       for i,(label,val) in enumerate([('Prix d’achat en €',prix), ('Loyer mensuel hors charges en €',''), ('Frais et travaux en €',0)]))
        cartes.append(f"""<article aria-labelledby="zone-{slug}"><div><h3 id="zone-{slug}"><a href="/estimation-immobiliere-dijon/{slug}/">{nom}</a></h3>
<small>{periode} · {n} ventes<br>Prix médian de {montant} €</small></div>
<div>{champs}<output for="r-{slug}-0 r-{slug}-1 r-{slug}-2" aria-live="polite"></output></div></article>""")
    return STYLE+"""<section id="sa-renta" aria-labelledby="simuler"><h2 id="simuler">Simuler un rendement par quartier</h2>
<p>Renseignez le loyer de chaque appartement et remplacez le prix médian par votre prix d’achat si vous le connaissez. Ajoutez vos frais et vos travaux. Les montants restent dans votre navigateur.</p>
<p class="sa-source">Les prix de départ portent sur les appartements de toutes tailles. Aux Grésilles, seules 16 ventes ont été retenues au premier semestre 2026. La carte utilise donc les 42 ventes de l’année 2025. Les taux calculés dépendent de vos hypothèses et ne mesurent pas la rentabilité du quartier.</p>
<noscript>Pour faire le calcul à la main, divisez douze mois de loyer hors charges par votre coût total et multipliez par cent.</noscript>
<div class="sa-grille">"""+''.join(cartes)+"""</div><button type="button">Rétablir les prix médians et effacer mes saisies</button></section>"""+SCRIPT
