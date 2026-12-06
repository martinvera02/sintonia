import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { RELATION_LABEL } from '../lib/constants';
import Wave from '../components/Wave';
import LikeSheet from '../components/LikeModal';
import { CountUp, Icon, LoadError, Screen, Sheet, Spinner, ease } from '../components/ui';

function sharedText(shared) {
  if (!shared?.length) return '';
  if (shared.length === 1) return shared[0];
  return `${shared.slice(0, -1).join(', ')} y ${shared[shared.length - 1]}`;
}

export default function Soulmates() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    try {
      setList(await rpc('find_soulmates', { p_limit: 30 }));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function share() {
    const text = `Busco a quien escuche lo mismo que yo en ${profile.province}. Mide tu sintonía conmigo:`;
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ title: 'Sintonía', text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
    } catch { /* cancelado */ }
  }

  const markLiked = (id) => setList((l) => l.map((x) => (x.user_id === id ? { ...x, i_liked: true } : x)));

  if (error && !list) return <Screen><LoadError message={error} onRetry={() => { setError(''); load(); }} /></Screen>;
  if (!list) return <Screen><Spinner label="Midiendo sintonías" /></Screen>;

  if (!list.length) {
    return (
      <Screen className="empty">
        <Wave score={20} mine="var(--onda)" className="empty-wave" />
        <h1 className="title">Aún no hay nadie en {profile.province} con quien medirte</h1>
        <p className="lead">Sintonía acaba de empezar. Cada persona de tu provincia que entre es una posible alma gemela.</p>
        <button className="btn primary big" onClick={share}><Icon name="share" size={18} /> Invitar a gente</button>
      </Screen>
    );
  }

  const [best, ...rest] = list;

  return (
    <Screen>
      <section className="dial">
        <p className="dial-kicker">Tu mayor sintonía en {profile.province}</p>
        <div className="dial-head">
          <div>
            <h1 className="dial-name">{best.display_name}</h1>
            <p className="dial-meta">{best.age} años, {RELATION_LABEL[best.relation].toLowerCase()}</p>
          </div>
          <div className="dial-score" aria-label={`${best.score} por ciento de sintonía`}>
            <CountUp value={best.score} delay={0.2} duration={1.8} />
            <span>%</span>
          </div>
        </div>

        <Wave score={best.score} settle delay={0.2} mine="#FFFFFF" amp={32} stroke={5} className="dial-wave" />

        <div className="dial-legend" aria-hidden="true">
          <span><i className="dot dot-me" /> Tú</span>
          <span><i className="dot dot-them" /> {best.display_name}</span>
        </div>

        {best.bio && <p className="dial-bio">“{best.bio}”</p>}
        <p className="dial-shared">Os une {sharedText(best.shared)}.</p>

        <div className="dial-actions">
          <button className="btn icon on-dark" aria-label={`Más opciones para ${best.display_name}`} onClick={() => setBlockTarget(best)}>
            <Icon name="more" />
          </button>
          {best.i_liked ? (
            <button className="btn signal big" disabled>Esperando su respuesta</button>
          ) : (
            <button className="btn signal big" onClick={() => setTarget(best)}>Quiero conocerle</button>
          )}
        </div>
      </section>

      {rest.length > 0 && (
        <section className="ranking">
          <div className="ranking-head">
            <h2>También en sintonía</h2>
            <button className="btn text" onClick={share}>Invitar</button>
          </div>
          <ol className="rows">
            {rest.map((p, i) => {
              const isOpen = open === p.user_id;
              return (
                <motion.li key={p.user_id} className={`row ${isOpen ? 'open' : ''}`} layout
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 + i * 0.05, duration: 0.4, ease }}>
                  <button className="row-main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.user_id)}>
                    <span className="row-rank">{i + 2}</span>
                    <span className="row-who">
                      <strong>{p.display_name}, {p.age}</strong>
                      <small>{RELATION_LABEL[p.relation]}</small>
                    </span>
                    <span className="row-wave"><Wave score={p.score} mine="var(--onda)" theirs="var(--senal-deep)" amp={30} stroke={3} drift={false} cycles={1.5} /></span>
                    <span className="row-score">{p.score}%</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div className="row-detail"
                        initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.32, ease }}>
                        <div className="row-detail-inner">
                          {p.bio && <p className="row-bio">“{p.bio}”</p>}
                          <p>Os une {sharedText(p.shared)}.</p>
                          <div className="row-actions">
                            <button className="btn ghost" onClick={() => setBlockTarget(p)}>Bloquear</button>
                            {p.i_liked
                              ? <button className="btn primary" disabled>Esperando respuesta</button>
                              : <button className="btn primary" onClick={() => setTarget(p)}>Quiero conocerle</button>}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </ol>
        </section>
      )}

      <LikeSheet
        target={target}
        onClose={() => setTarget(null)}
        onSent={(isMatch) => {
          const id = target.user_id;
          setTarget(null);
          if (isMatch) navigate('/matches');
          else markLiked(id);
        }}
      />

      <BlockSheet person={blockTarget} onClose={() => setBlockTarget(null)}
        onBlocked={(id) => { setBlockTarget(null); setList((l) => l.filter((x) => x.user_id !== id)); }} />
    </Screen>
  );
}

export function BlockSheet({ person, onClose, onBlocked }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setReason(''); setError(''); }, [person]);

  async function block() {
    setBusy(true);
    try {
      await rpc('block_user', { p_user: person.user_id, p_reason: reason });
      onBlocked(person.user_id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={!!person} onClose={onClose} label="Bloquear">
      {person && (
        <div className="sheet-body">
          <h2 className="sheet-title">Bloquear a {person.display_name}</h2>
          <p className="lead">No volveréis a aparecer el uno al otro y se deshace cualquier match.</p>
          <label className="field">
            <span>Si quieres denunciarle, cuéntanos por qué <em>opcional</em></span>
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && <p className="error">{error}</p>}
          <div className="sheet-actions">
            <button className="btn ghost" onClick={onClose}>Cancelar</button>
            <button className="btn danger" onClick={block} disabled={busy}>{busy ? 'Bloqueando…' : reason.trim() ? 'Bloquear y denunciar' : 'Bloquear'}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
