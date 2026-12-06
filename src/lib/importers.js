// Llamadas a la API serverless + parser de CSV (Exportify, TuneMyMusic, etc.)

export async function importLibrary(payload) {
  const res = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Error al importar');
  return json;
}

export async function getPreviews(ids) {
  const clean = [...new Set(ids.filter(Boolean))];
  if (!clean.length) return {};
  const res = await fetch(`/api/previews?ids=${clean.join(',')}`);
  const json = await res.json().catch(() => ({}));
  return json.previews || {};
}

function detectDelimiter(firstLine) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  for (const c of firstLine) {
    if (c === '"') inQuotes = !inQuotes;
    else if (!inQuotes && c in counts) counts[c]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

export function parseCsv(text) {
  const clean = text.replace(/^﻿/, '');
  const delim = detectDelimiter(clean.split('\n')[0] || '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inQuotes) {
      if (c === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

// Devuelve [{ title, artists: [...] }]
export function tracksFromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('El CSV está vacío.');

  const header = rows[0].map((h) => h.toLowerCase().trim());
  const notId = (h) => !/(uri|\bid\b|url|isrc|number|número)/.test(h);
  const ti = header.findIndex((h) => /(track|song|canci|t[ií]tulo|title)/.test(h) && !/(album|playlist)/.test(h) && notId(h));
  const ai = header.findIndex((h) => /(artist)/.test(h) && notId(h));

  if (ti === -1 || ai === -1) {
    throw new Error('No encuentro las columnas de canción y artista. Usa el CSV de Exportify o TuneMyMusic.');
  }

  return rows.slice(1, 501).map((r) => ({
    title: (r[ti] || '').trim(),
    artists: (r[ai] || '').split(/[,;]/).map((a) => a.trim()).filter(Boolean),
  })).filter((t) => t.title && t.artists.length);
}
