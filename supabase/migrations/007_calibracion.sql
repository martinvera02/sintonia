-- =====================================================================
-- 007 — Calibración del porcentaje de sintonía
--
-- La sintonía bruta (√coseno × 100) depende de cuánta música tenga cada uno:
-- con bibliotecas grandes sale baja aunque la afinidad sea alta. Para que el
-- número se entienda, se muestra como PERCENTIL: "91 %" = más sintonía que el
-- 91 % de las parejas que comparten algo. El orden del ranking no cambia.
--
-- La distribución se recalcula como mucho cada 6 h (lo llama el cron diario)
-- sobre una muestra de hasta 300 personas y todas sus parejas.
-- Con menos de 30 parejas comparables se muestra la sintonía bruta.
-- =====================================================================

create table if not exists private.calibration (
  raw int primary key check (raw between 0 and 100),
  pct int not null check (pct between 0 and 100)
);
create table if not exists private.calibration_meta (
  id int primary key default 1 check (id = 1),
  refreshed_at timestamptz,
  pairs int
);
alter table private.calibration enable row level security;
alter table private.calibration_meta enable row level security;

create or replace function private.calibrated(p_raw int)
returns int
language sql stable security definer set search_path = private as $$
  select case when p_raw is null then null
              else coalesce((select pct from private.calibration where raw = p_raw), p_raw) end;
$$;

create or replace function public.refresh_calibration(p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  v_last timestamptz;
  v_pairs int;
  v_claims text := nullif(current_setting('request.jwt.claims', true), '');
  -- Forzar solo desde moderación o desde una conexión directa (editor SQL); nunca desde la API pública
  v_force boolean := coalesce(p_force, false) and (
    v_claims is null or exists (select 1 from admins where user_id = auth.uid())
  );
begin
  select refreshed_at into v_last from private.calibration_meta where id = 1;
  if not v_force and v_last is not null and v_last > now() - interval '6 hours' then
    return jsonb_build_object('skipped', true, 'reason', 'reciente', 'refreshed_at', v_last);
  end if;

  drop table if exists pg_temp._cal_raw;
  create temp table _cal_raw on commit drop as
  with sample as (
    select id from profiles where last_import_at is not null and suspended_at is null order by random() limit 300
  ),
  fw as (select * from private.feature_weights(array(select id from sample))),
  norms as (select fw.user_id, sqrt(sum(fw.w * fw.w)) as n from fw group by fw.user_id),
  dots as (
    select x.user_id as a, y.user_id as b, sum(x.w * y.w) as dot
    from fw x join fw y on x.fkey = y.fkey and x.user_id < y.user_id
    group by 1, 2
  )
  select least(100, round(100 * sqrt(d.dot / nullif(na.n * nb.n, 0))))::int as raw
  from dots d join norms na on na.user_id = d.a join norms nb on nb.user_id = d.b;

  select count(*) into v_pairs from _cal_raw where raw is not null;
  if v_pairs < 30 then
    delete from private.calibration;
    insert into private.calibration_meta (id, refreshed_at, pairs) values (1, now(), v_pairs)
    on conflict (id) do update set refreshed_at = excluded.refreshed_at, pairs = excluded.pairs;
    return jsonb_build_object('skipped', true, 'reason', 'pocas parejas', 'pairs', v_pairs);
  end if;

  delete from private.calibration;
  -- Percentil de rango medio: (menores + la mitad de los empates) / total, acotado a 1–99
  insert into private.calibration (raw, pct)
  select g.raw,
         greatest(1, least(99, round(100.0 * (
           (select count(*) from _cal_raw r where r.raw < g.raw) +
           0.5 * (select count(*) from _cal_raw r where r.raw = g.raw)
         ) / v_pairs)))::int
  from generate_series(0, 100) as g(raw);

  insert into private.calibration_meta (id, refreshed_at, pairs) values (1, now(), v_pairs)
  on conflict (id) do update set refreshed_at = excluded.refreshed_at, pairs = excluded.pairs;
  return jsonb_build_object('pairs', v_pairs);
end $$;

drop function if exists public.find_soulmates(int);

create function public.find_soulmates(p_limit int default 30)
returns table (
  user_id uuid, display_name text, age int, relation text, bio text,
  score int, shared text[], i_liked boolean,
  shared_tracks text[], highlight jsonb
)
language sql stable security definer set search_path = public, private as $$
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
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
      and not exists (select 1 from blocks b
                      where (b.blocker = me.id and b.blocked = p.id)
                         or (b.blocker = p.id and b.blocked = me.id))
  ),
  valid as (select * from candidates where relation is not null),
  fw as (
    select * from private.feature_weights(array(select id from valid) || array[auth.uid()])
  ),
  norms as (select fw.user_id, sqrt(sum(fw.w * fw.w)) as norm from fw group by fw.user_id),
  mine as (select fkey, kind, label, w, idf from fw where fw.user_id = auth.uid()),
  dots as (
    select o.user_id,
           sum(o.w * m.w) as dot,
           (array_agg(m.label order by o.w * m.w desc, m.label) filter (where m.kind = 'artist'))[1:5] as shared,
           (array_agg(m.label order by o.w * m.w desc, m.label) filter (where m.kind = 'track'))[1:3] as shared_tracks,
           -- lo más revelador = lo más raro que compartís (el peso solo desempata)
           (array_agg(m.fkey order by m.idf desc, o.w * m.w desc, m.label))[1] as top_key,
           (array_agg(m.label order by m.idf desc, o.w * m.w desc, m.label))[1] as top_label
    from fw o join mine m on m.fkey = o.fkey
    where o.user_id <> auth.uid()
    group by o.user_id
  ),
  ranked as (
    -- raw: sintonía bruta (ordena); score: percentil calibrado (se muestra)
    select d.*, least(100, round(100 * sqrt(d.dot / nullif(nc.norm * nm.norm, 0))))::int as raw
    from dots d
    join norms nc on nc.user_id = d.user_id
    cross join (select norm from norms where norms.user_id = auth.uid()) nm
    order by raw desc nulls last
    limit least(greatest(p_limit, 1), 100)
  )
  select p.id, p.display_name, date_part('year', age(p.birthdate))::int, v.relation, p.bio,
         private.calibrated(r.raw),
         coalesce(r.shared, '{}'::text[]),
         exists (select 1 from likes l where l.from_user = auth.uid() and l.to_user = p.id),
         coalesce(r.shared_tracks, '{}'::text[]),
         jsonb_build_object(
           'kind', case when left(r.top_key, 2) = 't:' then 'track' else 'artist' end,
           'label', r.top_label,
           'listeners', private.feature_listeners(r.top_key, (select province from me)),
           'scope', (select province from me)
         )
  from ranked r
  join profiles p on p.id = r.user_id
  join valid v on v.id = r.user_id
  order by r.raw desc nulls last, p.display_name;
$$;


create or replace function public.compare_with_invite(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, private as $$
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
    'score', private.calibrated(r.score),
    'shared', to_jsonb(r.shared),
    'shared_tracks', to_jsonb(r.shared_tracks),
    'highlight', case when r.top_key is null then null else jsonb_build_object(
      'kind', case when left(r.top_key, 2) = 't:' then 'track' else 'artist' end,
      'label', r.top_label,
      -- entre provincias distintas, contamos oyentes en toda Sintonía
      'listeners', private.feature_listeners(r.top_key, case when v_me.province = v_other.province then v_me.province end),
      'scope', case when v_me.province = v_other.province then v_me.province end
    ) end,
    'i_liked', exists (select 1 from likes where from_user = v_uid and to_user = v_other.id)
  );
end $$;

-- ---------------------------------------------------------------------
-- PERMISOS
-- ---------------------------------------------------------------------
revoke execute on function private.calibrated(int) from public;
revoke execute on function public.find_soulmates(int) from public, anon;
grant execute on function public.find_soulmates(int) to authenticated;
revoke execute on function public.compare_with_invite(text) from public, anon;
grant execute on function public.compare_with_invite(text) to authenticated;
-- La puede llamar el cron con la clave pública: como mucho recalcula cada 6 h
revoke execute on function public.refresh_calibration(boolean) from public;
grant execute on function public.refresh_calibration(boolean) to anon, authenticated;
