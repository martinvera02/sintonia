-- =====================================================================
-- 004 — Moderación: administradores, estado de denuncias y suspensiones
-- Ejecutar en el SQL Editor de Supabase (también incluido en schema.sql)
-- =====================================================================

alter table public.profiles add column if not exists suspended_at timestamptz;
alter table public.profiles add column if not exists suspension_reason text;

alter table public.reports add column if not exists status text not null default 'open';
do $$ begin
  alter table public.reports add constraint reports_status_check check (status in ('open', 'dismissed', 'actioned'));
exception when duplicate_object then null;
end $$;
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists resolved_by uuid references public.profiles(id) on delete set null;
alter table public.reports add column if not exists resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500);
create index if not exists reports_status_idx on public.reports(status, created_at desc);

-- Administradores (se dan de alta a mano con SQL, nunca desde la app)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

create or replace function private.assert_admin()
returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'Solo para moderación';
  end if;
end $$;

-- Métricas generales
create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return jsonb_build_object(
    'usuarios', (select count(*) from profiles),
    'con_musica', (select count(*) from profiles where last_import_at is not null),
    'nuevos_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'likes_24h', (select count(*) from likes where created_at > now() - interval '1 day'),
    'matches', (select count(*) from likes a join likes b on a.from_user = b.to_user and a.to_user = b.from_user where a.from_user < a.to_user),
    'partidas', (select count(*) from games),
    'con_avisos', (select count(distinct user_id) from push_subscriptions),
    'denuncias_abiertas', (select count(*) from reports where status = 'open'),
    'suspendidos', (select count(*) from profiles where suspended_at is not null),
    'por_provincia', (select coalesce(jsonb_agg(jsonb_build_object('provincia', province, 'n', n) order by n desc), '[]')
                      from (select province, count(*) n from profiles group by province order by n desc limit 8) t)
  );
end $$;

-- Denuncias con el contexto necesario para decidir
create or replace function public.admin_reports(p_status text default 'open')
returns table (
  id bigint, reason text, created_at timestamptz, status text, resolution_note text,
  reporter_name text,
  reported_id uuid, reported_name text, reported_age int, reported_province text,
  reported_bio text, reported_instagram text, reported_suspended boolean,
  reports_against bigint
)
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return query
  select r.id, r.reason, r.created_at, r.status, r.resolution_note,
         rp.display_name,
         p.id, p.display_name, date_part('year', age(p.birthdate))::int, p.province,
         p.bio, c.instagram, p.suspended_at is not null,
         (select count(*) from reports x where x.reported = p.id)
  from reports r
  join profiles p on p.id = r.reported
  left join profiles rp on rp.id = r.reporter
  left join private_contacts c on c.user_id = p.id
  where p_status = 'all' or r.status = p_status
  order by r.created_at desc
  limit 200;
end $$;

create or replace function public.admin_resolve_report(p_id bigint, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  if p_status not in ('dismissed', 'actioned', 'open') then raise exception 'Estado no válido'; end if;
  update reports set status = p_status,
    resolved_at = case when p_status = 'open' then null else now() end,
    resolved_by = case when p_status = 'open' then null else auth.uid() end,
    resolution_note = nullif(trim(p_note), '')
  where id = p_id;
end $$;

-- Suspender: deja de aparecer, no puede dar likes y sus matches dejan de ver su Instagram
create or replace function public.admin_suspend(p_user uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  if p_user = auth.uid() then raise exception 'No puedes suspenderte a ti mismo'; end if;
  update profiles set suspended_at = now(), suspension_reason = nullif(trim(p_reason), '') where id = p_user;
  update reports set status = 'actioned', resolved_at = now(), resolved_by = auth.uid()
  where reported = p_user and status = 'open';
  delete from push_subscriptions where user_id = p_user;
end $$;

create or replace function public.admin_unsuspend(p_user uuid)
returns void
language plpgsql security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  update profiles set suspended_at = null, suspension_reason = null where id = p_user;
end $$;

create or replace function public.admin_delete_user(p_user uuid)
returns void
language plpgsql security definer set search_path = public, auth, private as $$
begin
  perform private.assert_admin();
  if p_user = auth.uid() then raise exception 'Para borrar tu cuenta usa Tu perfil'; end if;
  delete from auth.users where id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- Las cuentas suspendidas desaparecen de todas partes
-- ---------------------------------------------------------------------
create or replace function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean
)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.* from profiles p where p.id = auth.uid()
  ),
  candidates as (
    select p.id,
      case
        when me.mode in ('ligar', 'ambos') and p.mode in ('ligar', 'ambos')
             and p.gender = any(me.looking_for) and me.gender = any(p.looking_for)
          then 'ligar'
        when me.mode in ('amistad', 'ambos') and p.mode in ('amistad', 'ambos')
          then 'amistad'
      end as relation
    from profiles p, me
    where p.province = me.province
      and p.id <> me.id
      and p.last_import_at is not null
      and p.suspended_at is null
      and me.suspended_at is null
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  total as (
    select greatest(count(*), 1)::float8 as n from profiles where last_import_at is not null
  ),
  df as (
    select ua.artist_key, count(*)::float8 as n from user_artists ua group by ua.artist_key
  ),
  weighted as (
    select ua.user_id, ua.artist_key, ua.artist_name,
           ua.weight * ln(1 + (select n from total) / df.n) as w
    from user_artists ua
    join df on df.artist_key = ua.artist_key
    where ua.user_id = auth.uid() or ua.user_id in (select id from valid)
  ),
  norms as (
    select weighted.user_id, sqrt(sum(w * w)) as norm from weighted group by weighted.user_id
  ),
  mine as (
    select artist_key, artist_name, w from weighted where weighted.user_id = auth.uid()
  ),
  dots as (
    select o.user_id, sum(o.w * m.w) as dot,
           (array_agg(m.artist_name order by o.w * m.w desc))[1:5] as shared
    from weighted o
    join mine m on m.artist_key = o.artist_key
    where o.user_id <> auth.uid()
    group by o.user_id
  )
  select p.id,
         p.display_name,
         date_part('year', age(p.birthdate))::int,
         v.relation,
         p.bio,
         -- la raíz "estira" el coseno (que suele salir bajo) a una escala más legible
         least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as score,
         d.shared,
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id)
  from dots d
  join profiles p on p.id = d.user_id
  join valid v on v.id = d.user_id
  join norms nc on nc.user_id = d.user_id
  cross join (select norm from norms where norms.user_id = auth.uid()) nm
  order by score desc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;


create or replace function public.my_matches()
returns table (
  user_id uuid, display_name text, age int, province text, instagram text,
  their_song_title text, their_song_artist text, their_song_deezer_id bigint,
  their_message text, matched_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, p.province, c.instagram,
         l_in.song_title, l_in.song_artist, l_in.song_deezer_id, l_in.message,
         greatest(l_in.created_at, l_out.created_at)
  from likes l_out
  join likes l_in on l_in.from_user = l_out.to_user and l_in.to_user = l_out.from_user
  join profiles p on p.id = l_out.to_user
  left join private_contacts c on c.user_id = p.id
  where l_out.from_user = auth.uid()
    and p.suspended_at is null
    and not exists (select 1 from blocks b
                    where (b.blocker = auth.uid() and b.blocked = p.id)
                       or (b.blocker = p.id and b.blocked = auth.uid()))
  order by 10 desc;
$$;


create or replace function public.is_match(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from likes where from_user = a and to_user = b)
     and exists (select 1 from likes where from_user = b and to_user = a)
     and not exists (select 1 from profiles where id in (a, b) and suspended_at is not null)
     and not exists (select 1 from blocks
                     where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;


create or replace function public.get_invite(p_code text)
returns table (display_name text, province text)
language sql stable security definer set search_path = public as $$
  select display_name, province from profiles
  where invite_code = lower(trim(p_code)) and last_import_at is not null and suspended_at is null;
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
  if v_other.id is null or v_other.suspended_at is not null then raise exception 'Ese enlace no existe o ya no está activo'; end if;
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

create or replace function public.send_like(p_to uuid, p_song_key text, p_message text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_title text; v_artist text; v_deezer bigint;
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_to = v_uid then raise exception 'No puedes darte like a ti mismo'; end if;
  if exists (select 1 from profiles where id = v_uid and suspended_at is not null) then
    raise exception 'Tu cuenta está suspendida';
  end if;
  if exists (select 1 from profiles where id = p_to and suspended_at is not null) then
    raise exception 'No disponible';
  end if;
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
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function private.assert_admin() from public;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
revoke execute on function public.admin_reports(text) from public, anon;
grant execute on function public.admin_reports(text) to authenticated;
revoke execute on function public.admin_resolve_report(bigint, text, text) from public, anon;
grant execute on function public.admin_resolve_report(bigint, text, text) to authenticated;
revoke execute on function public.admin_suspend(uuid, text) from public, anon;
grant execute on function public.admin_suspend(uuid, text) to authenticated;
revoke execute on function public.admin_unsuspend(uuid) from public, anon;
grant execute on function public.admin_unsuspend(uuid) to authenticated;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Para darte de alta como administrador (ejecutar una vez, con tu email):
-- insert into public.admins (user_id) select id from auth.users where email = 'tu@email.com';
