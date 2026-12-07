import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { rpc } from '../lib/supabase';
import Funnel from '../components/Funnel';
import { LoadError, Screen, Sheet, Spinner, ease, spring } from '../components/ui';

const TABS = [
  { id: 'open', label: 'Pendientes' },
  { id: 'dismissed', label: 'Descartadas' },
  { id: 'actioned', label: 'Con medida' },
];

const STATS = [
  ['usuarios', 'personas'],
  ['con_musica', 'con música'],
  ['nuevos_7d', 'nuevas esta semana'],
  ['likes_24h', 'likes en 24 h'],
  ['matches', 'matches'],
  ['partidas', 'partidas'],
  ['con_avisos', 'con avisos'],
  ['suspendidos', 'suspendidas'],
];

const fmtDate = (d) => new Date(d).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Admin() {
  const [allowed, setAllowed] = useState(null);
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('open');
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState(null); // { kind: 'suspend'|'delete', report }
  const [toast, setToast] = useState('');

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };

  const load = useCallback(async () => {
    setError('');
    try {
      const ok = await rpc('is_admin');
      setAllowed(ok);
      if (!ok) return;
      const [s, r] = await Promise.all([rpc('admin_stats'), rpc('admin_reports', { p_status: tab })]);
      setStats(s);
      setReports(r);
    } catch (e) {
      setError(e.message);
    }
  }, [tab]);

  useEffect(() => { setReports(null); load(); }, [load]);

  async function resolve(report, status) {
    try {
      await rpc('admin_resolve_report', { p_id: report.id, p_status: status, p_note: null });
      flash(status === 'dismissed' ? 'Denuncia descartada' : 'Denuncia reabierta');
      load();
    } catch (e) { flash(e.message); }
  }

  async function unsuspend(report) {
    try {
      await rpc('admin_unsuspend', { p_user: report.reported_id });
      flash(`${report.reported_name} reactivada`);
      load();
    } catch (e) { flash(e.message); }
  }

  if (error && allowed === null) return <Screen><LoadError message={error} onRetry={load} /></Screen>;
  if (allowed === null) return <Screen><Spinner /></Screen>;
  if (!allowed) {
    return (
      <Screen className="narrow">
        <h1 className="title">Zona de moderación</h1>
        <p className="lead">Esta sección es solo para el equipo de Sintonía.</p>
      </Screen>
    );
  }

  return (
    <Screen>
      <h1 className="title">Moderación</h1>

      {stats && (
        <section className="stats">
          {STATS.map(([k, label]) => (
            <div key={k} className={k === 'suspendidos' && stats[k] > 0 ? 'warn' : ''}>
              <strong>{stats[k]}</strong>
              <span>{label}</span>
            </div>
          ))}
        </section>
      )}
      {stats?.demo > 0 && (
        <div className="demo-bar">
          <div>
            <strong>{stats.demo} perfiles de demo</strong>
            <span>Solo los ve moderación. Bórralos antes de abrir la app al público.</span>
          </div>
          <button className="btn danger-ghost" onClick={() => setAction({ kind: 'purge', report: { reported_name: 'demo' } })}>Borrar demo</button>
        </div>
      )}
      {stats?.por_provincia?.length > 0 && (
        <p className="fine provinces-line">
          {stats.por_provincia.map((p) => `${p.provincia} ${p.n}`).join(', ')}
        </p>
      )}

      <Funnel />

      <div className="admin-head">
        <h2 className="subtitle">Denuncias</h2>
        {stats?.denuncias_abiertas > 0 && <span className="tag hot">{stats.denuncias_abiertas} pendientes</span>}
      </div>

      <div className="segmented" role="tablist" aria-label="Estado de las denuncias">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {tab === t.id && <motion.span layoutId="seg-admin" className="seg-pill" transition={spring} />}
            <span className="seg-text">{t.label}</span>
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!reports ? <Spinner /> : reports.length === 0 ? (
        <p className="hint-block">{tab === 'open' ? 'No hay denuncias pendientes. Todo en calma.' : 'Nada por aquí.'}</p>
      ) : (
        <ul className="report-list">
          <AnimatePresence initial={false}>
            {reports.map((r) => (
              <motion.li key={r.id} className="report" layout
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.3, ease }}>
                <div className="report-top">
                  <div>
                    <strong>{r.reported_name}, {r.reported_age}</strong>
                    <small>{r.reported_province}{r.reported_instagram ? `, @${r.reported_instagram}` : ''}</small>
                  </div>
                  <div className="report-tags">
                    {r.reports_against > 1 && <span className="tag hot">{r.reports_against} denuncias</span>}
                    {r.reported_suspended && <span className="tag win">Suspendida</span>}
                  </div>
                </div>
                {r.reported_bio && <p className="report-bio">Su frase: “{r.reported_bio}”</p>}
                <blockquote>{r.reason || 'Sin motivo escrito'}</blockquote>
                <p className="fine">Denunciada por {r.reporter_name ?? 'una cuenta borrada'} el {fmtDate(r.created_at)}</p>
                {r.resolution_note && <p className="fine">Nota: {r.resolution_note}</p>}

                <div className="report-actions">
                  {r.status === 'open' && <button className="btn ghost" onClick={() => resolve(r, 'dismissed')}>Descartar</button>}
                  {r.status !== 'open' && <button className="btn ghost" onClick={() => resolve(r, 'open')}>Reabrir</button>}
                  {r.reported_suspended
                    ? <button className="btn ghost" onClick={() => unsuspend(r)}>Reactivar</button>
                    : <button className="btn primary" onClick={() => setAction({ kind: 'suspend', report: r })}>Suspender</button>}
                  <button className="btn danger-ghost" onClick={() => setAction({ kind: 'delete', report: r })}>Borrar cuenta</button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <ActionSheet action={action} onClose={() => setAction(null)}
        onDone={(msg) => { setAction(null); flash(msg); load(); }} />

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" role="status" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </Screen>
  );
}

function ActionSheet({ action, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setReason(''); setConfirm(''); setError(''); }, [action]);

  const r = action?.report;
  const isPurge = action?.kind === 'purge';
  const isDelete = action?.kind === 'delete' || isPurge;

  async function run(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isPurge) {
        const n = await rpc('admin_purge_demo', {}, { retries: 0 });
        onDone(`${n} perfiles de demo borrados`);
      } else if (isDelete) {
        await rpc('admin_delete_user', { p_user: r.reported_id }, { retries: 0 });
        onDone(`Cuenta de ${r.reported_name} borrada`);
      } else {
        await rpc('admin_suspend', { p_user: r.reported_id, p_reason: reason });
        onDone(`${r.reported_name} suspendida`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={!!action} onClose={() => !busy && onClose()} label={isPurge ? 'Borrar demo' : isDelete ? 'Borrar cuenta' : 'Suspender'}>
      {r && (
        <form className="sheet-body" onSubmit={run}>
          <h2 className="sheet-title">{isPurge ? 'Borrar todos los perfiles de demo' : isDelete ? `Borrar la cuenta de ${r.reported_name}` : `Suspender a ${r.reported_name}`}</h2>
          {isDelete ? (
            <>
              <p className="lead">{isPurge
                ? 'Se borran los perfiles de demo con su música, likes, matches, partidas y denuncias. Tu cuenta y la de usuarios reales no se tocan.'
                : 'Se borra todo al momento y no se puede deshacer. Reserva esto para casos graves: en la mayoría basta con suspender.'}</p>
              <label className="field">
                <span>Escribe <b>borrar</b> para confirmar</span>
                <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoCapitalize="none" autoComplete="off" />
              </label>
            </>
          ) : (
            <>
              <p className="lead">Dejará de aparecer, no podrá conectar con nadie y sus matches dejarán de ver su Instagram. Sus denuncias pendientes se cierran. Se puede deshacer.</p>
              <label className="field">
                <span>Motivo <em>lo verá al entrar</em></span>
                <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
                  placeholder="Ej.: mensajes ofensivos. No copies el texto de la denuncia: podría delatar a quien denunció." />
              </label>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
            <button className="btn danger" disabled={busy || (isDelete && confirm.trim().toLowerCase() !== 'borrar')}>
              {busy ? 'Aplicando…' : isPurge ? 'Borrar demo' : isDelete ? 'Borrar para siempre' : 'Suspender'}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
