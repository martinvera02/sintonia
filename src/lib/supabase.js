import { createClient } from '@supabase/supabase-js';
import { humanError, isAuthExpired, isNetworkError } from './errors';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error('Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en .env');
}

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true, // enlaces mágicos, confirmación de email y recuperación
  },
});

const TIMEOUT_MS = 15000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Llama a una función RPC con:
 * - tiempo máximo de 15 s
 * - hasta 2 reintentos si falla la red (con espera creciente)
 * - un reintento tras refrescar la sesión si el token ha caducado
 * Lanza siempre un Error con mensaje legible en español.
 */
export async function rpc(name, args = {}, { retries = 2 } = {}) {
  let refreshed = false;
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const { data, error } = await supabase.rpc(name, args).abortSignal(controller.signal);
      if (error) throw error;
      return data;
    } catch (err) {
      if (isAuthExpired(err) && !refreshed) {
        refreshed = true;
        const { error: refreshError } = await supabase.auth.refreshSession();
        if (!refreshError) continue;
        await supabase.auth.signOut();
      }
      if (isNetworkError(err) && attempt < retries) {
        await sleep(600 * (attempt + 1));
        continue;
      }
      const wrapped = new Error(humanError(err));
      wrapped.code = err?.code; // p. ej. PGRST202: la función aún no existe en la base de datos
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }
  }
}
