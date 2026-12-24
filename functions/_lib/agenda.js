/* Agenda réel de l'agent : les créneaux proposés aux vendeurs ne tombent jamais sur un moment déjà pris.

   Trois sources, sans aucun abonnement :
   1. les visites d'estimation déjà fixées dans la base (table visites) ;
   2. les absences et les moments déjà pris, notés dans la base (réglage « absences », jamais publié) ;
   3. l'agenda Google de l'agent, si son « adresse secrète au format iCal » est enregistrée dans /admin/ → Réglages
      (réglage « agenda_ics » ; l'adresse n'est jamais renvoyée au navigateur). Lecture seule : rien n'est écrit dans l'agenda.

   Un créneau de visite (45 min) est retiré s'il chevauche un moment occupé, marge de trajet comprise (30 min avant et après).
   Événements ignorés : annulés, « Disponible » (TRANSP:TRANSPARENT, c'est le cas par défaut des journées entières Google), et
   les séries (RRULE) : la semaine type de l'agent remplit toute la journée, elle ne laisserait presque aucun créneau, et un
   vendeur passe avant. Une occurrence déplacée ou modifiée à la main compte, elle, comme un vrai rendez-vous. */
import { deParis, creneaux, lireCreneaux, DUREE_VISITE } from './suivi.js';

export const MARGE_TRAJET_MS = 30 * 60000;
const CACHE_MS = 5 * 60000;
let cache = { url: null, t: 0, occupe: null };

/* « 20261012T110000Z », « 20261012T110000 » (heure de Paris), « 20261012 » (journée) → Date */
function lireDate(valeur, params) {
  const v = String(valeur || '').trim();
  let m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (m) {
    if (m[7] === 'Z') return { d: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])), jour: false };
    // TZID=Europe/Paris ou heure « flottante » : l'agent travaille à Dijon, on lit l'heure de Paris
    return { d: deParis(+m[1], +m[2], +m[3], +m[4], +m[5]), jour: false };
  }
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) return { d: deParis(+m[1], +m[2], +m[3], 0, 0), jour: true };
  return null;
}

/* Lignes iCal dépliées (RFC 5545 : une ligne qui commence par une espace prolonge la précédente) */
function lignes(ics) {
  return String(ics || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

export function lireEvenements(ics) {
  const evts = [];
  let e = null;
  for (const brute of lignes(ics)) {
    if (brute === 'BEGIN:VEVENT') { e = {}; continue; }
    if (brute === 'END:VEVENT') { if (e) evts.push(e); e = null; continue; }
    if (!e) continue;
    const i = brute.indexOf(':');
    if (i < 0) continue;
    const [nom, ...params] = brute.slice(0, i).split(';');
    const valeur = brute.slice(i + 1);
    const P = Object.fromEntries(params.map((p) => p.split('=')));
    switch (nom.toUpperCase()) {
      case 'DTSTART': e.debut = lireDate(valeur, P); break;
      case 'DTEND': e.fin = lireDate(valeur, P); break;
      case 'DURATION': e.duree = valeur; break;
      case 'RRULE': e.serie = true; break;
      case 'STATUS': e.statut = valeur.trim().toUpperCase(); break;
      case 'TRANSP': e.transp = valeur.trim().toUpperCase(); break;
      default:
    }
  }
  return evts;
}

function dureeMs(e) {
  if (e.fin && e.debut) return Math.max(0, e.fin.d.getTime() - e.debut.d.getTime());
  if (e.duree) {
    const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(e.duree.trim());
    if (m) return ((+m[1] || 0) * 7 * 86400 + (+m[2] || 0) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0)) * 1000;
  }
  return e.debut && e.debut.jour ? 86400000 : 3600000;
}

/* Moments occupés [début, fin] (ms) entre « de » et « a » */
export function occupations(evts, de, a) {
  const out = [];
  for (const e of evts) {
    if (!e.debut || e.serie || e.statut === 'CANCELLED' || e.transp === 'TRANSPARENT') continue;
    const d = e.debut.d.getTime(), f = d + dureeMs(e);
    if (f > de && d < a) out.push([d, f]);
  }
  return out;
}

/* Absences et moments déjà pris (réglage « absences ») : liste JSON de { du, au }, en heure de Paris. Une date seule compte la
   journée entière ; sans « au », c'est cette seule journée. Une ligne illisible est ignorée, les autres comptent. */
export function lireAbsences(valeur) {
  let liste;
  try { liste = JSON.parse(valeur || '[]'); } catch (e) { return []; }
  if (!Array.isArray(liste)) return [];
  const borne = (t, fin) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(String(t || ''));
    if (!m) return NaN;
    return (m[4] ? deParis(+m[1], +m[2], +m[3], +m[4], +m[5]) : deParis(+m[1], +m[2], +m[3] + (fin ? 1 : 0))).getTime();
  };
  return liste.map((x) => (x ? [borne(x.du, false), borne(x.au || x.du, true)] : [NaN, NaN])).filter(([d, f]) => f > d);
}

/* L'adresse iCal acceptée : celle que Google donne (« Adresse secrète au format iCal »). */
export function adresseIcsValide(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && x.hostname === 'calendar.google.com' && /^\/calendar\/ical\/[^/]+\/[^/]+\/basic\.ics$/.test(x.pathname);
  } catch (e) { return false; }
}

/* Moments occupés de l'agenda Google (cache 5 min). null si l'agenda n'est pas lisible (on le dit, on ne devine pas). */
export async function agendaOccupe(url, de, a, fetcher = fetch) {
  if (!url) return null;
  const now = Date.now();
  if (cache.url !== url || now - cache.t > CACHE_MS || !cache.occupe) {
    try {
      const r = await fetcher(url, { headers: { Accept: 'text/calendar' }, cf: { cacheTtl: 120 } });
      if (!r.ok) return null;
      const evts = lireEvenements(await r.text());
      cache = { url, t: now, occupe: occupations(evts, now - 86400000, now + 30 * 86400000) };
    } catch (e) { return null; }
  }
  return cache.occupe.filter(([d, f]) => f > de && d < a);
}

/* Retire des jours de créneaux (sortie de creneaux()) ceux qui chevauchent un moment occupé. */
export function retirerOccupes(jours, occupe, dureeMin) {
  if (!occupe || !occupe.length) return jours;
  const libre = (iso) => {
    const d = Date.parse(iso) - MARGE_TRAJET_MS, f = Date.parse(iso) + dureeMin * 60000 + MARGE_TRAJET_MS;
    return !occupe.some(([a, b]) => a < f && b > d);
  };
  return jours.map((j) => {
    const heures = j.heures.filter((h) => libre(h.debut));
    return { ...j, heures, sous48h: heures.some((x) => x.sous48h) };
  }).filter((j) => j.heures.length);
}

/* Un réglage de l'agence (table reglages), ou null */
export async function reglage(base, cle) {
  try { const r = await base.prepare('SELECT valeur FROM reglages WHERE cle = ?1').bind(cle).first(); return (r && r.valeur) || null; } catch (e) { return null; }
}

/* Créneaux proposables moins les moments pris : visites déjà fixées, absences notées dans la base, et agenda Google s'il est relié.
   agenda : 'relie' (lu à l'instant), 'illisible' (relié mais pas lu : on le dit à l'agence), 'non' (pas relié). */
export async function creneauxLibres(base, now) {
  // on calcule 15 jours ouvrés (trois semaines), puis on garde les 6 premiers qui ont encore un créneau libre
  const jours = creneaux(now, 15);
  let agenda = 'non';
  if (!base) return { jours: jours.slice(0, 6), agenda };
  const de = now.getTime(), a = de + 22 * 86400000;
  const occupe = [];
  try {
    const r = await base.prepare("SELECT debut, duree FROM visites WHERE etat = 'fixee' AND debut >= ?1").bind(new Date(de - 3 * 3600000).toISOString()).all();
    for (const v of r.results || []) occupe.push([Date.parse(v.debut), Date.parse(v.debut) + (v.duree || DUREE_VISITE) * 60000]);
    // un rendez-vous pris en 2 clics (un seul créneau demandé, pas encore confirmé) bloque déjà son créneau ;
    // sauf un essai (prénom « TEST… » ou e-mail @test.invalid) : la base est partagée avec l'aperçu, un essai ne prend jamais
    // la place d'un vrai client
    const q = await base.prepare(`SELECT v.creneaux, v.duree FROM visites v LEFT JOIN demandes d ON d.id = v.demande_id
      WHERE v.etat = 'demandee' AND v.demandee_le >= ?1
        AND NOT (COALESCE(d.contact, '') LIKE '%"prenom":"test%' OR COALESCE(d.contact, '') LIKE '%@test.invalid%')`).bind(new Date(de - 21 * 86400000).toISOString()).all();
    for (const v of q.results || []) {
      const l = lireCreneaux(v);
      if (l.length === 1) occupe.push([Date.parse(l[0]), Date.parse(l[0]) + (v.duree || DUREE_VISITE) * 60000]);
    }
  } catch (e) { /* tables du système parfait pas encore créées */ }
  occupe.push(...lireAbsences(await reglage(base, 'absences')));
  const ics = await reglage(base, 'agenda_ics');
  if (ics) {
    const g = await agendaOccupe(ics, de, a);
    if (g) { occupe.push(...g); agenda = 'relie'; } else agenda = 'illisible';
  }
  return { jours: retirerOccupes(jours, occupe, DUREE_VISITE).slice(0, 6), agenda };
}

export function viderCache() { cache = { url: null, t: 0, occupe: null }; }
