import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import SongPreview from '../components/SongPreview';
import PushCard from '../components/PushCard';
import DiscoverSheet from '../components/DiscoverSheet';
import { BlockSheet } from './Soulmates';
import { Icon, Initial, LoadError, Screen, Spinner, ease } from '../components/ui';

function gameStatus(g) {
  if (!g.my_finished) return { text: 'Te toca', hot: true };
  if (!g.rival_finished) return { text: `Esperando a ${g.rival_name}` };
  if (g.my_score > g.rival_score) return { text: 'Ganaste', win: true };
  if (g.my_score < g.rival_score) return { text: 'Perdiste' };
  return { text: 'Empate' };
}

export default function Matches() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState(null);
  const [games, setGames] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [discover, setDiscover] = useState(null);

  const load = useCallback(async () => {
    try {
      const [m, g] = await Promise.all([rpc('my_matches'), rpc('my_games')]);
      setMatches(m);
      setGames(g);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function challenge(userId) {
    setBusy(userId);
    setError('');
    try {
      const gameId = await rpc('create_game', { p_other: userId });
      navigate(`/juego/${gameId}`);
    } catch (e) {
      setError(e.message);
      setBusy(null);
    }
  }

  if (error && !matches) return <Screen><LoadError message={error} onRetry={() => { setError(''); load(); }} /></Screen>;
  if (!matches) return <Screen><Spinner /></Screen>;

  return (
    <Screen>
      <h1 className="title">Matches</h1>
      <PushCard />
      {error && <p className="error">{error}</p>}

      {!matches.length && (
        <div className="hint-block">
          <p>Cuando alguien a quien le dedicaste una canción también quiera conocerte, aparecerá aquí con su Instagram.</p>
          <Link className="btn primary" to="/">Ver mi sintonía</Link>
        </div>
      )}

      <ul className="match-list">
        {matches.map((m, i) => (
          <motion.li key={m.user_id} className="match"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.4, ease }}>
            <div className="match-head">
              <Initial name={m.display_name} />
              <div className="match-who">
                <strong>{m.display_name}, {m.age}</strong>
                <a className="ig-link" href={`https://instagram.com/${m.instagram}`} target="_blank" rel="noreferrer">
                  <Icon name="insta" size={16} /> @{m.instagram}
                </a>
              </div>
              <button className="btn icon" aria-label={`Más opciones para ${m.display_name}`} onClick={() => setBlockTarget(m)}>
                <Icon name="more" />
              </button>
            </div>

            {m.their_song_title && (
              <SongPreview deezerId={m.their_song_deezer_id} title={m.their_song_title} artist={m.their_song_artist} />
            )}
            {m.their_message && <p className="match-msg">“{m.their_message}”</p>}

            <div className="match-actions">
              <button className="btn ghost" onClick={() => setDiscover(m)} aria-label={`Su música: lo que ${m.display_name} te puede descubrir`}>
                <Icon name="waves" size={18} /> Su música
              </button>
              <button className="btn primary" onClick={() => challenge(m.user_id)} disabled={busy === m.user_id}>
                {busy === m.user_id ? 'Preparando partida…' : `Retar a ${m.display_name}`}
              </button>
            </div>
          </motion.li>
        ))}
      </ul>

      {games.length > 0 && (
        <section className="games">
          <h2 className="subtitle">Partidas</h2>
          <ul className="rows">
            {games.map((g) => {
              const s = gameStatus(g);
              return (
                <li key={g.game_id} className="row">
                  <Link className="row-main" to={`/juego/${g.game_id}`}>
                    <span className="row-who">
                      <strong>Contra {g.rival_name}</strong>
                      <small>
                        {g.my_finished ? `Tú ${g.my_score}/${g.total}` : 'Sin jugar'}
                        {g.rival_finished ? `, ${g.rival_name} ${g.rival_score}/${g.total}` : ''}
                      </small>
                    </span>
                    <span className={`tag ${s.hot ? 'hot' : ''} ${s.win ? 'win' : ''}`}>{s.text}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <DiscoverSheet person={discover} onClose={() => setDiscover(null)} />
      <BlockSheet person={blockTarget} onClose={() => setBlockTarget(null)}
        onBlocked={() => { setBlockTarget(null); load(); }} />
    </Screen>
  );
}
