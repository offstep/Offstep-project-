create or replace function public.claim_profile(p_name text default null, p_phone text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_conf timestamptz;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;

  select u.email, u.email_confirmed_at
    into v_email, v_conf
  from auth.users u
  where u.id = v_uid;

  if v_email is null or v_conf is null then
    raise exception 'E-mail non confirmé';
  end if;

  select p.id into v_id
  from public.profiles p
  where p.auth_user_id = v_uid;

  if v_id is not null then
    return jsonb_build_object('profile', v_id, 'created', false);
  end if;

  select p.id into v_id
  from public.profiles p
  where lower(p.email) = lower(v_email)
    and p.auth_user_id is null
  for update;

  if v_id is null then
    raise exception 'Compte OFFSTEP non activé. Envoyez une demande d’accès puis attendez la validation.';
  end if;

  update public.profiles
  set auth_user_id = v_uid
  where id = v_id and auth_user_id is null;

  if not found then
    raise exception 'Ce compte est déjà associé à un autre utilisateur.';
  end if;

  return jsonb_build_object('profile', v_id, 'created', false);
end;
$function$;

revoke all on function public.claim_profile(text, text) from public;
grant execute on function public.claim_profile(text, text) to authenticated;