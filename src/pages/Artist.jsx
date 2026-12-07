import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { rpc } from '../lib/supabase';
import Wave from '../components/Wave';
import { Icon, LoadError, Logo, Spinner, ease } from '../components/ui';

function setMeta(title, description) {
  document.title = title;
  let m = document.querySelector('meta[name="description"]');
  if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); }
  m.content = description;
}

const people = (n) => (n === 1 ? '1 persona' : `${n} personas`);

// Página pública: /artista/:slug. Solo cifras agregadas (nunca por debajo de 3 personas).
export default function Artist() {
  const { slug } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(undefined);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setData(undefined);
    setError('');
    rpc('artist_page', { p_slug: slug })
      .then((d) => { if (alive) setData(d); })
      .catch((e) => alive && setError(e.message));
    window.scrollTo(0, 0);
    return () => { alive = false; };
  }, [slug, attempt]);

  useEffect(() => {
    if (!data) return;
    if (data.few) setMeta(`${data.name} en Sintonía`, `¿Escuchas a ${data.name}? Encuentra a quien escucha lo mismo que tú en tu provincia.`);
    else setMeta(`${people(data.listeners)} escuchan a ${data.name} | Sintonía`,
      `${people(data.listeners)} en Sintonía escuchan a ${data.name}. Mide tu sintonía musical con la gente de tu provincia.`);
    return () => setMeta('Sintonía', 'Mide tu sintonía musical con la gente de tu provincia.');
  }, [data]);

  const cta = session ? 'Ver mi sintonía' : 'Mide tu sintonía con ellas';
  const go = () => navigate('/');

  async function share() {
    const text = data?.few
      ? `¿Alguien más escucha a ${data.name}?`
      : `${people(data.listeners)} escuchan a ${data.name} en Sintonía. ¿Eres una de ellas?`;
    try {
      if (navigator.share) await navigator.share({ title: 'Sintonía', text, url: window.location.href });
      else await navigator.clipboard.writeText(`${text} ${window.location.href}`);
    } catch { /* cancelado */ }
  }

  const max = data?.provinces?.length ? data.provinces[0].n : 1;

  return (
    <div className="artist-page">
      <header className="artist-top">
        <Link to="/" aria-label="Ir a Sintonía"><Logo /></Link>
        {!session && <Link className="btn ghost small" to="/">Entrar</Link>}
      </header>

      {error && <LoadError message={error} onRetry={() => setAttempt((n) => n + 1)} />}
      {!error && data === undefined && <Spinner label="Contando oyentes" />}

      {data === null && (
        <section className="artist-hero">
          <h1 className="artist-name">Nadie por aquí</h1>
          <p className="artist-lead">Aún no conocemos a nadie que escuche a este artista. Si tú sí, puedes ser la primera persona.</p>
          <button className="btn signal big" onClick={go}>{cta}</button>
        </section>
      )}

      {data && (
        <>
          <section className="artist-hero">
            <Wave score={data.few ? 30 : 88} mine="var(--white)" theirs="var(--senal)" className="artist-wave" />
            <motion.h1 className="artist-name" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
              {data.name}
            </motion.h1>
            {data.few ? (
              <p className="artist-lead">Aún somos muy pocos escuchando a {data.name}. Entra, sube tu música y mide tu sintonía con quien vaya llegando.</p>
            ) : (
              <p className="artist-lead">
                <strong>{people(data.listeners)}</strong> en Sintonía escuchan a {data.name}.
                {' '}¿Con cuál tienes más sintonía?
              </p>
            )}
            <div className="artist-actions">
              <button className="btn signal big" onClick={go}>{cta}</button>
              <button className="btn ghost on-dark" onClick={share}><Icon name="share" size={18} /> Compartir</button>
            </div>
          </section>

          {!data.few && data.provinces.length > 0 && (
            <section className="artist-block">
              <h2>Dónde le escuchan</h2>
              <ul className="artist-provinces">
                {data.provinces.map((p, i) => (
                  <li key={p.province}>
                    <span>{p.province}</span>
                    <div className="funnel-track">
                      <motion.i initial={{ width: 0 }} animate={{ width: `${(100 * p.n) / max}%` }}
                        transition={{ delay: 0.15 + i * 0.06, duration: 0.6, ease }} />
                    </div>
                    <strong>{p.n}</strong>
                  </li>
                ))}
              </ul>
              {data.other_provinces > 0 && <p className="fine">Y {people(data.other_provinces)} más en otras provincias.</p>}
            </section>
          )}

          {!data.few && data.related.length > 0 && (
            <section className="artist-block">
              <h2>Quien escucha a {data.name} también escucha</h2>
              <ul className="artist-related">
                {data.related.map((r) => (
                  <li key={r.slug}><Link to={`/artista/${r.slug}`}>{r.name}</Link></li>
                ))}
              </ul>
            </section>
          )}

          <p className="fine artist-privacy">
            Solo mostramos cifras de conjunto, nunca por debajo de 3 personas. Nadie ve tu música entera.
          </p>
        </>
      )}
    </div>
  );
}
