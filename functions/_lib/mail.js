/* Envoi d'e-mails depuis l'API.

   Trois voies, dans cet ordre :
   1. RESEND_API_KEY (secret du projet Pages) : service d'envoi ouvert à tous les destinataires (offre gratuite
      3 000 e-mails/mois). C'est ce qui permet d'écrire aux clients (résultat, lien de connexion).
   2. Liaison « send_email » nommée EMAIL (Cloudflare), si le projet la propose.
   3. Liaison de service MAILER vers le Worker outils/mailer/ (shawez-mailer), qui porte la liaison EMAIL.
   Les voies 2 et 3 (Email Routing, gratuit) n'écrivent qu'aux adresses de destination vérifiées du compte Cloudflare :
   elles servent aux alertes de l'agence. Pour écrire aux clients par Cloudflare, il faut « Email Sending »
   (plan Workers payant) puis CLIENT_MAIL = 1.
   Expéditeur : MAIL_FROM (défaut estimation@shawez-immo.com). Sans aucune voie, rien n'est envoyé et on le dit. */

const enc = (s) => '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(s))) + '?=';
const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/.{76}/g, '$&\r\n');

export const NOM_EXPEDITEUR = 'Shawez Ali – Gravelin Immo';

export function mailPossible(env) {
  return !!(env.RESEND_API_KEY || env.EMAIL || env.MAILER);
}

/* Peut-on écrire aux clients (toute adresse) ? */
export function mailClients(env) {
  return !!env.RESEND_API_KEY || (!!(env.EMAIL || env.MAILER) && String(env.CLIENT_MAIL || '') === '1');
}

const liste = (s) => String(s || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
export const destinatairesAlerte = (env) => liste(env.NOTIFY_EMAILS || 'shawez@gravelin-immo.com');

/* Les adresses de test (…@test.invalid) ne reçoivent jamais rien, quel que soit le service. */
export const adresseDeTest = (a) => /@(?:[a-z0-9-]+\.)*test\.invalid$/i.test(String(a || ''));

export function peutEcrire(env, to) {
  if (!mailPossible(env) || adresseDeTest(to)) return false;
  if (mailClients(env)) return true;
  const verifiees = [...liste(env.ADMIN_EMAILS || 'shawez@gravelin-immo.com'), ...destinatairesAlerte(env)];
  return verifiees.includes(String(to || '').toLowerCase());
}

/* Une pièce jointe arrivera-t-elle vraiment ? Oui avec Resend ou la liaison EMAIL (le message brut est écrit ici).
   Par le Worker shawez-mailer, seulement s'il est à jour : on le lui demande (GET, réponse gardée dix minutes). Une
   version plus ancienne laisserait tomber les pièces sans le dire, et l'e-mail annoncerait un PDF qui n'y est pas.
   Quand la réponse est non, les e-mails donnent un lien vers le PDF à la place.
   PIECES_JOINTES = 0 : jamais de pièce jointe, toujours le lien (réglage de secours, et tests). */
let JOINDRE = null;
export async function peutJoindre(env) {
  if (String(env.PIECES_JOINTES ?? '') === '0') return false;
  if (env.RESEND_API_KEY || env.EMAIL) return true;
  if (!env.MAILER || typeof env.MAILER.fetch !== 'function') return false;
  const t = Date.now();
  if (JOINDRE && t - JOINDRE.quand < 10 * 60000) return JOINDRE.oui;
  let oui = false;
  try {
    const r = await env.MAILER.fetch('https://mailer/capacites');
    const j = r.ok ? await r.json() : null;
    oui = !!(j && j.pieces === true);
  } catch (e) { /* Worker injoignable ou d'une version plus ancienne : pas de pièce jointe */ }
  JOINDRE = { quand: t, oui };
  return oui;
}

/* Octets → base64, par morceaux (une grande chaîne d'un seul coup fait déborder la pile). */
export function base64(octets) {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
  return btoa(s);
}
const nomJoint = (n) => String(n || 'document.pdf').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'document.pdf';
/* Pièces jointes prêtes à partir : nom sans accent, base64 calculé une seule fois (le même PDF part au client et à l'agence). */
export function pieces(liste) {
  return (liste || []).filter((p) => p && (p.b64 || (p.octets && p.octets.length))).map((p) => ({ nom: nomJoint(p.nom), type: p.type || 'application/pdf', b64: p.b64 || base64(p.octets) }));
}

/* Message brut (voies Cloudflare). Sans pièce jointe : texte et HTML. Avec : les mêmes, puis les pièces ; une invitation
   d'agenda voyage à la fois dans le corps (c'est ce que lit Gmail pour proposer l'événement) et en pièce jointe .ics. */
export function mime({ from, to, subject, text, html, replyTo, pieces: jointes = [], agenda = null }) {
  const id = crypto.randomUUID().replace(/-/g, '');
  const alt = 'a' + id, mixte = 'm' + id;
  const domaine = from.split('@')[1];
  const corps = [
    `--${alt}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text || ''),
    `--${alt}`, 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(html || ''),
  ];
  if (agenda) corps.push(`--${alt}`, 'Content-Type: text/calendar; charset=utf-8; method=REQUEST', 'Content-Transfer-Encoding: base64', '', b64(agenda));
  corps.push(`--${alt}--`);
  const entetes = [
    `From: ${enc(NOM_EXPEDITEUR)} <${from}>`,
    `To: <${to}>`,
    replyTo ? `Reply-To: <${replyTo}>` : null,
    `Subject: ${enc(subject)}`,
    `Message-ID: <${crypto.randomUUID()}@${domaine}>`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
  ].filter((l) => l !== null);
  if (!jointes.length && !agenda) return [...entetes, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...corps, ''].join('\r\n');
  const lignes = [...entetes, `Content-Type: multipart/mixed; boundary="${mixte}"`, '', `--${mixte}`, `Content-Type: multipart/alternative; boundary="${alt}"`, '', ...corps];
  for (const p of jointes) {
    lignes.push(`--${mixte}`, `Content-Type: ${p.type}; name="${p.nom}"`, `Content-Disposition: attachment; filename="${p.nom}"`, 'Content-Transfer-Encoding: base64', '', String(p.b64).replace(/.{76}/g, '$&\r\n'));
  }
  if (agenda) lignes.push(`--${mixte}`, 'Content-Type: application/ics; name="invitation.ics"', 'Content-Disposition: attachment; filename="invitation.ics"', 'Content-Transfer-Encoding: base64', '', b64(agenda));
  lignes.push(`--${mixte}--`, '');
  return lignes.join('\r\n');
}

/* Envoie un e-mail. Renvoie true si un service l'a accepté ; sinon false, et « detail » dit pourquoi (journal, santé). */
export async function envoyer(env, m, detail = {}, cleUnique = '') {
  const from = env.MAIL_FROM || 'estimation@shawez-immo.com';
  const jointes = pieces(m.pieces);
  const agenda = m.agenda || null;
  const msg = { ...m, from, subject: String(m.subject || '').replace(/[\r\n]+/g, ' '), pieces: jointes, agenda };
  if (adresseDeTest(m.to)) { detail.raison = 'adresse_de_test'; return false; }
  // Pour un envoi qui a une clé métier, un résultat inconnu impose une vérification avant tout nouvel essai.
  const sansConfirmation = () => { detail.raison = 'transport_non_confirme'; return false; };
  if (env.RESEND_API_KEY) {
    try {
      const corps = { from: `${NOM_EXPEDITEUR} <${from}>`, to: [m.to], subject: msg.subject, text: m.text, html: m.html, reply_to: m.replyTo || env.REPLY_TO || 'shawez@gravelin-immo.com' };
      const attaches = jointes.map((p) => ({ filename: p.nom, content: p.b64, content_type: p.type }));
      if (agenda) attaches.push({ filename: 'invitation.ics', content: b64(agenda).replace(/\r\n/g, ''), content_type: 'text/calendar; charset=utf-8; method=REQUEST' });
      if (attaches.length) corps.attachments = attaches;
      const headers = { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' };
      if (cleUnique) headers['Idempotency-Key'] = cleUnique;
      const r = await fetch(env.RESEND_API_URL || 'https://api.resend.com/emails', {
        method: 'POST',
        headers,
        body: JSON.stringify(corps),
      });
      if (r.ok) { detail.voie = 'resend'; return true; }
      detail.resend = `${r.status} ${(await r.text()).slice(0, 300)}`;
      console.log('resend', detail.resend);
      if (cleUnique && (r.status === 408 || r.status === 409 || r.status >= 500)) return sansConfirmation();
    } catch (e) {
      detail.resend = String(e && e.message);
      console.log('resend', detail.resend);
      if (cleUnique) return sansConfirmation();
    }
  }
  if (env.EMAIL) {
    try {
      // API objet (Email Service) ; avec une pièce jointe ou une invitation, on passe tout de suite au message brut
      if (jointes.length || agenda) throw new Error('message brut');
      await env.EMAIL.send({ to: m.to, from: { email: from, name: NOM_EXPEDITEUR }, subject: msg.subject, text: m.text, html: m.html, replyTo: m.replyTo });
      detail.voie = 'email'; return true;
    } catch (e1) {
      if (cleUnique && !jointes.length && !agenda) return sansConfirmation();
      try {
        const { EmailMessage } = await import('cloudflare:email');
        await env.EMAIL.send(new EmailMessage(from, m.to, mime(msg)));
        detail.voie = 'email'; return true;
      } catch (e2) {
        detail.email = `${e1 && e1.message} / ${e2 && e2.message}`;
        console.log('email', detail.email);
        if (cleUnique) return sansConfirmation();
      }
    }
  }
  if (env.MAILER) {
    try {
      const r = await env.MAILER.fetch('https://mailer/envoyer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msg),
      });
      if (r.ok) { detail.voie = 'mailer'; return true; }
      detail.mailer = `${r.status} ${(await r.text()).slice(0, 300)}`;
      console.log('mailer', detail.mailer);
    } catch (e) { detail.mailer = String(e && e.message); console.log('mailer', detail.mailer); }
  }
  if (!mailPossible(env)) detail.raison = 'aucun_service';
  return false;
}

/* Les images des e-mails sont servies par le site. Dans un aperçu (avant une mise en ligne), le fichier peut ne pas exister
   encore sur shawez-immo.com : l'adresse suit donc le site qui envoie l'e-mail. En local (http), on garde le site. */
let ORIGINE_IMAGES = 'https://shawez-immo.com';
export function origineImages(url) {
  try { const u = new URL(url); if (u.protocol === 'https:') ORIGINE_IMAGES = u.origin; } catch (e) { /* adresse illisible : on garde le site */ }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Habillage des e-mails selon le site d'où vient la demande. */
const MARQUES = {
  shawez: { surtitre: 'Shawez Ali, agent immobilier', pied: 'Shawez Ali, agent immobilier chez GRAVELIN IMMO, 30 rue Bannelier, 21000 Dijon. shawez-immo.com', fond: '#FAF7F1', filet: '#DED2C4', accent: '#641E32', sombre: '#641E32', clair: '#FFFFFF', texte: '#251E1A',
    logo: '/assets/pdf/logo-courriel.png?v=porte' },
  gravelin: { surtitre: 'GRAVELIN IMMO · Estimation', pied: 'GRAVELIN IMMO — 30 rue Bannelier, 21000 Dijon · gravelin-immo.com', fond: '#F6F3EC', filet: '#D3CCBC', accent: '#955C28', sombre: '#0F1320', clair: '#F2EEE4', texte: '#14161C' },
};
const marque = (site) => MARQUES[site] || MARQUES.shawez;

/* Gabarit commun, sobre, aux couleurs du site. */
/* Sur shawez-immo.com, les teintes d'avant la marque (ivoire, encre, moutarde) qui traînent dans un bloc passent aux
   couleurs du site : tous les e-mails se ressemblent, quel que soit l'endroit du code qui les écrit. */
const TEINTES = { '#6B655C': '#65584F', '#3A3630': '#251E1A', '#ECE8E0': '#F3EEE6', '#E1DCD2': '#DED2C4', '#8A6614': '#641E32', '#0F0E0C': '#30151E', '#F7F6F2': '#FAF7F1' };
const teinter = (html) => String(html).replace(/#(?:6B655C|3A3630|ECE8E0|E1DCD2|8A6614|0F0E0C|F7F6F2)\b/gi, (c) => TEINTES[c.toUpperCase()] || c);

export function gabarit(titre, blocs, site) {
  const m = marque(site);
  if (m.logo) blocs = teinter(blocs);
  const tete = m.logo
    ? `<tr><td style="padding:26px 24px 6px;"><img src="${ORIGINE_IMAGES}${m.logo}" width="200" height="41" alt="Shawez Ali Immobilier" style="display:block;border:0;width:200px;max-width:100%;height:auto;"></td></tr>
<tr><td style="padding:14px 24px 2px;font-size:13px;font-style:italic;color:${m.accent};">${m.surtitre}</td></tr>`
    : `<tr><td style="padding:24px 24px 8px;font-size:12px;letter-spacing:.13em;text-transform:uppercase;color:${m.accent};font-weight:bold;">${m.surtitre}</td></tr>`;
  return `<!doctype html><html lang="fr"><body style="margin:0;background:${m.fond};font-family:Arial,Helvetica,sans-serif;color:${m.texte};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${m.fond};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${m.filet};${m.logo ? 'border-radius:14px;' : ''}">
${tete}
<tr><td style="padding:0 24px 8px;font-size:24px;line-height:1.2;${m.logo ? "font-family:Georgia,'Times New Roman',serif;font-style:italic;" : ''}">${esc(titre)}</td></tr>
${blocs}
<tr><td style="padding:20px 24px 24px;font-size:12px;color:#6B655C;border-top:1px solid ${m.filet};">${m.pied}</td></tr>
</table></td></tr></table></body></html>`;
}

export const paragraphe = (html) => `<tr><td style="padding:8px 24px 12px;font-size:16px;line-height:1.55;color:#3A3630;">${html}</td></tr>`;

export const bouton = (lien, libelle, sombre = true, site) => {
  const m = marque(site);
  return `<a href="${esc(lien)}" style="display:inline-block;padding:14px 22px;margin:4px 8px 4px 0;border-radius:999px;font-weight:bold;text-decoration:none;font-size:15px;${sombre ? `background:${m.sombre};color:${m.clair};` : `border:1px solid ${m.sombre};color:${m.sombre};`}">${esc(libelle)}</a>`;
};
