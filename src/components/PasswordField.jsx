import { useState } from 'react';
import { motion } from 'framer-motion';

import { MIN_PASSWORD, passwordScore } from '../lib/password.js';

export { MIN_PASSWORD, passwordScore };

const LABELS = ['Demasiado corta', 'Floja', 'Aceptable', 'Buena', 'Muy buena'];

export default function PasswordField({ label = 'Contraseña', value, onChange, meter = false, autoComplete = 'current-password', ...rest }) {
  const [visible, setVisible] = useState(false);
  const score = passwordScore(value);

  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-suffix">
        <input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete} minLength={meter ? MIN_PASSWORD : undefined} required {...rest} />
        <button type="button" className="reveal" onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={visible}>
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {meter && value.length > 0 && (
        <div className="meter" aria-live="polite">
          <div className="meter-track">
            {[1, 2, 3, 4].map((i) => (
              <motion.i key={i} className={i <= score ? `lvl-${score}` : ''}
                animate={{ scaleY: i <= score ? 1 : 0.6 }} transition={{ duration: 0.2 }} />
            ))}
          </div>
          <small>{value.length < MIN_PASSWORD ? `Mínimo ${MIN_PASSWORD} caracteres` : LABELS[score]}</small>
        </div>
      )}
    </label>
  );
}
