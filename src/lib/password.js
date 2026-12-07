export const MIN_PASSWORD = 8;

// Puntuación sencilla 0–4: longitud y variedad de caracteres
export function passwordScore(pw = '') {
  if (pw.length < MIN_PASSWORD) return 0;
  let s = 1;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += 0.5;
  return Math.min(4, Math.floor(s));
}
