// Média retiré du site le 23 décembre 2026 : ne plus le servir, même depuis le cache.
export function onRequest(){return new Response('Page introuvable',{status:410,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});}
