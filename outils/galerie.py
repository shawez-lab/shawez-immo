"""Adapter les galeries de l'accueil et de la page Vidéos, sans toucher aux autres lecteurs."""
import re

_CIBLES = ('index.html', 'videos-immobilier-dijon/index.html')
_TITRES = (
    ('Maison de famille avec grand jardin', 'Trois maisons derrière le portail'),
    ('42 m² esprit Bali, à Dijon', 'Loft de 42 m² à Dijon'),
)

# Garder les données et le HTML du site. Remplacer les deux chemins de lecture,
# l'observateur et les relances, pour qu'ils utilisent toujours la même sélection.
_DEBUT = '/* lecture automatique quand la vidéo est visible, une seule avec le son */'
_FIN = '/* flèches du carrousel */'
_RELANCE = "  $$('.reel').forEach(function(fig){ if(fig.dataset.vis==='1'&&!fig.closest('[hidden]')){ var v=$('video',fig); if(v&&v.paused)ensurePlay(v); } });"
_MARQUE = '/* Galerie des visites : lecture et reprise */'
_LECTURE = r"""
const galerie = (function(){
  const cartes = [], reduire = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 900px), (pointer: coarse)');
  const grille = $('#reels-page'), ligne = $('#biens-row');
  let choix = null, frame = 0;
  function auto() {
    return !reduire.matches && PERF !== 'light' && store.get('motion') !== 'reduced' &&
           !(navigator.connection && navigator.connection.saveData);
  }
  function affiche(c) {
    if (!c.v.poster && c.v.dataset.poster) c.v.poster = c.v.dataset.poster;
  }
  function son(c, actif) {
    c.v.muted = !actif;
    c.fig.classList.toggle('unmuted', actif);
    c.snd.setAttribute('aria-pressed', String(actif));
    c.snd.setAttribute('aria-label', (actif ? 'Couper le son de ' : 'Activer le son de ') + c.titre);
  }
  function etat(c) {
    const joue = !c.v.paused && !c.v.ended;
    c.fig.classList.toggle('en-lecture', joue);
    c.tap.textContent = joue ? 'Pause' : 'Lire la vidéo';
    c.tap.setAttribute('aria-label', (joue ? 'Mettre en pause ' : 'Lire la vidéo ') + c.titre);
  }
  function arret(c) {
    if (choix === c) choix = null;
    if (c.attente || !c.v.paused) {
      c.numero++;
      c.attente = false;
      c.v.pause();
      etat(c);
    }
    if (!c.v.muted) son(c, false);
  }
  function toutArreter() { cartes.forEach(arret); }
  function lire(c) {
    if (c.attente || !c.v.paused) return;
    const n = ++c.numero;
    c.attente = true;
    affiche(c);
    if (!c.v.getAttribute('src')) c.v.src = c.fig.dataset.src;
    c.v.playsInline = true;
    function termine(refus) {
      if (c.numero !== n) return;
      c.attente = false;
      if (refus) {
        c.bloque = true;
        son(c, false);
      }
      etat(c);
    }
    try {
      const p = c.v.play();
      if (p && p.then) p.then(() => termine(false), () => termine(true));
      else termine(false);
    } catch (e) { termine(true); }
  }
  function geste(c, volume) {
    // Ne jamais différer play() après une action tactile, notamment sur iOS.
    if (!volume && !c.v.paused) {
      c.pause = true;
      arret(c);
      return;
    }
    cartes.forEach(o => {
      if (o === c) return;
      if (mobile.matches) arret(o);
      else if (!o.v.muted) son(o, false);
    });
    choix = c;
    c.bloque = c.pause = false;
    if (volume) son(c, c.v.muted);
    lire(c);
  }
  function suivre() {
    frame = 0;
    if (document.hidden || document.body.classList.contains('menu-open')) {
      toutArreter();
      return;
    }
    const seul = mobile.matches, possible = auto();
    const barre = $('#nav'), haut = barre ? Math.max(0, barre.getBoundingClientRect().bottom) : 0;
    const bord = ligne && ligne.getBoundingClientRect();
    let premiere = null, rang = Infinity;
    cartes.forEach(c => {
      const r = c.fig.getBoundingClientRect();
      const largeur = Math.min(innerWidth, r.right, bord ? bord.right : innerWidth) -
                      Math.max(0, r.left, bord ? bord.left : 0);
      const hauteur = Math.min(innerHeight, r.bottom) - Math.max(haut, r.top);
      c.visible = !c.fig.hidden && largeur > 0 && hauteur > 0 &&
                  largeur >= r.width * 0.45 && hauteur >= Math.min(r.height, innerHeight - haut) * 0.35;
      if (!c.visible) return;
      affiche(c);
      const score = Math.abs((r.top + r.bottom - innerHeight - haut) / 2) +
                    Math.abs((r.left + r.right - innerWidth) / 2);
      if (score < rang - 1) { premiere = c; rang = score; }
    });
    if (choix && !choix.visible) choix = null;
    if (choix) premiere = choix;
    // Arrêter avant de démarrer la suivante, y compris si une promesse est en cours.
    cartes.forEach(c => {
      if (!c.visible || (seul && c !== premiere) || (!possible && c !== choix)) arret(c);
    });
    if (possible) cartes.forEach(c => {
      if (c.visible && (!seul || c === premiere) && !c.pause && !c.bloque) lire(c);
    });
  }
  function reprise() { if (!frame) frame = requestAnimationFrame(suivre); }
  const affiches = 'IntersectionObserver' in window ? new IntersectionObserver(entrees => {
    entrees.forEach(e => {
      if (!e.isIntersecting) return;
      const c = cartes.find(o => o.fig === e.target);
      if (c) affiche(c);
      affiches.unobserve(e.target);
    });
    reprise();
  }, {rootMargin:'250px 100%'}) : null;
  function armer(root) {
    $$('#biens-row .reel, #reels-page .reel', root).forEach(fig => {
      if (fig.dataset.armed) return;
      const v = $('video',fig), tap = $('.tap',fig), snd = $('.snd',fig);
      if (!v || !tap || !snd) return;
      fig.dataset.armed = '1';
      const c = {fig,v,tap,snd,titre:v.getAttribute('aria-label') || '', numero:0};
      cartes.push(c);
      v.muted = v.defaultMuted = v.playsInline = true;
      v.preload = 'none';
      son(c, false); etat(c);
      tap.addEventListener('click', () => geste(c, false));
      v.addEventListener('click', () => geste(c, false));
      snd.addEventListener('click', () => geste(c, true));
      v.addEventListener('playing', () => etat(c));
      v.addEventListener('pause', () => etat(c));
      v.addEventListener('error', () => { c.bloque = true; arret(c); etat(c); });
      if (affiches) affiches.observe(fig);
      else affiche(c);
    });
    reprise();
  }
  if (grille) new MutationObserver(reprise).observe(grille, {subtree:true, attributes:true, attributeFilter:['hidden']});
  new MutationObserver(reprise).observe(document.body, {attributes:true, attributeFilter:['class']});
  if (ligne) ligne.addEventListener('scroll', reprise, {passive:true});
  window.addEventListener('scroll', reprise, {passive:true});
  window.addEventListener('resize', reprise);
  window.addEventListener('pagehide', toutArreter);
  window.addEventListener('pageshow', reprise);
  document.addEventListener('visibilitychange', () => document.hidden ? toutArreter() : reprise());
  function mouvement() { if (reduire.matches) toutArreter(); reprise(); }
  if (reduire.addEventListener) reduire.addEventListener('change', mouvement);
  else if (reduire.addListener) reduire.addListener(mouvement);
  return {armer, toutArreter, reprise};
})();
function armReels(root){ galerie.armer(root); }
function pauseAllReels(){ galerie.toutArreter(); }
"""


def appliquer(s, chemin):
    """Mettre à jour la galerie, y compris ses titres en JSON-LD et ses libellés accessibles."""
    chemin = str(chemin).lstrip('/')
    if not chemin or chemin.endswith('/'):
        chemin += 'index.html'
    if chemin not in _CIBLES:
        return s
    # Les anciens montants de Plombières et du T3 de Dijon restent audibles
    # ou visibles dans ces fichiers. Seule la page d'archive avertit le visiteur.
    s = re.sub(r"(?m)^ \{f:'(?:v18|v2)',t:.*?\},?\n", '', s)
    s = s.replace("var pick=['v2','v40','v3','v31','v4','v21','v33','v18']",
                  "var pick=['v45','v40','v3','v31','v4','v21','v33','v44']")
    def chenove(m):
        return m[0].replace('/v18.', '/v44.').replace('/v18-', '/v44-').replace(
            'T3 avec balcon, cave et parking', 'T4 avec deux terrasses à Chenôve')
    s = re.sub(r'<figure class="reel bien d-only" data-src="/v18\.mp4">.*?</figure>', chenove, s)
    for ancien, nouveau in _TITRES:
        s = s.replace(ancien, nouveau)
    if _MARQUE in s:
        debut = s.index(_MARQUE)
    elif _DEBUT in s and _RELANCE in s:
        debut = s.index(_DEBUT)
    else:
        raise ValueError('Galerie introuvable dans ' + chemin)
    fin = s.index(_FIN, debut)
    s = s[:debut] + _MARQUE + _LECTURE + s[fin:]
    return s.replace(_RELANCE, '  galerie.reprise();', 1)
