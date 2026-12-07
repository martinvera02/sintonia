// Tarjetas para compartir (1200×630) con la identidad de Sintonía.
// Se dibujan con satori (SVG) y resvg (PNG): elementos como objetos { type, props }.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const C = { onda: '#2E2BEF', ink: '#14123F', senal: '#FFD43B', white: '#FFFFFF' };
const font = (f) => readFileSync(fileURLToPath(new URL(`./_fonts/${f}`, import.meta.url)));
const FONTS = [
  { name: 'Unbounded', data: font('unbounded-latin-900-normal.woff'), weight: 900, style: 'normal' },
  { name: 'Unbounded', data: font('unbounded-latin-800-normal.woff'), weight: 800, style: 'normal' },
  { name: 'Figtree', data: font('figtree-latin-600-normal.woff'), weight: 600, style: 'normal' },
];

const h = (type, style, children) => ({ type, props: { style, children } });

function wavePath(y, amp, phase, cycles, w = 1200, pts = 160) {
  let d = '';
  for (let i = 0; i <= pts; i++) {
    const t = i / pts;
    const env = Math.sin(Math.PI * t);
    d += `${i ? 'L' : 'M'}${(t * w).toFixed(1)} ${(y + amp * env * Math.sin(t * cycles * 2 * Math.PI + phase)).toFixed(1)}`;
  }
  return d;
}

const waves = (offset) => ({
  type: 'svg',
  props: {
    width: 1200, height: 200, viewBox: '0 0 1200 200',
    style: { position: 'absolute', left: 0, top: 440 },
    children: [
      { type: 'path', props: { d: wavePath(100, 60, 0, 4), fill: 'none', stroke: C.white, strokeWidth: 12, strokeLinecap: 'round' } },
      { type: 'path', props: { d: wavePath(100, 60, offset, 4), fill: 'none', stroke: C.senal, strokeWidth: 12, strokeLinecap: 'round' } },
    ],
  },
});

const logo = h('div', { display: 'flex', alignItems: 'center', gap: 18 }, [
  {
    type: 'svg',
    props: {
      width: 72, height: 45, viewBox: '0 0 32 20',
      children: [{ type: 'path', props: { d: 'M2 10c3-7 5-7 7 0s4 7 7 0 4-7 7 0 4 7 7 0', fill: 'none', stroke: C.senal, strokeWidth: 3.2, strokeLinecap: 'round' } }],
    },
  },
  h('div', { fontFamily: 'Unbounded', fontWeight: 800, fontSize: 46, color: C.white, letterSpacing: -2 }, 'sintonía'),
]);

function card({ title, sub, titleColor = C.white, titleSize = 78, offset = 0.25 }) {
  return h('div', {
    width: 1200, height: 630, display: 'flex', flexDirection: 'column', position: 'relative',
    background: C.onda, padding: '56px 72px', fontFamily: 'Figtree',
  }, [
    logo,
    h('div', { display: 'flex', fontFamily: 'Unbounded', fontWeight: 900, fontSize: titleSize, lineHeight: 1.02, letterSpacing: -3, color: titleColor, marginTop: 44, maxWidth: 1000 }, title),
    h('div', { display: 'flex', fontSize: 36, color: 'rgba(255,255,255,0.88)', marginTop: 26, maxWidth: 980 }, sub),
    waves(offset),
  ]);
}

export function homeCard() {
  return card({
    title: 'Alguien en tu provincia escucha lo mismo que tú.',
    sub: 'Mide tu sintonía musical con la gente de cerca.',
  });
}

export function artistCard(d) {
  const name = d?.name || 'Sintonía';
  const size = name.length > 22 ? 70 : name.length > 14 ? 92 : 118;
  if (!d || d.few) {
    return card({ title: `¿Escuchas a ${name}?`, sub: 'Encuentra a quien escucha lo mismo que tú en tu provincia.', titleColor: C.senal, titleSize: Math.min(size, 92) });
  }
  return card({
    title: name,
    sub: `${d.listeners} personas en Sintonía le escuchan. ¿Con cuál tienes más sintonía?`,
    titleColor: C.senal,
    titleSize: size,
    offset: 0.12,
  });
}

export async function render(element) {
  const svg = await satori(element, { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
