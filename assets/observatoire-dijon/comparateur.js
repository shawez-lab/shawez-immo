(() => {
  'use strict';
  const secteur = document.getElementById('od-secteur');
  const type = document.getElementById('od-type');
  const sortie = document.getElementById('od-resultat');
  if (!secteur || !type || !sortie) return;
  const nombre = x => Number(x).toLocaleString('fr-FR');
  function afficher() {
    const option = secteur.selectedOptions[0];
    const data = JSON.parse(option.dataset.ventes);
    const i = Number(type.value);
    const titre = document.createElement('h3');
    titre.textContent = option.text + ' · ' + type.selectedOptions[0].text;
    sortie.replaceChildren(titre);
    for (let j = 0; j < 2; j++) {
      const [n,a,m,b,p,s] = data[i+j];
      const bloc = document.createElement('div');
      const effectif = document.createElement('span');
      effectif.textContent = 'Janv. à juin ' + (2025+j) + ' · ' + nombre(n) + (n > 1 ? ' ventes' : ' vente');
      const prix = document.createElement('strong');
      prix.textContent = m ? nombre(m) + ' €/m²' : 'Prix non affiché';
      const detail = document.createElement('span');
      detail.textContent = m ? 'Moitié centrale de ' + nombre(a) + ' à ' + nombre(b) + ' €/m². Prix médian de ' + nombre(p) + ' €. Surface médiane de ' + s + ' m².' : 'Moins de 30 ventes retenues sur cette période.';
      bloc.append(effectif, prix, detail);
      sortie.append(bloc);
    }
    const formulaire = document.getElementById('od-formulaire');
    const url = new URL(formulaire.href);
    url.searchParams.set('commune', option.dataset.commune);
    formulaire.href = url.href;
  }
  for (const champ of [secteur, type]) champ.addEventListener('change', afficher);
  window.addEventListener('pageshow', afficher);
  afficher();
})();
