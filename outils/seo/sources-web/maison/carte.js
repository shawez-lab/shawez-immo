/* Atlas de Dijon. Contours simplifiés de outils/seo/dijon-quartiers.geojson,
   Dijon Métropole, conseils de quartier, couche 66, relevé du 18 novembre 2026.
   Projection locale, nord en haut. Repères : point, libellé, coude, fin du filet.
   Seul le tableau éditorial fournit les prix, le millésime et les liens. */
(() => {
  const section = document.getElementById('comparer');
  const cadre = section?.querySelector(':scope > div:first-child');
  const tableau = section?.querySelector('.prix-table');
  if (!cadre || !tableau || cadre.querySelector('.atlas-dijon')) return;

  const contours = {
    'bourroches-port-du-canal-valendons-montagne-sainte-anne': {
      nom: 'Bourroches', repere: [210, 239, 2, 273, 175, 114],
      d: 'M226,209 220,215 217,217 213,218 197,221 162,230 159,232 131,244 119,251 128,258 155,260 178,266 184,259 183,259 184,258 187,259 189,256 204,259 208,261 206,262 208,263 213,266 217,258 220,260 215,268 218,271 223,277 225,267 230,273 233,256 237,243 241,217 235,215Z'
    },
    'centre-ville': {
      nom: 'Centre-Ville', repere: [260, 195, 478, 179, 344, 359],
      d: 'M262,175 260,175 247,180 244,180 241,181 240,183 238,182 237,185 226,184 217,188 209,191 222,190 234,192 238,201 239,206 231,203 226,209 235,215 256,225 263,214 266,213 267,211 271,214 274,215 280,221 284,193 284,193 283,190 277,185 276,184 271,179 272,177 267,175Z'
    },
    'chevreul-parc': {
      nom: 'Chevreul · Parc', repere: [258, 247, 213, 312, 236, 222],
      d: 'M241,217 237,243 233,256 230,273 232,276 237,272 243,270 247,268 249,268 250,270 254,269 256,270 258,268 270,279 284,264 281,260 279,252 290,258 293,268 293,267 308,261 312,267 321,274 324,279 335,289 341,294 346,299 347,301 350,296 369,310 368,298 356,287 353,280 351,265 349,261 338,254 334,253 330,253 326,256 318,258 314,255 295,238 291,233 293,231 292,230 289,231 286,227 280,221 274,215 271,214 267,211 266,213 263,214 256,225Z'
    },
    'fontaine-d-ouche-faubourg-raines-larrey-motte-giron': {
      nom: 'Fontaine|d’Ouche', repere: [139, 207, 2, 203, 112, 83],
      d: 'M194,191 190,190 188,187 187,183 181,176 170,168 160,166 155,164 154,165 150,166 149,167 148,170 146,172 144,175 138,173 136,177 117,170 115,166 108,169 105,169 102,171 101,170 100,173 100,172 99,172 99,174 97,174 96,175 93,175 93,176 88,179 87,181 85,181 84,183 86,183 85,190 86,190 87,195 91,196 100,195 101,196 102,200 109,199 105,203 95,211 96,225 104,238 119,251 131,244 159,232 162,230 197,221 213,218 217,217 220,215 226,209 231,203 239,206 238,201 234,192 222,190 209,191 204,191 194,191Z'
    },
    'gresilles': {
      nom: 'Grésilles', repere: [314, 154, 478, 113, 356, 392],
      d: 'M309,74 309,76 299,145 295,170 295,170 314,170 317,170 322,170 324,170 337,166 335,159 323,135 321,129 321,119 322,119 331,124 335,124 336,120 337,120 339,114 342,114 344,112 347,111 347,107 352,100 351,96 335,93 331,97 325,95 322,89 318,86 320,84Z'
    },
    'maladiere-drapeau-clemenceau': {
      nom: 'Maladière', repere: [279, 156, 2, 89, 190, 103],
      d: 'M255,136 257,139 261,148 264,167 265,168 264,170 262,173 262,175 267,175 272,177 271,179 276,184 277,185 283,190 284,193 284,193 288,193 290,193 293,184 295,170 295,170 299,145 293,144 273,135 258,134 256,135Z'
    },
    'montchapet': {
      nom: 'Montchapet', repere: [216, 169, 2, 139, 166, 116],
      d: 'M194,191 204,191 209,191 217,188 226,184 237,185 238,182 240,183 241,181 244,180 247,180 260,175 262,175 262,173 264,170 265,168 264,167 261,148 257,139 256,138 257,145 256,147 242,144 244,149 233,147 230,155 228,155 224,151 219,146 212,142 206,135 202,151 203,153 198,168 198,172 196,176 196,186Z'
    },
    'universite': {
      nom: 'Université', repere: [323, 224, 478, 265, 366, 377],
      d: 'M368,298 367,287 372,277 385,259 386,254 391,250 395,249 396,248 384,246 385,245 378,243 371,241 358,237 358,230 356,230 351,218 361,217 364,218 363,204 365,204 364,200 362,197 349,198 342,197 336,198 331,197 331,191 333,180 324,170 322,170 317,170 314,170 295,170 293,184 290,193 288,193 284,193 280,221 286,227 289,231 292,230 293,231 291,233 295,238 314,255 318,258 326,256 330,253 334,253 338,254 349,261 351,265 353,280 356,287Z'
    },
    'varennes-toison-d-or-joffre': {
      nom: 'Varennes', repere: [276, 106, 478, 51, 339, 382],
      d: 'M255,136 256,135 258,134 273,135 293,144 299,145 309,76 309,74 304,71 299,65 291,61 292,58 284,54 287,43 288,36 292,27 282,10 280,19 271,20 270,22 265,25 263,27 252,29 254,35 249,37 251,48 253,63 259,85 246,87 245,96 247,112 252,121Z'
    }
  };

  const quartiers = Array.from(tableau.tBodies[0]?.rows || [], ligne => {
    const lien = ligne.querySelector('th a[href]');
    const cle = lien?.pathname.split('/').filter(Boolean).pop();
    if (!Object.hasOwn(contours, cle) || ligne.cells.length !== 3) return null;
    return {
      ...contours[cle], cle, lien, ligne,
      titre: lien.textContent.trim(),
      appartement: ligne.cells[1].textContent.trim(),
      maison: ligne.cells[2].textContent.trim()
    };
  });

  // En cas d'évolution du périmètre, garder le tableau d'origine seul.
  if (quartiers.includes(null) || new Set(quartiers.map(q => q.cle)).size !== Object.keys(contours).length) return;

  function repere(q) {
    const [x, y, tx, ty, coude, fin] = q.repere;
    const gauche = tx < 10;
    const debut = gauche ? 0 : tx < fin ? tx - 140 : fin;
    const largeur = gauche ? fin : tx - debut + 2;
    const mots = q.nom.split('|');
    const texte = mots.map((mot, i) =>
      `<text x="${tx}" y="${ty + 6 + i * 19 - (mots.length - 1) * 9.5}">${mot}</text>`
    ).join('');
    return `<g class="atlas-repere" aria-hidden="true" text-anchor="${gauche ? 'start' : 'end'}">
      <path class="atlas-trait" d="M${x} ${y} L${coude} ${ty} H${fin}"/>
      <circle cx="${x}" cy="${y}" r="3.5"/>
      <rect x="${debut}" y="${ty - 20}" width="${largeur}" height="40"/>
      ${texte}
    </g>`;
  }

  const figure = document.createElement('figure');
  figure.className = 'atlas-dijon';
  figure.innerHTML = `
    <svg viewBox="0 0 480 336" role="radiogroup" aria-label="Choisir un quartier de Dijon pour comparer les prix au mètre carré">
      <g class="atlas-nord" transform="translate(30 42)" aria-hidden="true">
        <circle r="16"/><path d="M-21 0H21 M0 -22V22 M-10 -10L10 10 M10 -10L-10 10"/>
        <path d="M0 -21L5 0L0 21L-5 0Z" fill="#faf7f1"/>
        <path d="M0 -21L5 0H-5Z" fill="currentColor"/>
        <text y="-27" text-anchor="middle">N</text>
      </g>
      <text class="atlas-aide" x="68" y="36" aria-hidden="true">Choisir un quartier</text>
      <text class="atlas-date" x="68" y="56" aria-hidden="true"></text>
      ${quartiers.map(q => `<path class="atlas-sol" d="${q.d}" role="radio" tabindex="-1" aria-checked="false"/>`).join('')}
      ${quartiers.map(repere).join('')}
    </svg>
    <figcaption class="atlas-detail" id="atlas-detail">
      <a class="atlas-lien"><span></span><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 17 17 3M5 3H17V15"/></svg></a>
      <span class="atlas-prix">Appartement<b></b></span>
      <span class="atlas-prix">Maison<b></b></span>
    </figcaption>`;
  const lien = figure.querySelector('.atlas-lien');
  const [appart, maison] = figure.querySelectorAll('.atlas-prix b');
  const periode = tableau.caption?.textContent.match(/\b20\d\d\b/)?.[0] || '';
  figure.querySelector('.atlas-date').textContent = 'Prix médian au m²' + (periode ? ' · ' + periode : '');
  const zones = Array.from(figure.querySelectorAll('[role=radio]'));
  const reperes = figure.querySelectorAll('.atlas-repere');
  let actif = -1;
  let fixe = false;

  function choisir(index) {
    if (actif === index) return;
    if (actif >= 0) {
      zones[actif].setAttribute('aria-checked', 'false');
      zones[actif].setAttribute('tabindex', '-1');
      reperes[actif].classList.remove('atlas-actif');
      quartiers[actif].ligne.classList.remove('atlas-actif');
    }
    const q = quartiers[index];
    actif = index;
    zones[index].setAttribute('aria-checked', 'true');
    zones[index].setAttribute('tabindex', '0');
    reperes[index].classList.add('atlas-actif');
    q.ligne.classList.add('atlas-actif');
    lien.href = q.lien.getAttribute('href');
    lien.setAttribute('aria-label', 'Voir les ventes du quartier ' + q.titre);
    lien.firstElementChild.textContent = q.nom.replace('|', ' ');
    appart.textContent = q.appartement;
    maison.textContent = q.maison;
  }

  zones.forEach((zone, i) => {
    const q = quartiers[i];
    zone.setAttribute('aria-controls', 'atlas-detail');
    zone.setAttribute('aria-label', `${q.titre}. Prix médians au mètre carré${periode ? ' en ' + periode : ''}, appartements ${q.appartement}, maisons ${q.maison}`);
    for (const cible of [zone, reperes[i]]) {
      cible.addEventListener('pointerenter', event => {
        if (!fixe && event.pointerType === 'mouse') choisir(i);
      });
      cible.addEventListener('click', () => {
        // Garder le lien choisi même quand le pointeur traverse un autre quartier.
        fixe = true;
        choisir(i);
        zone.focus({preventScroll:true});
      });
    }
    zone.addEventListener('focus', () => {
      choisir(i);
      reperes[i].classList.add('atlas-focus');
    });
    zone.addEventListener('blur', () => reperes[i].classList.remove('atlas-focus'));
    zone.addEventListener('keydown', event => {
      const n = zones.length;
      const touches = {
        ArrowRight: (i+1)%n, ArrowDown: (i+1)%n,
        ArrowLeft: (i+n-1)%n, ArrowUp: (i+n-1)%n,
        Home: 0, End: n-1, ' ': i, Enter: i
      };
      if (!Object.hasOwn(touches, event.key)) return;
      event.preventDefault();
      fixe = true;
      choisir(touches[event.key]);
      zones[actif].focus();
    });
    q.ligne.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') choisir(i);
    });
    q.lien.addEventListener('focus', () => choisir(i));
  });
  figure.addEventListener('pointerleave', () => { fixe = false; });
  figure.addEventListener('focusout', e => {
    if (!figure.contains(e.relatedTarget)) fixe = false;
  });
  choisir(quartiers.findIndex(q => q.cle === 'centre-ville'));
  cadre.insertBefore(figure, cadre.querySelector(':scope > .btn-row'));
})();
