-- Existing Supabase Auth users that were created before automatic reseller profiles
-- must be able to enter as resellers too. The role remains server-assigned.
CREATE OR REPLACE FUNCTION public.claim_profile(p_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_conf timestamptz;
  v_meta jsonb;
  v_id uuid;
  v_first text;
  v_last text;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Non connecté';
  END IF;

  SELECT u.email, u.email_confirmed_at, coalesce(u.raw_user_meta_data, '{}'::jsonb)
  INTO v_email, v_conf, v_meta
  FROM auth.users u
  WHERE u.id = v_uid;

  IF v_email IS NULL OR v_conf IS NULL THEN
    RAISE EXCEPTION 'E-mail non confirmé';
  END IF;

  SELECT p.id INTO v_id
  FROM public.profiles p
  WHERE p.auth_user_id = v_uid;

  IF v_id IS NOT NULL THEN
    RETURN jsonb_build_object('profile', v_id, 'created', false);
  END IF;

  -- Link an existing reseller profile, but never attach an admin/staff profile.
  SELECT p.id INTO v_id
  FROM public.profiles p
  WHERE lower(p.email) = lower(v_email)
    AND p.auth_user_id IS NULL
    AND p.role = 'revendeur'::public.app_role
  FOR UPDATE;

  IF v_id IS NOT NULL THEN
    UPDATE public.profiles
    SET auth_user_id = v_uid
    WHERE id = v_id AND auth_user_id IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ce compte est déjà associé à un autre utilisateur.';
    END IF;
    RETURN jsonb_build_object('profile', v_id, 'created', false);
  END IF;

  -- Do not collide with an email already reserved by another OFFSTEP role.
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE lower(p.email) = lower(v_email)
  ) THEN
    RAISE EXCEPTION 'Cette adresse e-mail est déjà associée à un autre compte OFFSTEP.';
  END IF;

  v_first := nullif(btrim(coalesce(v_meta ->> 'first_name', v_meta ->> 'given_name', '')), '');
  v_last := nullif(btrim(coalesce(v_meta ->> 'last_name', v_meta ->> 'family_name', '')), '');
  v_name := coalesce(
    nullif(btrim(coalesce(p_name, '')), ''),
    nullif(btrim(coalesce(v_meta ->> 'full_name', v_meta ->> 'name', concat_ws(' ', v_first, v_last))), '')
  );

  INSERT INTO public.profiles (
    auth_user_id, role, name, first_name, last_name, email, active
  )
  VALUES (
    v_uid, 'revendeur'::public.app_role, v_name, v_first, v_last, lower(v_email), true
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('profile', v_id, 'created', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_profile(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_profile(text, text) TO authenticated;

COMMENT ON FUNCTION public.claim_profile(text, text) IS
  'Links or creates only reseller profiles for authenticated users with confirmed email. Never grants staff or administrator roles.';
