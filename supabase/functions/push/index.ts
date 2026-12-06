// Edge Function "push" — envía notificaciones Web Push.
//
// GET  /functions/v1/push        → { publicKey }  (clave VAPID pública para suscribirse)
// POST /functions/v1/push        → la llama Postgres (trigger) con la cabecera x-notify-secret
//      body: { user_id, title, body, url, tag }
//
// Las claves VAPID se generan aquí la primera vez y se guardan en private.settings:
// ningún secreto pasa por manos humanas. Desplegar con "Verify JWT" DESACTIVADO.

import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-notify-secret, authorization, apikey',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function getSetting(key: string): Promise<string | null> {
  const { data, error } = await sb.rpc('get_private_setting', { p_key: key });
  if (error) throw error;
  return data;
}

let vapidCache: { publicKey: string; privateKey: string } | null = null;

async function vapid() {
  if (vapidCache) return vapidCache;
  let raw = await getSetting('vapid');
  if (!raw) {
    const keys = webpush.generateVAPIDKeys();
    // Si dos instancias generan a la vez, gana la primera que escribe y ambas usan esa
    const { data, error } = await sb.rpc('init_private_setting', { p_key: 'vapid', p_value: JSON.stringify(keys) });
    if (error) throw error;
    raw = data;
  }
  vapidCache = JSON.parse(raw!);
  return vapidCache!;
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    if (req.method === 'GET') {
      const { publicKey } = await vapid();
      return json({ publicKey });
    }

    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

    const secret = await getSetting('notify_secret');
    const given = req.headers.get('x-notify-secret') ?? '';
    if (!secret || !safeEqual(given, secret)) return json({ error: 'No autorizado' }, 401);

    const { user_id, title, body, url, tag } = await req.json();
    if (!user_id || !title) return json({ error: 'Faltan datos' }, 400);

    const { publicKey, privateKey } = await vapid();
    webpush.setVapidDetails('https://sintonia-seven-chi.vercel.app', publicKey, privateKey);

    const { data: subs, error } = await sb.from('push_subscriptions').select('endpoint,p256dh,auth').eq('user_id', user_id);
    if (error) throw error;

    const payload = JSON.stringify({ title, body, url: url ?? '/', tag });
    let sent = 0;
    const dead: string[] = [];

    await Promise.all((subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60 * 24, urgency: 'high' },
        );
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        // 404/410: la suscripción ya no existe (app desinstalada, permisos revocados)
        if (code === 404 || code === 410) dead.push(s.endpoint);
        else console.error('push error', code, (err as Error).message);
      }
    }));

    if (dead.length) await sb.from('push_subscriptions').delete().in('endpoint', dead);

    return json({ sent, removed: dead.length });
  } catch (err) {
    console.error(err);
    return json({ error: (err as Error).message }, 500);
  }
});
