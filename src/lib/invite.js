export const INVITE_KEY = 'sintonia:invite';
export const INVITE_RE = /^\/s\/([a-z0-9]{6,12})\/?$/i;

export function rememberInvite(pathname) {
  const m = pathname.match(INVITE_RE);
  if (!m) return null;
  try { localStorage.setItem(INVITE_KEY, m[1].toLowerCase()); } catch { /* sin almacenamiento */ }
  return m[1].toLowerCase();
}

export function pendingInvite() {
  try { return localStorage.getItem(INVITE_KEY); } catch { return null; }
}
