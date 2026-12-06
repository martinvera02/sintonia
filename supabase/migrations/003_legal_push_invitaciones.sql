-- =====================================================================
-- 003 — Consentimientos RGPD, exportación de datos, notificaciones push
--        e invitaciones "mide tu sintonía conmigo"
-- Ejecutar en el SQL Editor de Supabase (también incluido en schema.sql)
-- =====================================================================

-- pg_net permite a Postgres hacer peticiones HTTP (para avisar a la Edge Function)
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net no disponible: las notificaciones push quedarán desactivadas';
end $$;

-- ---------------------------------------------------------------------
-- CONSENTIMIENTOS
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
-- Consentimiento expreso para tratar las preferencias del modo ligar
-- (revelan orientación sexual: categoría especial del art. 9 RGPD)
alter table public.profiles add column if not exists sensitive_consent_at timestamptz;

drop function if exists public.save_profile(text, date, text, text, text, text[], text, text);

create or replace function public.save_profile(
  p_display_name text,
  p_birthdate date,
  p_province text,
  p_mode text,
  p_gender text,
  p_looking_for text[],
  p_bio text,
  p_instagram text,
  p_accept_terms boolean default false,
  p_sensitive_consent boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ig text := lower(ltrim(trim(coalesce(p_instagram, '')), '@'));
  v_looking text[] := case when p_mode = 'amistad' then '{}'::text[] else coalesce(p_looking_for, '{}') end;
  v_prev profiles;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  select * into v_prev from profiles where id = v_uid;

  if v_prev.id is null and not coalesce(p_accept_terms, false) then
    raise exception 'Tienes que aceptar las condiciones de uso y la política de privacidad';
  end if;
  if v_prev.id is null and (p_birthdate is null or p_birthdate > (current_date - interval '18 years')::date) then
    raise exception 'Tienes que ser mayor de 18 años';
  end if;
  if p_mode <> 'amistad' and not coalesce(p_sensitive_consent, false) and v_prev.sensitive_consent_at is null then
    raise exception 'Para el modo ligar necesitamos tu consentimiento expreso para usar tus preferencias';
  end if;
  if p_mode <> 'amistad' and cardinality(v_looking) = 0 then
    raise exception 'Indica a quién te gustaría conocer para ligar';
  end if;
  if not (v_looking <@ array['hombre', 'mujer', 'no_binario']) then
    raise exception 'Preferencia no válida';
  end if;
  if char_length(trim(coalesce(p_display_name, ''))) not between 2 and 30 then
    raise exception 'El nombre debe tener entre 2 y 30 caracteres';
  end if;
  if not exists (select 1 from provinces where name = p_province) then
    raise exception 'Provincia no válida';
  end if;
  if v_ig !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'Ese usuario de Instagram no es válido';
  end if;

  insert into profiles (id, display_name, birthdate, province, mode, gender, looking_for, bio,
                        terms_accepted_at, sensitive_consent_at)
  values (v_uid, trim(p_display_name), p_birthdate, p_province, p_mode, p_gender, v_looking, nullif(trim(p_bio), ''),
          now(), case when p_mode <> 'amistad' then now() end)
  on conflict (id) do update set
    display_name = excluded.display_name,
    province = excluded.province,
    mode = excluded.mode,
    gender = excluded.gender,
    looking_for = excluded.looking_for,
    bio = excluded.bio,
    terms_accepted_at = coalesce(profiles.terms_accepted_at, case when p_accept_terms then now() end),
    -- pasar a "amistad" retira el consentimiento y borra las preferencias
    sensitive_consent_at = case when excluded.mode = 'amistad' then null
                                else coalesce(profiles.sensitive_consent_at, now()) end;

  insert into private_contacts (user_id, instagram) values (v_uid, v_ig)
  on conflict (user_id) do update set instagram = excluded.instagram;
end $$;

-- Para usuarios que ya existían antes de los consentimientos
create or replace function public.give_consent(p_terms boolean, p_sensitive boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if not coalesce(p_terms, false) then
    raise exception 'Necesitamos que aceptes las condiciones y la política de privacidad para seguir';
  end if;
  update profiles set
    terms_accepted_at = coalesce(terms_accepted_at, now()),
    sensitive_consent_at = case when p_sensitive then coalesce(sensitive_consent_at, now()) else null end,
    mode = case when p_sensitive then mode else 'amistad' end,
    looking_for = case when p_sensitive then looking_for else '{}'::text[] end
  where id = v_uid;
end $$;

-- ---------------------------------------------------------------------
-- EXPORTAR MIS DATOS (derecho de acceso y portabilidad)
-- ---------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  return jsonb_build_object(
    'exportado_el', now(),
    'perfil', (select to_jsonb(p) from profiles p where id = v_uid),
    'instagram', (select instagram from private_contacts where user_id = v_uid),
    'artistas', (select coalesce(jsonb_agg(jsonb_build_object('artista', artist_name, 'peso', weight) order by weight desc), '[]')
                 from user_artists where user_id = v_uid),
    'canciones', (select coalesce(jsonb_agg(jsonb_build_object('titulo', title, 'artista', artist_name)), '[]')
                  from user_tracks where user_id = v_uid),
    'likes_enviados', (select coalesce(jsonb_agg(jsonb_build_object('a', p.display_name, 'cancion', l.song_title,
                         'artista', l.song_artist, 'mensaje', l.message, 'fecha', l.created_at)), '[]')
                       from likes l join profiles p on p.id = l.to_user where l.from_user = v_uid),
    'bloqueos_hechos', (select count(*) from blocks where blocker = v_uid),
    'denuncias_hechas', (select coalesce(jsonb_agg(jsonb_build_object('motivo', reason, 'fecha', created_at)), '[]')
                         from reports where reporter = v_uid),
    'partidas', (select coalesce(jsonb_agg(jsonb_build_object('aciertos', score, 'terminada', finished_at)), '[]')
                 from game_scores where user_id = v_uid),
    'dispositivos_con_avisos', (select count(*) from push_subscriptions where user_id = v_uid)
  );
end $$;

-- ---------------------------------------------------------------------
-- NOTIFICACIONES PUSH
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) < 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own_read on public.push_subscriptions;
create policy push_own_read on public.push_subscriptions for select using (user_id = auth.uid());
drop policy if exists push_own_delete on public.push_subscriptions;
create policy push_own_delete on public.push_subscriptions for delete using (user_id = auth.uid());

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_uid, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  -- máximo 5 dispositivos por persona: se quitan los más antiguos
  delete from push_subscriptions where endpoint in (
    select endpoint from push_subscriptions where user_id = v_uid order by created_at desc offset 5
  );
end $$;

-- Configuración privada: esquema no expuesto por la API, solo para el servidor
create schema if not exists private;
revoke all on schema private from public;
do $$ begin
  execute 'revoke all on schema private from anon, authenticated';
exception when others then null;
end $$;

create table if not exists private.settings (
  key text primary key,
  value text not null
);
-- Secreto que comparten la base de datos y la Edge Function. Se genera aquí:
-- nadie tiene que copiarlo ni pegarlo.
insert into private.settings (key, value)
values ('notify_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;
insert into private.settings (key, value)
values ('push_url', 'https://pxkmknhjvpjbhttndbms.supabase.co/functions/v1/push')
on conflict (key) do update set value = excluded.value;

create or replace function public.get_private_setting(p_key text)
returns text
language sql stable security definer set search_path = private as $$
  select value from private.settings where key = p_key;
$$;

create or replace function public.init_private_setting(p_key text, p_value text)
returns text
language plpgsql security definer set search_path = private as $$
begin
  insert into private.settings (key, value) values (p_key, p_value) on conflict (key) do nothing;
  return (select value from private.settings where key = p_key);
end $$;

-- Envía un aviso a todos los dispositivos de un usuario (vía Edge Function).
-- Nunca debe romper la operación que lo dispara: los errores solo se registran.
create or replace function private.notify(p_user uuid, p_payload jsonb)
returns void
language plpgsql security definer set search_path = public, private as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from push_subscriptions where user_id = p_user) then return; end if;
  select value into v_url from private.settings where key = 'push_url';
  select value into v_secret from private.settings where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('user_id', p_user) || p_payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret)
  );
exception when others then
  raise warning '[sintonia] aviso push no enviado: %', sqlerrm;
end $$;

create or replace function private.on_like_inserted()
returns trigger
language plpgsql security definer set search_path = public, private as $$
declare v_name text;
begin
  select display_name into v_name from profiles where id = new.from_user;
  if exists (select 1 from likes where from_user = new.to_user and to_user = new.from_user) then
    perform private.notify(new.to_user, jsonb_build_object(
      'title', '¡Estáis en sintonía!',
      'body', v_name || ' también quiere conocerte. Ya podéis ver vuestro Instagram.',
      'url', '/matches', 'tag', 'match-' || new.from_user));
  else
    -- No revelamos quién: el like solo se descubre si hay match
    perform private.notify(new.to_user, jsonb_build_object(
      'title', 'Alguien quiere conocerte',
      'body', 'Una persona con sintonía contigo te ha dedicado una canción. Dedícale tú otra para ver si hay match.',
      'url', '/', 'tag', 'like'));
  end if;
  return new;
end $$;

drop trigger if exists likes_notify on public.likes;
create trigger likes_notify after insert on public.likes
  for each row execute function private.on_like_inserted();

create or replace function private.on_game_created()
returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  v_name text;
  v_other uuid := case when new.created_by = new.user_a then new.user_b else new.user_a end;
begin
  select display_name into v_name from profiles where id = new.created_by;
  perform private.notify(v_other, jsonb_build_object(
    'title', v_name || ' te ha retado',
    'body', '¿Cuántas canciones de vuestra música aciertas?',
    'url', '/juego/' || new.id, 'tag', 'game-' || new.id));
  return new;
end $$;

drop trigger if exists games_notify on public.games;
create trigger games_notify after insert on public.games
  for each row execute function private.on_game_created();

-- ---------------------------------------------------------------------
-- INVITACIONES: "mide tu sintonía conmigo"
-- ---------------------------------------------------------------------
create or replace function public.gen_invite_code()
returns text
language sql volatile as $$
  select substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
$$;

alter table public.profiles add column if not exists invite_code text;
alter table public.profiles alter column invite_code set default public.gen_invite_code();
update public.profiles set invite_code = public.gen_invite_code() where invite_code is null;
create unique index if not exists profiles_invite_code_idx on public.profiles(invite_code);

-- Quién llegó por el enlace de quién: permite conectar aunque viváis en provincias distintas
create table if not exists public.invite_links (
  inviter uuid not null references public.profiles(id) on delete cascade,
  invitee uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (inviter, invitee),
  check (inviter <> invitee)
);
alter table public.invite_links enable row level security;

-- Datos mínimos públicos de un enlace (para la portada antes de registrarse)
create or replace function public.get_invite(p_code text)
returns table (display_name text, province text)
language sql stable security definer set search_path = public as $$
  select display_name, province from profiles
  where invite_code = lower(trim(p_code)) and last_import_at is not null;
$$;

-- Sintonía entre dos personas concretas (misma fórmula que find_soulmates)
create or replace function public.pair_similarity(a uuid, b uuid)
returns table (score int, shared text[])
language sql stable security definer set search_path = public as $$
  with total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua
    where ua.artist_key in (select artist_key from user_artists where user_id in (a, b))
    group by ua.artist_key
  ),
  w as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua join df on df.artist_key = ua.artist_key
    where ua.user_id in (a, b)
  ),
  na as (select sqrt(sum(w.w * w.w)) as n from w where w.user_id = a),
  nb as (select sqrt(sum(w.w * w.w)) as n from w where w.user_id = b),
  d as (
    select sum(x.w * y.w) as dot,
           (array_agg(x.artist_name order by x.w * y.w desc))[1:5] as shared
    from w x join w y on x.artist_key = y.artist_key and x.user_id = a and y.user_id = b
  )
  select coalesce(least(100, round(100 * sqrt(d.dot / nullif(na.n * nb.n, 0))))::int, 0),
         coalesce(d.shared, '{}'::text[])
  from d, na, nb;
$$;

create or replace function public.compare_with_invite(p_code text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_other profiles;
  v_me profiles;
  r record;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  select * into v_other from profiles where invite_code = lower(trim(p_code));
  if v_other.id is null then raise exception 'Ese enlace no existe o ya no está activo'; end if;
  if v_other.id = v_uid then
    return jsonb_build_object('self', true, 'display_name', v_other.display_name);
  end if;
  select * into v_me from profiles where id = v_uid;
  if v_me.last_import_at is null then raise exception 'Importa tu música para ver vuestra sintonía'; end if;
  if exists (select 1 from blocks where (blocker = v_uid and blocked = v_other.id) or (blocker = v_other.id and blocked = v_uid)) then
    raise exception 'Este enlace no está disponible';
  end if;

  insert into invite_links (inviter, invitee) values (v_other.id, v_uid) on conflict do nothing;
  select * into r from pair_similarity(v_uid, v_other.id);

  return jsonb_build_object(
    'self', false,
    'user_id', v_other.id,
    'display_name', v_other.display_name,
    'age', date_part('year', age(v_other.birthdate))::int,
    'province', v_other.province,
    'bio', v_other.bio,
    'score', r.score,
    'shared', to_jsonb(r.shared),
    'i_liked', exists (select 1 from likes where from_user = v_uid and to_user = v_other.id)
  );
end $$;

-- send_like: ahora también se puede conectar con quien te invitó (o invitaste)
create or replace function public.send_like(p_to uuid, p_song_key text, p_message text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text; v_artist text; v_deezer bigint;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_to = v_uid then raise exception 'No puedes darte like a ti mismo'; end if;
  if not exists (select 1 from profiles a join profiles b on a.province = b.province
                 where a.id = v_uid and b.id = p_to)
     and not exists (select 1 from invite_links
                     where (inviter = v_uid and invitee = p_to) or (inviter = p_to and invitee = v_uid)) then
    raise exception 'Solo puedes conectar con gente de tu provincia o que te haya invitado';
  end if;
  if exists (select 1 from blocks where (blocker = v_uid and blocked = p_to) or (blocker = p_to and blocked = v_uid)) then
    raise exception 'No disponible';
  end if;
  if (select count(*) from likes where from_user = v_uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Has llegado al límite de 30 likes por día';
  end if;

  if p_song_key is not null then
    select title, artist_name, deezer_id into v_title, v_artist, v_deezer
    from user_tracks where user_id = v_uid and track_key = p_song_key;
  end if;

  insert into likes (from_user, to_user, song_title, song_artist, song_deezer_id, message)
  values (v_uid, p_to, v_title, v_artist, v_deezer, nullif(trim(p_message), ''))
  on conflict (from_user, to_user) do update set
    song_title = excluded.song_title, song_artist = excluded.song_artist,
    song_deezer_id = excluded.song_deezer_id, message = excluded.message;

  return public.is_match(v_uid, p_to);
end $$;

-- ---------------------------------------------------------------------
-- PERMISOS
-- ---------------------------------------------------------------------
revoke execute on function public.save_profile(text, date, text, text, text, text[], text, text, boolean, boolean) from public, anon;
grant execute on function public.save_profile(text, date, text, text, text, text[], text, text, boolean, boolean) to authenticated;

revoke execute on function public.give_consent(boolean, boolean) from public, anon;
grant execute on function public.give_consent(boolean, boolean) to authenticated;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

revoke execute on function public.get_private_setting(text) from public, anon, authenticated;
revoke execute on function public.init_private_setting(text, text) from public, anon, authenticated;
do $$ begin
  execute 'grant execute on function public.get_private_setting(text) to service_role';
  execute 'grant execute on function public.init_private_setting(text, text) to service_role';
exception when others then null;
end $$;

revoke execute on function public.pair_similarity(uuid, uuid) from public, anon, authenticated;

revoke execute on function public.get_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;

revoke execute on function public.compare_with_invite(text) from public, anon;
grant execute on function public.compare_with_invite(text) to authenticated;

revoke execute on function public.send_like(uuid, text, text) from public, anon;
grant execute on function public.send_like(uuid, text, text) to authenticated;

revoke execute on function public.gen_invite_code() from public, anon, authenticated;
