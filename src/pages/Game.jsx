import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { rpc } from '../lib/supabase';
import { getPreviews } from '../lib/importers';

const ROUND_SECONDS = 20;

export default function Game() {
  const { id } = useParams();
  const audioRef = useRef(null);
  const timerRef = useRef(null);

  const [game, setGame] = useState(null);
  const [previews, setPreviews] = useState({});
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState('loading'); // loading | ready | playing | reveal | done
  const [result, setResult] = useState(null);    // { choice, answer, correct }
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
      if (g.my_finished) {
        setPhase('done');
        return;
      }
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
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => t - 1);
    }, 1000);
  }

  // Se acaba el tiempo → respuesta en blanco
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

  if (error) return <div className="page"><p className="error">{error}</p><Link to="/matches">Volver</Link></div>;
  if (!game || phase === 'loading') return <div className="page"><p className="muted">Cargando partida…</p></div>;

  const total = game.rounds.length;

  if (phase === 'done') {
    const won = game.rival_finished && game.my_score > game.rival_score;
    const lost = game.rival_finished && game.my_score < game.rival_score;
    return (
      <div className="page center">
        <div className="big-emoji">{won ? '🏆' : lost ? '😅' : game.rival_finished ? '🤝' : '⏳'}</div>
        <h1>{game.my_score}/{total}</h1>
        {game.rival_finished ? (
          <p>{game.rival_name} hizo {game.rival_score}/{total}. {won ? '¡Ganaste!' : lost ? 'Te ganó esta vez.' : 'Empate.'}</p>
        ) : (
          <p className="muted">Cuando {game.rival_name} juegue, verás quién ganó.</p>
        )}
        <Link className="btn primary" to="/matches">Volver a matches</Link>
      </div>
    );
  }

  const current = game.rounds[round];

  if (phase === 'ready') {
    return (
      <div className="page center">
        <div className="big-emoji">🎮</div>
        <h1>Adivina la canción</h1>
        <p>{total} canciones mezcladas de tu música y la de {game.rival_name}. Tienes {ROUND_SECONDS} segundos por ronda.</p>
        {round > 0 && <p className="muted">Retomas en la ronda {round + 1}.</p>}
        <button className="btn primary" onClick={() => startRound(round)}>Empezar</button>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="game-top">
        <span>Ronda {round + 1}/{total}</span>
        <span>⭐ {score}</span>
        <span className={timeLeft <= 5 ? 'hot' : ''}>⏱ {Math.max(timeLeft, 0)}s</span>
      </div>

      <div className="equalizer" data-playing={phase === 'playing'}>
        <span /><span /><span /><span /><span />
      </div>
      {!previews[current.deezer_id] && <p className="muted center">Esta canción no tiene audio disponible 😕 Intenta adivinarla igualmente.</p>}

      <div className="options">
        {current.options.map((opt, i) => {
          let cls = 'option';
          if (phase === 'reveal' && result) {
            if (i === result.answer) cls += ' correct';
            else if (i === result.choice) cls += ' wrong';
          }
          return (
            <button key={i} className={cls} onClick={() => answer(i)} disabled={phase !== 'playing'}>
              {opt}
            </button>
          );
        })}
      </div>

      {phase === 'reveal' && result && (
        <div className="center">
          <p className="reveal">{result.correct ? '✅ ¡Correcto!' : result.choice === -1 ? '⏱ Se acabó el tiempo' : '❌ Fallaste'}</p>
          <button className="btn primary" onClick={next}>
            {round + 1 >= total ? 'Ver resultado' : 'Siguiente'}
          </button>
        </div>
      )}
    </div>
  );
}
