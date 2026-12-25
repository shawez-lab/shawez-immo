/* Assistant du site — bulle en bas à droite, branchée sur /api/chat.
   Aucune dépendance. Injecté avant </body> de toutes les pages publiques par outils/build.py.
   Rien n'est envoyé ni gardé dans le navigateur tant que le visiteur n'a pas écrit : la bulle est muette au chargement. */
(function () {
  'use strict';
  if (window.__chatShawez) return;
  window.__chatShawez = 1;
  if (/\/(admin|mon-espace)\//.test(location.pathname)) return;

  var API = '/api/chat';
  var CLE = 'se_chat_session', FIL = 'se_chat_fil';
  var session = '', echanges = [];
  try { session = localStorage.getItem(CLE) || ''; echanges = JSON.parse(sessionStorage.getItem(FIL)) || []; } catch (e) { }
  if (!/^[a-f0-9]{32}$/.test(session)) {
    var a = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    session = Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  // Le dialogue a son propre périmètre de styles, y compris sur les anciennes pages.
  var css = `
.sec-ouvrir {
  position:fixed; z-index:2147483000; right:max(16px,env(safe-area-inset-right,0px));
  bottom:calc(16px + env(safe-area-inset-bottom,0px) + var(--oai-h,0px));
  box-sizing:border-box; display:flex; align-items:center; justify-content:center;
  width:44px; height:44px; padding:0; border:0; border-radius:50%;
  color:#fffaf4; background:#641e32; box-shadow:0 3px 14px #250e1721; cursor:pointer;
}
.sec-ouvrir svg { width:21px; height:21px; flex:none }
.sec-ouvrir:focus-visible { outline:2px solid #641e32; outline-offset:3px }
body.menu-open .sec-ouvrir,body.film-on .sec-ouvrir,html.rdvx-actif .sec-ouvrir,
body:has(#bf-lb:not([hidden]),#est-form:focus-within) .sec-ouvrir { display:none }
@media(max-width:760px) {
  .sec-ouvrir { right:max(12px,env(safe-area-inset-right,0px)); bottom:calc(12px + env(safe-area-inset-bottom,0px) + var(--oai-h,0px)) }
  :where(#stickybar.show) ~ .sec-ouvrir { bottom:calc(76px + env(safe-area-inset-bottom,0px) + var(--oai-h,0px)) }
}
body:has(#sa-conversation[data-on]) #stickybar { visibility:hidden!important }
#sa-conversation {
  color-scheme:light;
  --fond:#fffdf9; --encre:#251e1a; --couleur:#641e32; --secondaire:#64544b;
  --filet:#dcd0c2; --surface:#f3ede4; --champ:#fff; --contour:#ab998f;
  --accent:#641e32; --inverse:#fffaf4;
  --bord:clamp(10px,2.7vw,18px);
  --bas:max(var(--bord),env(safe-area-inset-bottom,0px));
  --droite:max(var(--bord),env(safe-area-inset-right,0px));
  --gauche:max(var(--bord),env(safe-area-inset-left,0px));
  --haut:max(var(--bord),env(safe-area-inset-top,0px));
  position:fixed; z-index:2147483001; right:var(--droite);
  bottom:calc(var(--bas) + var(--decalage,0px));
  width:min(374px,calc(100vw - var(--droite) - var(--gauche)));
  max-height:min(480px,65vh,calc(var(--visible,100vh) - var(--haut) - var(--bas)));
  display:none; flex-direction:column; overflow:hidden;
  color:var(--encre); background:var(--fond); border:1px solid var(--filet); border-radius:12px;
  box-shadow:0 2px 6px #30151e12,0 12px 40px #30151e2e;
  font:500 16px/1.5 Manrope,Arial,sans-serif; text-align:left; letter-spacing:normal;
}
@media(prefers-color-scheme:dark) {
  #sa-conversation {
    color-scheme:dark;
    --fond:#30151e; --encre:#fff9f0; --couleur:#f6debd; --secondaire:#e1cfc3;
    --filet:#68444b; --surface:#482733; --champ:#42222b; --contour:#b49a94;
    --accent:#f4dfc3; --inverse:#33141f;
  }
}
#sa-conversation,#sa-conversation * { box-sizing:border-box; transition-property:none }
#sa-conversation[data-on] { display:flex }
#sa-conversation button { border:0; margin:0; display:grid; place-items:center; padding:0; cursor:pointer; flex:none; width:44px; height:44px; border-radius:7px; appearance:none }
#sa-conversation :is(a,button):focus-visible { outline:2px solid var(--couleur); outline-offset:2px }
#sa-conversation .sec-tete {
  display:flex; align-items:center; gap:11px; flex:none; padding:9px 9px 9px 16px;
  border-bottom:1px solid var(--filet); background:var(--fond); color:var(--encre);
}
#sa-conversation .sec-pt { width:36px; height:36px; flex:none; border-radius:6px; background:#641e32 url(/assets/maison/icone.svg) center/cover no-repeat }
#sa-conversation .sec-nom { font:490 22px/1.08 Newsreader,Georgia,serif; color:var(--couleur); letter-spacing:-.025em; padding-top:2px }
#sa-conversation .sec-sous { font-size:12.5px; line-height:1.35; color:var(--secondaire) }
#sa-conversation .sec-x { margin-left:auto; background:none; color:var(--couleur) }
#sa-conversation .sec-x:hover { background:var(--surface) }
#sa-conversation .sec-fil {
  display:flex; flex-direction:column; gap:10px; min-height:0;
  overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; padding:14px 15px;
}
#sa-conversation .sec-fil > * { flex:none; max-width:94%; overflow-wrap:anywhere; align-self:flex-start }
#sa-conversation .sec-parole { padding:9px 12px; white-space:pre-wrap; border-radius:10px 10px 10px 2px; color:var(--encre); background:var(--surface) }
#sa-conversation .sec-parole.moi { align-self:flex-end; background:var(--accent); color:var(--inverse); border-radius:10px 10px 2px 10px }
#sa-conversation .sec-parole:only-child { text-wrap:balance; background:transparent; color:var(--encre); max-width:none; padding:0 }
#sa-conversation .sec-parole a,#sa-conversation .sec-wa { color:inherit; text-decoration:underline; text-underline-offset:3px; font-weight:650 }
#sa-conversation .sec-wa { color:var(--couleur); font-size:15px; padding:10px 0 }
#sa-conversation .sec-pts { display:flex; gap:5px; padding:12px }
#sa-conversation .sec-pts i { width:6px; height:6px; border-radius:50%; background:var(--couleur) }
@media(prefers-reduced-motion:no-preference) {
  #sa-conversation .sec-pts i { animation:sec-b 1.1s infinite }
  #sa-conversation .sec-pts i:nth-child(2) { animation-delay:.16s }
  #sa-conversation .sec-pts i:nth-child(3) { animation-delay:.32s }
  @keyframes sec-b { 0%,60%,100% { opacity:.4; transform:translateY(0) } 30% { opacity:1; transform:translateY(-3px) } }
}
#sa-conversation .sec-bas {
  display:flex; align-items:flex-end; flex:none; gap:8px; padding:0 12px 12px;
  margin:0; color:var(--encre); background:var(--fond);
}
#sa-conversation textarea {
  flex:1; min-width:0; margin:0; min-height:44px; max-height:110px;
  resize:none; padding:10px 11px; border-radius:7px; border:1px solid var(--contour);
  background:var(--champ); color:var(--encre); caret-color:var(--couleur);
  font:500 16px/22px Manrope,Arial,sans-serif; appearance:none;
}
#sa-conversation textarea::placeholder { opacity:1; color:var(--secondaire) }
#sa-conversation textarea:focus { outline:2px solid var(--couleur); outline-offset:-2px }
#sa-conversation .sec-env { color:var(--inverse); background:var(--accent) }
#sa-conversation .sec-env svg { width:21px; height:21px }
#sa-conversation .sec-note { flex:none; margin:-6px 12px 6px; font-size:12px; line-height:24px; text-align:center; color:var(--secondaire); text-decoration:underline; text-underline-offset:3px }
#sa-conversation .sec-env:disabled { background:var(--surface); color:var(--secondaire); cursor:default; opacity:1 }
#sa-conversation[data-court] { --bord:6px; max-height:calc(var(--visible,100vh) - var(--haut) - var(--bas)) }
#sa-conversation[data-court] .sec-tete { padding-block:2px }
#sa-conversation[data-court] .sec-fil { padding:8px 12px }
#sa-conversation[data-court] .sec-bas { padding:0 8px 8px }
#sa-conversation[data-court] .sec-note { display:none }
#sa-conversation[data-court] textarea { max-height:66px }
`;

  var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);

  var btn = document.createElement('button');
  btn.className = 'sec-ouvrir'; btn.type = 'button';
  btn.setAttribute('aria-label', 'Poser une question à l’assistant de Shawez');
  btn.setAttribute('aria-controls', 'sa-conversation');
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-4-.9L3 21l1.9-5A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/><path d="M8 10h8m-8 4h5"/></svg>';

  var pan = document.createElement('div');
  pan.id = 'sa-conversation'; pan.className = 'sec-pan'; pan.setAttribute('role', 'dialog');
  pan.setAttribute('aria-label', 'Discussion avec l’assistant de Shawez Ali');
  pan.innerHTML = '<div class="sec-tete"><div class="sec-pt" aria-hidden="true"></div>'
    + '<div><div class="sec-nom">Shawez Ali</div><div class="sec-sous">Assistant automatique du site</div></div>'
    + '<button class="sec-x" type="button" aria-label="Fermer la discussion"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M6 18L18 6"/></svg></button></div>'
    + '<div class="sec-fil" role="log" aria-live="polite"></div>'
    + '<form class="sec-bas"><textarea rows="1" placeholder="Votre question…" aria-label="Votre message"></textarea>'
    + '<button class="sec-env" type="submit" aria-label="Envoyer" disabled>'
    + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button></form>'
    + '<a class="sec-note" href="/politique-de-confidentialite/#discussion">Ce que deviennent vos messages</a>';

  document.body.appendChild(btn); document.body.appendChild(pan);

  var fil = pan.querySelector('.sec-fil'), form = pan.querySelector('.sec-bas'),
    champ = pan.querySelector('textarea'), env = pan.querySelector('.sec-env'), fini = false;

  function bas() { fil.scrollTop = fil.scrollHeight; }

  function liens(t) {
    var d = document.createElement('div');
    t.split(/(https?:\/\/[^\s)]+|shawez-immo\.com\/[^\s),]*)/g).forEach(function (p, i) {
      if (i % 2) {
        var a = document.createElement('a');
        a.href = /^https?:/.test(p) ? p : 'https://' + p;
        a.textContent = p.replace(/^https?:\/\//, ''); a.rel = 'noopener';
        d.appendChild(a);
      } else if (p) d.appendChild(document.createTextNode(p));
    });
    return d;
  }

  function dire(t, qui) {
    var e = document.createElement('div');
    e.className = 'sec-parole ' + (qui === 'moi' ? 'moi' : 'eux');
    e.appendChild(liens(t)); fil.appendChild(e); bas(); return e;
  }

  // Le temps de la visite : le visiteur ouvre un bien que l'assistant lui donne, et retrouve ce qu'ils se sont dit.
  function noter(t, qui) {
    dire(t, qui); echanges.push([qui, t]);
    try { sessionStorage.setItem(FIL, JSON.stringify(echanges.slice(-40))); } catch (e) { }
  }

  function whatsapp(num) {
    if (pan.querySelector('.sec-wa')) return;
    var a = document.createElement('a');
    a.className = 'sec-wa'; a.rel = 'noopener'; a.target = '_blank';
    a.href = 'https://wa.me/33767579228';
    a.textContent = 'WhatsApp de Shawez · ' + num;
    fil.appendChild(a); bas();
  }

  // Sur iPhone, le clavier modifie la zone visible sans forcément redimensionner la page.
  var vue = window.visualViewport;
  function ajuster() {
    var hauteur = vue ? vue.height : window.innerHeight;
    var basMasque = vue ? Math.max(0, window.innerHeight - vue.offsetTop - hauteur) : 0;
    var auBas = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 4;
    pan.style.setProperty('--visible', Math.floor(hauteur) + 'px');
    pan.style.setProperty('--decalage', Math.ceil(basMasque) + 'px');
    pan.toggleAttribute('data-court', hauteur < 420);
    if (auBas) bas();
  }

  function ouvrir() {
    pan.setAttribute('data-on', ''); btn.style.display = 'none';
    btn.setAttribute('aria-expanded', 'true');
    if (!fil.children.length) {
      if (echanges.length) echanges.forEach(function (m) { dire(m[1], m[0]); });
      else dire(document.getElementById('bf')
        ? 'Bonjour, une question sur ce bien ?'
        : 'Bonjour, comment puis-je vous aider dans votre projet immobilier ?', 'eux');
    }
    ajuster();
    (vue || window).addEventListener('resize', ajuster);
    if (vue) vue.addEventListener('scroll', ajuster);
    // Laisser lire la question avant de faire apparaître le clavier tactile.
    var cible = fini || window.matchMedia('(pointer:coarse)').matches ? pan.querySelector('.sec-x') : champ;
    cible.focus({ preventScroll: true });
  }
  function fermer() {
    (vue || window).removeEventListener('resize', ajuster);
    if (vue) vue.removeEventListener('scroll', ajuster);
    pan.removeAttribute('data-on'); btn.style.display = '';
    btn.setAttribute('aria-expanded', 'false'); btn.focus({ preventScroll: true });
  }
  // Discussion non modale : toucher la page rend sa place au contenu sans effacer le fil.
  document.addEventListener('pointerdown', function (e) {
    if (pan.hasAttribute('data-on') && !pan.contains(e.target)) fermer();
  });

  btn.addEventListener('click', ouvrir);
  pan.querySelector('.sec-x').addEventListener('click', fermer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pan.hasAttribute('data-on')) fermer(); });

  champ.addEventListener('input', function () {
    env.disabled = !champ.value.trim() || fini;
    var auBas = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 4;
    champ.style.height = 'auto'; champ.style.height = Math.min(champ.scrollHeight + 2, 110) + 'px';
    if (auBas) bas();
  });
  champ.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = champ.value.trim();
    if (!t || fini) return;
    try { localStorage.setItem(CLE, session); } catch (e) { }
    noter(t, 'moi');
    champ.value = ''; champ.style.height = 'auto'; env.disabled = true;
    var attente = document.createElement('div');
    attente.className = 'sec-pts'; attente.innerHTML = '<i></i><i></i><i></i>';
    fil.appendChild(attente); bas();

    fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: session, message: t, page: location.pathname }),
    }).then(function (r) { return r.json(); }).then(function (d) {
      attente.remove();
      // Une fin sans texte est volontaire : ne pas créer de réponse de secours.
      if (d.reponse) noter(d.reponse, 'eux');
      else if (!(d.fin === true && d.reponse === '')) dire('Je n’ai pas pu répondre. Écrivez à Shawez depuis shawez-immo.com/contact/.', 'eux');
      if (d.whatsapp) whatsapp(d.whatsapp);
      if (d.fin) { fini = true; champ.disabled = true; champ.placeholder = 'Conversation terminée'; }
    }).catch(function () {
      attente.remove();
      dire('La connexion a échoué. Réessayez, ou écrivez à Shawez depuis shawez-immo.com/contact/.', 'eux');
    }).then(function () { env.disabled = !champ.value.trim() || fini; });
  });
})();
