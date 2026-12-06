import { useEffect, useId, useMemo, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

// La firma visual de Sintonía: dos ondas, la tuya y la de la otra persona.
// Cuanto mayor es la compatibilidad, más en fase están (100 % = superpuestas).

const W = 400;          // ancho visible del viewBox
const H = 100;

function sinePath(phase, amp, lambda) {
  const width = W + lambda * 2;
  let d = '';
  for (let x = 0; x <= width; x += 4) {
    const y = H / 2 + amp * Math.sin((2 * Math.PI * x) / lambda + phase);
    d += `${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(2)}`;
  }
  return d;
}

const offsetFor = (score) => (1 - Math.max(0, Math.min(100, score)) / 100) * Math.PI;

/**
 * score: 0–100
 * settle: al montarse, las ondas empiezan a contrafase y se sincronizan hasta el score
 * mine / theirs: colores de cada onda
 */
export default function Wave({
  score = 50,
  settle = false,
  drift = true,
  mine = 'currentColor',
  theirs = 'var(--senal)',
  stroke = 5,
  amp = 30,
  className = '',
  delay = 0,
  cycles = 4,            // ciclos visibles: menos ciclos = onda más legible en tamaños pequeños
}) {
  const lambda = W / cycles;
  const reduce = useReducedMotion();
  const maskId = useId().replace(/:/g, '');
  const target = offsetFor(score);
  const [offset, setOffset] = useState(settle && !reduce ? Math.PI : target);

  useEffect(() => {
    if (!settle || reduce) {
      setOffset(target);
      return undefined;
    }
    const controls = animate(Math.PI, target, {
      duration: 1.8,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: setOffset,
    });
    return () => controls.stop();
  }, [target, settle, reduce, delay]);

  const a = useMemo(() => sinePath(0, amp, lambda), [amp, lambda]);
  const b = useMemo(() => sinePath(offset, amp * 0.92, lambda), [offset, amp, lambda]);

  return (
    <svg className={`wave ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`fade-${maskId}`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".14" stopColor="#fff" stopOpacity="1" />
          <stop offset=".86" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`mask-${maskId}`}>
          <rect width={W} height={H} fill={`url(#fade-${maskId})`} />
        </mask>
      </defs>
      <g mask={`url(#mask-${maskId})`}>
        <g className={drift && !reduce ? 'wave-drift' : ''} style={{ '--lambda': `${-lambda}px` }}>
          <path d={a} fill="none" stroke={mine} strokeWidth={stroke} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d={b} fill="none" stroke={theirs} strokeWidth={stroke} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </g>
      </g>
    </svg>
  );
}
