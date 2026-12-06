import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { supabase } from '../lib/supabase';
import Wave from '../components/Wave';
import { CountUp, Logo, ease } from '../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setLoading(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <div className="landing">
      <div className="landing-top">
        <Logo onDark />
      </div>

      <section className="landing-hero">
        <motion.h1
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }}>
          Alguien en tu provincia escucha lo mismo que tú.
        </motion.h1>

        <div className="landing-wave">
          <Wave score={94} settle delay={0.3} mine="#FFFFFF" amp={34} stroke={6} />
          <motion.div className="landing-score"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }}>
            <CountUp value={94} delay={0.3} duration={1.8} suffix="%" />
          </motion.div>
        </div>

        <motion.p className="landing-sub"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.6 }}>
          Sube tu música, mide tu sintonía con la gente de cerca y, si os apetece a los dos, os pasáis el Instagram.
        </motion.p>
      </section>

      <motion.section className="landing-panel"
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.4, duration: 0.7, ease }}>
        <AnimatePresence mode="wait">
          {sent ? (
            <motion.div key="sent" className="sent"
              initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease }}>
              <h2>Mira tu correo</h2>
              <p>Te hemos enviado un enlace a <strong>{email}</strong>. Ábrelo en este dispositivo para entrar.</p>
              <button className="btn text" onClick={() => setSent(false)}>Usar otro email</button>
            </motion.div>
          ) : (
            <motion.form key="form" className="form" onSubmit={submit} exit={{ opacity: 0 }}>
              <label className="field">
                <span>Tu email</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  required placeholder="nombre@correo.com" autoComplete="email" />
              </label>
              {error && <p className="error">{error}</p>}
              <button className="btn primary big" disabled={loading}>
                {loading ? 'Enviando enlace…' : 'Entrar con enlace mágico'}
              </button>
              <p className="fine">Solo para mayores de 18 años. Sin contraseñas.</p>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.section>
    </div>
  );
}
