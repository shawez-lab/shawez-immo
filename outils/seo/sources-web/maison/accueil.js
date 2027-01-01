/* Accueil 2027 · une image, une idée. Aucun film n'est chargé au premier écran. */
(() => {
  const cadre = document.querySelector('.ma-scene');
  if (!cadre) return;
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
  const portrait = document.querySelector('.ma-valeur figure img');
  if (portrait) {
    const ref = suivant('sa.portraits.2', ['shawez-ali-telephone-fauteuil-costume-marine','shawez-ali-portrait-sourire-veste-verte','shawez-ali-chemise-blanche-cuisine-claire','shawez-ali-portrait-exterieur-ciel-bleu']);
    portrait.alt = 'Shawez Ali, agent immobilier en Bourgogne';
    portrait.removeAttribute('srcset');
    portrait.removeAttribute('sizes');
    portrait.src = '/assets/journal/portraits/' + ref + '.webp';
  }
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
      document.querySelectorAll('.ma-facade,.ma-planches,.ma-histoire,.ma-valeur figure,.ma-galerie figure,#film,.acc-equipe article').forEach(e => entree.observe(e));
    }
  }
})();
