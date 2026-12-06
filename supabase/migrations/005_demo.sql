-- =====================================================================
-- 005 — Usuarios de demostración
-- Los perfiles con is_demo = true solo los ven los administradores (y otros demo).
-- Se borran todos de golpe con admin_purge_demo() o desde el panel de moderación.
-- =====================================================================

alter table public.profiles add column if not exists is_demo boolean not null default false;
create index if not exists profiles_demo_idx on public.profiles(is_demo) where is_demo;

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
      -- los perfiles de demo solo los ven otros perfiles demo y los administradores
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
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


create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
begin
  perform private.assert_admin();
  return jsonb_build_object(
    'usuarios', (select count(*) from profiles),
    'demo', (select count(*) from profiles where is_demo),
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

create or replace function public.admin_purge_demo()
returns int
language plpgsql security definer set search_path = public, auth, private as $$
declare v_n int;
begin
  perform private.assert_admin();
  with gone as (
    delete from auth.users where id in (select id from profiles where is_demo) returning 1
  ) select count(*) into v_n from gone;
  return v_n;
end $$;

revoke execute on function public.admin_purge_demo() from public, anon;
grant execute on function public.admin_purge_demo() to authenticated;
