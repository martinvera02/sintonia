// POST /api/import
// body: { source: 'lastfm', value: 'usuario' }
//       { source: 'deezer', value: 'https://www.deezer.com/es/playlist/123' }
//       { source: 'csv', tracks: [{ title, artists: [...] }] }
// Devuelve { artists: [{key,name,weight}], tracks: [{key,title,artist,deezer_id,cover}] }

import { LASTFM, deezerGet, buildLibrary, resolveMissing, fetchWithTimeout, rateLimit } from './_lib.js';

async function deezerPlaylistId(input) {
  let url = String(input || '').trim();
  if (/^\d+$/.test(url)) return url;

  let m = url.match(/playlist\/(\d+)/);
  if (m) return m[1];

  // Enlaces cortos (link.deezer.com / deezer.page.link): seguir la redirección
  if (/^https?:\/\/(link\.deezer\.com|deezer\.page\.link)\//.test(url)) {
    const res = await fetchWithTimeout(url, { redirect: 'follow' });
    m = res.url.match(/playlist\/(\d+)/);
    if (m) return m[1];
    const html = await res.text();
    m = html.match(/playlist\/(\d+)/);
    if (m) return m[1];
  }
  throw new Error('No reconozco ese enlace. Pega el enlace de una playlist pública de Deezer.');
}

async function importDeezer(value) {
  const id = await deezerPlaylistId(value);
  const tracks = [];
  let index = 0;
  while (tracks.length < 500) {
    const page = await deezerGet(`/playlist/${id}/tracks?limit=100&index=${index}`);
    for (const t of page.data ?? []) {
      tracks.push({
        title: t.title,
        artists: [t.artist?.name].filter(Boolean),
        deezer_id: t.id,
        cover: t.album?.cover_medium ?? null,
      });
    }
    if (!page.next || !page.data?.length) break;
    index += 100;
  }
  if (!tracks.length) throw new Error('La playlist está vacía o es privada.');
  return buildLibrary(tracks);
}

async function lastfm(method, params) {
  const key = process.env.LASTFM_API_KEY;
  if (!key) throw new Error('La importación desde Last.fm no está disponible todavía. Usa Spotify (CSV) o Deezer.');
  const qs = new URLSearchParams({ method, api_key: key, format: 'json', ...params });
  const res = await fetchWithTimeout(`${LASTFM}?${qs}`);
  if (res.status >= 500) throw new Error('Last.fm no responde ahora mismo. Prueba con Spotify (CSV) o Deezer.');
  const json = await res.json();
  if (json.error) {
    if (json.error === 6) throw new Error('Ese usuario de Last.fm no existe.');
    if (json.error === 17) throw new Error('Ese perfil de Last.fm es privado.');
    throw new Error(json.message || 'Error de Last.fm');
  }
  return json;
}

async function importLastfm(value) {
  const user = String(value || '').trim();
  if (!/^[A-Za-z0-9_-]{2,15}$/.test(user)) throw new Error('Nombre de usuario de Last.fm no válido.');

  const [artistsRes, tracksRes] = await Promise.all([
    lastfm('user.gettopartists', { user, period: '12month', limit: '150' }),
    lastfm('user.gettoptracks', { user, period: '12month', limit: '150' }),
  ]);

  const weights = new Map();
  for (const a of artistsRes.topartists?.artist ?? []) {
    const plays = Number(a.playcount) || 1;
    weights.set(a.name, 1 + Math.log(plays));
  }
  if (weights.size < 5) {
    throw new Error('Tu Last.fm tiene poco historial del último año. Escucha un poco más o usa otra opción.');
  }

  const tracks = (tracksRes.toptracks?.track ?? []).map((t) => ({
    title: t.name,
    artists: [t.artist?.name].filter(Boolean),
  }));

  const lib = buildLibrary(tracks, weights);
  await resolveMissing(lib.tracks);
  return lib;
}

async function importCsv(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('El CSV no tiene canciones.');
  const tracks = rows.slice(0, 500).map((r) => ({
    title: String(r.title || '').slice(0, 300),
    artists: (Array.isArray(r.artists) ? r.artists : [r.artists])
      .map((a) => String(a || '').slice(0, 200))
      .filter(Boolean)
      .slice(0, 5),
  })).filter((t) => t.title && t.artists.length);
  const lib = buildLibrary(tracks);
  await resolveMissing(lib.tracks);
  return lib;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const limit = rateLimit(req, { max: 10, windowMs: 10 * 60 * 1000 });
  if (!limit.ok) {
    return res.status(429).json({ error: `Has importado muchas veces seguidas. Vuelve a probar en ${limit.retryIn} min.` });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { source, value, tracks } = body;
    if (Array.isArray(tracks) && tracks.length > 2000) {
      return res.status(413).json({ error: 'El archivo es demasiado grande. Usa una playlist de menos de 2.000 canciones.' });
    }
    let lib;
    if (source === 'deezer') lib = await importDeezer(value);
    else if (source === 'lastfm') lib = await importLastfm(value);
    else if (source === 'csv') lib = await importCsv(tracks);
    else return res.status(400).json({ error: 'Fuente no válida' });

    if (lib.artists.length < 5) {
      return res.status(422).json({ error: 'Necesitamos al menos 5 artistas distintos para calcular tu compatibilidad.' });
    }
    return res.status(200).json(lib);
  } catch (e) {
    return res.status(400).json({ error: e.message || 'Error al importar' });
  }
}
