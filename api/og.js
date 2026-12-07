// GET /api/og?artist=slug — imagen para compartir la página de un artista
import { fetchWithTimeout } from './_lib.js';
import { artistCard, homeCard, render } from './_og.js';

export default async function handler(req, res) {
  const slug = String(req.query.artist || '').slice(0, 120);
  let element = homeCard();
  if (slug) {
    let d = null;
    try {
      const url = process.env.VITE_SUPABASE_URL;
      const key = process.env.VITE_SUPABASE_ANON_KEY;
      const r = await fetchWithTimeout(`${url}/rest/v1/rpc/artist_page`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_slug: slug }),
      }, 5000);
      d = r.ok ? await r.json() : null;
    } catch { /* sin datos: tarjeta genérica */ }
    element = d ? artistCard(d) : homeCard();
  }
  const buf = await render(element);
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(buf);
}
