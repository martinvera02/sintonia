// Textos para explicar una sintonía. Sin React: se prueban con node --test.

// "Ruptura — Triángulo de Amor Bizarro" → «Ruptura» de Triángulo de Amor Bizarro
export function trackText(label = '') {
  const i = label.lastIndexOf(' — ');
  if (i === -1) return `«${label}»`;
  return `«${label.slice(0, i)}» de ${label.slice(i + 3)}`;
}

export function trackTitle(label = '') {
  const i = label.lastIndexOf(' — ');
  return i === -1 ? label : label.slice(0, i);
}

export function joinList(items = []) {
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

const RARE_LIMIT = 12; // por encima ya no es "raro", no lo presumimos

/**
 * Frase con lo más revelador que compartís.
 * highlight = { kind: 'track'|'artist', label, listeners, scope: provincia | null }
 */
export function highlightText(h) {
  if (!h?.label) return '';
  const where = h.scope ? `en ${h.scope}` : 'en Sintonía';
  const what = h.kind === 'track' ? trackText(h.label) : `a ${h.label}`;
  const n = Number(h.listeners) || 0;

  if (n > 0 && n <= 2) {
    return h.kind === 'track'
      ? `Solo vosotros dos tenéis ${what} ${where}.`
      : `Solo vosotros dos escucháis ${what} ${where}.`;
  }
  if (n > 2 && n <= RARE_LIMIT) {
    return h.kind === 'track'
      ? `Solo ${n} personas ${where} tienen ${what}, y dos sois vosotros.`
      : `Solo ${n} personas ${where} escuchan ${what}, y dos sois vosotros.`;
  }
  return h.kind === 'track' ? `Los dos tenéis ${what}.` : `Los dos escucháis ${what}.`;
}

export function sharedTracksText(tracks = []) {
  if (!tracks.length) return '';
  const titles = tracks.map((t) => `«${trackTitle(t)}»`);
  return tracks.length === 1 ? `Canción en común: ${titles[0]}.` : `Canciones en común: ${joinList(titles)}.`;
}
