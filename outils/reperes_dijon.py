"""Deux pages de destination. Même source DVF pour la grille et les comparaisons."""
import json
import re
from html import escape
from preuve_estimation import VENTES
from seo.piliers_spec import ACCUEIL_DIJON, JOINDRE_DIJON
from seo.search_reponses import MAP
import comparaisons_dijon as local

SERVICE = "https://shawez-immo.com/agent-immobilier-dijon/"
AGENT = """<div id="choix-dijon">
<p class="lede">Selon les données publiques DVF, dans le centre de Dijon, deux appartements vendus le même mois avaient 12&nbsp;m² de différence et seulement 3&#8239;100&nbsp;€ d’écart. <a href="#vente-centre-dijon">Comment choisir celui qui ressemble au vôtre&nbsp;?</a></p>
<nav aria-label="Avant de choisir votre agent"><a href="#secteurs-agent">Les 9 quartiers</a><a href="/estimation-immobiliere-dijon/#prix-dijon-direct">Prix des appartements (DVF)</a><a href="/estimation-immobiliere-dijon/#maisons-dijon">Prix des maisons (DVF)</a><a href="/avis/">Avis clients</a><a href="/honoraires/">Honoraires</a><a href="/conseils-vendeurs/choisir-agent-immobilier-dijon/#7-dix-questions-a-poser">Dix questions à poser</a></nav>__AVIS__</div>"""
STYLE_AGENT = """<style id="style-choix-dijon">
#choix-dijon a{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.22em}
#choix-dijon nav{display:flex;flex-wrap:wrap;gap:0 1.25rem;align-items:center;margin-top:.65rem}
#choix-dijon nav a{display:inline-flex;align-items:center;min-height:44px;font-size:.97rem;font-weight:600;color:inherit}
#choix-dijon a:focus-visible{outline:2px solid currentColor;outline-offset:3px}
#vente-centre-dijon{scroll-margin-top:110px}
""" + local.STYLE + """
</style>"""
STYLE_EST = """<style id="style-reperes-dijon">
#prix-dijon-direct{margin:1.25rem 0 1rem;max-width:39rem;border-block:1px solid #ffffff61;color:#fff6eb;scroll-margin-top:100px}
#prix-dijon-direct summary{cursor:pointer;padding:1rem 0;font:600 1.04rem/1.4 var(--font-text);color:#fff}
#prix-dijon-direct summary small{display:block;font-size:.88rem;font-weight:400;color:#ffe1c5;margin-top:.18rem}
#prix-dijon-direct .rd-champs{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-bottom:14px}
#prix-dijon-direct label{display:grid;gap:5px;min-width:0;font-size:.9rem;color:inherit}
#prix-dijon-direct :is(input,select){color:#301822;background:#fffaf4;padding:.6rem .72rem;width:100%;min-width:0;border:1px solid #d8bdb0;font:500 1rem/1.25 var(--font-text);min-height:46px;border-radius:5px}
#prix-dijon-direct :focus-visible{outline:2px solid currentColor;outline-offset:3px}
#prix-dijon-direct :is(input,select):focus-visible{outline-color:white}
#prix-dijon-direct .rd-note,#prix-dijon-direct .rd-note a{color:inherit;font-size:.9rem;line-height:1.5}
#prix-dijon-direct .rd-note{margin:.8rem 0 1rem}
.rd-note a,.rd-resultat a{text-decoration:underline;text-underline-offset:3px}
.rd-resultat:not(:empty){background:#fbf2e7;padding:clamp(14px,2vw,22px);border-left:3px solid #ae774b;color:#3d2227;font-size:.96rem;line-height:1.5;text-align:left}
.rd-resultat strong{display:block;font:550 clamp(1.55rem,2.25vw,2rem)/1.15 var(--font-serif);font-variant-numeric:tabular-nums;margin:.35rem 0;color:#641e32}
.rd-resultat small{display:block;margin-top:.55rem;font-size:.86rem;line-height:1.5}
.rd-resultat a{color:#641e32}
#rd-formulaire:not(:empty){margin-bottom:1.25rem}
#prix-dijon-direct [hidden]{display:none!important}
#prix-dijon-direct .rd-champs>*{min-width:0}
#prix-dijon-direct label{align-content:end;grid-template-columns:minmax(0,1fr)}
#prix-dijon-direct select{max-width:100%;text-overflow:ellipsis}
#prix-dijon-direct .rd-resultat{overflow-wrap:anywhere}
#prix-dijon-direct .rd-resultat+.rd-resultat:not(:empty){margin-top:.6rem}
#prix-dijon-direct .rd-resultat a{display:inline-block;margin:.5em .9em 0 0}
#prix-dijon-direct .rd-resultat small{line-height:1.45}
#prix-dijon-direct .rd-note a{display:inline-block}
#prix-dijon-direct summary::marker{color:#f2ccab}
@media(max-width:380px){#prix-dijon-direct .rd-champs{grid-template-columns:1fr}}
</style>"""
PANEL = """<span id="maisons-dijon" style="display:block;scroll-margin-top:100px"></span><details id="prix-dijon-direct" hidden>
<summary>Comparer les ventes à Dijon<small>Appartement ou maison · 9 quartiers · sans coordonnées</small></summary>
<div class="rd-champs">
<label for="rd-type">Type de bien<select id="rd-type"><option value="Appartement">Appartement</option><option value="Maison">Maison</option></select></label>
<label for="rd-secteur">Quartier<select id="rd-secteur"><option value="dijon">Tout Dijon</option>__SECTEURS__</select></label>
<label for="rd-pieces">Pièces principales<select id="rd-pieces"><option value="1">Studio / 1 pièce</option><option value="2">2 pièces</option><option value="3" selected>3 pièces</option><option value="4">4 pièces</option><option value="5">5 pièces et plus</option></select></label>
<label id="rd-taille" for="rd-surface">Surface en m²<input id="rd-surface" type="number" value="60" min="1" max="2000" step="any" inputmode="decimal" autocomplete="off"></label>
</div>
<div class="rd-resultat" id="rd-direct" role="status" aria-atomic="true"></div>
<div class="rd-resultat" id="rd-local" role="status" aria-atomic="true"></div>
<p class="rd-note">Ventes DVF de janvier à juin 2026. Le prix médian partage les ventes en deux moitiés. Il ne suffit pas pour estimer votre bien. <a href="#ventes-comparables-dijon">Voir les 12 tranches d’appartements</a> · <a href="/contact/#rdv">Demander une visite d’estimation</a></p>
</details>"""
FORM = '<div class="rd-resultat" id="rd-formulaire" role="status" aria-atomic="true"></div>'
SCRIPT = r"""<script id="repere-appartements">
(function(){
  'use strict';
  const el = id => document.getElementById(id);
  const panel = el('prix-dijon-direct');
  if (!panel) return;
  const ventes = __VENTES__;
  const euros = n => n.toLocaleString('fr-FR') + ' €';
  function render(zone, pieces, surface, dansFormulaire) {
    zone.replaceChildren();
    const ajouter = (tag, text, lien) => {
      const n = document.createElement(tag);
      n.textContent = text;
      if (lien) n.href = lien;
      zone.append(n);
    };
    if (!Number.isFinite(surface) || surface < 1 || surface > 2000) {
      if (!dansFormulaire) ajouter('span','Indiquez la surface de votre appartement en m².');
      return;
    }
    const ligne = ventes.find(([p, bas]) => p === pieces && surface >= bas && surface < bas + 10);
    if (!ligne) {
      ajouter('span','Aucun groupe publié pour cette surface et ce nombre de pièces. ');
      ajouter('a','Voir les prix par quartier', '#quartiers');
      return;
    }
    const [p, bas, total, q1, med, q3] = ligne;
    ajouter('span',total + ' ventes à Dijon · ' + (p===1 ? '1 pièce' : p + ' pièces') + ' · de ' + bas + ' à moins de ' + (bas + 10) + ' m²');
    ajouter('strong','Prix médian ' + euros(med));
    ajouter('span','La moitié centrale des prix se situe entre ' + euros(q1) + ' et ' + euros(q3) + '.');
    if (p===3 && surface>=59 && surface<61) {
      ajouter('small','À 60 m², on change de tranche. Comparez aussi les ventes de la tranche voisine avant de fixer un prix.');
    }
    if (dansFormulaire) {
      ajouter('small','Ventes DVF de janvier à juin 2026. Ce repère ne tient pas compte de l’état du bien ni de son adresse.');
      ajouter('a','Comparer les tranches de surface','#ventes-comparables-dijon');
    }
  }
  const secteurs = __COMPARAISONS__;
  const parPieces = (zone, id, type, piece) => {
    const secteur = secteurs[id];
    const stats = secteur[type][piece];
    const titre = type + ' · ' + (piece === '5' ? '5 pièces et plus' : piece + (piece === '1' ? ' pièce' : ' pièces'));
    const ligne = (tag, texte, url) => {
      const n = document.createElement(tag);
      n.textContent = texte;
      if (url) n.href = url;
      zone.append(n);
    };
    ligne('span', secteur.nom + ' · ' + titre + ' · toutes surfaces');
    if (stats.length === 1) {
      ligne('small','Moins de 30 ventes dans ce groupe. Je ne publie pas de médiane sur un si petit échantillon.');
      if (type === 'Maison' && id === 'dijon') {
        ligne('small','À Dijon, seules les maisons de 4 pièces et celles de 5 pièces ou plus atteignent ce seuil.');
      }
    } else {
      const [n, mediane, surface] = stats;
      ligne('strong', 'Prix médian ' + euros(mediane));
      ligne('span', n + ' ventes · surface médiane de ' + surface + ' m².');
    }
    if (id !== 'dijon') {
      const ville = secteurs.dijon[type][piece];
      if (ville.length > 1 && type === 'Appartement' && piece !== '5') {
        ligne('small', 'À Dijon, toutes surfaces confondues pour ce nombre de pièces, la médiane est de ' +
              euros(ville[1]) + ' sur ' + ville[0] + ' ventes (' + ville[2] + ' m² de surface médiane).');
      }
      ligne('a','Voir le quartier','/estimation-immobiliere-dijon/' + id + '/');
      if (id === 'montchapet' && type === 'Appartement' && piece === '3') {
        ligne('a','Fiche T3 de Montchapet (PDF)','/assets/observatoire-dijon/montchapet-t3-2026.pdf');
      }
    } else if (type === 'Maison') {
      ligne('small','Pour comparer deux maisons, vérifiez aussi le terrain, les dépendances et les travaux à prévoir.');
    }
  };
  const direct = () => {
    const type = el('rd-type').value;
    const piece = el('rd-pieces').value;
    const cle = el('rd-secteur').value;
    const principal = el('rd-direct'), local = el('rd-local');
    principal.replaceChildren();
    local.replaceChildren();
    const parSurface = type === 'Appartement' && piece !== '5';
    el('rd-taille').hidden = !parSurface;
    if (parSurface) render(principal, Number(piece), el('rd-surface').valueAsNumber, false);
    else parPieces(principal, 'dijon', type, piece);
    if (cle !== 'dijon') parPieces(local, cle, type, piece);
  };
  panel.addEventListener('input', direct);
  panel.addEventListener('change', direct);
  direct();
  panel.hidden = false;
  function ouvrirComparaison() {
    if (window.location.hash === '#prix-dijon-direct') panel.open = true;
    if (window.location.hash === '#maisons-dijon') {
      el('rd-type').value = 'Maison';
      el('rd-pieces').value = '4';
      el('rd-secteur').value = 'dijon';
      panel.open = true;
      direct();
    }
  }
  ouvrirComparaison();
  window.addEventListener('hashchange', ouvrirComparaison);
  window.addEventListener('pageshow', direct);
  const form = el('est-form'), zone = el('rd-formulaire');
  if (!form || !zone) return;
  function actualiser() {
    const commune = el('f-commune').value.trim().replace(/\s+/g,' ');
    const appartement = el('f-type').querySelector('[data-v="Appartement"][aria-pressed="true"]');
    const pieces = {'Studio / 1 pièce':1,'2 pièces':2,'3 pièces':3,'4 pièces':4}[el('f-pieces').value];
    if (!appartement || !/^(?:dijon(?: 21000)?|21000(?: dijon)?|dijon \(21000\))$/i.test(commune) || !pieces) {
      zone.replaceChildren();
      return;
    }
    render(zone, pieces, el('f-surface').valueAsNumber, true);
  }
  for (const id of ['f-commune','f-pieces','f-surface']) {
    for (const evt of ['input','change']) el(id).addEventListener(evt,actualiser);
  }
  el('f-type').addEventListener('click',actualiser);
  form.addEventListener('reset',()=>setTimeout(actualiser,0));
  window.addEventListener('pageshow',actualiser);
  actualiser();
})();
</script>"""


def insertion(s, cle, contenu, avant):
    debut, fin = f'<!-- {cle} -->', f'<!-- /{cle} -->'
    s = re.sub(re.escape(debut) + '.*?' + re.escape(fin), '', s, flags=re.S)
    if s.count(avant) != 1:
        raise ValueError('Vérifier le repère de montage ' + cle)
    return s.replace(avant, debut + contenu + fin + avant, 1)


def description(s, texte):
    def decrire(m):
        doc = json.loads(m[2])
        for page in doc.get('@graph', []):
            if page.get('@type') == 'WebPage':
                page['description'] = texte
                if page.get('@id') == SERVICE + '#page' and any(
                    item.get('@id') == SERVICE + '#service' for item in doc['@graph']
                ):
                    page['mainEntity'] = {'@id': SERVICE + '#service'}
        return m[1] + json.dumps(doc,ensure_ascii=False).replace('</','<\\/') + m[3]
    s = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', decrire, s, flags=re.S)
    return re.sub(r'(<meta (?:name="(?:twitter:)?description"|property="og:description") content=")[^"]*(")',
                  lambda m: m[1] + escape(texte, quote=True) + m[2], s)


def estimation(s, root=local.ROOT):
    panneau, script = local.interface(root, PANEL, SCRIPT)
    s = reperes_visite(s)
    if len(VENTES) != 12 or sum(x[2] for x in VENTES) != 927:
        raise ValueError("Vérifier la période et les tranches de ventes de Dijon.")
    s = description(s, 'Estimation immobilière à Dijon. Comparez les ventes de maisons et d’appartements dans 9 quartiers, sans coordonnées. Demandez votre avis de valeur offert.')
    s = insertion(s,'reperes-style',STYLE_EST,'<!-- maison-bourgogne -->')
    s = insertion(s,'reperes-direct',panneau,'<p class="est-explication">')
    s = insertion(s,'reperes-formulaire',FORM,'<div class="form-nav" style="flex-wrap:wrap;gap:12px"><button type="button" class="btn btn-text" id="est-court"')
    return insertion(s,'reperes-script', script.replace('__VENTES__',json.dumps(VENTES)), '</body>')


def agent(s, root):
    s = accueil_agent(s)
    s = insertion(s, 'secteurs-ventes-dijon', local.territoires(root), '<p><strong>La métropole</strong>')
    s = s.replace("Je m'appelle Shawez Ali. Je suis agent immobilier, avec le statut d'agent commercial en immobilier, rattaché à l'agence GRAVELIN IMMO (30 rue Bannelier, 21000 Dijon), titulaire de la carte professionnelle. Les mandats sont signés au nom de l'agence ; moi, je suis votre interlocuteur du premier appel jusqu'à la signature chez le notaire.",
                  "Je suis Shawez Ali, agent immobilier chez GRAVELIN IMMO, au 30 rue Bannelier à Dijon. L’agence détient la carte professionnelle et les mandats sont signés en son nom. Je reste votre interlocuteur du premier appel à la signature chez le notaire.")
    s = description(s, 'Agent immobilier à Dijon chez GRAVELIN IMMO, Shawez Ali vous aide à comparer les ventes de votre quartier. Avis clients, honoraires et estimation offerte.')
    s = s.replace('<p class="label">Agent immobilier à Dijon</p>', '<p class="label">30 rue Bannelier · GRAVELIN IMMO</p>', 1)
    s = s.replace('Agent immobilier à Dijon&nbsp;: <em>un seul interlocuteur, toute une équipe.</em></h1>', 'Agent immobilier <em>à Dijon</em></h1>', 1)
    s = re.sub(r' *<p class="lede">Je suis Shawez Ali, agent immobilier chez GRAVELIN IMMO à Dijon[.] Pourquoi filmer.*?</p>', '', s, count=1, flags=re.S)
    s = insertion(s,'choix-local',AGENT.replace('__AVIS__', local.preuve_maps(root, LIEN_FICHE)),'<!-- acquisition-estimation -->')
    s = insertion(s,'choix-style',STYLE_AGENT,'<!-- maison-bourgogne -->')
    semaine = '<h2 id="qui-je-suis">'
    s = insertion(s, 'exemple-visite', '<p>En visite, «&nbsp;à deux pas de Notre-Dame&nbsp;» mérite une vérification. <a href="/videos-immobilier-dijon/#visites-courtes">J’ai chronométré le trajet à pied</a> depuis l’église jusqu’à la porte d’un appartement.</p>', semaine)
    jour = json.loads((root/'outils/seo/modifications-significatives.json').read_text())['/agent-immobilier-dijon/']
    annee, mois, numero = map(int, jour.split('-'))
    mois_fr = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split()
    s = re.sub(r'<span>Mis à jour le [^<]+</span>', f'<span>Mis à jour le {numero} {mois_fr[mois-1]} {annee}</span>', s, count=1)
    return s

LIEN_FICHE = f'<a href="{escape(MAP, quote=True)}" style="color:inherit;text-decoration:underline;text-underline-offset:.2em">Voir la fiche de Shawez Ali sur Google Maps</a>'
LIEN_VISITE = '<a href="/contact/#rdv" style="color:inherit;text-decoration:underline;text-underline-offset:.2em">Demander une estimation à domicile</a>'
ANCIENNE_REPONSE = "Au 07 67 57 92 28, par WhatsApp, par e-mail à shawez@gravelin-immo.com, ou à l'agence, 30 rue Bannelier, du lundi au vendredi de 9 h à 19 h."
ANCIEN_ACCUEIL = "<p>Derrière moi, il y a une vraie agence immobilière à Dijon : GRAVELIN IMMO, 30 rue Bannelier, à deux pas des Halles. Vous pouvez prendre rendez-vous avec moi ou appeler l'agence au 03 45 34 35 31. Mon numéro direct reste le 07 67 57 92 28. Les visites des biens se font du lundi au samedi.</p>"


def accueil_agent(s):
    # La FAQ visible et sa réponse JSON-LD partagent le texte du générateur.
    s = s.replace(ANCIENNE_REPONSE, JOINDRE_DIJON)
    for version in (ANCIEN_ACCUEIL, ANCIEN_ACCUEIL.replace(
            'Les visites des biens se font du lundi au samedi.', 'Les visites se font sur rendez-vous.')):
        s = s.replace(version, ACCUEIL_DIJON)
    if ACCUEIL_DIJON not in s or s.count(JOINDRE_DIJON) != 2:
        raise ValueError("Contrôler les horaires de la FAQ et du bureau de Dijon")
    bloc = ('<p>Pour estimer votre maison ou votre appartement, '
            'je me déplace chez vous. Comptez 45 minutes. Après votre demande, je vous appelle '
            'pour confirmer le créneau.</p><p>' + LIEN_VISITE + '</p>')
    return insertion(s, 'visite-dijon', bloc, '<p>Agent ou agence, quelle différence pour vous ?')


def reperes_visite(s):
    bloc = ('<section aria-labelledby="rdv-dijon-titre" style="margin:1.5rem 0;padding:1.25rem 0;border-block:1px solid #97735565">'
            '<h2 id="rdv-dijon-titre" style="font-size:1.52rem;line-height:1.2;margin:0 0 .65rem">Une estimation chez vous à Dijon</h2>'
            '<p>En appartement, je regarde notamment la lumière du séjour, l’étage et les travaux votés. '
            'En maison, je distingue la surface habitable, les dépendances et le terrain. '
            'Je vous explique ensuite quelles ventes du quartier j’ai retenues pour votre avis de valeur.</p>'
            '<p style="margin:.8rem 0">La visite est offerte et dure environ 45 minutes. '
            'Choisissez un créneau en semaine. Je vous appelle pour le confirmer.</p>'
            '<p style="margin:.8rem 0">' + LIEN_VISITE + '</p><p>' + LIEN_FICHE + '</p></section>')
    return insertion(s, 'estimation-domicile-dijon', bloc, '<!-- exemple-montchapet -->')


def contact(s):
    s = description(s, "Appelez Shawez Ali ou demandez une estimation à domicile à Dijon. Choisissez un créneau en semaine. Shawez vous appelle pour le confirmer.")
    # Le calendrier réel remplace ce texte au chargement.
    s = re.sub(r'(<div id="rdv" data-rdv data-depuis="contact".*?scroll-margin-top:80px;">)(?:<p class="rdv-secours">.*?</p>)?</div>',
               r'\1<p class="rdv-secours">Pour demander une estimation à domicile, appelez Shawez Ali au <a class="link" href="tel:+33767579228">07 67 57 92 28</a> en semaine. Le créneau est confirmé par téléphone.</p></div>', s, count=1)
    s = s.replace('data-titre="Votre estimation chez vous, <em>en 2 clics.</em>"',
                  'data-titre="Demander une estimation <em>à domicile</em>"')
    bloc = '<li><span>Google Maps</span><span>' + LIEN_FICHE + '</span></li>'
    return insertion(s, 'fiche-personnelle-dijon', bloc, '<li><span>Biens à vendre</span>')
