/* Album à défilement manuel. Les liens fonctionnent aussi sans JavaScript. */
(() => {
  const cadre = document.querySelector('.ma-scene');
  if (!cadre) return;
  const vues = Array.from(cadre.querySelectorAll('.ma-vue'));
  const detail = cadre.querySelector('.ma-detail');
  const boutons = cadre.querySelector('.ma-pager');
  const adresses = Array.from(document.querySelectorAll('.ma-galerie a'));
  const entrees = [
    ['Le film · 42 s', 'Visite d’une longère', '/film-equipe-poster-960.webp', '#films'],
    ['La cour intérieure', 'Beaune', '/assets/maison/escalier-640.webp'],
    ['Vue sur les toits', 'Dijon', '/assets/maison/clocher-640.webp'],
    ['Le château', 'Saint-Gervais-en-Vallière', '/assets/maison/salon-640.webp']
  ];
  if (!boutons || !detail || vues.length !== entrees.length) return;
  let index = 0;
  function avancer(delta) {
    index = (index + delta + vues.length) % vues.length;
    vues.forEach((v,i) => {
      v.classList.toggle('ma-active', i === index);
      v.setAttribute('aria-hidden', String(i !== index));
    });
    const [legende, ville, src, lien] = entrees[index];
    detail.querySelector('small').textContent = legende;
    detail.querySelector('strong').textContent = ville;
    detail.querySelector('img').src = src;
    detail.href = lien || adresses[index-1]?.href || '/biens-a-vendre-dijon/';
    boutons.querySelector('.ma-count span').textContent = String(index + 1).padStart(2,'0');
    boutons.style.setProperty('--t',(index*100)+'%');
  }
  boutons.querySelectorAll('button').forEach(b => b.addEventListener('click', () => avancer(Number(b.dataset.delta))));
  cadre.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      avancer(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  let debut;
  cadre.addEventListener('touchstart', e => { debut = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
  cadre.addEventListener('touchend', e => {
    if (!debut || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - debut.clientX;
    const dy = e.changedTouches[0].clientY - debut.clientY;
    if (Math.abs(dx) > Math.max(55, 1.65*Math.abs(dy))) avancer(dx > 0 ? -1 : 1);
    debut = null;
  }, {passive:true});
  boutons.hidden = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entree]) => document.body.classList.toggle('ma-ouvert',entree.intersectionRatio > .27),{threshold:[0,.27]}).observe(cadre);
    const estimation = document.querySelector('.ma-entre');
    if (estimation) new IntersectionObserver(([entree]) => document.body.classList.toggle('ma-estimation',entree.isIntersecting)).observe(estimation);
  }
})();
