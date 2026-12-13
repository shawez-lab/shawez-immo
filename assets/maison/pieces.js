(() => {
  const section = document.getElementById('prix-par-pieces');
  if (!section) return;
  const menu = section.querySelector('.dp-choix');
  const fiches = Array.from(section.querySelectorAll('.dp-vente'));
  if (!menu || menu.children.length || !fiches.length) return;
  const choix = new Map(), groupes = new Map();

  function afficher(active) {
    for (const [fiche, bouton] of choix) {
      fiche.hidden = fiche !== active;
      bouton.setAttribute('aria-pressed', String(fiche === active));
    }
  }

  for (const fiche of fiches) {
    const {type, pieces} = fiche.dataset;
    if (!groupes.has(type)) {
      const groupe = document.createElement('div');
      groupe.setAttribute('role','group');
      groupe.setAttribute('aria-label',type);
      const nom = document.createElement('span');
      nom.textContent = type;
      groupe.append(nom);
      groupes.set(type,groupe);
    }
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.textContent = pieces === '5' ? '5+' : pieces;
    bouton.setAttribute('aria-label', fiche.querySelector('h3').textContent);
    bouton.addEventListener('click', () => afficher(fiche));
    groupes.get(type).append(bouton);
    choix.set(fiche,bouton);
  }
  menu.append(...groupes.values());
  afficher(fiches.find(f => f.dataset.pieces === '3') || fiches[0]);
  section.classList.add('dp-actif');
})();
