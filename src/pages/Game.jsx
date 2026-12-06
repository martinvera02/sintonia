import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import { getPreviews } from '../lib/importers';
import Wave from '../components/Wave';
import { CountUp, Icon, Spinner, ease } from '../components/ui';

const ROUND_SECONDS = 20;
const R = 54;
const C = 2 * Math.PI * R;

function splitOption(opt) {
  const i = opt.lastIndexOf(' — ');
  return i === -1 ? [opt, ''] : [opt.slice(0, i), opt.slice(i + 3)];
}

export default function Game() {
  const { id } = useParams();
  const audioRef = useRef(null);
  const timerRef = useRef(null);

  const [game, setGame] = useState(null);
  const [previews, setPreviews] = useState({});
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState('loading'); // loading | ready | playing | reveal | done
  const [result, setResult] = useState(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [error, setError] = useState('');

  const stopAudio = () => {
    audioRef.current?.pause();
    clearInterval(timerRef.current);
  };

  const load = useCallback(async () => {
    try {
      const g = await rpc('get_game', { p_game: id });
      setGame(g);
      setScore(g.my_score);
      setRound(g.my_answers.length);
      if (g.my_finished) { setPhase('done'); return; }
      const ids = g.rounds.slice(g.my_answers.length).map((r) => r.deezer_id);
      setPreviews(await getPreviews(ids));
      setPhase('ready');
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    return stopAudio;
  }, [load]);

  const answer = useCallback(async (choice) => {
    if (phase !== 'playing') return;
    stopAudio();
    setPhase('reveal');
    try {
      const r = await rpc('answer_round', { p_game: id, p_round: round, p_choice: choice });
      setResult({ choice, answer: r.answer, correct: r.correct });
      setScore(r.score);
    } catch (e) {
      setError(e.message);
    }
  }, [phase, id, round]);

  function startRound(index) {
    const r = game.rounds[index];
    setResult(null);
    setTimeLeft(ROUND_SECONDS);
    setPhase('playing');

    const url = previews[r.deezer_id];
    audioRef.current?.pause();
    if (url) {
      audioRef.current = new Audio(url);
      audioRef.current.play().catch(() => {});
    }
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimeLeft((t) => t - 1), 1000);
  }

  useEffect(() => {
    if (phase === 'playing' && timeLeft <= 0) answer(-1);
  }, [timeLeft, phase, answer]);

  async function next() {
    const n = round + 1;
    if (n >= game.rounds.length) {
      setPhase('loading');
      const g = await rpc('get_game', { p_game: id });
      setGame(g);
      setPhase('done');
      return;
    }
    setRound(n);
    startRound(n);
  }

  const close = (
    <Link className="btn icon on-dark game-close" to="/matches" aria-label="Salir de la partida">
      <Icon name="close" />
    </Link>
  );

  if (error) {
    return (
      <div className="game">
        {close}
        <div className="game-center"><p>{error}</p><Link className="btn signal" to="/matches">Volver a matches</Link></div>
      </div>
    );
  }
  if (!game || phase === 'loading') return <div className="game">{close}<div className="game-center"><Spinner /></div></div>;

  const total = game.rounds.length;

  if (phase === 'done') {
    const done = game.rival_finished;
    const won = done && game.my_score > game.rival_score;
    const lost = done && game.my_score < game.rival_score;
    return (
      <div className="game">
        {close}
        <motion.div className="game-center" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease }}>
          <p className="game-kicker">{done ? (won ? 'Ganaste' : lost ? `Ganó ${game.rival_name}` : 'Empate') : 'Partida terminada'}</p>
          <div className="game-final">
            <span><CountUp value={game.my_score} duration={1} /></span>
            <small>/{total}</small>
          </div>
          <p className="game-sub">
            {done ? `${game.rival_name} acertó ${game.rival_score} de ${total}.` : `Cuando ${game.rival_name} juegue, verás quién ganó.`}
          </p>
          <Wave score={done ? Math.max(10, 100 - Math.abs(game.my_score - game.rival_score) * 15) : 50} mine="#FFFFFF" className="game-wave" />
          <Link className="btn signal big" to="/matches">Volver a matches</Link>
        </motion.div>
      </div>
    );
  }

  if (phase === 'ready') {
    return (
      <div className="game">
        {close}
        <motion.div className="game-center" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
          <p className="game-kicker">Contra {game.rival_name}</p>
          <h1 className="game-title">Adivina la canción</h1>
          <p className="game-sub">
            {total} canciones mezcladas de tu música y la de {game.rival_name}. {ROUND_SECONDS} segundos por ronda.
            {round > 0 && ` Sigues por la ronda ${round + 1}.`}
          </p>
          <Wave score={50} mine="#FFFFFF" className="game-wave" />
          <button className="btn signal big" onClick={() => startRound(round)}>Empezar a escuchar</button>
        </motion.div>
      </div>
    );
  }

  const current = game.rounds[round];
  const ratio = Math.max(timeLeft, 0) / ROUND_SECONDS;

  return (
    <div className="game">
      {close}
      <div className="game-progress" aria-label={`Ronda ${round + 1} de ${total}`}>
        {game.rounds.map((_, i) => (
          <i key={i} className={i < round ? 'done' : i === round ? 'now' : ''} />
        ))}
      </div>
      <p className="game-score">{score} {score === 1 ? 'acierto' : 'aciertos'}</p>

      <div className="game-timer">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={R} className="track" />
          <circle cx="60" cy="60" r={R} className={`bar ${timeLeft <= 5 ? 'low' : ''}`}
            strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} />
        </svg>
        <div className="game-timer-inner">
          <div className={`eq ${phase === 'playing' ? 'on' : ''}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>
          <span aria-live="polite">{Math.max(timeLeft, 0)}</span>
        </div>
      </div>
      {!previews[current.deezer_id] && <p className="game-sub">Esta canción no tiene audio. Intenta adivinarla igualmente.</p>}

      <AnimatePresence mode="wait">
        <motion.div key={round} className="options"
          initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.3, ease }}>
          {current.options.map((opt, i) => {
            const [t, a] = splitOption(opt);
            let cls = 'option';
            if (phase === 'reveal' && result) {
              if (i === result.answer) cls += ' correct';
              else if (i === result.choice) cls += ' wrong';
              else cls += ' dim';
            }
            return (
              <motion.button key={i} className={cls} onClick={() => answer(i)} disabled={phase !== 'playing'}
                whileTap={{ scale: 0.97 }}
                animate={phase === 'reveal' && result && i === result.choice && !result.correct ? { x: [0, -8, 8, -5, 5, 0] } : {}}
                transition={{ duration: 0.4 }}>
                <strong>{t}</strong>
                {a && <small>{a}</small>}
              </motion.button>
            );
          })}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {phase === 'reveal' && result && (
          <motion.div className="game-reveal"
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
            <p>{result.correct ? '¡Acertaste!' : result.choice === -1 ? 'Se acabó el tiempo' : 'No era esa'}</p>
            <button className="btn signal" onClick={next}>
              {round + 1 >= total ? 'Ver resultado' : 'Siguiente canción'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
