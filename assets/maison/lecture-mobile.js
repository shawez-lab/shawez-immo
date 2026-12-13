// Seuls les contenus qui débordent nécessitent une étape de tabulation.
(() => {
  const regions = Array.from(document.querySelectorAll('main .article table:not([tabindex]), main .acc-equipe:not([tabindex])'));
  if (!regions.length) return;
  for (const zone of regions) {
    if (zone.tagName !== 'TABLE') continue;
    // Dans WebKit, focaliser le tableau ne suffit pas pour déplacer ses colonnes.
    zone.addEventListener('keydown', e => {
      if (e.target !== zone || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey ||
          zone.tabIndex !== 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const direction = e.key === 'ArrowLeft' ? -1 : 1;
      e.preventDefault();
      zone.scrollLeft += direction * Math.max(40, Math.round(zone.clientWidth * .6));
    });
  }
  const ajuster = () => {
    for (const zone of regions) {
      const active = zone.scrollWidth > zone.clientWidth + 1 &&
        /^(auto|scroll)$/.test(getComputedStyle(zone).overflowX);
      if (active) zone.setAttribute('tabindex', '0');
      else zone.removeAttribute('tabindex');
    }
  };
  if ('ResizeObserver' in window) {
    const observateur = new ResizeObserver(ajuster);
    for (const zone of regions) observateur.observe(zone);
  }
  window.addEventListener('resize', ajuster);
  window.addEventListener('pageshow', ajuster);
  document.fonts?.ready.then(ajuster);
  ajuster();
})();
