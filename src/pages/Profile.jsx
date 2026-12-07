import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { rpc, supabase } from '../lib/supabase';
import ProfileForm from '../components/ProfileForm';
import AccountSettings from '../components/AccountSettings';
import ShareLink from '../components/ShareLink';
import StoryShare from '../components/StoryShare';
import { Initial, Screen, ease } from '../components/ui';

const SOURCE_LABEL = { lastfm: 'Last.fm', deezer: 'Deezer', csv: 'un CSV' };

export default function Profile() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [instagram, setInstagram] = useState(null);
  const [artists, setArtists] = useState([]);
  const [toast, setToast] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { rpc('is_admin', {}, { retries: 0 }).then(setIsAdmin).catch(() => {}); }, []);
  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2200); };

  useEffect(() => {
    supabase.from('private_contacts').select('instagram').maybeSingle()
      .then(({ data }) => setInstagram(data?.instagram ?? ''));
    supabase.from('user_artists').select('artist_name,weight').order('weight', { ascending: false }).limit(18)
      .then(({ data }) => setArtists(data ?? []));
  }, []);

  // Tu huella sonora: el tamaño de cada artista depende de cuánto pesa en tu música
  const max = artists[0]?.weight ?? 1;
  const min = artists[artists.length - 1]?.weight ?? 0;
  const sizeFor = (w) => 0.95 + ((w - min) / Math.max(max - min, 0.001)) * 1.15;

  return (
    <Screen className="narrow">
      <header className="me">
        <Initial name={profile.display_name} size={64} />
        <div>
          <h1 className="title">{profile.display_name}</h1>
          <p className="lead">{profile.province}</p>
        </div>
      </header>

      <section className="print">
        <h2 className="subtitle">Tu huella sonora</h2>
        <p className="print-cloud">
          {artists.map((a, i) => (
            <motion.span key={a.artist_name} style={{ fontSize: `${sizeFor(a.weight)}rem` }}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03, duration: 0.35, ease }}>
              {a.artist_name}
            </motion.span>
          ))}
        </p>
        <p className="fine">
          Importada desde {SOURCE_LABEL[profile.music_source] ?? 'tu música'} el{' '}
          {new Date(profile.last_import_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.
        </p>
        <div className="print-actions">
          {artists.length > 0 && (
            <StoryShare kind="print" artists={artists.map((a) => ({ name: a.artist_name, weight: a.weight }))}
              label="Compartir mi huella" className="btn primary" />
          )}
          <Link className="btn ghost" to="/importar">Actualizar mi música</Link>
        </div>
      </section>

      <section className="print">
        <h2 className="subtitle">Mide tu sintonía con quien quieras</h2>
        <ShareLink />
      </section>

      <section>
        <h2 className="subtitle">Tus datos</h2>
        {instagram !== null && (
          <ProfileForm
            initial={profile}
            initialInstagram={instagram}
            submitLabel="Guardar cambios"
            onSaved={async () => {
              await refreshProfile();
              showToast('Cambios guardados');
            }}
          />
        )}
      </section>

      {isAdmin && (
        <Link className="admin-link" to="/admin">
          <strong>Panel de moderación</strong>
          <span>Denuncias, suspensiones y métricas</span>
        </Link>
      )}

      <AccountSettings onToast={showToast} />

      <button className="btn text" onClick={signOut}>Cerrar sesión</button>

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" role="status"
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </Screen>
  );
}
