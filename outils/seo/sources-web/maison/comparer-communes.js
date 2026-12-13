/* Les valeurs se lisent dans la série annuelle de la page, sans requête ni stockage. */
(() => {
  const titre = document.getElementById('le-tableau');
  const tableau = titre?.nextElementSibling;
  const reference = document.getElementById('serie-dijon');
  if (!reference || !tableau?.matches('table') || !tableau.tBodies.length) return;
  const prix = (el) => el?.textContent.trim().replace(/ +€/g, ' €');
  const entier = (el) => Number(el?.textContent.replace(/\s/g, ''));
  const ville = (lien, ventes, appartement, maison) => ({
    nom: lien.textContent.trim(), href: lien.getAttribute('href'), ventes, prix: [appartement, maison]
  });
  const liste = [ville(reference.querySelector('a'),
    entier(reference.querySelector('[data-n="app"]')) + entier(reference.querySelector('[data-n="mai"]')),
    prix(reference.querySelector('[data-prix="app"]')), prix(reference.querySelector('[data-prix="mai"]')))];
  for (const ligne of tableau.tBodies[0].rows) {
    const [nom, total, app, maison] = ligne.cells;
    if (!nom?.querySelector('a') || !maison) return;
    liste.push(ville(nom.querySelector('a'), entier(total), prix(app), prix(maison)));
  }
  if (liste.length < 2 || !liste.every(v => Number.isInteger(v.ventes) && v.ventes >= 30 &&
    v.prix.every(p => p === '—' || p?.endsWith('€/m²')) && /^\/prix-immobilier-[a-z-]+\/$/.test(v.href))) return;
  const villes = new Map(liste.sort((a,b) => a.nom.localeCompare(b.nom,'fr')).map(v => [v.nom,v]));
  const section = document.createElement('section');
  section.className = 'dvf-choix';
  section.setAttribute('aria-label','Comparer deux communes de Côte-d’Or');
  section.innerHTML = '<p class="dvf-millesime">Ventes DVF · 2023 à 2025</p>' +
    '<div class="dvf-options"><label>Commune<select></select></label>' +
    '<label>Comparer avec<select></select></label></div>' +
    '<div class="dvf-lecture" aria-live="polite" aria-atomic="true"></div>' +
    '<p class="dvf-precision">Prix médians au m², arrondis à la dizaine d’euros. Un tiret signifie que moins de dix ventes de ce type ont été retenues.</p>';
  const choix = [...section.querySelectorAll('select')];
  const resultat = section.querySelector('.dvf-lecture');
  function noeud(tag,texte) {
    const el = document.createElement(tag);
    el.textContent = texte;
    return el;
  }
  function afficher() {
    const [a,b] = choix.map(s => villes.get(s.value));
    if (!a || !b || a === b) return;
    for (const [i,s] of choix.entries()) {
      for (const o of s.options) o.disabled = o.value === choix[1-i].value;
    }
    const donnees = document.createDocumentFragment();
    for (const v of [a,b]) {
      const nom = noeud('strong',v.nom);
      nom.className = 'dvf-entete';
      donnees.append(nom);
    }
    for (const [i,libelle] of ['Appartements','Maisons','Ventes de logements'].entries()) {
      const dt = noeud('div',libelle);
      dt.className = 'dvf-libelle';
      donnees.append(dt);
      for (const v of [a,b]) {
        const val = i === 2 ? v.ventes.toLocaleString('fr-FR') : v.prix[i];
        const chiffre = noeud('div',val);
        chiffre.prepend(Object.assign(noeud('span',v.nom+' '),{className:'dvf-hors-vue'}));
        donnees.append(chiffre);
      }
    }
    for (const v of [a,b]) {
      const lien = noeud('a','Prix à '+v.nom);
      lien.href = v.href;
      donnees.append(lien);
    }
    resultat.replaceChildren(donnees);
  }
  for (const [i,s] of choix.entries()) {
    for (const nom of villes.keys()) s.add(new Option(nom,nom));
    const defaut = i ? 'Talant' : 'Dijon';
    s.value = villes.has(defaut) ? defaut : liste[i].nom;
    s.addEventListener('change',afficher);
  }
  afficher();
  tableau.before(section);
})();
