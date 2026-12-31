alter table public.orders
  add column if not exists client_name text;

create or replace function public.place_reseller_order_once(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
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
begin
  if v_user is null or v_me is null or public.me_role() is distinct from 'revendeur' then
    raise exception 'Connexion revendeur requise';
  end if;

  if v_client_name is null or char_length(v_client_name) not between 2 and 120 then
    raise exception 'Nom du client final invalide';
  end if;
  if v_phone is null or char_length(v_phone) not between 6 and 30 then
    raise exception 'Téléphone du client final invalide';
  end if;
  if v_area is null or char_length(v_area) not between 2 and 120 then
    raise exception 'Ville ou quartier du client final requis';
  end if;

  case v_delivery
    when 'offstep' then v_mode := 'livreur';
    when 'pickup' then v_mode := 'retrait';
    when 'reseller' then v_mode := 'mon_livreur';
    else raise exception 'Mode de remise invalide';
  end case;

  if v_collection = 'collected' then
    v_payment := 'momo';
  elsif v_collection = 'cod' and v_delivery = 'offstep' then
    v_payment := 'livraison_livreur';
  else
    raise exception 'Le paiement à la livraison est uniquement disponible avec un livreur OFFSTEP';
  end if;

  if v_delivery = 'offstep' then
    if v_courier is null then
      select count(*), min(id) into v_courier_count, v_courier
      from public.couriers where active = true;
      if v_courier_count <> 1 then
        raise exception 'Sélectionne un livreur OFFSTEP disponible';
      end if;
    end if;
    if not exists (select 1 from public.couriers where id = v_courier and active = true) then
      raise exception 'Livreur OFFSTEP indisponible';
    end if;
  else
    v_courier := null;
  end if;

  if v_delivery = 'reseller' then
    if char_length(btrim(coalesce(p ->> 'reseller_courier_name', ''))) not between 2 and 100
       or char_length(btrim(coalesce(p ->> 'reseller_courier_phone', ''))) not between 6 and 30 then
      raise exception 'Nom et téléphone de ton livreur sont requis';
    end if;
  end if;

  if jsonb_typeof(p -> 'items') <> 'array'
     or jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'Panier vide';
  end if;

  for v_item in select value from jsonb_array_elements(p -> 'items')
  loop
    if coalesce(v_item ->> 'model_id', '') !~ '^[0-9]+$'
       or coalesce(v_item ->> 'requested_size', '') !~ '^[0-9]+$'
       or coalesce(v_item ->> 'qty', '') !~ '^[0-9]+$' then
      raise exception 'Ligne de commande invalide';
    end if;

    v_model := (v_item ->> 'model_id')::integer;
    v_size := (v_item ->> 'requested_size')::integer;
    v_qty := (v_item ->> 'qty')::integer;
    v_color := nullif(btrim(v_item ->> 'color'), '');

    if v_qty < 1 or v_qty > 99 or v_size < 20 or v_size > 60 or v_color is null then
      raise exception 'Couleur, pointure ou quantité invalide';
    end if;

    select v.id into v_variant
    from public.variants v
    join public.models m on m.id = v.model_id
    where v.model_id = v_model
      and lower(btrim(v.color)) = lower(v_color)
      and v.size = v_size
      and m.published = true
    for update of v;

    if v_variant is null then
      raise exception 'Cette combinaison modèle, couleur et pointure doit être configurée par OFFSTEP avant commande';
    end if;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object('variant', v_variant, 'qty', v_qty)
    );
    v_variant := null;
  end loop;

  v_payload := p || jsonb_build_object(
    'delivery_mode', v_mode,
    'payment_method', v_payment,
    'courier_id', v_courier,
    'client_phone', v_phone,
    'quartier', v_area,
    'address_hint', nullif(btrim(p ->> 'final_customer_address'), ''),
    'instructions', nullif(btrim(p ->> 'delivery_note'), ''),
    'own_courier_name', case when v_delivery = 'reseller' then nullif(btrim(p ->> 'reseller_courier_name'), '') else null end,
    'own_courier_phone', case when v_delivery = 'reseller' then nullif(btrim(p ->> 'reseller_courier_phone'), '') else null end,
    'items', v_items
  );

  v_result := public.place_customer_order_once(v_payload);

  update public.orders
  set client_name = v_client_name
  where id = (v_result ->> 'id')::bigint
    and reseller_id = v_me;

  return v_result;
end;
$function$;

revoke all on function public.place_reseller_order_once(jsonb) from public, anon;
grant execute on function public.place_reseller_order_once(jsonb) to authenticated;
