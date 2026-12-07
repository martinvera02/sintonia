// Base de datos de pruebas: Postgres real en memoria (PGlite) que imita a Supabase.
// - auth.uid() lee los claims del JWT igual que en Supabase
// - las consultas se ejecutan con el rol "authenticated" o "anon", así RLS y permisos se aplican de verdad
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SCHEMA = readFileSync(join(root, 'supabase', 'schema.sql'), 'utf8');
export const DEMO_SEED_PATH = join(root, 'supabase', 'seed', 'demo.sql');

const SUPABASE_BOOTSTRAP = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud text, role text, email text unique, encrypted_password text,
    email_confirmed_at timestamptz, created_at timestamptz default now(), updated_at timestamptz,
    raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text
  );
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
  $$;
`;

// Privilegios por defecto que Supabase da a los roles de la API
const SUPABASE_GRANTS = `
  grant usage on schema public, auth to anon, authenticated;
  grant all on all tables in schema public to anon, authenticated;
  grant all on all sequences in schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`;

export const uid = (n) => (typeof n === 'string' && n.length === 36 ? n : `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`);

export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

export async function createDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  await db.exec(SCHEMA);
  await db.exec(SUPABASE_GRANTS);

  async function run(role, userId, sql, params) {
    // Como PostgREST: las peticiones anónimas también llevan claims, con role "anon"
    const claims = userId ? { sub: userId, role } : { role };
    await db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false)`);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query(sql, params)).rows;
    } finally {
      await db.exec('reset role');
      await db.exec(`select set_config('request.jwt.claims', '', false)`);
    }
  }

  const api = {
    db,
    /** Ejecuta como usuario autenticado (n = número o uuid) */
    as: (n, sql, params) => run('authenticated', uid(n), sql, params),
    /** Ejecuta sin sesión */
    anon: (sql, params) => run('anon', null, sql, params),
    /** Ejecuta como superusuario (preparación de datos) */
    admin: async (sql, params) => (await db.query(sql, params)).rows,

    async addUser(n, email = `u${String(n).slice(-6)}@test.local`) {
      await db.query('insert into auth.users (id, email) values ($1, $2)', [uid(n), email]);
      return uid(n);
    },

    /** Crea cuenta + perfil (+ música opcional) en un paso */
    async user(n, { name = `User${n}`, province = 'Madrid', mode = 'amistad', gender = 'mujer', looking = [], bio = null,
      instagram = `user_${n}`, artists = null, tracks = [] } = {}) {
      await api.addUser(n);
      await api.as(n, 'select save_profile($1, $2, $3, $4, $5, $6, $7, $8, true, true)',
        [name, '1998-05-01', province, mode, gender, looking, bio, instagram]);
      if (artists) await api.library(n, artists, tracks);
      return uid(n);
    },

    async library(n, artists, tracks = []) {
      const a = artists.map((x) => (typeof x === 'string' ? { key: norm(x), name: x, weight: 2 } : { key: norm(x.name), ...x }));
      const t = tracks.map((x, i) => ({ key: `${norm(x.title)}|${norm(x.artist)}`, deezer_id: 1000 + i, ...x }));
      await api.as(n, 'select replace_library($1, $2::jsonb, $3::jsonb)', ['csv', JSON.stringify(a), JSON.stringify(t)]);
    },

    async makeAdmin(n) {
      await db.query('insert into public.admins (user_id) values ($1)', [uid(n)]);
    },
  };
  return api;
}

/** Comprueba que una promesa falla y que el mensaje contiene el texto esperado */
export async function rejects(promise, text) {
  try {
    await promise;
  } catch (err) {
    if (text && !String(err.message).includes(text)) {
      throw new Error(`Esperaba un error con "${text}" y llegó: ${err.message}`);
    }
    return err;
  }
  throw new Error(`Esperaba un error${text ? ` con "${text}"` : ''} y no lo hubo`);
}

export const ARTISTS = {
  indie: ['Vetusta Morla', 'Carolina Durante', 'Triángulo de Amor Bizarro', 'Los Planetas', 'Zahara', 'Hinds'],
  urbano: ['Bad Bunny', 'Quevedo', 'Rels B', 'Bad Gyal', 'Myke Towers', 'Feid'],
  ochentas: ['Phil Collins', 'Tears For Fears', 'Wham!', 'The Police', 'Journey', 'Toto'],
};

export const TRACKS = Array.from({ length: 8 }, (_, i) => ({ title: `Canción ${i}`, artist: 'Vetusta Morla' }));
