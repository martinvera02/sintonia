import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import ProfileForm from '../components/ProfileForm';

const SOURCE_LABEL = { lastfm: 'Last.fm', deezer: 'Deezer', csv: 'CSV' };

export default function Profile() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [instagram, setInstagram] = useState(null);
  const [topArtists, setTopArtists] = useState([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase.from('private_contacts').select('instagram').maybeSingle()
      .then(({ data }) => setInstagram(data?.instagram ?? ''));
    supabase.from('user_artists').select('artist_name').order('weight', { ascending: false }).limit(12)
      .then(({ data }) => setTopArtists(data ?? []));
  }, []);

  return (
    <div className="page narrow">
      <h1>Tu perfil</h1>

      <div className="card">
        <h3>Tu música</h3>
        <p className="muted small">
          Importada desde {SOURCE_LABEL[profile.music_source] ?? '—'} el{' '}
          {new Date(profile.last_import_at).toLocaleDateString('es-ES')}
        </p>
        <div className="chips static">
          {topArtists.map((a) => <span className="chip" key={a.artist_name}>{a.artist_name}</span>)}
        </div>
        <Link className="btn ghost full" to="/importar">Actualizar mi música</Link>
      </div>

      {instagram !== null && (
        <ProfileForm
          initial={profile}
          initialInstagram={instagram}
          submitLabel="Guardar cambios"
          onSaved={async () => {
            await refreshProfile();
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
          }}
        />
      )}
      {saved && <p className="success">Guardado ✓</p>}

      <button className="btn link" onClick={signOut}>Cerrar sesión</button>
    </div>
  );
}
