import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { RELATION_LABEL } from '../lib/constants';
import LikeModal from '../components/LikeModal';

export default function Soulmates() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);

  const load = useCallback(async () => {
    try {
      setList(await rpc('find_soulmates', { p_limit: 30 }));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function block(person) {
    const reason = window.prompt(`¿Bloquear a ${person.display_name}? Si quieres denunciarle, escribe el motivo (o déjalo vacío):`);
    if (reason === null) return;
    try {
      await rpc('block_user', { p_user: person.user_id, p_reason: reason });
      setList((l) => l.filter((x) => x.user_id !== person.user_id));
    } catch (e) {
      setError(e.message);
    }
  }

  async function share() {
    const text = `Estoy buscando a mi alma gemela musical en ${profile.province}. ¿Eres tú? 🎧`;
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ title: 'Sintonía', text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        alert('Enlace copiado');
      }
    } catch { /* cancelado */ }
  }

  if (error) return <div className="page"><p className="error">{error}</p></div>;
  if (!list) return <div className="page"><p className="muted">Calculando compatibilidades…</p></div>;

  if (!list.length) {
    return (
      <div className="page center">
        <div className="big-emoji">🌱</div>
        <h2>Aún no hay nadie en {profile.province} con quien compararte</h2>
        <p className="muted">Sintonía acaba de empezar. Cuanta más gente de tu provincia entre, más fácil es encontrar a tu alma gemela.</p>
        <button className="btn primary" onClick={share}>Invitar a gente</button>
      </div>
    );
  }

  const [best, ...rest] = list;

  return (
    <div className="page">
      <p className="eyebrow">Tu alma gemela musical en {profile.province}</p>
      <PersonCard person={best} featured onLike={setTarget} onBlock={block} />

      {rest.length > 0 && <h3 className="section-title">Más gente con sintonía</h3>}
      {rest.map((p, i) => (
        <PersonCard key={p.user_id} person={p} rank={i + 2} onLike={setTarget} onBlock={block} />
      ))}

      <button className="btn ghost full" onClick={share}>Invitar a más gente de {profile.province}</button>

      {target && (
        <LikeModal
          target={target}
          onClose={() => setTarget(null)}
          onSent={(isMatch) => {
            setTarget(null);
            if (isMatch) navigate('/matches');
            else setList((l) => l.map((x) => (x.user_id === target.user_id ? { ...x, i_liked: true } : x)));
          }}
        />
      )}
    </div>
  );
}

function PersonCard({ person, featured, rank, onLike, onBlock }) {
  return (
    <article className={`card person ${featured ? 'featured' : ''}`}>
      <div className="person-head">
        <div>
          {rank && <span className="rank">#{rank}</span>}
          <h2>{person.display_name}, {person.age}</h2>
          <span className="badge">{RELATION_LABEL[person.relation]}</span>
        </div>
        <div className="score">
          <strong>{person.score}%</strong>
          <span>sintonía</span>
        </div>
      </div>

      {person.bio && <p className="bio">“{person.bio}”</p>}

      <p className="muted small">Os une:</p>
      <div className="chips static">
        {person.shared.map((a) => <span className="chip" key={a}>{a}</span>)}
      </div>

      <div className="row">
        <button className="btn ghost small" onClick={() => onBlock(person)}>Bloquear</button>
        {person.i_liked ? (
          <button className="btn primary" disabled>Esperando respuesta…</button>
        ) : (
          <button className="btn primary" onClick={() => onLike(person)}>Quiero conocerle</button>
        )}
      </div>
    </article>
  );
}
