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

export async function deezerGet(path) {
  const res = await fetch(DEEZER + path);
  if (!res.ok) throw new Error(`Deezer respondió ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || 'Error de Deezer');
  return json;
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
