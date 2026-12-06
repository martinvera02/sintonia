import { useState } from 'react';
import { supabase } from '../lib/supabase';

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
      <div className="hero">
        <div className="big-emoji">🎧</div>
        <h1>Tu alma gemela musical<br />está en tu provincia</h1>
        <p>Conecta tu música, descubre con quién tienes más sintonía cerca de ti y, si los dos queréis, os pasáis el Instagram.</p>
      </div>

      {sent ? (
        <div className="card center">
          <h2>📬 Revisa tu correo</h2>
          <p>Te hemos enviado un enlace a <strong>{email}</strong> para entrar.</p>
        </div>
      ) : (
        <form className="card form" onSubmit={submit}>
          <label>
            Tu email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="tu@email.com" />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary" disabled={loading}>{loading ? 'Enviando…' : 'Entrar con enlace mágico'}</button>
          <small className="muted">Solo para mayores de 18 años.</small>
        </form>
      )}
    </div>
  );
}
