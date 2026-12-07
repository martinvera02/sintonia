import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { pendingInvite, rememberInvite } from '../lib/invite';
import { humanError } from '../lib/errors';
import Wave from '../components/Wave';
import PasswordField, { MIN_PASSWORD, passwordScore } from '../components/PasswordField';
import { CountUp, Logo, ease, spring } from '../components/ui';
const LandingSections = lazy(() => import('../components/LandingSections'));
import { LEGAL } from '../lib/legal';

// Modos del panel:
// signin  → email + contraseña
// signup  → crear cuenta
// magic   → entrar sin contraseña (enlace mágico)
// reset   → pedir enlace para cambiar la contraseña
// sent    → "revisa tu correo" (con el motivo en `sentKind`)
const TABS = [
  { id: 'signin', label: 'Entrar' },
  { id: 'signup', label: 'Crear cuenta' },
];

const SENT_COPY = {
  signup: { title: 'Confirma tu email', body: 'Te hemos enviado un enlace para activar tu cuenta. Ábrelo y entrarás directamente.' },
  magic: { title: 'Mira tu correo', body: 'Te hemos enviado un enlace para entrar. Ábrelo en este dispositivo.' },
  reset: { title: 'Mira tu correo', body: 'Si existe una cuenta con ese email, te llegará un enlace para elegir una contraseña nueva.' },
};

export default function Login() {
  const [mode, setMode] = useState('signin');
  const [sentKind, setSentKind] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [respect, setRespect] = useState(false);
  const panelRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [inviter, setInviter] = useState(null);

  // Llega por el enlace de alguien: personalizamos la portada y proponemos crear cuenta
  useEffect(() => {
    const code = rememberInvite(window.location.pathname) || pendingInvite();
    if (!code) return;
    supabase.rpc('get_invite', { p_code: code }).then(({ data }) => {
      if (data?.[0]) {
        setInviter(data[0]);
        setMode((m) => (m === 'signin' ? 'signup' : m));
      }
    });
  }, []);

  // Error que venía en la URL (enlace caducado)
  useEffect(() => {
    const e = sessionStorage.getItem('sintonia:auth-error');
    if (e) {
      setError(e);
      sessionStorage.removeItem('sintonia:auth-error');
    }
  }, []);

  // Cuenta atrás para no poder reenviar correos en bucle
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const go = (m) => { setMode(m); setError(''); };
  const redirect = window.location.origin;

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(humanError(err));
    } finally {
      setBusy(false);
    }
  }

  const signIn = (e) => {
    e.preventDefault();
    run(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      // AuthContext recoge la sesión y App cambia de pantalla
    });
  };

  const signUp = (e) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
    if (passwordScore(password) < 2) return setError('Esa contraseña es floja. Hazla más larga o mezcla números y símbolos.');
    if (password !== confirm) return setError('Las contraseñas no coinciden.');
    if (!adult) return setError('Sintonía es solo para mayores de 18 años.');
    if (!terms) return setError('Para crear la cuenta tienes que aceptar las condiciones y la política de privacidad.');
    if (!respect) return setError('Tienes que comprometerte a tratar a los demás con respeto.');
    run(async () => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirect,
          // Constancia de lo que aceptó al registrarse (y de qué versión de las condiciones)
          data: { age_confirmed: true, terms_version: LEGAL.version, community_pledge: true, accepted_at: new Date().toISOString() },
        },
      });
      if (error) throw error;
      // Supabase no avisa si el email ya existe (para no filtrar cuentas): devuelve un usuario sin identidades
      if (data.user && data.user.identities?.length === 0) {
        throw new Error('User already registered');
      }
      if (!data.session) {
        setSentKind('signup');
        setCooldown(60);
        setMode('sent');
      }
    });
  };

  const sendMagic = (e) => {
    e?.preventDefault();
    run(async () => {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: redirect, shouldCreateUser: false },
      });
      if (error) {
        if (/signups not allowed|not found|otp_disabled/i.test(error.message)) {
          throw new Error('No hay ninguna cuenta con ese email. Crea una primero.');
        }
        throw error;
      }
      setSentKind('magic');
      setCooldown(60);
      setMode('sent');
    });
  };

  const sendReset = (e) => {
    e?.preventDefault();
    run(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect });
      if (error) throw error;
      setSentKind('reset');
      setCooldown(60);
      setMode('sent');
    });
  };

  const resend = () => {
    if (sentKind === 'signup') {
      run(async () => {
        const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setCooldown(60);
      });
    } else if (sentKind === 'magic') sendMagic();
    else sendReset();
  };

  const emailField = (
    <label className="field">
      <span>Email</span>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
        required placeholder="nombre@correo.com" autoComplete="email" inputMode="email" />
    </label>
  );

  return (
    <div className="landing">
      <div className="landing-top">
        <Logo onDark />
      </div>

      <div className="landing-main">
      <section className="landing-hero">
        <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }}>
          {inviter ? `${inviter.display_name} quiere saber cuánta sintonía tenéis.` : 'Alguien en tu provincia escucha lo mismo que tú.'}
        </motion.h1>

        <div className="landing-wave">
          <Wave score={94} settle delay={0.3} mine="#FFFFFF" amp={34} stroke={6} />
          <motion.div className="landing-score" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}>
            <CountUp value={94} delay={0.3} duration={1.8} suffix="%" />
          </motion.div>
        </div>

        <motion.p className="landing-sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.6 }}>
          {inviter
            ? 'Crea tu cuenta, sube tu música y verás vuestro porcentaje al momento.'
            : 'Sube tu música, mide tu sintonía con la gente de cerca y, si os apetece a los dos, os pasáis el Instagram.'}
        </motion.p>
      </section>

      <motion.section className="landing-panel" layout ref={panelRef} id="acceso"
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6, duration: 0.7, ease }}>

        {(mode === 'signin' || mode === 'signup') && (
          <div className="segmented" role="tablist" aria-label="Acceso">
            {TABS.map((t) => (
              <button type="button" role="tab" key={t.id} aria-selected={mode === t.id}
                className={mode === t.id ? 'on' : ''} onClick={() => go(t.id)}>
                {mode === t.id && <motion.span layoutId="seg-auth" className="seg-pill" transition={spring} />}
                <span className="seg-text">{t.label}</span>
              </button>
            ))}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease }}>

            {mode === 'signin' && (
              <form className="form auth-form" onSubmit={signIn}>
                {emailField}
                <PasswordField value={password} onChange={setPassword} />
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn primary big" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
                <div className="auth-links">
                  <button type="button" className="btn text" onClick={() => go('reset')}>He olvidado mi contraseña</button>
                  <button type="button" className="btn text" onClick={() => go('magic')}>Entrar sin contraseña</button>
                </div>
              </form>
            )}

            {mode === 'signup' && (
              <form className="form auth-form" onSubmit={signUp}>
                {emailField}
                <PasswordField value={password} onChange={setPassword} meter autoComplete="new-password" />
                <PasswordField label="Repite la contraseña" value={confirm} onChange={setConfirm} autoComplete="new-password" />
                <fieldset className="pledges">
                  <legend>Antes de entrar</legend>
                  <label className="check">
                    <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
                    <span>Tengo 18 años o más.</span>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                    <span>Acepto las <Link to="/terminos">condiciones</Link> y la <Link to="/privacidad">política de privacidad</Link>.</span>
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={respect} onChange={(e) => setRespect(e.target.checked)} />
                    <span>Trataré a los demás con respeto. Sé que las cuentas que acosan, mienten sobre su edad o se hacen pasar por otra persona se suspenden.</span>
                  </label>
                </fieldset>
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn primary big" disabled={busy}>{busy ? 'Creando cuenta…' : 'Crear cuenta'}</button>
              </form>
            )}

            {(mode === 'magic' || mode === 'reset') && (
              <form className="form auth-form" onSubmit={mode === 'magic' ? sendMagic : sendReset}>
                <div>
                  <h2 className="panel-title">{mode === 'magic' ? 'Entrar sin contraseña' : 'Recupera tu contraseña'}</h2>
                  <p className="fine">
                    {mode === 'magic'
                      ? 'Te enviamos un enlace al correo y entras con un toque.'
                      : 'Te enviamos un enlace para elegir una contraseña nueva.'}
                  </p>
                </div>
                {emailField}
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn primary big" disabled={busy}>{busy ? 'Enviando…' : 'Enviar enlace'}</button>
                <button type="button" className="btn text" onClick={() => go('signin')}>Volver</button>
              </form>
            )}

            {mode === 'sent' && (
              <div className="sent">
                <h2 className="panel-title">{SENT_COPY[sentKind].title}</h2>
                <p>{SENT_COPY[sentKind].body}</p>
                <p className="fine">Enviado a <strong>{email}</strong>. Si no lo ves en unos minutos, mira en spam.</p>
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn ghost full" onClick={resend} disabled={busy || cooldown > 0}>
                  {cooldown > 0 ? `Reenviar en ${cooldown} s` : 'Reenviar correo'}
                </button>
                <button className="btn text" onClick={() => go('signin')}>Volver a entrar</button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <nav className="legal-links" aria-label="Información legal">
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/terminos">Condiciones</Link>
        </nav>
      </motion.section>
      </div>

      <Suspense fallback={null}>
      <LandingSections onSignup={() => {
        go('signup');
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => panelRef.current?.querySelector('input[type="email"]')?.focus({ preventScroll: true }), 500);
      }} />
      </Suspense>
    </div>
  );
}
