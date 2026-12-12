/* Carnet de visites · L’affiche est une image prioritaire. Le film n’est chargé
   qu’une fois le portrait affiché, ou sur demande explicite. */
(() => {
  const cadre = document.querySelector('.ma-scene');
  if (!cadre) return;
  const vues = [...cadre.querySelectorAll('.ma-vue')];
  const detail = cadre.querySelector('.ma-detail');
  const boutons = cadre.querySelector('.ma-pager');
  const adresses = [...document.querySelectorAll('.ma-galerie a')];
  const entrees = ['Carnet de visites', 'La cour de Beaune', 'Les toits de Dijon', 'Saint-Gervais-en-Vallière'];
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
  // Fichier, plans de légende, durée arrondie, visite.
  const visites = [
    ["01", "Les salons du château", "Bourgogne", 13, "chateau"],
    ["02", "La maison d’architecte", "Plombières-lès-Dijon", 8, "02"],
    ["03", "La cour pavée", "Les Antiquaires à Dijon", 8, "03"],
    ["04", "Maison Chevêche", "Pierre blonde et parquet", 12, "04"],
    ["05", "Le parquet blond", "République, Dijon", 8, "05"],
    ["06", "La suite avec spa", "Centre-ville de Dijon", 9, "spa"],
    ["07", "Le séjour", "Au coin du feu", 13, "07"],
    ["08", "L’automne", "Vue des hauteurs", 10, "08"],
    ["09", "Les terrasses", "Au-dessus des toits", 10, "09"],
    ["10", "La maison rénovée", "Bois et lumière", 11, "10"],
    ["11", "L’allée du château", "Près de Beaune", 8, "chateau"],
    ["12", "Sous la charpente", "Dijon", 9, "12"],
    ["13", "La maison de lierre", "Beaune", 8, "13"],
    ["14", "Le studio Marrakech", "Dijon", 9, "14"],
    ["15", "Face à Saint-Michel", "Dijon", 9, "15"],
    ["16", "Du piano au poêle", "La pièce à vivre", 9, "16"],
    ["17", "Bois et anthracite", "Dijon", 11, "studio"],
    ["18", "Le studio blanc", "Dijon", 8, "studio"],
    ["19", "La maison en pierre", "La cour et la piscine", 12, "19"],
    ["20", "À la nuit tombée", "La suite à Dijon", 8, "spa"]
  ];
  const [numero, titre, lieu, secondes] = suivant('sa.visites.1', visites, i => visites[i][4]);
  const portrait = document.querySelector('.ma-valeur figure img');
  if (portrait) {
    const ref = suivant('sa.portraits.1', ['s6188','s1328','film-02','s8823','film-03','g06']);
    portrait.src = '/assets/journal/portraits/' + ref + '.webp';
  }
  commande.href = '/assets/maison/films/' + numero + '.mp4';
  commande.querySelector('[href="#ma-bas"]').textContent = 'LE FILM · ' + secondes + ' S';
  const legende = 'Lire la visite « ' + titre + ' », ' + secondes + ' secondes, sans son';
  commande.setAttribute('aria-label',legende);
  commande.title = legende;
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
      afficher('Reprendre la visite « ' + titre + ' »',false);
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
