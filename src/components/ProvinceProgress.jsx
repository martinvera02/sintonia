import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import { Icon, ease } from './ui';

// Mientras tu provincia tenga poca gente: cuántos sois y un empujón para invitar
export default function ProvinceProgress({ onInvite, tone = 'card', fallback = null }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let alive = true;
    rpc('province_stats').then((s) => alive && setStats(s)).catch(() => {}); // es un extra: si falla, no se muestra
    return () => { alive = false; };
  }, []);

  // Sin datos o con gente de sobra (p. ej. nadie compatible contigo todavía) → lo de siempre
  if (!stats || stats.members >= stats.goal) return fallback;
  const { members, goal, position, province } = stats;
  const missing = goal - members;

  return (
    <section className={`province-progress ${tone}`} aria-label={`${members} de ${goal} personas en ${province}`}>
      <h2>{members === 1 ? `Eres la primera persona en ${province}` : `Sois ${members} en ${province}`}</h2>
      <ol className="pp-slots" aria-hidden="true">
        {Array.from({ length: goal }, (_, i) => (
          <motion.li key={i} className={i < members ? (i === position - 1 ? 'pp-me' : 'on') : ''}
            initial={{ scaleY: 0.3, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.05, duration: 0.35, ease }} />
        ))}
      </ol>
      <p>
        {position > 0 && position <= members && <>Llegaste en el puesto {position}. </>}
        {missing === 1 ? 'Falta 1 persona' : `Faltan ${missing} personas`} para que tu ranking tenga de dónde elegir.
        Cada amigo que invites también cuenta.
      </p>
      <button className="btn signal" onClick={onInvite}><Icon name="share" size={18} /> Invitar a gente de {province}</button>
    </section>
  );
}
