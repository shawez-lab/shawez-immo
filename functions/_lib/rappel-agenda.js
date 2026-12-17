/* Rappel « à rappeler » dans l'agenda de l'agence, à chaque estimation en ligne.

   Le site n'a aucun accès à l'agenda : l'alerte envoyée à l'agence porte une invitation (format iCalendar, RFC 5545).
   Gmail la lit et pose l'événement dans l'agenda du destinataire, avec tout ce qu'il faut pour rappeler :
   qui, d'où, pourquoi, le bien, l'estimation envoyée, ce qu'il faut dire. Rien ici ne lit ni n'écrit la base. */
import { paris, deParis } from './suivi.js';

const MINUTE = 60000;

/* Quand rappeler : tout de suite en journée (dans le quart d'heure, promesse n° 2), sinon à 9 h le prochain jour
   ouvré. Du lundi au vendredi, jamais avant 9 h ni après 19 h. Rend { debut, fin } (Date). */
export function creneauRappel(maintenant = new Date()) {
  const p = paris(maintenant);
  const minutes = p.h * 60 + p.min + maintenant.getUTCSeconds() / 60 + maintenant.getUTCMilliseconds() / 60000;
  let debut;
  if (p.jour >= 1 && p.jour <= 5 && minutes >= 9 * 60 && minutes + 20 <= 19 * 60) {
    // dans 5 minutes, arrondi aux 5 minutes suivantes : le temps d'ouvrir le dossier
    debut = new Date(Math.ceil((maintenant.getTime() + 5 * MINUTE) / (5 * MINUTE)) * 5 * MINUTE);
  } else {
    let j = minutes < 9 * 60 ? 0 : 1;
    debut = deParis(p.a, p.m, p.j + j, 9, 0);
    while ([0,6].includes(paris(debut).jour)) debut = deParis(p.a, p.m, p.j + (++j), 9, 0);
  }
  return { debut, fin: new Date(debut.getTime() + 15 * MINUTE) };
}

const instant = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const echapper = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/* Une ligne iCalendar ne dépasse pas 75 octets : la suite reprend à la ligne, après une espace. */
function plier(ligne) {
  const enc = new TextEncoder();
  if (enc.encode(ligne).length <= 75) return ligne;
  const morceaux = [];
  let cur = '', taille = 0;
  for (const ch of ligne) {
    const t = enc.encode(ch).length;
    if (taille + t > (morceaux.length ? 74 : 75)) { morceaux.push(cur); cur = ''; taille = 0; }
    cur += ch; taille += t;
  }
  if (cur) morceaux.push(cur);
  return morceaux.join('\r\n ');
}

/* Le texte de l'événement : un bloc par question, pour rappeler sans rouvrir dix onglets. */
export function texteRappel({ contact, bien, estimation, origine, aDire = [], liens = [] }) {
  const blocs = [
    ['QUI', contact],
    ['D\'OÙ', origine],
    ['LE BIEN', bien],
    ['L\'ESTIMATION', estimation],
    ['À DIRE', aDire.filter(Boolean).join('\n')],
    ['LIENS', liens.filter(Boolean).join('\n')],
  ].filter(([, v]) => v);
  return blocs.map(([k, v]) => `${k}\n${v}`).join('\n\n');
}

/* L'invitation. « uid » fixe par dossier : un second envoi met l'événement à jour au lieu d'en créer un autre. */
export function invitation({ uid, titre, description, lieu, debut, fin, organisateur, destinataire, nomDestinataire = 'Shawez Ali', maintenant = new Date() }) {
  const lignes = [
    'BEGIN:VCALENDAR',
    'PRODID:-//shawez-immo.com//Estimations//FR',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${echapper(uid)}`,
    `DTSTAMP:${instant(maintenant)}`,
    `DTSTART:${instant(debut)}`,
    `DTEND:${instant(fin)}`,
    `SUMMARY:${echapper(titre)}`,
    `DESCRIPTION:${echapper(description)}`,
    lieu ? `LOCATION:${echapper(lieu)}` : null,
    `ORGANIZER;CN=${echapper('Estimations shawez-immo.com')}:mailto:${organisateur}`,
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=FALSE;CN=${echapper(nomDestinataire)}:mailto:${destinataire}`,
    'SEQUENCE:0',
    'STATUS:CONFIRMED',
    'TRANSP:OPAQUE',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${echapper(titre)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter((l) => l !== null);
  return lignes.map(plier).join('\r\n') + '\r\n';
}
