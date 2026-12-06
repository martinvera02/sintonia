import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { rpc } from '../lib/supabase';
import { INVITE_KEY } from '../lib/invite';
import Dial from '../components/Dial';
import LikeSheet from '../components/LikeModal';
import ShareLink from '../components/ShareLink';
import { LoadError, Screen, Spinner } from '../components/ui';

// /s/:code — tu sintonía con quien te ha pasado su enlace, viva donde viva
export default function Invite() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [target, setTarget] = useState(null);

  const load = () => {
    setError('');
    rpc('compare_with_invite', { p_code: code })
      .then((d) => {
        if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('Respuesta inesperada del servidor. Vuelve a intentarlo.');
        setData(d);
        try { localStorage.removeItem(INVITE_KEY); } catch { /* sin almacenamiento */ }
      })
      .catch((e) => setError(e.message));
  };

  useEffect(load, [code]);

  if (error) {
    return (
      <Screen>
        <LoadError message={error} onRetry={load} />
        <Link className="btn ghost full" to="/">Ir a mi sintonía</Link>
      </Screen>
    );
  }
  if (!data) return <Screen><Spinner label="Comparando vuestra música" /></Screen>;

  if (data.self) {
    return (
      <Screen className="narrow">
        <h1 className="title">Este es tu enlace</h1>
        <p className="lead">Quien lo abra verá cuánta sintonía tenéis, aunque viva en otra provincia.</p>
        <ShareLink />
      </Screen>
    );
  }

  return (
    <Screen>
      <Dial
        person={data}
        kicker={`Tu sintonía con ${data.display_name}`}
        meta={`${data.age} años, ${data.province}`}
        onLike={() => setTarget({ user_id: data.user_id, display_name: data.display_name })}
      />
      <p className="fine invite-note">
        Habéis conectado por su enlace, así que podéis conoceros aunque no viváis en la misma provincia.
      </p>
      <Link className="btn ghost full" to="/">Ver mi sintonía en mi provincia</Link>

      <LikeSheet
        target={target}
        onClose={() => setTarget(null)}
        onSent={(isMatch) => {
          setTarget(null);
          if (isMatch) navigate('/matches');
          else setData((d) => ({ ...d, i_liked: true }));
        }}
      />
    </Screen>
  );
}
