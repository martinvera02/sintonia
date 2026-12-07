import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import { ease } from './ui';

const STEPS = [
  ['registrados', 'Se registran'],
  ['con_musica', 'Importan su música'],
  ['dieron_like', 'Dedican una canción'],
  ['con_match', 'Tienen match'],
  ['jugaron', 'Juegan una partida'],
];

const sum = (days, k) => days.reduce((n, d) => n + d[k], 0);

// Dónde se queda la gente (sin contar perfiles de demo)
export default function Funnel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    rpc('admin_funnel', { p_days: 7 }).then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return null;
  const { embudo: e, dias } = data;
  const base = e.registrados || 1;

  return (
    <section className="funnel">
      <h2 className="subtitle">Embudo</h2>
      {e.registrados === 0 ? (
        <p className="fine">Todavía no hay usuarios reales. La demo no cuenta aquí.</p>
      ) : (
        <ul className="funnel-steps">
          {STEPS.map(([k, label], i) => {
            const pct = Math.round((100 * e[k]) / base);
            return (
              <li key={k}>
                <div className="funnel-label"><span>{label}</span><strong>{e[k]}</strong><small>{pct} %</small></div>
                <div className="funnel-track">
                  <motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(pct, e[k] ? 2 : 0)}%` }}
                    transition={{ delay: 0.1 + i * 0.07, duration: 0.6, ease }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="fine funnel-week">
        Últimos 7 días: {sum(dias, 'registros')} registros, {sum(dias, 'likes')} canciones dedicadas,
        {' '}{sum(dias, 'matches')} matches y {sum(dias, 'partidas')} partidas.
      </p>
    </section>
  );
}
