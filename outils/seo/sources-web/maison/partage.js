/* Ne rien transmettre sans geste du lecteur. Les fichiers restent disponibles sans JS. */
(() => {
  const box = document.querySelector('.sa-partage');
  if (!box) return;
  const url = document.querySelector('link[rel="canonical"]').href;
  const title = document.querySelector('meta[property="og:title"]').content;
  const description = document.querySelector('meta[name="description"]').content;
  const manuel = box.querySelector('.sa-manuel');
  const message = box.querySelector('.sa-etat');
  // Garder le retour au voisinage du bouton, même avec les deux cartes ouvertes.
  box.addEventListener('click', e => {
    const bouton = e.target.closest('button');
    if (!bouton) return;
    const bloc = bouton.closest('.sa-liens, .sa-insta');
    if (bloc && bloc.nextElementSibling !== message) bloc.after(message,manuel);
  },true);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => document.body.classList.toggle('sa-en-vue',e.isIntersecting)).observe(box);
  }
  function etat(texte) {
    message.textContent = texte;
    manuel.hidden = true;
  }
  async function copier(texte, retour) {
    try {
      await navigator.clipboard.writeText(texte);
      etat(retour);
    } catch {
      etat('Sélectionnez le texte ci-dessous et copiez-le.');
      manuel.value = texte;
      manuel.hidden = false;
      manuel.focus();
      manuel.select();
    }
  }
  function bouton(selecteur, action) {
    const b = box.querySelector(selecteur);
    b.hidden = false;
    b.addEventListener('click',action);
  }
  bouton('.sa-copie', () => copier(url,'Lien copié.'));
  bouton('.sa-legende', () => copier([title,description,url].join('\n\n'),'Légende et lien copiés.'));
  if (typeof navigator.share !== 'function') return;
  async function partager(params) {
    etat('');
    try {
      await navigator.share(params);
    } catch (e) {
      if (e.name !== 'AbortError') etat(params.files ?
        'Enregistrez le visuel puis ajoutez-le dans votre application.' :
        'Utilisez « Copier le lien » pour partager cet article.');
    }
  }
  bouton('.sa-natif', () => partager({title,url}));
  if (typeof navigator.canShare !== 'function' || typeof File !== 'function') return;
  // Le fichier doit être prêt avant le toucher sur iOS.
  box.querySelector('.sa-insta').addEventListener('toggle', async function preparer() {
    if (!this.open) return;
    this.removeEventListener('toggle',preparer);
    for (const carte of box.querySelectorAll('.sa-carte')) {
      const lien = carte.querySelector('.sa-enregistrer');
      try {
        const res = await fetch(lien.href,{cache:'force-cache'});
        if (!res.ok) continue;
        const blob = await res.blob();
        if (blob.type !== 'image/jpeg') continue;
        const files = [new File([blob],lien.download,{type:'image/jpeg'})];
        if (!navigator.canShare({files})) continue;
        const envoyer = carte.querySelector('.sa-envoyer');
        envoyer.hidden = false;
        envoyer.addEventListener('click', () => partager({files}));
      } catch {
        // Les liens de téléchargement restent utilisables.
      }
    }
  });
})();
