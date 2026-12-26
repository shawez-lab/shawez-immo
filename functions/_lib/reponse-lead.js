/* Première réponse par mail à une demande (portail ou formulaire) : ce que le code garantit, quel que soit le texte écrit par
   le modèle. Rien ici ne lit ni n'écrit la base, et rien n'est envoyé.

   - la signature est toujours la même : le prénom, puis le numéro à la ligne ;
   - un jour proposé vient des créneaux libres (jours ouvrés, hors absences), jamais du modèle. Agenda relié : jour et heure
     exacts. Sinon le jour et le moment de la journée seulement, une heure pourrait déjà être prise ;
   - une demande de location ne reçoit pas de réponse automatique : le catalogue ne contient que les biens à vendre. */
import { paris } from './suivi.js';

export const SIGNATURE = 'Shawez\n07 67 57 92 28';

const NOMS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const HEURES_PREFEREES = [17, 15, 16, 11, 14, 18];
const DELAI_MS = 20 * 3600000;                    // le temps de prévenir le propriétaire ou le locataire du bien

const NON_PROUVES = /\b(rare|unique|exceptionnel(le)?|id[ée]al(e)?|incroyable)\b/i;
const INTERDITS = /\b(mandataire|gratuit|gratuite|gratuitement|ia|robot|automatique|automatiquement|claude|chatgpt|intelligence artificielle)\b/i;
const FORMULES = /n['’]h[ée]sitez pas|je me permets|je reste à votre|votre (enti[èe]re )?disposition|au plaisir de/i;
const PROMESSES = /je reviens vers vous|je vais me procurer|je vais vérifier|je vous recontacte très vite/i;
const ADRESSE = /\b\d{1,3}\s?,?\s?(bis|ter)?\s*(rue|avenue|bd|boulevard|place|impasse|allée|chemin|route)\b/i;
const FIN = /^((bien )?cordialement|bien à vous|(shawez( ali)?|agent immobilier|gravelin immo)\b[^.!?]{0,80}|(t[ée]l\.?\s*:?\s*)?(07|\+33 ?7)[ .]?67[ .]?57[ .]?92[ .]?28)[\s,.!]*$/i;

const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* Demande de location reconnue au texte du portail (le modèle le dit aussi, champ « location »). */
export function estLocation(mail) {
  return /locataire (est )?int[ée]ress|candidat(ure)? (à la )?locat|demande de location|(€|euros?) ?(\/|par) ?mois (cc|charges)/i.test(`${(mail && mail.objet) || ''}\n${(mail && mail.corps) || ''}`);
}

/* « Mandat potentiel auprès d'un acquéreur » : SeLoger prévient, environ un jour après une demande, qu'un acheteur est déjà
   propriétaire, sans dire lequel. C'est un vendeur possible, pas une publicité. */
export function estAcheteurProprietaire(mail) {
  return /mandat potentiel/.test(sansAccents(mail && mail.objet)) && /acquereur[^.]{0,80}proprietaire/.test(sansAccents(mail && mail.corps));
}

/* La ligne pour Shawez, avec les acheteurs qui ont écrit juste avant (résultats du tri, du plus récent au plus ancien). */
export function phraseProprietaire(acheteurs = []) {
  const noms = acheteurs.map((a) => [[a.prenom, a.nom].filter(Boolean).join(' '), a.bien_ref || a.ref_citee ? `réf. ${a.bien_ref || a.ref_citee}` : ''].filter(Boolean).join(', ')).filter(Boolean);
  const qui = noms.length > 1 ? `peut-être ${noms.join(' ou ')}` : noms.length ? `sans doute ${noms[0]}` : "aucune demande notée les deux jours d'avant";
  return `SeLoger signale un acheteur déjà propriétaire, ${qui}. Lui demander s'il vend.`;
}

/* Les jours à proposer, à partir de la sortie de creneauxLibres(). null si aucun jour n'est libre. */
export function disponibilites({ jours, agenda } = {}, now = new Date()) {
  const precis = agenda === 'relie', liste = [];
  for (const j of jours || []) {
    const heures = j.heures.filter((h) => Date.parse(h.debut) - now.getTime() >= DELAI_MS).map((h) => paris(new Date(h.debut)).h);
    if (!heures.length || j.date <= paris(now).date) continue;
    const d = paris(new Date(j.heures[0].debut));
    const moments = [
      heures.includes(11) && 'en fin de matinée',
      heures.filter((h) => h >= 14 && h <= 17).length >= 2 && "dans l'après-midi",
      heures.includes(17) && heures.includes(18) && 'en fin de journée',
    ].filter(Boolean);
    if (!precis && !moments.length) continue;
    liste.push({ nom: NOMS[d.jour], numero: d.j, texte: `${NOMS[d.jour]} ${d.j === 1 ? '1er' : d.j} ${MOIS[d.m - 1]}`, heures, moments });
  }
  if (!liste.length) return null;
  const x = liste[0], apresMidi = "dans l'après-midi";
  const defaut = precis ? `${x.texte} à ${HEURES_PREFEREES.find((h) => x.heures.includes(h))} h` : `${x.texte} ${x.moments.includes(apresMidi) ? apresMidi : x.moments[0]}`;
  return { precis, jours: liste, defaut };
}

/* Le même calendrier, écrit pour le modèle. */
export function texteDisponibilites(dispo) {
  if (!dispo) return "Mes disponibilités : pas encore connues. Ne propose aucun jour, propose seulement de s'appeler.";
  return `Mes disponibilités, les seules à proposer${dispo.precis ? '' : ", sans jamais donner d'heure"} :\n`
    + dispo.jours.map((j) => `- ${j.texte} : ${dispo.precis ? j.heures.map((h) => `${h} h`).join(', ') : j.moments.join(', ')}`).join('\n')
    + `\nÀ proposer par défaut : ${dispo.defaut}`;
}

/* Ce qui se corrige sans toucher au sens : tirets longs, parenthèses, signature écrite par le modèle. La nôtre est ajoutée. */
export function nettoyer(corps) {
  const lignes = String(corps || '').replace(/\r\n?/g, '\n')
    .replace(/^[ \t]*[—–-][ \t]+/gm, '')
    .replace(/[ \t]*\(([^()\n]{1,200})\)(?=([ \t]*[.,;:!?\n]|[ \t]*$)?)/g, (m, dedans, suite) => (suite === undefined ? `, ${dedans},` : `, ${dedans}`))
    .replace(/[ \t]*[—–][ \t]*/g, ', ')
    .replace(/,[ \t]*([,.;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n');
  while (lignes.length && (!lignes[lignes.length - 1].trim() || FIN.test(lignes[lignes.length - 1].trim()))) lignes.pop();
  const texte = lignes.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return texte ? `${texte}\n\n${SIGNATURE}` : '';
}

/* Contrôle avant tout envoi : la raison du refus, ou null.
   prix : le prix affiché du bien cité ; dispo : sortie de disponibilites() ; jourAttendu : la réponse doit proposer un jour. */
export function controle(rep, { prix = '', dispo = null, jourAttendu = false } = {}) {
  if (!rep || !rep.corps) return null;
  const corps = rep.corps.replace(SIGNATURE, ''), t = `${rep.objet || ''}\n${corps}`;
  if (INTERDITS.test(t)) return 'vocabulaire';
  if (NON_PROUVES.test(t)) return 'qualificatif';
  if (FORMULES.test(corps)) return 'formule';
  if (/[()]/.test(corps)) return 'parentheses';
  if (/[—–]/.test(corps)) return 'tirets';
  if (/:(?!\/\/)/.test(corps)) return 'deux_points';
  if ((corps.match(/\?/g) || []).length > 1) return 'questions';
  if (PROMESSES.test(t)) return 'promesse';
  if (ADRESSE.test(t.replace('30 rue Bannelier', ''))) return 'adresse';
  const chiffres = (v) => String(v || '').replace(/\D/g, '');
  const montants = (t.match(/\d[\d\s. ]*\s?(€|euros|k€)/gi) || []).map(chiffres);
  if (montants.some((m) => m && m !== chiffres(prix))) return 'montant';
  if (corps.length > 2000) return 'longueur';

  const brut = sansAccents(corps), jours = dispo ? dispo.jours : [];
  if (/\b(samedi|dimanche|week-?end)/.test(brut) && !/\b(pas|jamais|ni)\b[^.!?\n]*\b(samedi|dimanche|week-?end)|\b(samedi|dimanche|week-?end)[^.!?\n]*\b(pas|jamais)\b/.test(brut)) return 'weekend';
  const cites = [...brut.matchAll(/\b(lundi|mardi|mercredi|jeudi|vendredi)s?\b(?:\s+(\d{1,2})\b|\s+(1)er\b)?/g)].map((m) => ({ nom: m[1], numero: +(m[2] || m[3] || 0) }));
  if (cites.some((c) => !jours.some((j) => j.nom === c.nom && (!c.numero || j.numero === c.numero)))) return 'jour';
  if (jourAttendu && jours.length && !cites.some((c) => c.numero)) return 'sans_jour';
  const heures = [...brut.matchAll(/\b(\d{1,2}) ?h(?: ?(\d{2}))?\b/g)].map((m) => (m[2] && m[2] !== '00' ? -1 : +m[1]));
  if (heures.length && (!dispo || !dispo.precis || heures.some((h) => !jours.some((j) => cites.some((c) => c.nom === j.nom) && j.heures.includes(h))))) return 'heure';
  return null;
}

/* La raison d'un refus, dite au modèle pour qu'il corrige (un seul nouvel essai). */
export const CORRECTIONS = {
  vocabulaire: 'il contient un mot interdit',
  qualificatif: 'il contient un qualificatif que rien ne prouve',
  formule: 'il contient une formule toute faite',
  parentheses: 'il contient des parenthèses',
  tirets: 'il contient des tirets longs',
  deux_points: 'il contient un deux-points',
  questions: "il pose plus d'une question",
  promesse: "il promet de revenir vers la personne au lieu d'avancer maintenant",
  adresse: "il donne l'adresse exacte d'un bien",
  montant: "il cite un montant qui n'est pas le prix affiché du bien",
  longueur: 'il est trop long',
  weekend: 'il propose le samedi ou le dimanche',
  jour: "il cite un jour qui n'est pas dans mes disponibilités",
  sans_jour: 'il ne propose aucun jour de mes disponibilités, avec son numéro',
  heure: "il cite une heure qui n'est pas dans mes disponibilités",
};
