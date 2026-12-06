// GET /api/previews?ids=123,456
// Las URLs de preview de Deezer caducan, así que se piden frescas justo antes de jugar.
// Devuelve { previews: { "123": "https://...mp3", "456": null } }

import { deezerGet, mapLimit, rateLimit } from './_lib.js';

export default async function handler(req, res) {
  if (!rateLimit(req, { max: 120, windowMs: 10 * 60 * 1000 }).ok) {
    return res.status(429).json({ error: 'Demasiadas peticiones. Espera un momento.', previews: {} });
  }

  const ids = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^\d{1,15}$/.test(s))
    .slice(0, 15);

  if (!ids.length) return res.status(400).json({ error: 'Faltan ids' });

  const results = await mapLimit(ids, 5, async (id) => {
    const t = await deezerGet(`/track/${id}`);
    return t.preview || null;
  });

  const previews = {};
  ids.forEach((id, i) => { previews[id] = results[i] ?? null; });

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ previews });
}
