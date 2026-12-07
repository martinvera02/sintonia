-- =====================================================================
-- 009 — Preparar el lanzamiento
--  · province_stats(): cuánta gente con música hay en tu provincia y qué
--    número eres, para animar a invitar mientras la provincia está vacía.
--  · admin_funnel(): embudo y actividad diaria (sin contar la demo).
-- =====================================================================

create or replace function public.province_stats()
returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select * from profiles where id = auth.uid()),
  members as (
    select p.id, p.created_at
    from profiles p, me
    where p.province = me.province
      and p.last_import_at is not null
      and p.suspended_at is null
      and (not p.is_demo or me.is_demo or exists (select 1 from admins ad where ad.user_id = me.id))
  )
  select case when (select id from me) is null then null else jsonb_build_object(
    'province', (select province from me),
    'members', (select count(*) from members),
    -- tu número de llegada (contando a todos, aunque aún no tengas música)
    'position', (select count(*) from members m, me where m.created_at < me.created_at or m.id = me.id),
    'goal', 10
  ) end;
$$;

create or replace function public.admin_funnel(p_days int default 14)
returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare
  v_days int := least(greatest(coalesce(p_days, 14), 1), 90);
  v_from date;
begin
  perform private.assert_admin();
  v_from := current_date - (v_days - 1);
  return jsonb_build_object(
    'embudo', (
      with real as (select id from profiles where not is_demo)
      select jsonb_build_object(
        'registrados', (select count(*) from real),
        'con_musica', (select count(*) from profiles where not is_demo and last_import_at is not null),
        'dieron_like', (select count(distinct l.from_user) from likes l join real r on r.id = l.from_user),
        'con_match', (select count(distinct a.from_user) from likes a
                       join likes b on b.from_user = a.to_user and b.to_user = a.from_user
                       join real r on r.id = a.from_user),
        'jugaron', (select count(distinct s.user_id) from game_scores s join real r on r.id = s.user_id
                     where s.finished_at is not null)
      )
    ),
    'dias', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'dia', d,
        'registros', (select count(*) from profiles where not is_demo and created_at::date = d),
        'likes', (select count(*) from likes l join profiles p on p.id = l.from_user
                   where not p.is_demo and l.created_at::date = d),
        -- un match cuenta el día en que llega el segundo like
        'matches', (select count(*) from likes a
                     join likes b on b.from_user = a.to_user and b.to_user = a.from_user and b.created_at < a.created_at
                     join profiles p on p.id = a.from_user
                     where not p.is_demo and a.created_at::date = d),
        'partidas', (select count(*) from games g join profiles p on p.id = g.created_by
                      where not p.is_demo and g.created_at::date = d)
      ) order by d), '[]'::jsonb)
      from generate_series(v_from, current_date, interval '1 day') as g(d0), lateral (select d0::date as d) x
    )
  );
end $$;

revoke execute on function public.province_stats() from public, anon;
grant execute on function public.province_stats() to authenticated;
revoke execute on function public.admin_funnel(int) from public, anon;
grant execute on function public.admin_funnel(int) to authenticated;
