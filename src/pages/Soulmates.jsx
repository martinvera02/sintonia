import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import { RELATION_LABEL } from '../lib/constants';
import Wave from '../components/Wave';
import Dial, { sharedText } from '../components/Dial';
import { highlightText, sharedTracksText } from '../lib/compat.js';
import PushCard from '../components/PushCard';
import ProvinceProgress from '../components/ProvinceProgress';
import ScopeSwitch, { LeaveNational } from '../components/ScopeSwitch';
import LikeSheet from '../components/LikeModal';
import { Icon, LoadError, Screen, Sheet, Spinner, ease } from '../components/ui';

export default function Soulmates() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [open, setOpen] = useState(null);
  const [scope, setScope] = useState('provincia');
  // Si la base de datos aún no tiene el ranking de España (migración 010), se oculta el selector
  const [scopeReady, setScopeReady] = useState(true);
  const national = scope === 'espana';

  const load = useCallback(async () => {
    setList(null);
    setError('');
    setOpen(null);
    try {
      setList(await rpc('find_soulmates', { p_limit: 30, p_scope: scope }));
    } catch (e) {
      if (e.code === 'PGRST202') {
        setScopeReady(false);
        setScope('provincia');
        try { setList(await rpc('find_soulmates', { p_limit: 30 })); } catch (e2) { setError(e2.message); }
      } else {
        setError(e.message);
      }
    }
  }, [scope]);

  useEffect(() => { load(); }, [load]);

  async function share() {
    const text = national
      ? 'Busco a quien escuche lo mismo que yo. Mide tu sintonía conmigo:'
      : `Busco a quien escuche lo mismo que yo en ${profile.province}. Mide tu sintonía conmigo:`;
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ title: 'Sintonía', text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
    } catch { /* cancelado */ }
  }

  const markLiked = (id) => setList((l) => l.map((x) => (x.user_id === id ? { ...x, i_liked: true } : x)));

  const switcher = scopeReady ? <ScopeSwitch scope={scope} onChange={setScope} /> : null;

  if (error && !list) return <Screen>{switcher}<LoadError message={error} onRetry={load} /></Screen>;
  if (!list) return <Screen>{switcher}<Spinner label="Midiendo sintonías" /></Screen>;

  if (!list.length) {
    return (
      <Screen className="empty">
        {switcher}
        <Wave score={20} mine="var(--onda)" className="empty-wave" />
        {national ? (
          <>
            <h1 className="title">Aún nadie más busca en toda España</h1>
            <p className="lead">Ya apareces en el ranking nacional. En cuanto otra persona lo active, os veréis.</p>
            <button className="btn primary big" onClick={share}><Icon name="share" size={18} /> Invitar a gente</button>
            <LeaveNational onLeft={() => setScope('provincia')} />
          </>
        ) : (
          <>
            <h1 className="title">Aún no hay nadie en {profile.province} con quien medirte</h1>
            <p className="lead">Sintonía acaba de empezar. Cada persona de tu provincia que entre es una posible alma gemela.</p>
            <ProvinceProgress onInvite={share}
              fallback={<button className="btn primary big" onClick={share}><Icon name="share" size={18} /> Invitar a gente</button>} />
          </>
        )}
      </Screen>
    );
  }

  const [best, ...rest] = list;

  return (
    <Screen>
      {switcher}
      <Dial person={best}
        kicker={national ? `Tu mayor sintonía en España, desde ${best.province}` : `Tu mayor sintonía en ${profile.province}`}
        onLike={() => setTarget(best)} onMore={() => setBlockTarget(best)} />

      {!national && <ProvinceProgress onInvite={share} />}
      <PushCard />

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
                      <small>{RELATION_LABEL[p.relation]}{national && `, ${p.province}`}</small>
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
                          {p.highlight?.label && <p className="row-highlight">{highlightText(p.highlight)}</p>}
                          <p>Os une {sharedText(p.shared)}.{p.shared_tracks?.length > 0 && ` ${sharedTracksText(p.shared_tracks)}`}</p>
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

      {national && <LeaveNational onLeft={() => setScope('provincia')} />}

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

const REPORT_REASONS = ['Parece menor de edad', 'Perfil falso', 'Me ha molestado', 'Contenido ofensivo'];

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
          <div className="report-reasons" role="group" aria-label="Motivos frecuentes">
            {REPORT_REASONS.map((r) => (
              <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(reason === r ? '' : r)}>{r}</button>
            ))}
          </div>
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
