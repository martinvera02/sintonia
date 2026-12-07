import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { humanError } from '../lib/errors';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  // Error al cargar el perfil (p. ej. sin red). NO confundir con "no tiene perfil":
  // si lo confundiéramos, mandaríamos a un usuario existente al onboarding.
  const [profileError, setProfileError] = useState('');
  // true cuando se entra desde el enlace de "recuperar contraseña"
  const [recovery, setRecovery] = useState(false);
  const userIdRef = useRef(null);

  const loadProfile = useCallback(async (userId) => {
    userIdRef.current = userId ?? null;
    if (!userId) {
      setProfile(null);
      setProfileError('');
      return;
    }
    // Sin los reintentos automáticos de la librería (esperan 1 + 2 + 4 s): uno propio y rápido,
    // para que si no hay red se vea enseguida "No llega la señal" en vez de la pantalla de carga.
    const fetchProfile = () => supabase.from('profiles').select('*').eq('id', userId).retry(false).maybeSingle();
    let { data, error } = await fetchProfile();
    if (error && /fetch|network|load failed/i.test(error.message)) {
      await new Promise((r) => setTimeout(r, 700));
      ({ data, error } = await fetchProfile());
    }
    if (userIdRef.current !== userId) return; // respuesta de una sesión anterior
    if (error) {
      console.error(error);
      setProfileError(humanError(error));
      return;
    }
    setProfileError('');
    setProfile(data ?? null);
  }, []);

  useEffect(() => {
    let active = true;

    // Errores que Supabase devuelve en la URL (enlace caducado, etc.)
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const urlError = hash.get('error_description');

    supabase.auth.getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        await loadProfile(data.session?.user.id);
      })
      .catch((err) => active && setProfileError(humanError(err)))
      .finally(() => active && setLoading(false));

    if (urlError) {
      setProfileError('');
      sessionStorage.setItem('sintonia:auth-error',
        /expired|invalid/i.test(urlError) ? 'El enlace ha caducado o ya se usó. Pide uno nuevo.' : urlError);
      window.history.replaceState(null, '', window.location.pathname);
    }

    // Nunca hacer await de llamadas a Supabase dentro de este callback (bloquea el cliente):
    // se difiere con setTimeout.
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // La sesión inicial ya la carga getSession(): evitamos pedir el perfil dos veces al arrancar
      if (event === 'INITIAL_SESSION') return;
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
      setSession(s);
      setTimeout(() => { if (active) loadProfile(s?.user.id); }, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    profileError,
    loading,
    recovery,
    endRecovery: () => setRecovery(false),
    refreshProfile: () => loadProfile(session?.user.id),
    signOut: async () => {
      await supabase.auth.signOut();
      setProfile(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
