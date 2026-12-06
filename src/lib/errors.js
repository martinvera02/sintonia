// Traduce los errores de Supabase / red a mensajes claros en español.
// Los errores que lanzan nuestras funciones SQL ya vienen en español y se dejan tal cual.

const RULES = [
  [/invalid login credentials/i, 'Email o contraseña incorrectos.'],
  [/email not confirmed/i, 'Aún no has confirmado tu email. Busca el correo de Sintonía (mira también en spam).'],
  [/user already registered|already been registered/i, 'Ya existe una cuenta con ese email. Entra con tu contraseña o recupérala.'],
  [/password should be at least|password is too short/i, 'La contraseña debe tener al menos 8 caracteres.'],
  [/weak password|pwned|leaked/i, 'Esa contraseña es demasiado fácil de adivinar. Elige otra.'],
  [/should be different from the old/i, 'La nueva contraseña tiene que ser distinta de la actual.'],
  [/rate limit|too many requests|over_email_send_rate_limit|for security purposes/i, 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.'],
  [/unable to validate email|invalid email|email address .* is invalid/i, 'Ese email no parece válido.'],
  [/signups not allowed|signup is disabled/i, 'El registro está cerrado temporalmente.'],
  [/jwt expired|invalid jwt|refresh token/i, 'Tu sesión ha caducado. Vuelve a entrar.'],
  [/failed to fetch|networkerror|network request failed|load failed|timeout|aborted/i, 'No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.'],
  [/permission denied|not authorized|row-level security/i, 'No tienes permiso para hacer eso.'],
];

export function humanError(err) {
  const msg = typeof err === 'string' ? err : err?.message || '';
  for (const [re, text] of RULES) {
    if (re.test(msg)) return text;
  }
  return msg || 'Algo ha fallado. Vuelve a intentarlo.';
}

export function isNetworkError(err) {
  const msg = typeof err === 'string' ? err : err?.message || '';
  return /failed to fetch|networkerror|network request failed|load failed|timeout|aborted/i.test(msg);
}

export function isAuthExpired(err) {
  const msg = typeof err === 'string' ? err : err?.message || '';
  return /jwt expired|invalid jwt/i.test(msg) || err?.code === 'PGRST301';
}
