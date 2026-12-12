/* Saint-Michel · L’affiche est une image prioritaire. Le film n’est chargé
   qu’une fois le portrait affiché, ou sur demande explicite. */
(() => {
  const cadre = document.querySelector('.ma-scene');
  if (!cadre) return;
  const vues = [...cadre.querySelectorAll('.ma-vue')];
  const detail = cadre.querySelector('.ma-detail');
  const boutons = cadre.querySelector('.ma-pager');
  const adresses = [...document.querySelectorAll('.ma-galerie a')];
  const entrees = ['Dijon, Saint-Michel', 'La cour de Beaune', 'Les toits de Dijon', 'Saint-Gervais-en-Vallière'];
  const salle = cadre.querySelector('.ma-vues');
  const commande = cadre.querySelector('.ma-sceau');
  const cercle = commande.querySelector('.ma-temps');
  const plan = detail.querySelector('.ma-plan');
  const reduire = matchMedia('(prefers-reduced-motion: reduce)');
  const automatique = document.documentElement.dataset.perf === 'full';
  const mobile = matchMedia('(max-width:760px)');
  const legende = commande.getAttribute('aria-label');
  const secours = commande.href;
  let index = 0, film, minuterie, fin, demande = 0, enAttente = false;
  let visible = false, autoPossible = automatique;

  // Le lien de secours ouvre le fichier MP4 si le navigateur n’a pas de lecteur intégré.
  commande.setAttribute('role','button');
  commande.addEventListener('keydown', e => {
    if (e.key === ' ' && commande.hasAttribute('role')) {
      e.preventDefault();
      commande.click();
    }
  });
  function afficher(texte, actif) {
    cadre.classList.toggle('ma-lecture',actif);
    commande.setAttribute('aria-label',texte);
    commande.title = texte;
  }
  function arreter(effacer = false) {
    ++demande;
    clearTimeout(minuterie);
    enAttente = false;
    if (film) film.pause();
    if (effacer) {
      clearTimeout(fin);
      cadre.classList.remove('ma-projection');
      plan.textContent = '';
      salle.removeAttribute('data-plan');
      cercle.setAttribute('stroke-dashoffset',100);
      afficher(legende,false);
    } else if (cadre.classList.contains('ma-projection')) {
      afficher('Reprendre la visite de Saint-Michel',false);
    } else afficher(legende,false);
  }
  function preparer() {
    const v = document.createElement('video');
    v.setAttribute('aria-hidden','true');
    v.muted = v.defaultMuted = v.playsInline = true;
    v.disablePictureInPicture = true;
    v.addEventListener('playing', () => {
      if (index || document.hidden || !enAttente) return;
      cadre.classList.add('ma-projection');
      afficher('Mettre la visite en pause',true);
    });
    v.addEventListener('timeupdate', () => {
      if (!v.duration || !cadre.classList.contains('ma-projection')) return;
      cercle.setAttribute('stroke-dashoffset',100 - Math.round(v.currentTime * 1000 / v.duration) / 10);
      const partie = v.currentTime < 4.28 ? 0 : v.currentTime < 11.68 ? 1 : 2;
      if (salle.dataset.plan === String(partie)) return;
      salle.dataset.plan = String(partie);
      plan.textContent = ['I. L’escalier','II. Le salon','III. Saint-Michel'][partie];
      if (automatique && !reduire.matches && plan.animate) {
        plan.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
      }
    });
    v.addEventListener('pause', () => {
      if (v.paused && !v.ended && enAttente) arreter();
    });
    v.addEventListener('ended', () => {
      enAttente = false;
      afficher('Revoir la visite de Saint-Michel',false);
      fin = setTimeout(() => arreter(true),1700);
    });
    v.addEventListener('error', () => {
      arreter(true);
      commande.removeAttribute('role');
      afficher('Ouvrir la visite en vidéo',false);
    });
    salle.append(v);
    v.src = mobile.matches || !automatique ? secours : secours.replace('-480.mp4','-720.mp4');
    return v;
  }
  async function lire() {
    clearTimeout(fin);
    clearTimeout(minuterie);
    const action = ++demande;
    if (!film) film = preparer();
    else if (!cadre.classList.contains('ma-projection') || film.ended) film.currentTime = 0;
    enAttente = true;
    afficher('Mettre la visite en pause',true);
    try {
      await film.play();
    } catch {
      if (demande === action) arreter(true);
    }
  }
  commande.addEventListener('click', e => {
    if (!commande.hasAttribute('role') || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    autoPossible = false;
    if (enAttente) arreter();
    else lire();
  });
  function lancer() {
    if (!autoPossible || !visible || document.hidden || index || reduire.matches ||
        document.readyState !== 'complete' || document.body.classList.contains('menu-open')) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      if (!autoPossible || !visible || document.hidden || reduire.matches || document.body.classList.contains('menu-open')) return;
      autoPossible = false;
      lire();
    },2900);
  }
  window.addEventListener('load',lancer,{once:true});
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) arreter();
    else lancer();
  });
  window.addEventListener('pagehide',() => arreter(true));
  document.getElementById('burger')?.addEventListener('click',() => arreter());
  reduire.addEventListener?.('change',() => {
    if (reduire.matches) { autoPossible = false; arreter(true); }
  });

  function avancer(delta) {
    autoPossible = false;
    arreter(true);
    index = (index + delta + vues.length) % vues.length;
    vues.forEach((v,i) => {
      v.classList.toggle('ma-active', i === index);
      v.setAttribute('aria-hidden',String(i !== index));
    });
    commande.hidden = index !== 0;
    detail.querySelector('span').textContent = entrees[index];
    detail.href = index ? adresses[index-1]?.href || '/biens-a-vendre-dijon/' : '#recit';
    boutons.querySelector('.ma-count span').textContent = String(index + 1).padStart(2,'0');
    boutons.style.setProperty('--t',(index*100)+'%');
  }
  boutons.querySelectorAll('button').forEach(b => b.addEventListener('click', () => avancer(Number(b.dataset.delta))));
  cadre.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (commande.contains(e.target)) boutons.querySelector('[data-delta="1"]').focus({preventScroll:true});
      avancer(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  let debut;
  salle.addEventListener('touchstart', e => { debut = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
  salle.addEventListener('touchend', e => {
    if (!debut || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - debut.clientX;
    const dy = e.changedTouches[0].clientY - debut.clientY;
    if (Math.abs(dx) > Math.max(55, 1.65*Math.abs(dy))) avancer(dx > 0 ? -1 : 1);
    debut = null;
  }, {passive:true});
  boutons.hidden = false;
  const pages = [...document.querySelectorAll('.ma-feuillets details')];
  const planches = [...document.querySelectorAll('.ma-planches img')];
  pages.forEach((page,i) => page.addEventListener('toggle', () => {
    if (!page.open) return;
    pages.forEach(p => { if (p !== page) p.open = false; });
    planches.forEach((photo,j) => {
      photo.classList.toggle('ma-visible',i === j);
      photo.setAttribute('aria-hidden',String(j !== i));
    });
    document.querySelector('.ma-planches span').textContent = String(i+1).padStart(2,'0');
  }));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([vue]) => {
      visible = vue.intersectionRatio >= .55;
      if (!visible) arreter();
      else lancer();
    },{threshold:[0,.55]}).observe(salle);
    new IntersectionObserver(([e]) => document.body.classList.toggle('ma-ouvert',e.intersectionRatio > .27),{threshold:[0,.27]}).observe(cadre);
    const estimation = document.querySelector('.ma-entre');
    const recit = document.querySelector('.ma-recit');
    if (recit) new IntersectionObserver(([e]) => document.body.classList.toggle('ma-lecture-recit',e.isIntersecting), {rootMargin:'-15% 0px -15%'}).observe(recit);
    if (estimation) new IntersectionObserver(([e]) => document.body.classList.toggle('ma-estimation',e.isIntersecting)).observe(estimation);
    if (automatique) {
      const entree = new IntersectionObserver((es, io) => es.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('ma-entree');
        io.unobserve(e.target);
      }),{threshold:.13});
      document.querySelectorAll('.ma-planches,.ma-histoire,.ma-valeur figure,.ma-galerie figure,#film,.acc-equipe article').forEach(e => entree.observe(e));
    }
  }
})();
