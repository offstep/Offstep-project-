-- A reseller can submit a requested model/color/size even before OFFSTEP has loaded inventory.
-- The requested variant is recorded with zero stock; allocate_customer_item marks it for internal review.
CREATE OR REPLACE FUNCTION public.place_reseller_order_once(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_me uuid := public.me_id();
  v_delivery text := p ->> 'reseller_delivery';
  v_mode text;
  v_collection text := coalesce(p ->> 'collection_mode', 'collected');
  v_payment text;
  v_courier integer := nullif(p ->> 'courier_id', '')::integer;
  v_client_name text := nullif(btrim(p ->> 'final_customer_name'), '');
  v_phone text := nullif(btrim(p ->> 'final_customer_phone'), '');
  v_area text := nullif(btrim(p ->> 'final_customer_area'), '');
  v_item jsonb;
  v_variant integer;
  v_items jsonb := '[]'::jsonb;
  v_qty integer;
  v_model integer;
  v_size integer;
  v_color text;
  v_payload jsonb;
  v_result jsonb;
  v_courier_count integer;
BEGIN
  IF v_user IS NULL OR v_me IS NULL OR public.me_role() IS DISTINCT FROM 'revendeur' THEN
    RAISE EXCEPTION 'Connexion revendeur requise';
  END IF;

  IF v_client_name IS NULL OR char_length(v_client_name) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Nom du client final invalide';
  END IF;
  IF v_phone IS NULL OR char_length(v_phone) NOT BETWEEN 6 AND 30 THEN
    RAISE EXCEPTION 'Téléphone du client final invalide';
  END IF;
  IF v_area IS NULL OR char_length(v_area) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Ville ou quartier du client final requis';
  END IF;

  CASE v_delivery
    WHEN 'offstep' THEN v_mode := 'livreur';
    WHEN 'pickup' THEN v_mode := 'retrait';
    WHEN 'reseller' THEN v_mode := 'mon_livreur';
    ELSE RAISE EXCEPTION 'Mode de remise invalide';
  END CASE;

  IF v_collection = 'collected' THEN
    v_payment := 'momo';
  ELSIF v_collection = 'cod' AND v_delivery = 'offstep' THEN
    v_payment := 'livraison_livreur';
  ELSE
    RAISE EXCEPTION 'Le paiement à la livraison est uniquement disponible avec un livreur OFFSTEP';
  END IF;

  IF v_delivery = 'offstep' THEN
    IF v_courier IS NULL THEN
      SELECT count(*), min(id) INTO v_courier_count, v_courier
      FROM public.couriers WHERE active = true;
      IF v_courier_count <> 1 THEN
        RAISE EXCEPTION 'Sélectionne un livreur OFFSTEP disponible';
      END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.couriers WHERE id = v_courier AND active = true) THEN
      RAISE EXCEPTION 'Livreur OFFSTEP indisponible';
    END IF;
  ELSE
    v_courier := NULL;
  END IF;

  IF v_delivery = 'reseller' THEN
    IF char_length(btrim(coalesce(p ->> 'reseller_courier_name', ''))) NOT BETWEEN 2 AND 100
       OR char_length(btrim(coalesce(p ->> 'reseller_courier_phone', ''))) NOT BETWEEN 6 AND 30 THEN
      RAISE EXCEPTION 'Nom et téléphone de ton livreur sont requis';
    END IF;
  END IF;

  IF jsonb_typeof(p -> 'items') <> 'array'
     OR jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 THEN
    RAISE EXCEPTION 'Panier vide';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p -> 'items')
  LOOP
    IF coalesce(v_item ->> 'model_id', '') !~ '^[0-9]+$'
       OR coalesce(v_item ->> 'requested_size', '') !~ '^[0-9]+$'
       OR coalesce(v_item ->> 'qty', '') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'Ligne de commande invalide';
    END IF;

    v_model := (v_item ->> 'model_id')::integer;
    v_size := (v_item ->> 'requested_size')::integer;
    v_qty := (v_item ->> 'qty')::integer;
    v_color := coalesce(nullif(btrim(v_item ->> 'color'), ''), 'À confirmer');

    IF v_qty < 1 OR v_qty > 99 OR v_size < 20 OR v_size > 60
       OR char_length(v_color) > 60 THEN
      RAISE EXCEPTION 'Couleur, pointure ou quantité invalide';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.models WHERE id = v_model AND published = true) THEN
      RAISE EXCEPTION 'Ce modèle n’est plus publié dans le catalogue';
    END IF;

    -- Register the requested combination, not an inventory quantity.
    INSERT INTO public.variants (model_id, color, size)
    VALUES (v_model, v_color, v_size)
    ON CONFLICT (model_id, color, size) DO NOTHING;

    SELECT v.id INTO v_variant
    FROM public.variants v
    WHERE v.model_id = v_model
      AND lower(btrim(v.color)) = lower(v_color)
      AND v.size = v_size
    FOR UPDATE;

    IF v_variant IS NULL THEN
      RAISE EXCEPTION 'Impossible d’enregistrer cette demande de variante';
    END IF;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object('variant', v_variant, 'qty', v_qty)
    );
    v_variant := NULL;
  END LOOP;

  v_payload := p || jsonb_build_object(
    'delivery_mode', v_mode,
    'payment_method', v_payment,
    'courier_id', v_courier,
    'client_phone', v_phone,
    'quartier', v_area,
    'address_hint', nullif(btrim(p ->> 'final_customer_address'), ''),
    'instructions', nullif(btrim(p ->> 'delivery_note'), ''),
    'own_courier_name', CASE WHEN v_delivery = 'reseller' THEN nullif(btrim(p ->> 'reseller_courier_name'), '') ELSE NULL END,
    'own_courier_phone', CASE WHEN v_delivery = 'reseller' THEN nullif(btrim(p ->> 'reseller_courier_phone'), '') ELSE NULL END,
    'items', v_items
  );

  v_result := public.place_customer_order_once(v_payload);

  UPDATE public.orders
  SET client_name = v_client_name
  WHERE id = (v_result ->> 'id')::bigint
    AND reseller_id = v_me;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.place_reseller_order_once(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_reseller_order_once(jsonb) TO authenticated;
