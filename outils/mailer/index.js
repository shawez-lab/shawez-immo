/* Worker « shawez-mailer » : envoie les e-mails de l'espace estimation (shawez-immo.com, Pages Functions).

   Pages ne propose pas la liaison « Send email » : le site passe par ce Worker (outils/mailer/), appelé uniquement
   par liaison de service (MAILER), sans route ni adresse workers.dev.

   Liaisons du Worker (tableau de bord → Workers & Pages → shawez-mailer → Settings → Bindings) :
   - Send email, nom EMAIL (Email Routing activé sur shawez-immo.com ; destinataires = adresses vérifiées).
   Variables (facultatif) : MAIL_FROM (défaut estimation@shawez-immo.com).

   POST /envoyer  { to, subject, text, html, replyTo?, pieces?: [{ nom, type, b64 }], agenda? }  → 200 { ok:true } | 4xx/5xx { error }
   GET  (toute adresse)  → 200 { ready, pieces: true, agenda: true } : ce Worker sait joindre des pièces et une invitation */
import { EmailMessage } from 'cloudflare:email';

const enc = (s) => '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(s))) + '?=';
const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/.{76}/g, '$&\r\n');
const adresse = (s) => typeof s === 'string' && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(s) && s.length < 200;

/* Même message brut que functions/_lib/mail.js : texte et HTML ; avec des pièces jointes (base64) et, pour une alerte
   d'estimation, une invitation d'agenda dans le corps (lue par Gmail) et en pièce jointe .ics. */
function mime({ from, to, subject, text, html, replyTo, pieces = [], agenda = null }) {
  const id = crypto.randomUUID().replace(/-/g, '');
  const alt = 'a' + id, mixte = 'm' + id;
  const corps = [
    `--${alt}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text || ''),
    `--${alt}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(html || ''),
  ];
  if (agenda) corps.push(`--${alt}`, 'Content-Type: text/calendar; charset=utf-8; method=REQUEST', 'Content-Transfer-Encoding: base64', '', b64(agenda));
  corps.push(`--${alt}--`);
  const entetes = [
    `From: ${enc('Shawez Ali – Gravelin Immo')} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${enc(subject)}`,
    `Message-ID: <${crypto.randomUUID()}@${from.split('@')[1]}>`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
  ].filter((l) => l !== null);
  if (!pieces.length && !agenda) return [...entetes, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...corps, ''].join('\r\n');
  const lignes = [...entetes, `Content-Type: multipart/mixed; boundary="${mixte}"`, '', `--${mixte}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...corps];
  for (const p of pieces) {
    lignes.push(`--${mixte}`, `Content-Type: ${p.type}; name="${p.nom}"`, `Content-Disposition: attachment; filename="${p.nom}"`, 'Content-Transfer-Encoding: base64', '', p.b64.replace(/.{76}/g, '$&\r\n'));
  }
  if (agenda) lignes.push(`--${mixte}`, 'Content-Type: application/ics; name="invitation.ics"', 'Content-Disposition: attachment; filename="invitation.ics"', 'Content-Transfer-Encoding: base64', '', b64(agenda));
  lignes.push(`--${mixte}--`, '');
  return lignes.join('\r\n');
}

/* Pièces jointes reçues du site : un nom simple, un type connu, du base64 seulement, 12 Mo en tout. */
function piecesSures(liste) {
  if (!Array.isArray(liste)) return [];
  const sures = [];
  let total = 0;
  for (const p of liste.slice(0, 4)) {
    if (!p || typeof p.b64 !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(p.b64)) continue;
    total += p.b64.length;
    if (total > 16 * 1024 * 1024) break;
    sures.push({ nom: String(p.nom || 'document.pdf').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 90) || 'document.pdf', type: ['application/pdf', 'image/jpeg', 'image/png'].includes(p.type) ? p.type : 'application/pdf', b64: p.b64 });
  }
  return sures;
}

export default {
  async fetch(req, env) {
    const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    // le site demande ce que ce Worker sait joindre avant d'annoncer un PDF dans un e-mail (functions/_lib/mail.js, peutJoindre)
    if (req.method === 'GET') return json(200, { ready: !!env.EMAIL, pieces: true, agenda: true });
    if (req.method !== 'POST') return json(405, { error: 'methode' });
    if (!env.EMAIL) return json(503, { error: 'liaison_email_absente' });
    let m;
    try { m = await req.json(); } catch { return json(400, { error: 'json' }); }
    if (!m || !adresse(m.to) || typeof m.subject !== 'string' || m.subject.length > 300) return json(400, { error: 'champs' });
    if (m.replyTo && !adresse(m.replyTo)) delete m.replyTo;
    const from = env.MAIL_FROM || 'estimation@shawez-immo.com';
    try {
      const agenda = typeof m.agenda === 'string' && m.agenda.length < 20000 && /^BEGIN:VCALENDAR/.test(m.agenda) ? m.agenda : null;
      await env.EMAIL.send(new EmailMessage(from, m.to, mime({ ...m, from, subject: m.subject.replace(/[\r\n]+/g, ' '), pieces: piecesSures(m.pieces), agenda })));
      return json(200, { ok: true });
    } catch (e) {
      return json(502, { error: 'envoi', detail: String(e && e.message) });
    }
  },
};
