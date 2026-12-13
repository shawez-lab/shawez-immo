/* Page publique précédente, sans paramètre ni fragment. Aucun stockage côté
   navigateur, aucune réécriture des liens, aucune requête de mesure. Le
   serveur contrôle l'appartenance au plan à chaque demande. */
(function () {
  'use strict';
  window.origineFormulaire = function () {
    try {
      var valeurs = new URLSearchParams(location.search).getAll('origine');
      if (valeurs.length > 1) return '';
      var v = valeurs[0];
      if (!valeurs.length) {
        if (!document.referrer) return '';
        var u = new URL(document.referrer);
        if (u.origin !== 'https://shawez-immo.com' || u.username || u.password) return '';
        v = u.pathname;
      }
      if (!v || v === location.pathname || v.length > 240 || !/^\/(?:[a-z0-9-]+\/)*$/.test(v)
          || /^\/(?:admin|mon-espace|api|merci|outils|visite)(?:\/|$)/.test(v)) return '';
      return v;
    } catch (_) { return ''; }
  };
})();
