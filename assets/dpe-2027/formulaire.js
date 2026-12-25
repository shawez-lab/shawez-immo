/* Formulaire de la page /dpe-2027-dijon/. Le calcul est dans lettre.js.
   Le numéro part du navigateur vers la base publique de l'ADEME, jamais vers ce site. */
(() => {
  'use strict';
  const calcul = window.DPE2027;
  const recherche = document.getElementById('dpe-recherche'), papier = document.getElementById('dpe-papier');
  const resultat = document.getElementById('dpe-resultat');
  if (!calcul || !recherche || !papier || !resultat) return;

  const BASE = 'https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines?';
  const FICHE = 'https://observatoire-dpe-audit.ademe.fr/afficher-dpe/';
  const CHAMPS = ['date_etablissement_dpe', 'date_fin_validite_dpe', 'surface_habitable_logement', 'surface_habitable_immeuble',
    'conso_5_usages_par_m2_ep', 'conso_5_usages_par_m2_ef', 'emission_ges_5_usages_par_m2', 'etiquette_dpe', 'type_batiment',
    'classe_altitude', 'nom_commune_ban', 'type_energie_n1', 'type_energie_n2', 'type_energie_n3',
    'conso_5_usages_ef_energie_n1', 'conso_5_usages_ef_energie_n2', 'conso_5_usages_ef_energie_n3'].join(',');
  // vingt-cinq logements tout électriques de Dijon : ils disent quel coefficient la base utilise ce jour-là (voir facteurBase)
  const TEMOINS = 'code_insee_ban:21231 AND type_energie_n1:"Électricité" AND NOT _exists_:type_energie_n2'
    + ' AND conso_5_usages_par_m2_ef:[150 TO 400] AND date_etablissement_dpe:[2025-01-01 TO 2026-12-31]';
  const JOUR_J = new Date('2027-01-01T00:00:00+01:00');

  const nombre = v => Math.round(v).toLocaleString('fr-FR');
  const jour = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');

  async function lire(qs, size, select) {
    const stop = new AbortController(), minuteur = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch(BASE + new URLSearchParams({ qs, size, select }), { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error('ADEME ' + r.status);
      return (await r.json()).results || [];
    } finally { clearTimeout(minuteur); }
  }

  const balise = (nom, texte, classe) => {
    const e = document.createElement(nom);
    if (texte) e.textContent = texte;
    if (classe) e.className = classe;
    return e;
  };

  function carte(titre, etat) {
    const p = balise('p', '', 'dp-carte');
    p.append(balise('span', titre), balise('b', etat.lettre, 'dp-lettre dp-' + etat.lettre),
      balise('span', nombre(etat.conso) + ' kWh/m²/an'));
    return p;
  }

  /* Ce que l'on dit d'un logement. fiche : la ligne de l'ADEME, absente pour une saisie à la main. */
  function phrases(r, fiche, aujourdhui = new Date()) {
    const dit = [], { papier: avant, en2026, neuf } = r, passe = aujourdhui >= JOUR_J;
    const ecart = avant.lettre.charCodeAt(0) - neuf.lettre.charCodeAt(0);
    const dejaBonne = r.date < '2026-01-01' && en2026.lettre === neuf.lettre;
    if (r.date >= '2027-01-01') dit.push(`Ce DPE est déjà au nouveau calcul. Votre logement est classé ${neuf.lettre}.`);
    else if (ecart > 0) {
      dit.push(`Votre logement gagne ${['', 'une lettre', 'deux lettres', 'trois lettres'][ecart] || ecart + ' lettres'}.`);
      if (dejaBonne) dit.push('Il est déjà dans cette classe depuis le 1er janvier 2026. L’attestation se télécharge dès maintenant sur la fiche officielle.');
      else {
        if (r.date < '2026-01-01' && en2026.lettre !== avant.lettre) dit.push(`En 2026, il était déjà passé en ${en2026.lettre}.`);
        dit.push(passe ? 'L’attestation se télécharge sur la fiche officielle.' : 'L’attestation se télécharge sur la fiche officielle à partir du 1er janvier 2027.');
      }
    } else {
      dit.push(`Votre logement reste en ${neuf.lettre}.`);
      if (r.parLeClimat) dit.push('Sa lettre vient des émissions de gaz à effet de serre, et le nouveau calcul ne les change pas.');
      else if (r.manque && r.manque <= 40) dit.push(`Il faudrait ${r.manque} kWh/m²/an de moins pour passer en ${String.fromCharCode(neuf.lettre.charCodeAt(0) - 1)}.`);
    }
    if (r.presLimite) dit.push('Il est tout près d’une limite. Seule l’attestation officielle tranche.');
    if (!fiche) return dit;
    if (!fiche.surface_habitable_logement) dit.push('Ce numéro est celui de l’immeuble entier.');
    if (fiche.type_batiment === 'maison') {
      if ('EFG'.includes(neuf.lettre)) dit.push('Pour vendre cette maison, il faut aussi un audit énergétique, à remettre dès la première visite.');
      else if ('EFG'.includes(avant.lettre)) dit.push('Cette maison quitte les classes où un audit énergétique est obligatoire pour vendre. Votre notaire peut vous le confirmer.');
    }
    const fin = String(fiche.date_fin_validite_dpe || '').slice(0, 10);
    if (fin && new Date(fin + 'T23:59:59') < aujourdhui) dit.push(`Attention, ce DPE n’est plus valable depuis le ${jour(fin)}. Il faut le refaire avant de vendre ou de louer.`);
    return dit;
  }

  function lien(href, texte, dehors) {
    const a = balise('a', texte);
    a.href = href;
    if (dehors) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  function montrer(...elements) {
    resultat.replaceChildren(...elements);
    resultat.removeAttribute('aria-busy');
    const b = resultat.getBoundingClientRect();
    if (b.top < 80 || b.bottom > innerHeight) {
      const doux = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultat.scrollIntoView({ block: b.height > innerHeight - 120 ? 'start' : 'center', behavior: doux ? 'smooth' : 'auto' });
    }
  }

  const message = (texte, ...suite) => montrer(balise('p', texte, 'dp-gros'), ...suite);

  function montrerLettres(r, fiche, numero) {
    const cartes = balise('div', '', 'dp-cartes');
    if (r.date < '2027-01-01') cartes.append(carte('Sur votre DPE', r.papier));
    cartes.append(carte(r.date < '2027-01-01' ? 'Au 1er janvier 2027' : 'Votre lettre', r.neuf));
    const [premiere, ...suite] = phrases(r, fiche), liens = balise('p', '', 'dp-liens');
    liens.append(numero ? lien(FICHE + numero, 'Ouvrir la fiche officielle', true)
      : lien('https://observatoire-dpe-audit.ademe.fr/', 'Aller sur le site officiel', true));
    liens.append(lien('/estimation-immobiliere-dijon/?commune=' + encodeURIComponent((fiche && fiche.nom_commune_ban) || 'Dijon')
      + '&origine=%2Fdpe-2027-dijon%2F#formulaire', 'Estimer ce logement'));
    montrer(cartes, balise('p', premiere, 'dp-gros'), ...suite.map(t => balise('p', t)), liens);
  }

  recherche.addEventListener('submit', async e => {
    e.preventDefault();
    const champ = recherche.elements.numero, bouton = recherche.querySelector('button');
    const numero = calcul.numero(champ.value);
    champ.setAttribute('aria-invalid', String(!numero));
    if (!numero) {
      message('Ce numéro n’est pas complet.', balise('p', 'Il compte 13 caractères, soit quatre chiffres, une lettre, sept chiffres et une dernière lettre.'));
      champ.focus();
      return;
    }
    champ.value = numero;
    bouton.disabled = true;
    resultat.setAttribute('aria-busy', 'true');
    resultat.replaceChildren(balise('p', 'Recherche dans la base de l’ADEME…'));
    try {
      const [fiches, temoins] = await Promise.all([
        lire(`numero_dpe:"${numero}"`, 1, CHAMPS),
        lire(TEMOINS, 25, 'conso_5_usages_par_m2_ep,conso_5_usages_par_m2_ef').catch(() => [])
      ]);
      const fiche = fiches[0], r = fiche && calcul.depuisBase(fiche, calcul.facteurBase(temoins));
      if (r) montrerLettres(r, fiche, numero);
      else if (fiche) {
        message('Pour ce logement, je préfère ne pas donner de lettre.',
          balise('p', 'Sa fiche a une particularité que ce calcul ne sait pas lire. L’attestation officielle donnera la bonne.'),
          lien(FICHE + numero, 'Ouvrir la fiche officielle', true));
      } else {
        message('Ce numéro n’est pas dans la base.',
          balise('p', 'Vérifiez chaque caractère, le dernier est une lettre. Les logements neufs et les locaux professionnels ont une autre base, et un DPE d’avant juillet 2021 n’est plus valable.'));
      }
    } catch {
      papier.open = true;
      message('La base de l’ADEME ne répond pas.', balise('p', 'Réessayez dans une minute, ou recopiez les chiffres de votre DPE juste en dessous.'));
    }
    bouton.disabled = false;
  });

  const saisie = papier.querySelector('form'), finale = document.getElementById('dpe-finale');
  const toutElectrique = () => saisie.elements.energie.value === 'electrique';
  const ajuster = () => { finale.hidden = toutElectrique(); };
  saisie.addEventListener('change', ajuster);
  ajuster();

  saisie.addEventListener('submit', e => {
    e.preventDefault();
    const lu = n => parseFloat(String(saisie.elements[n].value).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.'));
    const date = saisie.elements.date.value, primaire = lu('primaire');
    const r = calcul.depuisPapier({
      surface: lu('surface'), primaire, emissions: lu('emissions'), date,
      finale: toutElectrique() ? primaire / (date < '2026-01-01' ? 2.3 : 1.9) : lu('finale')
    });
    if (r) montrerLettres(r);
    else message('Ces chiffres ne vont pas ensemble.', balise('p', toutElectrique()
      ? 'Reprenez la surface, la consommation et les émissions sur la première page.'
      : 'L’énergie finale est toujours plus petite que la consommation affichée à côté de la lettre.'));
  });
})();
