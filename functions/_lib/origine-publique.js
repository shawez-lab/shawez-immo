// Facultatif. Aucun appel vers un tiers. Une panne de lecture du plan ne doit
// ni bloquer une demande, ni stocker un chemin non reconnu.
export async function originePublique(env, v) {
  if (typeof v !== 'string' || v.length > 240 || !/^\/(?:[a-z0-9-]+\/)*$/.test(v)
      || /^\/(?:admin|mon-espace|api|merci|outils|visite)(?:\/|$)/.test(v)) return '';
  try {
    const site = 'https://shawez-immo.com';
    const r = await env.ASSETS.fetch(new URL('/sitemap.xml', site));
    if (r.ok && (await r.text()).includes('<loc>' + site + v + '</loc>')) return v;
  } catch {}
  return '';
}
