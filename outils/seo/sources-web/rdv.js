/* Rendez-vous en 2 clics — accueil, /contact/, /merci/.
   1er clic : un créneau libre (l'API retire les moments déjà pris : visites fixées et, s'il est relié, l'agenda Google
   de Shawez). 2e clic : « Confirmer », après prénom, téléphone et adresse du bien. La demande arrive dans /admin/
   (statut « Nouvelle », visite demandée sur ce créneau) avec l'alerte à Shawez. Aucun cookie, aucune donnée gardée
   dans le navigateur. Point de montage : <div data-rdv data-depuis="accueil"></div>.
   Fiche d'un bien à vendre : <div data-rdv data-depuis="bien" data-bien="<réf>" data-bien-titre="…"></div> → visite de ce
   bien (pas d'adresse à demander), notée « Visite d'un bien à vendre » dans /admin/.
   Page /visite/ (lien « Choisir un créneau » du PDF d'estimation) : <div data-rdv data-dossier></div> avec ?c=<clé>&r=<référence>
   (&h=<créneau touché dans le PDF>). Le vendeur est déjà connu : il choisit son créneau et confirme, rien à retaper ; la
   visite est demandée sur son dossier. Sans clé valable, la page redevient le rendez-vous en 2 clics ordinaire. */
(function () {
  'use strict';
  var TEL = '+33767579228', TEL_AFF = '07 67 57 92 28';
  var WA = 'https://wa.me/33767579228?text=' + encodeURIComponent('Bonjour Shawez, je souhaite un rendez-vous pour estimer mon bien.');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function fr(iso, o) { o.timeZone = 'Europe/Paris'; try { return new Date(iso).toLocaleString('fr-FR', o); } catch (e) { return iso; } }
  function heure(iso) { var h = fr(iso, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).split(':'); return (+h[0]) + '\u00a0h' + (h[1] && h[1] !== '00' ? '\u00a0' + h[1] : ''); }
  function quand(iso) { var j = fr(iso, { weekday: 'long', day: 'numeric', month: 'long' }); return j + ' à\u00a0' + heure(iso); }
  function uuid() { try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {} return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 10); }
  function api(chemin, corps) {
    var o = { method: corps ? 'POST' : 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (corps) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(corps); }
    return fetch('/api/espace' + chemin, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d._status = r.status; return d; });
    }).catch(function () { return { _status: 0, error: 'reseau' }; });
  }

  var CSS = '.rdvx{min-width:0;width:100%;box-sizing:border-box;border:1px solid var(--line,rgba(14,26,79,.12));border-radius:var(--r-l,20px);background:var(--surface,#fff);padding:clamp(20px,3.4vw,36px);max-width:860px;margin:0 auto;color:var(--ink,#0E1A4F);}' +
    '.rdvx h2{font-family:var(--font-display,inherit);font-size:clamp(1.6rem,3.6vw,2.4rem);line-height:1.08;margin:0;letter-spacing:-.01em;}' +
    '.rdvx h2 em{font-style:normal;color:var(--accent-text,#1C54CA);}' +
    '.rdvx-sub{margin:10px 0 0;color:var(--muted,#566089);font-size:1rem;line-height:1.5;}' +
    '.rdvx-days{max-width:100%;display:flex;gap:8px;overflow-x:auto;padding:4px 2px 6px;margin:18px -2px 0;scrollbar-width:none;}.rdvx-days::-webkit-scrollbar{display:none;}' +
    '.rdvx-day{flex:0 0 auto;min-height:48px;min-width:76px;padding:6px 14px;border-radius:14px;border:1px solid var(--line-strong,rgba(14,26,79,.3));background:transparent;color:inherit;font:inherit;font-size:.9rem;cursor:pointer;line-height:1.15;}.rdvx-day::first-letter{text-transform:uppercase;}' +
    '.rdvx-day[aria-pressed="true"]{background:var(--ink,#0E1A4F);color:var(--ground,#F5F7FC);border-color:var(--ink,#0E1A4F);}' +
    '.rdvx-hours{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin-top:12px;}' +
    '.rdvx-h{min-height:48px;border-radius:12px;border:1px solid var(--line-strong,rgba(14,26,79,.3));background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;}' +
    '.rdvx-h:hover,.rdvx-day:hover{border-color:var(--ink,#0E1A4F);}' +
    '.rdvx-h[aria-pressed="true"]{background:var(--accent,#2B6BE6);border-color:var(--accent,#2B6BE6);color:#0E1A4F;}' +
    '.rdvx button:focus-visible,.rdvx a:focus-visible,.rdvx input:focus-visible{outline:3px solid var(--accent,#2B6BE6);outline-offset:2px;}' +
    '.rdvx-form{display:grid;gap:12px;margin-top:20px;padding-top:20px;border-top:1px solid var(--line,rgba(14,26,79,.12));}' +
    '.rdvx-choisi{margin:0;font-weight:600;font-size:1.05rem;}' +
    '.rdvx-grid{display:grid;gap:12px;grid-template-columns:1fr 1fr;}@media(max-width:640px){.rdvx-grid{grid-template-columns:1fr;}}' +
    '.rdvx label{display:block;font-size:.88rem;font-weight:600;margin-bottom:6px;}' +
    '.rdvx input[type=text],.rdvx input[type=tel],.rdvx input[type=email]{width:100%;box-sizing:border-box;min-height:50px;padding:0 14px;border-radius:12px;border:1px solid var(--line-strong,rgba(14,26,79,.3));background:var(--ground,#F5F7FC);color:inherit;font:inherit;font-size:16px;}' +
    '.rdvx input[aria-invalid="true"]{border-color:#B3261E;}' +
    '.rdvx-note{margin:0;font-size:.84rem;color:var(--muted,#566089);line-height:1.45;}.rdvx-note a{color:inherit;}' +
    '.rdvx-go{display:flex;flex-wrap:wrap;gap:10px;align-items:center;}' +
    '.rdvx-go .btn{white-space:normal;text-align:center;}' +
    '.rdvx-err{margin:0;color:#B3261E;font-weight:600;}.tone-dark .rdvx-err{color:#FF8A80;}' +
    '.rdvx-alt{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px;}' +
    '.rdvx-ok{margin-top:16px;padding:16px 18px;border-radius:14px;background:var(--accent-soft,rgba(43,107,230,.13));}' +
    '.rdvx-ok b{display:block;font-size:1.15rem;}.rdvx-ok span{display:block;margin-top:6px;color:var(--muted,#566089);}' +
    '.rdvx-load{height:112px;margin-top:18px;border-radius:14px;background:var(--stone,#E8EDF8);opacity:.6;}' +
    '.rdvx-actif #stickybar{transform:translateY(160%)!important;pointer-events:none;}' +
    '.rdvx-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden;}';

  function style() {
    if (document.getElementById('rdvx-css')) return;
    var s = document.createElement('style'); s.id = 'rdvx-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function monter(racine) {
    var depuis = racine.getAttribute('data-depuis') || 'site';
    var bien = racine.getAttribute('data-bien') || '', bienTitre = racine.getAttribute('data-bien-titre') || '';
    var titre = racine.getAttribute('data-titre') || (bien ? 'Visitez ce bien <em>en 2 clics.</em>' : 'Prenez rendez-vous <em>en 2 clics.</em>');
    var dossier = null;
    if (racine.hasAttribute('data-dossier')) {
      try {
        var q = new URLSearchParams(location.search), qc = q.get('c') || '', qr = q.get('r') || '';
        if (/^[A-Za-z0-9-]{16,64}$/.test(qc) && qr && qr.length <= 40) dossier = { cle: qc, ref: qr, h: q.get('h') || '', prenom: '', visite: null, ouverte: true };
      } catch (e) { /* vieux navigateur : rendez-vous ordinaire */ }
    }
    var wa = bien ? 'https://wa.me/33767579228?text=' + encodeURIComponent('Bonjour Shawez, je souhaite visiter le bien réf. ' + bien + (bienTitre ? ' (' + bienTitre + ')' : '') + '.')
      : dossier ? 'https://wa.me/33767579228?text=' + encodeURIComponent('Bonjour Shawez, j\'ai reçu mon estimation ' + dossier.ref + ' et je souhaite fixer la visite.') : WA;
    var jours = null, agenda = 'non', jour = 0, choisi = null, envoi = false, fini = null, t0 = Date.now(), cle = uuid(), erreur = '';
    var champs = { prenom: '', telephone: '', adresse: '' };
    var id = 'rdvx-' + Math.random().toString(36).slice(2, 8);

    function alt() {
      return '<div class="rdvx-alt"><a class="btn" href="tel:' + TEL + '">Appeler le ' + TEL_AFF + '</a><a class="btn" href="' + wa + '" target="_blank" rel="noopener">M\'écrire sur WhatsApp</a></div>';
    }
    function dessiner(focus) {
      var h = '<h2 id="' + id + '-t">' + titre + '</h2>';
      if (fini) {
        h += '<div class="rdvx-ok" role="status" data-test="rdv-ok"><b>C\'est noté : ' + esc(fini.quand) + '.</b><span>' + (bien ? 'Shawez vous appelle pour confirmer la visite de ce bien, au plus vite. L\'adresse exacte vous est donnée à ce moment-là.' : 'Shawez vous appelle pour confirmer ce rendez-vous, au plus vite. Comptez 45 minutes chez vous, c\'est offert et sans engagement.') + '</span><span>Référence ' + esc(fini.reference) + '</span></div>' + alt();
        racine.innerHTML = h; var ok = racine.querySelector('.rdvx-ok'); if (ok && focus) { ok.setAttribute('tabindex', '-1'); ok.focus({ preventScroll: true }); try { ok.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { ok.scrollIntoView(); } }
        return;
      }
      if (dossier && jours) {
        var vd = dossier.visite;
        if (vd && vd.etat === 'fixee' && vd.debut && new Date(vd.debut).getTime() > Date.now()) {
          h += '<div class="rdvx-ok" role="status" data-test="rdv-fixee"><b>Votre visite est fixée : ' + esc(quand(vd.debut)) + '.</b><span>Pour la déplacer, appelez Shawez ou écrivez-lui : il vous répond lui-même.</span></div>' + alt();
          racine.innerHTML = h; return;
        }
        if (!dossier.ouverte) {
          h += '<p class="rdvx-sub"><b>Votre dossier a déjà avancé.</b> Pour un rendez-vous, appelez Shawez ou écrivez-lui : il vous répond lui-même.</p>' + alt();
          racine.innerHTML = h; return;
        }
        if (vd && vd.etat === 'demandee' && vd.creneaux && vd.creneaux.length === 1) h += '<p class="rdvx-sub" data-test="rdv-demande"><b>Créneau déjà demandé : ' + esc(quand(vd.creneaux[0])) + '.</b> Shawez vous appelle pour le confirmer. Vous pouvez en choisir un autre ci-dessous.</p>';
      }
      h += '<p class="rdvx-sub">' + (dossier && dossier.prenom ? 'Bonjour ' + esc(dossier.prenom) + '. ' : '') + (bien ? 'Shawez vous fait visiter ce bien. ' : 'Shawez passe voir votre bien : 45 minutes, offert et sans engagement. ') +
        (agenda === 'relie' ? 'Les créneaux ci-dessous sont libres dans son agenda.' : 'Choisissez un créneau, il vous appelle pour le confirmer.') + '</p>';
      if (!jours) { h += '<div class="rdvx-load" role="status" aria-label="Chargement des créneaux"></div>'; racine.innerHTML = h; return; }
      if (!jours.length) { h += '<p class="rdvx-sub"><b>Aucun créneau en ligne pour le moment.</b> Appelez Shawez ou écrivez-lui : il vous propose une date.</p>' + alt(); racine.innerHTML = h; return; }
      var j = jours[jour] || jours[0];
      h += '<div class="rdvx-days" role="group" aria-label="Jour du rendez-vous">' + jours.map(function (x, k) {
        return '<button type="button" class="rdvx-day" data-jour="' + k + '" aria-pressed="' + (k === jour) + '">' + esc(x.court) + '</button>';
      }).join('') + '</div>';
      h += '<div class="rdvx-hours" role="group" aria-label="Heure, ' + esc(j.libelle) + '">' + j.heures.map(function (x) {
        return '<button type="button" class="rdvx-h" data-h="' + esc(x.debut) + '" aria-pressed="' + (choisi === x.debut) + '">' + esc(x.h) + '</button>';
      }).join('') + '</div>';
      if (choisi && dossier) {
        h += '<form class="rdvx-form" novalidate>' +
          '<p class="rdvx-choisi" id="' + id + '-c">Rendez-vous ' + esc(quand(choisi)) + '</p>' +
          (erreur ? '<p class="rdvx-err" role="alert">' + esc(erreur) + '</p>' : '') +
          '<div class="rdvx-go"><button type="submit" class="btn btn-primary btn-lg" data-test="rdv-confirmer"' + (envoi ? ' disabled' : '') + '>' + (envoi ? 'Envoi…' : 'Confirmer ce rendez-vous') + ' <span class="arw" aria-hidden="true">→</span></button></div>' +
          '<p class="rdvx-note">Shawez vous appelle pour confirmer, au numéro donné avec votre estimation.</p>' +
          '</form>';
      } else if (choisi) {
        h += '<form class="rdvx-form" novalidate>' +
          '<p class="rdvx-choisi" id="' + id + '-c">' + (bien ? 'Visite ' : 'Rendez-vous ') + esc(quand(choisi)) + '</p>' +
          '<div class="rdvx-grid"><div><label for="' + id + '-p">Prénom</label><input type="text" id="' + id + '-p" name="prenom" autocomplete="given-name" required maxlength="80" value="' + esc(champs.prenom) + '"></div>' +
          '<div><label for="' + id + '-tel">Téléphone</label><input type="tel" id="' + id + '-tel" name="telephone" autocomplete="tel" inputmode="tel" required maxlength="30" value="' + esc(champs.telephone) + '"></div></div>' +
          (bien ? '' : '<div><label for="' + id + '-a">Adresse du bien</label><input type="text" id="' + id + '-a" name="adresse" autocomplete="street-address" required maxlength="200" placeholder="Rue, ville" value="' + esc(champs.adresse) + '"></div>') +
          '<div class="rdvx-hp" aria-hidden="true"><label for="' + id + '-w">Ne pas remplir</label><input type="text" id="' + id + '-w" name="ee_hp" tabindex="-1" autocomplete="off"></div>' +
          (erreur ? '<p class="rdvx-err" role="alert">' + esc(erreur) + '</p>' : '') +
          '<div class="rdvx-go"><button type="submit" class="btn btn-primary btn-lg" data-test="rdv-confirmer"' + (envoi ? ' disabled' : '') + '>' + (envoi ? 'Envoi…' : bien ? 'Confirmer cette visite' : 'Confirmer ce rendez-vous') + ' <span class="arw" aria-hidden="true">→</span></button></div>' +
          '<p class="rdvx-note">Shawez vous appelle pour confirmer. Vos coordonnées servent seulement à ' + (bien ? 'cette visite' : 'ce rendez-vous') + ' : <a href="/politique-de-confidentialite/">confidentialité</a>.</p>' +
          '</form>';
      } else if (erreur) h += '<p class="rdvx-err" role="alert" style="margin-top:12px;">' + esc(erreur) + '</p>';
      var ancien = racine.querySelector('.rdvx-days'), gauche = ancien ? ancien.scrollLeft : 0;
      racine.innerHTML = h;
      var bande = racine.querySelector('.rdvx-days'); if (bande && gauche) bande.scrollLeft = gauche;   // la bande des jours reste où le visiteur l'a laissée
      if (focus) { var f = racine.querySelector(focus); if (f) f.focus({ preventScroll: focus.indexOf('-p') < 0 }); }
    }
    function charger() {
      var appel = dossier ? api('/estimation/visite?cle=' + encodeURIComponent(dossier.cle) + '&reference=' + encodeURIComponent(dossier.ref)) : api('/creneaux');
      appel.then(function (d) {
        // lien incomplet ou dossier introuvable : le rendez-vous en 2 clics ordinaire
        if (dossier && d._status !== 200) { dossier = null; charger(); return; }
        if (d._status !== 200 || !d.jours) { jours = []; } else { jours = d.jours; agenda = d.agenda || 'non'; }
        if (dossier) {
          dossier.prenom = d.prenom || ''; dossier.visite = d.visite || null; dossier.ouverte = d.ouverte !== false;
          // le créneau touché dans le PDF est déjà choisi, s'il est encore libre
          if (dossier.h) {
            jours.forEach(function (j, k) { j.heures.forEach(function (x) { if (x.debut === dossier.h) { jour = k; choisi = x.debut; } }); });
            if (!choisi && jours.length && dossier.ouverte) erreur = 'Ce créneau n\'est plus libre : choisissez-en un autre.';
            dossier.h = '';
          }
        }
        dessiner();
      });
    }
    function lire() {
      ['prenom', 'telephone', 'adresse'].forEach(function (k) { var i = racine.querySelector('[name="' + k + '"]'); if (i) champs[k] = i.value; });
    }
    racine.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !racine.contains(b)) return;
      if (b.hasAttribute('data-jour')) { lire(); jour = +b.getAttribute('data-jour'); erreur = ''; dessiner('[data-jour="' + jour + '"]'); return; }
      if (b.hasAttribute('data-h')) {
        lire(); erreur = '';
        var c = b.getAttribute('data-h'); choisi = choisi === c ? null : c;
        dessiner(choisi ? (dossier ? '[data-test="rdv-confirmer"]' : '#' + id + '-p') : '[data-h="' + c + '"]');
        if (choisi) { var f = racine.querySelector('.rdvx-form'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      }
    });
    racine.addEventListener('submit', function (e) {
      e.preventDefault(); if (envoi || !choisi) return;
      if (dossier) {
        envoi = true; erreur = ''; dessiner();
        api('/estimation/visite', { cle: dossier.cle, reference: dossier.ref, creneau: choisi }).then(function (d) {
          envoi = false;
          if (d._status === 201 || d._status === 200) { fini = { quand: quand(choisi), reference: dossier.ref }; dessiner(true); return; }
          if (d.error === 'creneau_pris') { erreur = 'Ce créneau vient d\'être pris : choisissez-en un autre.'; choisi = null; jours = null; dessiner(); charger(); return; }
          if (d.error === 'visite_fixee') erreur = 'Votre visite est déjà fixée. Pour la déplacer, appelez Shawez au ' + TEL_AFF + '.';
          else if (d.error === 'visite_close') erreur = 'Votre dossier a déjà avancé. Appelez Shawez au ' + TEL_AFF + '.';
          else if (d._status === 429) erreur = 'Trop d\'essais d\'un coup. Appelez Shawez au ' + TEL_AFF + '.';
          else erreur = 'L\'envoi n\'a pas marché. Appelez Shawez au ' + TEL_AFF + ' ou écrivez-lui sur WhatsApp.';
          dessiner();
        });
        return;
      }
      lire();
      var p = racine.querySelector('[name="prenom"]'), t = racine.querySelector('[name="telephone"]'), a = racine.querySelector('[name="adresse"]');
      var chiffres = champs.telephone.replace(/\D/g, '');
      var ko = [[p, !champs.prenom.trim()], [t, chiffres.length < 9 || chiffres.length > 15]];
      if (!bien) ko.push([a, champs.adresse.trim().length < 3]);
      ko.forEach(function (x) { x[0].setAttribute('aria-invalid', String(x[1])); });
      var premier = ko.filter(function (x) { return x[1]; })[0];
      if (premier) { erreur = premier[0] === p ? 'Indiquez votre prénom.' : premier[0] === t ? 'Le numéro de téléphone n\'est pas valide.' : 'Indiquez l\'adresse du bien.'; dessiner('#' + premier[0].id); return; }
      envoi = true; erreur = ''; dessiner();
      var envoi_ = { creneau: choisi, prenom: champs.prenom.trim(), telephone: champs.telephone.trim(), consentement: true,
        ee_hp: (racine.querySelector('[name="ee_hp"]') || {}).value || '', duree: Date.now() - t0, cle: cle, depuis: depuis };
      if (location.origin === 'https://shawez-immo.com' && !dossier &&
          (/^\/biens\/[a-z0-9-]+\/$/.test(location.pathname) || ['/', '/contact/'].includes(location.pathname))) {
        envoi_.attribution = { origine: location.pathname };
      }
      if (bien) { envoi_.bien = bien; envoi_.bien_titre = bienTitre; } else envoi_.adresse = champs.adresse.trim();
      api('/rdv', envoi_).then(function (d) {
        envoi = false;
        if (d._status === 201 || d._status === 200) { fini = { quand: quand(choisi), reference: d.reference }; try { if (window.oaiLead) window.oaiLead(d.reference); } catch (x) {} dessiner(true); return; }
        if (d.error === 'creneau_pris') { erreur = 'Ce créneau vient d\'être pris : choisissez-en un autre.'; choisi = null; jours = null; dessiner(); charger(); return; }
        if (d.error === 'champs') erreur = { prenom: 'Indiquez votre prénom.', telephone: 'Le numéro de téléphone n\'est pas valide.', adresse: 'Indiquez l\'adresse du bien.' }[d.champ] || 'Vérifiez le formulaire.';
        else if (d._status === 429) erreur = 'Trop d\'essais d\'un coup. Appelez Shawez au ' + TEL_AFF + '.';
        else erreur = 'L\'envoi n\'a pas marché. Appelez Shawez au ' + TEL_AFF + ' ou écrivez-lui sur WhatsApp.';
        dessiner();
      });
    });
    // sur téléphone, la barre « Estimer / Appeler » du bas d'écran s'efface tant que le formulaire est à l'écran (elle cachait « Confirmer »)
    var visible = false;
    function barre() { document.documentElement.classList.toggle('rdvx-actif', visible && !!racine.querySelector('.rdvx-form')); }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; barre(); }, { threshold: 0.05 }).observe(racine);
    var dessinerBase = dessiner; dessiner = function (f) { dessinerBase(f); barre(); };
    racine.classList.add('rdvx'); racine.setAttribute('aria-labelledby', id + '-t');
    dessiner();
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); charger(); } }, { rootMargin: '600px 0px' });
      io.observe(racine);
    } else charger();
  }

  function demarrer() {
    var l = document.querySelectorAll('[data-rdv]'); if (!l.length) return;
    style();
    for (var i = 0; i < l.length; i++) monter(l[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
