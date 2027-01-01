-- OFFSTEP: every new authentication account is automatically an active reseller.
-- The role is assigned server-side; user_metadata can never choose a role.
CREATE OR REPLACE FUNCTION public.handle_new_offstep_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  v_first text := nullif(btrim(coalesce(v_meta ->> 'first_name', v_meta ->> 'given_name', '')), '');
  v_last text := nullif(btrim(coalesce(v_meta ->> 'last_name', v_meta ->> 'family_name', '')), '');
  v_name text := nullif(btrim(coalesce(v_meta ->> 'full_name', v_meta ->> 'name', concat_ws(' ', v_first, v_last))), '');
BEGIN
  IF NEW.email IS NULL THEN
    RAISE EXCEPTION 'Une adresse e-mail est nécessaire pour créer un compte OFFSTEP';
  END IF;

  INSERT INTO public.profiles (
    auth_user_id, role, name, first_name, last_name, email, active
  )
  VALUES (
    NEW.id, 'revendeur'::public.app_role, v_name, v_first, v_last, lower(NEW.email), true
  )
  ON CONFLICT (lower(email)) DO UPDATE
    SET auth_user_id = CASE
      WHEN public.profiles.auth_user_id IS NULL THEN EXCLUDED.auth_user_id
      ELSE public.profiles.auth_user_id
    END
    WHERE public.profiles.role = 'revendeur'::public.app_role;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_new_offstep_user() FROM PUBLIC, anon, authenticated;

-- Disable the former manual reseller-access request endpoint.
REVOKE ALL ON FUNCTION public.request_signup(text, text, text) FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created_offstep ON auth.users;
CREATE TRIGGER on_auth_user_created_offstep
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_offstep_user();

-- Only an active administrator may suspend or restore a reseller account.
CREATE OR REPLACE FUNCTION public.admin_set_reseller_active(p_profile_id uuid, p_active boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_changed integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_any() THEN
    RAISE EXCEPTION 'Réservé aux administrateurs';
  END IF;

  UPDATE public.profiles
  SET active = p_active
  WHERE id = p_profile_id
    AND role = 'revendeur'::public.app_role;

  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed = 0 THEN
    RAISE EXCEPTION 'Compte revendeur introuvable';
  END IF;

  RETURN p_active;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_reseller_active(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_reseller_active(uuid, boolean) TO authenticated;

COMMENT ON FUNCTION public.handle_new_offstep_user() IS
  'Creates a reseller profile for each new Supabase Auth user. Role is server-assigned and never read from user metadata.';
COMMENT ON FUNCTION public.admin_set_reseller_active(uuid, boolean) IS
  'Allows active OFFSTEP administrators to block or reactivate reseller profiles without changing their role.';
