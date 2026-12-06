import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { rpc } from '../lib/supabase';
import SongPreview from '../components/SongPreview';

export default function Matches() {
  const navigate = useNavigate();
  const [matches, setMatches] = useState(null);
  const [games, setGames] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);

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
    } finally {
      setBusy(null);
    }
  }

  async function block(m) {
    const reason = window.prompt(`¿Bloquear a ${m.display_name}? Se deshará el match. Si quieres denunciarle, escribe el motivo:`);
    if (reason === null) return;
    try {
      await rpc('block_user', { p_user: m.user_id, p_reason: reason });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!matches) return <div className="page"><p className="muted">Cargando…</p></div>;

  return (
    <div className="page">
      {error && <p className="error">{error}</p>}

      <h1>Matches</h1>
      {!matches.length && (
        <p className="muted">Todavía no tienes matches. Cuando alguien con quien conectaste también quiera conocerte, aparecerá aquí con su Instagram.</p>
      )}

      {matches.map((m) => (
        <article className="card" key={m.user_id}>
          <div className="person-head">
            <div>
              <h2>{m.display_name}, {m.age}</h2>
              <a className="ig" href={`https://instagram.com/${m.instagram}`} target="_blank" rel="noreferrer">
                📸 @{m.instagram}
              </a>
            </div>
          </div>

          {m.their_song_title && (
            <>
              <p className="muted small">Te dedicó:</p>
              <SongPreview deezerId={m.their_song_deezer_id} title={m.their_song_title} artist={m.their_song_artist} />
            </>
          )}
          {m.their_message && <p className="bio">“{m.their_message}”</p>}

          <div className="row">
            <button className="btn ghost small" onClick={() => block(m)}>Bloquear</button>
            <button className="btn primary" onClick={() => challenge(m.user_id)} disabled={busy === m.user_id}>
              {busy === m.user_id ? 'Preparando…' : '🎮 Retar a adivinar canciones'}
            </button>
          </div>
        </article>
      ))}

      {games.length > 0 && (
        <>
          <h3 className="section-title">Partidas</h3>
          {games.map((g) => {
            const status = !g.my_finished
              ? 'Te toca jugar'
              : !g.rival_finished
                ? `Esperando a ${g.rival_name}`
                : g.my_score > g.rival_score ? '🏆 Ganaste'
                : g.my_score < g.rival_score ? 'Perdiste' : 'Empate';
            return (
              <Link className="card game-row" key={g.game_id} to={`/juego/${g.game_id}`}>
                <span>vs <strong>{g.rival_name}</strong></span>
                <span className="muted">
                  {g.my_finished ? `${g.my_score}/${g.total}` : '—'}
                  {g.rival_finished ? ` · ${g.rival_score}/${g.total}` : ''}
                </span>
                <span className={!g.my_finished ? 'badge hot' : 'badge'}>{status}</span>
              </Link>
            );
          })}
        </>
      )}
    </div>
  );
}
