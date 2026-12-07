// GET /artista/:slug (vía rewrite) — devuelve la app con título y etiquetas Open Graph
// del artista, para que el enlace se vea bien al compartirlo (Reddit, WhatsApp, X…).
// La página en sí la pinta la app; aquí solo se rellenan las etiquetas.

import { fetchWithTimeout } from './_lib.js';

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const people = (n) => (n === 1 ? '1 persona' : `${n} personas`);

export default async function handler(req, res) {
  const slug = String(req.query.slug || '').slice(0, 120);
  const origin = `https://${req.headers.host}`;
  let html;
  try {
    html = await (await fetchWithTimeout(`${origin}/index.html`, {}, 5000)).text();
  } catch {
    return res.redirect(302, '/');
  }

  let title = 'Sintonía';
  let description = 'Mide tu sintonía musical con la gente de tu provincia.';
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    const r = await fetchWithTimeout(`${url}/rest/v1/rpc/artist_page`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug }),
    }, 5000);
    const d = r.ok ? await r.json() : null;
    if (d?.name && !d.few) {
      title = `${people(d.listeners)} escuchan a ${d.name} | Sintonía`;
      description = `¿Eres una de ellas? Mide tu sintonía musical con quien escucha a ${d.name} en tu provincia.`;
    } else if (d?.name) {
      title = `¿Escuchas a ${d.name}? | Sintonía`;
      description = `Encuentra a quien escucha a ${d.name} en tu provincia y mide vuestra sintonía.`;
    }
  } catch { /* sin datos: etiquetas genéricas */ }

  const tags = `<title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Sintonía" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${esc(`${origin}/artista/${slug}`)}" />
    <meta property="og:image" content="${esc(`${origin}/api/og?artist=${encodeURIComponent(slug)}`)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`;

  html = html
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/\s*<meta (property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, '')
    .replace('</head>', `${tags}\n</head>`);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  return res.status(200).send(html);
}
