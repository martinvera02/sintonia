-- =====================================================================
-- 002 — Gestión de cuenta
-- Ejecutar en el SQL Editor de Supabase (también está incluido en schema.sql)
-- =====================================================================

-- Eliminar la propia cuenta (derecho de supresión, RGPD).
-- Borra el usuario de auth.users y, en cascada, perfil, música, likes,
-- bloqueos, denuncias hechas y partidas.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- save_profile con validaciones y mensajes claros
create or replace function public.save_profile(
  p_display_name text,
  p_birthdate date,
  p_province text,
  p_mode text,
  p_gender text,
  p_looking_for text[],
  p_bio text,
  p_instagram text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ig text := lower(ltrim(trim(coalesce(p_instagram, '')), '@'));
  v_looking text[] := coalesce(p_looking_for, '{}');
begin
  if v_uid is null then raise exception 'No has iniciado sesión'; end if;
  if p_birthdate is null or p_birthdate > (current_date - interval '18 years')::date then
    raise exception 'Tienes que ser mayor de 18 años';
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

  insert into profiles (id, display_name, birthdate, province, mode, gender, looking_for, bio)
  values (v_uid, trim(p_display_name), p_birthdate, p_province, p_mode, p_gender, v_looking, nullif(trim(p_bio), ''))
  on conflict (id) do update set
    display_name = excluded.display_name,
    province = excluded.province,
    mode = excluded.mode,
    gender = excluded.gender,
    looking_for = excluded.looking_for,
    bio = excluded.bio;

  insert into private_contacts (user_id, instagram) values (v_uid, v_ig)
  on conflict (user_id) do update set instagram = excluded.instagram;
end $$;
