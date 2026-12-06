// GET /api/keepalive — lo llama Vercel Cron una vez al día.
// Supabase pausa los proyectos gratuitos tras una semana sin actividad; una consulta
// diaria a la API lo evita. Solo lee la lista pública de provincias.

import { fetchWithTimeout } from './_lib.js';

export default async function handler(req, res) {
  // Si defines CRON_SECRET en Vercel, solo el cron podrá llamarlo
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false });
  }

  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(500).json({ ok: false, error: 'Faltan variables de Supabase' });

  try {
    const r = await fetchWithTimeout(`${url}/rest/v1/provinces?select=name&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }, 10000);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: new Date().toISOString() });
  } catch (err) {
    return res.status(502).json({ ok: false, error: err.message });
  }
}
