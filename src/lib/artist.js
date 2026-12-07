// Mismo slug que private.artist_slug en la base de datos (sobre el nombre normalizado)
export function artistSlug(name = '') {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[^a-z0-9ñç]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const artistPath = (name) => `/artista/${artistSlug(name)}`;
