/* Visites vidéo · L’affiche est une image prioritaire. Le film n’est chargé
   qu’une fois le portrait affiché, ou sur demande explicite. */
(() => {
  const cadre = document.querySelector('.ma-scene');
  if (!cadre) return;
  const vues = [...cadre.querySelectorAll('.ma-vue')];
  const detail = cadre.querySelector('.ma-detail');
  const boutons = cadre.querySelector('.ma-pager');
  const adresses = [...document.querySelectorAll('.ma-galerie a')];
  const entrees = ['Visites vidéo', 'La cour de Beaune', 'Les toits de Dijon', 'Saint-Gervais-en-Vallière'];
  const salle = cadre.querySelector('.ma-vues');
  const commande = cadre.querySelector('.ma-sceau');
  const cercle = commande.querySelector('.ma-temps');
  const plan = detail.querySelector('.ma-plan');
  const reduire = matchMedia('(prefers-reduced-motion: reduce)');
  const automatique = document.documentElement.dataset.perf === 'full';
  // Ne mémoriser que les indices de la série. Aucun identifiant de visiteur.
  function suivant(cle, collection, groupe = i => i) {
    function choisir(memoire) {
      let deja = [];
      try { deja = JSON.parse(memoire?.getItem(cle) || '[]'); } catch {}
      if (!Array.isArray(deja) || deja.length > collection.length ||
          new Set(deja).size !== deja.length ||
          !deja.every(i => Number.isInteger(i) && i >= 0 && i < collection.length)) deja = [];
      const recent = deja.slice(-3).map(groupe);
      if (deja.length === collection.length) deja = [];
      const restants = collection.map((_, i) => i).filter(i => !deja.includes(i));
      // Garder les angles d'une même visite aussi espacés que possible.
      let choix = restants;
      while (recent.length) {
        const autres = restants.filter(i => !recent.includes(groupe(i)));
        if (autres.length) { choix = autres; break; }
        recent.shift();
      }
      // Si les deux derniers angles d'un bien restent, intercaler le dernier autre.
      if (restants.length === 3 && new Set(restants.map(groupe)).size === 2) {
        choix = restants.filter(i => restants.some(j => j !== i && groupe(i) === groupe(j)));
      }
      const i = choix[Math.floor(Math.random() * choix.length)];
      memoire?.setItem(cle, JSON.stringify([...deja, i]));
      return collection[i];
    }
    for (const nom of ['localStorage','sessionStorage']) {
      try { if (window[nom]) return choisir(window[nom]); } catch {}
    }
    return choisir();
  }
  // Fichier, deux légendes, durée arrondie. Seul le fichier choisi sera chargé.
  const visites = [
    ["piscine-corcelles-anglais-extrait", "Au bord de la piscine", "Corcelles, en anglais", 6],
    ["cour-hotel-particulier-beaune-anglais-extrait", "L’hôtel particulier", "Beaune, en anglais", 8],
    ["chateau-pres-beaune-extrait", "Face au château", "Près de Beaune", 7],
    ["cour-immeuble-dijon-extrait", "Huit appartements", "Dans la cour, à Dijon", 8],
    ["loft-spa-dijon-extrait", "Le loft avec spa", "Dijon", 7],
    ["terrasse-chevigny-saint-sauveur-extrait", "Appartement avec terrasse", "Chevigny-Saint-Sauveur", 8],
    ["jardin-hamac-dijon-extrait", "Du jardin au hamac", "Dijon", 7],
    ["hotel-21-chambres-dijon-extrait", "Les 21 chambres", "Dijon", 6],
    ["portail-trois-maisons-extrait", "Derrière le portail", "Trois maisons", 4],
    ["maison-cheveche-bourgogne-extrait", "Maison Chevêche", "Bourgogne", 9],
    ["photo-immobiliere-shawez-ali-extrait", "Derrière l’objectif", "La photo immobilière", 9],
    ["shawez-ali-photo-immobilier-extrait", "Shawez Ali", "De la photo à l’immobilier", 6]
  ];
  const [numero, titre, lieu, secondes] = suivant('sa.visites.3', visites);
  const portrait = document.querySelector('.ma-valeur figure img');
  if (portrait) {
    const ref = suivant('sa.portraits.1', ['shawez-ali-bras-croises-veste-rose','shawez-ali-telephone-fauteuil-costume-marine','shawez-ali-portrait-sourire-veste-verte','shawez-ali-chemise-blanche-cuisine-claire','shawez-ali-escalier-marches-colorees','shawez-ali-portrait-exterieur-ciel-bleu']);
    portrait.alt = 'Shawez Ali, agent immobilier en Bourgogne';
    portrait.removeAttribute('srcset');
    portrait.removeAttribute('sizes');
    portrait.src = '/assets/journal/portraits/' + ref + '.webp';
  }
  commande.href = '/assets/maison/reels/' + numero + '.mp4';
  commande.querySelector('[href="#ma-bas"]').textContent = 'LE FILM · ' + secondes + ' S';
  const legende = 'Lire la visite « ' + titre + ' », ' + secondes + ' secondes, sans son';
  commande.setAttribute('aria-label',commande.textContent.trim().replace(/\s+/g,' ')+' — '+legende);
  commande.title = legende;
  const secours = commande.href;
  let index = 0, film, minuterie, fin, demande = 0, enAttente = false;
  let visible = false, autoPossible = automatique;
  let attenteLecture;
  const volume = document.createElement('button');
  volume.type = 'button';
  volume.className = 'ma-volume';
  volume.hidden = true;
  commande.after(volume);
  function son() {
    const muet = film.muted;
    volume.title = muet ? 'Écouter Shawez' : 'Couper le son';
    volume.setAttribute('aria-label',volume.title);
    volume.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="' +
      (muet ? 'm16 10 5 5m0-5-5 5' : 'M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12') + '"/></svg>';
  }
  volume.addEventListener('click',() => {
    if (!film) return;
    film.muted = !film.muted;
    son();
    if (!film.muted && film.paused) lire();
  });
  salle.addEventListener('click',() => {
    if (!index && commande.hasAttribute('role')) commande.click();
  });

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
    commande.setAttribute('aria-label',commande.textContent.trim().replace(/\s+/g,' ')+' — '+texte);
    commande.title = texte;
  }
  function arreter(effacer = false) {
    ++demande;
    clearTimeout(minuterie);
    clearTimeout(attenteLecture);
    enAttente = false;
    if (film) {
      // Une pause ou un refus doit aussi annuler l’autoplay natif en attente.
      film.autoplay = false;
      film.pause();
    }
    if (effacer) {
      clearTimeout(fin);
      salle.classList.remove('ma-manuel');
      volume.hidden = true;
      if (film) film.muted = true;
      cadre.classList.remove('ma-projection');
      plan.textContent = '';
      salle.removeAttribute('data-plan');
      cercle.setAttribute('stroke-dashoffset',100);
      afficher(legende,false);
    } else if (cadre.classList.contains('ma-projection')) {
      afficher('Reprendre la visite « ' + titre + ' »',false);
    } else afficher(legende,false);
  }
  function preparer() {
    const v = document.createElement('video');
    v.setAttribute('aria-hidden','true');
    // Configurer le lecteur avant de lui affecter la source, y compris sur iPhone.
    v.poster = vues[0].currentSrc || vues[0].src;
    v.defaultMuted = v.muted = true;
    v.playsInline = true;
    v.setAttribute('webkit-playsinline','');
    v.autoplay = automatique && !reduire.matches;
    v.loop = true;
    v.controls = false;
    v.disablePictureInPicture = true;
    v.addEventListener('playing', () => {
      if (index || document.hidden || !enAttente) { v.pause(); return; }
      clearTimeout(attenteLecture);
      cadre.classList.add('ma-projection');
      son();
      volume.hidden = false;
      afficher('Mettre la visite en pause',true);
    });
    v.addEventListener('timeupdate', () => {
      if (!v.duration || !cadre.classList.contains('ma-projection')) return;
      // Rendre la main à ended avant la fin pour retrouver le portrait après un extrait.
      if (v.loop && v.duration - v.currentTime < .65) v.loop = false;
      cercle.setAttribute('stroke-dashoffset',100 - Math.round(v.currentTime * 1000 / v.duration) / 10);
      const partie = v.currentTime < v.duration / 2 ? 0 : 1;
      if (salle.dataset.plan === String(partie)) return;
      salle.dataset.plan = String(partie);
      plan.textContent = partie ? lieu : titre;
      if (automatique && !reduire.matches && plan.animate) {
        plan.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
      }
    });
    v.addEventListener('pause', () => {
      if (v.paused && !v.ended && enAttente) arreter();
    });
    v.addEventListener('ended', () => {
      enAttente = false;
      afficher('Revoir la visite « ' + titre + ' »',false);
      fin = setTimeout(() => arreter(true),1700);
    });
    v.addEventListener('error', () => {
      arreter(true);
      commande.removeAttribute('role');
      afficher('Ouvrir la visite en vidéo',false);
    });
    salle.append(v);
    v.src = secours;
    return v;
  }
  async function lire() {
    clearTimeout(fin);
    clearTimeout(minuterie);
    const action = ++demande;
    if (!film) film = preparer();
    else if (!cadre.classList.contains('ma-projection') || film.ended) film.currentTime = 0;
    salle.classList.remove('ma-manuel');
    enAttente = true;
    film.loop = true;
    afficher('Mettre la visite en pause',true);
    // Garder le portrait si le navigateur exige un geste ou ne répond pas.
    // Le prochain toucher du portrait ou du sceau relance play() dans ce geste.
    function manuel() {
      if (demande !== action) return;
      arreter(true);
      salle.classList.add('ma-manuel');
    }
    attenteLecture = setTimeout(manuel, 8000);
    try {
      await film.play();
    } catch {
      manuel();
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
        !vues[0].complete || document.body.classList.contains('menu-open')) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      if (!autoPossible || !visible || document.hidden || reduire.matches || document.body.classList.contains('menu-open')) return;
      autoPossible = false;
      lire();
    },2900);
  }
  // Le délai part du portrait visible, sans attendre les autres médias de la page.
  vues[0].addEventListener('load',lancer,{once:true});
  vues[0].addEventListener('error',lancer,{once:true});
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
    const image = vues[index];
    if (image.dataset.image && !image.hasAttribute('src')) {
      image.loading = 'eager';
      image.srcset = image.dataset.imageSet;
      image.src = image.dataset.image;
    }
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
      if (commande.contains(e.target) || volume.contains(e.target)) boutons.querySelector('[data-delta="1"]').focus({preventScroll:true});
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
    const filmLie = document.querySelector('.ma-vers-film');
    filmLie.href = page.querySelector('a').href;
    filmLie.setAttribute('aria-label','Voir la visite vidéo · ' + page.querySelector('summary').textContent);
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
