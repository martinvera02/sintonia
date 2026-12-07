import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Dial from './Dial';
import Wave from './Wave';
import { ease } from './ui';

// Datos de ejemplo: personas inventadas, para enseñar cómo se ve la app por dentro
const SAMPLE = {
  user_id: 'muestra',
  display_name: 'Lucía',
  age: 26,
  relation: 'amistad',
  bio: 'Si suena Vetusta Morla, me apunto',
  score: 91,
  shared: ['Vetusta Morla', 'Carolina Durante', 'Rosalía'],
  shared_tracks: ['Copenhague'],
  highlight: { kind: 'artist', label: 'Triángulo de Amor Bizarro', listeners: 6, scope: 'Madrid' },
  i_liked: false,
};

const SCREENS = [
  { id: 'sintonia', tab: 'Tu sintonía', caption: 'Ves con quién de tu provincia tienes más sintonía, qué os une y el dato más raro que compartís.' },
  { id: 'match', tab: 'El match', caption: 'Le dedicas una canción. Si te la devuelve, hay match y solo entonces os veis el Instagram.' },
  { id: 'juego', tab: 'El juego', caption: 'Os retáis a adivinar canciones de la música del otro, con previews de 30 segundos.' },
];

function MatchScreen() {
  return (
    <div className="pv-match">
      <Wave score={96} mine="var(--white)" theirs="var(--senal)" amp={26} stroke={5} className="pv-match-wave" />
      <p className="pv-kicker">Sintonía mutua</p>
      <h3>Lucía y tú</h3>
      <div className="pv-song">
        <span className="pv-cover" aria-hidden="true" />
        <div>
          <small>Te ha dedicado</small>
          <strong>Copenhague</strong>
          <span>Vetusta Morla</span>
        </div>
      </div>
      <p className="pv-msg">“La pongo siempre que vuelvo en bus a casa”</p>
      <div className="pv-insta">
        <small>Su Instagram</small>
        <strong>@lucia.sonando</strong>
      </div>
    </div>
  );
}

function GameScreen() {
  const options = ['Copenhague', 'Sálvese quien pueda', 'Maldita dulzura', 'Los días raros'];
  return (
    <div className="pv-game">
      <div className="pv-game-head">
        <span>Ronda 3 de 10</span>
        <span className="pv-scores"><b>Tú 2</b><b>Lucía 1</b></span>
      </div>
      <div className="pv-progress"><i style={{ width: '30%' }} /></div>
      <div className="pv-disc" aria-hidden="true"><Wave score={70} mine="var(--onda)" theirs="var(--senal-deep)" amp={22} stroke={4} /></div>
      <h3>¿Qué canción es?</h3>
      <ul>
        {options.map((o, i) => (
          <li key={o} className={i === 2 ? 'ok' : ''}>{o}</li>
        ))}
      </ul>
    </div>
  );
}

export default function AppPreview() {
  const [i, setI] = useState(0);
  const [touched, setTouched] = useState(false);
  const reduce = useReducedMotion();

  // Pasa sola de pantalla hasta que la persona toque las pestañas
  useEffect(() => {
    if (touched || reduce) return undefined;
    const t = setInterval(() => setI((n) => (n + 1) % SCREENS.length), 5200);
    return () => clearInterval(t);
  }, [touched, reduce]);

  const screen = SCREENS[i];

  return (
    <div className="preview">
      <div className="preview-tabs" role="tablist" aria-label="Pantallas de la app">
        {SCREENS.map((s, n) => (
          <button key={s.id} type="button" role="tab" aria-selected={n === i} aria-controls="preview-phone"
            onClick={() => { setI(n); setTouched(true); }}>
            {s.tab}
          </button>
        ))}
      </div>

      <div className="preview-stage">
        <div className="phone" id="preview-phone" role="tabpanel" aria-label={`Ejemplo de la pantalla: ${screen.tab}`}>
          <div className="phone-notch" aria-hidden="true" />
          {/* Es una muestra: no se puede interactuar con ella */}
          <div className="phone-screen" inert="" aria-hidden="true">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={screen.id} className="phone-content"
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.35, ease }}>
                {screen.id === 'sintonia' && (
                  <div className="pv-scale"><Dial person={SAMPLE} kicker="Tu mayor sintonía en Madrid" onLike={() => {}} onMore={() => {}} /></div>
                )}
                {screen.id === 'match' && <MatchScreen />}
                {screen.id === 'juego' && <GameScreen />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={screen.id} className="preview-caption" aria-live="polite"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }}>
            {screen.caption}
          </motion.p>
        </AnimatePresence>
      </div>
      <p className="fine preview-note">Personas y datos de ejemplo.</p>
    </div>
  );
}
