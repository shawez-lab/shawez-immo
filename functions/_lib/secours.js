/* Filet : une demande de client n'est jamais perdue parce que la base refuse.
   La base D1 (offre gratuite) se ferme jusqu'à minuit UTC quand le quota du jour est atteint ; les pages du site, elles,
   restent ouvertes. Avant ce filet, un formulaire envoyé à ce moment-là disparaissait. Maintenant la demande part quand
   même par e-mail à l'agence (l'envoi ne dépend pas de la base) et la page ne dit « reçue » que si l'e-mail est parti. */
import { Erreur, ip } from './base.js';

/* Un refus voulu (plafond, champ manquant, origine) reste un refus. Tout le reste est une panne de la base. */
export const panneDeBase = (e) => !(e instanceof Erreur) || e.code === 'base_absente';

/* Sans base, plus de plafond partagé entre les serveurs : un plafond en mémoire, par adresse et en tout, évite qu'un robot
   remplisse la boîte de l'agence. */
const VUS = new Map();
export function plafondSecours(request, { parAdresse = 3, total = 40, secondes = 3600, t = Date.now() } = {}) {
  for (const [k, v] of VUS) if (t - v.debut >= secondes * 1000) VUS.delete(k);
  const compter = (cle, max) => {
    const v = VUS.get(cle) || { n: 0, debut: t };
    v.n++; VUS.set(cle, v);
    return v.n <= max;
  };
  // l'adresse d'abord : un robot bloqué chez lui n'use pas le plafond de tout le monde
  return compter('ip:' + ip(request), parAdresse) && compter('tout', total);
}
export const viderPlafondSecours = () => VUS.clear();   // essais seulement

/* La ligne à mettre en tête de l'alerte. */
export const LIGNE_SECOURS = ['À garder', "La base du site ne répondait pas : cette demande n'existe que dans ce message."];
