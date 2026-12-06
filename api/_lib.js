// Utilidades compartidas por las funciones serverless (el "_" evita que Vercel la exponga como endpoint)

export const DEEZER = 'https://api.deezer.com';
export const LASTFM = 'https://ws.audioscrobbler.com/2.0/';

export const MAX_TRACKS = 300;   // canciones que guardamos por usuario
export const MAX_RESOLVE = 60;   // canciones que buscamos en Deezer para tener preview

// "Rosalía" y "rosalia" deben ser el mismo artista
export function normalize(s = '') {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch con tiempo máximo: un proveedor lento no debe colgar la función entera
export async function fetchWithTimeout(url, opts = {}, ms = 8000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('El servicio de música tarda demasiado en responder. Prueba en un momento.');
    throw err;
  } finally {
    clearTimeout(t);
  }
}

// Deezer: reintenta ante límite de cuota (código 4) o errores 5xx
export async function deezerGet(path, retries = 2) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchWithTimeout(DEEZER + path);
    if (res.status >= 500 && attempt < retries) { await sleep(800 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`Deezer no responde ahora mismo (${res.status}). Prueba en un momento.`);
    const json = await res.json();
    if (json.error) {
      if (json.error.code === 4 && attempt < retries) { await sleep(1200 * (attempt + 1)); continue; }
      if (json.error.code === 800) throw new Error('No encontramos esa playlist. ¿Es pública?');
      throw new Error(json.error.message || 'Error de Deezer');
    }
    return json;
  }
}

// Límite de peticiones por IP (en memoria: aproximado, por instancia de la función).
// Suficiente para frenar abusos simples; para algo serio, usar Upstash/Redis.
const buckets = new Map();
export function rateLimit(req, { max = 10, windowMs = 10 * 60 * 1000 } = {}) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim();
  const now = Date.now();
  const hits = (buckets.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    const retryIn = Math.ceil((windowMs - (now - hits[0])) / 60000);
    return { ok: false, retryIn };
  }
  hits.push(now);
  buckets.set(ip, hits);
  if (buckets.size > 5000) buckets.clear();
  return { ok: true };
}

// Ejecuta fn sobre items con concurrencia limitada (Deezer: ~50 peticiones / 5 s)
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      try {
        out[i] = await fn(items[i], i);
      } catch {
        out[i] = null;
      }
    }
  });
  await Promise.all(workers);
  return out;
}

// Busca una canción en Deezer para obtener su id (y así su preview de 30 s)
export async function resolveOnDeezer(title, artist) {
  const clean = (s) => s.replace(/["]/g, '').trim();
  const q = `artist:"${clean(artist)}" track:"${clean(title)}"`;
  const json = await deezerGet(`/search/track?limit=1&q=${encodeURIComponent(q)}`);
  let hit = json.data?.[0];

  // Respaldo: búsqueda libre, aceptando solo si el artista coincide (normalizado)
  if (!hit) {
    const loose = await deezerGet(`/search/track?limit=5&q=${encodeURIComponent(`${clean(artist)} ${clean(title)}`)}`);
    const a = normalize(artist);
    hit = (loose.data ?? []).find((t) => {
      const b = normalize(t.artist?.name);
      return b && (b.includes(a) || a.includes(b));
    });
  }

  if (!hit) return null;
  return { deezer_id: hit.id, cover: hit.album?.cover_medium ?? null };
}

/**
 * Construye la biblioteca final.
 * tracks: [{ title, artists: [..], deezer_id?, cover? }]
 * artistWeights (opcional): Map<nombre, peso>. Si no se da, el peso sale de
 * cuántas canciones tiene cada artista (amortiguado con logaritmo).
 */
export function buildLibrary(tracks, artistWeights = null) {
  const artists = new Map();

  if (artistWeights) {
    for (const [name, weight] of artistWeights) {
      const key = normalize(name);
      if (!key) continue;
      const prev = artists.get(key);
      artists.set(key, { key, name, weight: (prev?.weight ?? 0) + weight });
    }
  } else {
    const counts = new Map();
    for (const t of tracks) {
      for (const name of t.artists) {
        const key = normalize(name);
        if (!key) continue;
        const prev = counts.get(key);
        counts.set(key, { name: prev?.name ?? name.trim(), n: (prev?.n ?? 0) + 1 });
      }
    }
    for (const [key, { name, n }] of counts) {
      artists.set(key, { key, name, weight: 1 + Math.log(n) });
    }
  }

  const seen = new Set();
  const outTracks = [];
  for (const t of tracks) {
    const mainArtist = t.artists[0] ?? '';
    const key = `${normalize(t.title)}|${normalize(mainArtist)}`;
    if (!t.title || seen.has(key)) continue;
    seen.add(key);
    outTracks.push({
      key,
      title: t.title.trim(),
      artist: mainArtist.trim(),
      deezer_id: t.deezer_id ?? null,
      cover: t.cover ?? null,
    });
    if (outTracks.length >= MAX_TRACKS) break;
  }

  const outArtists = [...artists.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 200)
    .map((a) => ({ ...a, weight: Math.round(a.weight * 1000) / 1000 }));

  return { artists: outArtists, tracks: outTracks };
}

// Para canciones sin deezer_id, intenta encontrarlas (las primeras MAX_RESOLVE)
export async function resolveMissing(tracks) {
  const pending = tracks.filter((t) => !t.deezer_id).slice(0, MAX_RESOLVE);
  await mapLimit(pending, 5, async (t) => {
    const hit = await resolveOnDeezer(t.title, t.artist);
    if (hit) {
      t.deezer_id = hit.deezer_id;
      t.cover = t.cover ?? hit.cover;
    }
  });
  return tracks;
}
