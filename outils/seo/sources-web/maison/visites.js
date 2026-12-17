/* Les visites restent chez Shawez. Seul le petit lien externe ouvre Instagram. */
(() => {
  const doux = matchMedia('(prefers-reduced-motion: reduce)');
  const anglais = document.documentElement.lang.startsWith('en');
  const mot = (fr, en) => anglais ? en : fr;
  const icone = dessin => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + dessin + '</svg>';
  const son = '<path d="M3 9h4l5-4v14l-5-4H3Z"/>';
  const couper = icone(son+'<path d="M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>');
  const muet = icone(son+'<path d="m16 10 5 5m0-5-5 5"/>');
  const pause = icone('<path d="M9 5v14m6-14v14" stroke-width="2.6"/>');
  function creer(parent, classe, nom, dessin) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = classe;
    b.setAttribute('aria-label',nom);
    b.title = nom;
    b.innerHTML = dessin;
    parent.append(b);
    return b;
  }
  function installer(v) {
    let box = v.closest('.sa-film,figure.film');
    if (!box) {
      box = document.createElement('div');
      v.before(box);
      box.append(v);
    }
    box.classList.add('sa-film');
    box.querySelector('.film-play')?.remove();
    const fiche = !!v.closest('#bf');
    if (v.dataset.poster) v.poster = (innerWidth < 1000 && v.dataset.posterM) || v.dataset.poster;
    v.controls = false;
    v.defaultMuted = v.muted = v.playsInline = v.loop = true;
    v.disablePictureInPicture = true;
    const barre = document.createElement('div');
    barre.className = 'sa-regie';
    box.append(barre);
    const bascule = creer(barre,'sa-lecture','',pause);
    const duree = document.createElement('span');
    duree.className = 'sa-chrono';
    duree.setAttribute('aria-hidden','true');
    barre.append(duree);
    const piste = document.createElement('input');
    piste.type = 'range';
    piste.className = 'sa-piste';
    piste.min = piste.value = '0';
    piste.max = '1000';
    piste.disabled = true;
    piste.setAttribute('aria-label',mot('Position dans la visite','Tour position'));
    barre.append(piste);
    const volume = creer(barre,'sa-son','',muet);
    if (fiche) volume.id = 'bf-vs';
    if (v.hasAttribute('data-sans-son')) volume.hidden = true;
    const cc = v.querySelector('track[kind="captions"][srclang]');
    if (cc && (v.id === 'visite-film' || v.id === 'bf-v') && cc.track) {
      const bouton = creer(barre,'sa-sous-titres','CC — '+(cc.srclang === 'en' ? mot('Sous-titres anglais','English captions') : mot('Sous-titres français','French captions')),'CC');
      const rafraichir = () => {
        const affiche = cc.track.mode === 'showing';
        bouton.setAttribute('aria-pressed',String(affiche));
        bouton.style.textDecoration = affiche ? 'underline' : 'none';
      };
      bouton.addEventListener('click',() => {
        cc.track.mode = cc.track.mode === 'showing' ? 'disabled' : 'showing';
        rafraichir();
      });
      cc.addEventListener('error',() => { bouton.hidden = true; });
      v.textTracks.addEventListener('change',rafraichir);
      rafraichir();
    }
    const grand = creer(barre,'sa-grand',mot('Agrandir le film','Full screen'),
      icone('<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>'));
    if (!box.requestFullscreen && !v.webkitEnterFullscreen) grand.hidden = true;
    const texte = (b, label) => {b.title = label; b.setAttribute('aria-label',label)};
    function audio() {
      volume.innerHTML = v.muted ? muet : couper;
      texte(volume, v.muted ? mot('Activer le son','Unmute') : mot('Couper le son','Mute'));
    }
    function etat() {
      bascule.innerHTML = v.paused ? mot('Voir','Watch') : pause;
      texte(bascule, v.paused ? mot('Voir la visite','Watch tour') : mot('Mettre la visite en pause','Pause tour'));
      box.classList.toggle('sa-tourne',!v.paused);
    }
    const format = d => Math.floor(d/60) + ':' + String(Math.floor(d%60)).padStart(2,'0');
    function temps() {
      if (!Number.isFinite(v.duration) || !v.duration) return;
      piste.disabled = false;
      const t = v.currentTime;
      piste.value = String(Math.round(t*1000/v.duration));
      piste.style.setProperty('--avance',piste.value/10+'%');
      duree.textContent = format(Math.ceil(v.duration-t));
      piste.setAttribute('aria-valuetext',format(t)+' / '+format(Math.round(v.duration)));
    }
    let manuel = false, visible = false, demande = 0, remplace = false, bloque = false;
    const auto = () => !doux.matches && document.documentElement.dataset.perf !== 'accessible' &&
      document.documentElement.dataset.perf !== 'light' && !navigator.connection?.saveData;
    function disponible() {
      return !document.hidden && !document.body.classList.contains('menu-open') &&
        !document.querySelector('.bf-lb:not([hidden])') && (visible || document.fullscreenElement === box || v.webkitDisplayingFullscreen);
    }
    function arreter() { ++demande; v.autoplay = false; v.pause(); etat(); }
    async function lire() {
      const n = ++demande;
      try {
        await v.play();
        bloque = false;
        if (n === demande && !disponible()) arreter();
      } catch (e) {
        if (n === demande) {
          bloque = e.name === 'NotAllowedError';
          // Sur iPhone, le premier toucher peut relancer la vidéo avant le clic.
          if (bloque) v.autoplay = false;
          etat();
        }
      }
    }
    function suivre() {
      if (!disponible()) { arreter(); return; }
      if (!manuel && auto() && v.paused && !bloque) { v.muted = true; v.autoplay = true; lire(); }
    }
    function action() {
      if (v.paused || bloque) { manuel = false; visible = true; lire(); }
      else { manuel = true; arreter(); }
    }
    bascule.addEventListener('click',action);
    if (v.id === 'visite-film' || v.id === 'film-longere') {
      const chapitres = [...document.querySelectorAll('.sa-cartel [data-debut], .watch-cues [data-debut]')];
      let courant;
      function reperer() {
        const actif = chapitres.filter(a => Number(a.dataset.debut) <= v.currentTime).pop();
        if (courant === actif) return;
        courant?.removeAttribute('aria-current');
        courant = actif;
        courant?.setAttribute('aria-current','time');
      }
      v.addEventListener('timeupdate',reperer);
      v.addEventListener('seeked',reperer);
      function aller(t, geste) {
        if (!Number.isFinite(t) || t < 0 || !Number.isFinite(v.duration) || t >= v.duration) return;
        v.currentTime = t;
        if (geste) {
          manuel = false;
          visible = true;
          v.scrollIntoView({block:'center',behavior:'instant'});
          lire();
        }
      }
      const t = new URLSearchParams(location.search).get('t');
      if (t !== null) {
        if (v.readyState) aller(Number(t),false);
        else v.addEventListener('loadedmetadata',() => aller(Number(t),false),{once:true});
        v.preload = 'metadata';
      }
      chapitres.forEach(a => a.addEventListener('click',e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        const cible = Number(a.dataset.debut);
        if (v.readyState) aller(cible,true);
        else {
          v.addEventListener('loadedmetadata',() => aller(cible,true),{once:true});
          v.scrollIntoView({block:'center',behavior:'instant'});
          manuel = false;
          visible = true;
          lire();
        }
        bascule.focus({preventScroll:true});
        history.replaceState(null,'',a.href);
      }));
    }
    v.addEventListener('click',action);
    volume.addEventListener('click',() => {
      v.muted = !v.muted;
      if (v.paused && !v.muted) { manuel = false; visible = true; lire(); }
      audio();
    });
    function plein() {
      const actif = document.fullscreenElement === box;
      texte(grand,actif ? mot('Quitter le plein écran','Exit full screen') : mot('Agrandir le film','Full screen'));
      suivre();
    }
    grand.addEventListener('click',async () => {
      try {
        if (document.fullscreenElement === box) await document.exitFullscreen();
        else if (document.fullscreenEnabled && box.requestFullscreen) await box.requestFullscreen();
        else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
        else grand.hidden = true;
      } catch { grand.hidden = true; }
    });
    document.addEventListener('fullscreenchange',plein);
    piste.addEventListener('input',() => {
      if (Number.isFinite(v.duration)) v.currentTime = v.duration * Number(piste.value)/1000;
    });
    v.addEventListener('timeupdate',temps);
    v.addEventListener('loadedmetadata',temps);
    v.addEventListener('volumechange',audio);
    v.addEventListener('play',() => {
      bloque = false;
      if (!disponible() || manuel) arreter();
      else etat();
    });
    // Quand le navigateur demande un geste, toute la surface du film reste tactile.
    v.addEventListener('canplay',suivre,{once:true});
    v.addEventListener('pause',etat);
    function secours() {
      if (v.dataset.secours && !remplace) {
        remplace = true;
        v.src = v.dataset.secours;
        suivre();
        return;
      }
      barre.hidden = true;
      box.classList.add('sa-indisponible');
      const a = document.createElement('a');
      a.className = 'sa-secours';
      const original = box.querySelector('.sa-instagram[data-reel]');
      a.textContent = original ? 'Ouvrir sur Instagram' : mot('Ouvrir le film','Open film');
      a.href = original?.href || v.currentSrc || v.querySelector('source')?.src || v.src;
      a.target = '_blank'; a.rel = 'noopener noreferrer';
      box.append(a);
    }
    v.addEventListener('error',secours);
    if (v.error) secours();
    document.addEventListener('visibilitychange',suivre);
    window.addEventListener('pagehide',arreter);
    window.addEventListener('pageshow',suivre);
    doux.addEventListener?.('change',() => doux.matches ? arreter() : suivre());
    const surveiller = new MutationObserver(suivre);
    surveiller.observe(document.body,{attributes:true,attributeFilter:['class']});
    const galerie = document.getElementById('bf-lb');
    if (galerie) surveiller.observe(galerie,{attributes:true,attributeFilter:['hidden']});
    etat(); audio(); temps();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => {
        visible = e.intersectionRatio >= .32;
        suivre();
      },{threshold:[0,.32]}).observe(box);
    } else {visible = true; suivre();}
    v.closest('section')?.querySelector('[data-film-direct]')?.remove();
  }
  document.querySelectorAll('.sa-film video, figure.film video, #film-longere').forEach(installer);
})();
