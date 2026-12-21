-- OFFSTEP single-store compatibility migration
-- The application now exposes one global inventory and one pickup location.
-- Legacy boutique_id columns remain temporarily to avoid breaking historical
-- ledgers and dependent views; every stock mutation is normalized to ID 1.

CREATE OR REPLACE FUNCTION public.apply_stock_movement(p_variant integer, p_boutique integer, p_delta integer, p_reason text, p_ref bigint DEFAULT NULL::bigint, p_author uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                          declare v_new int;
                                          begin
                                            p_boutique := 1;
                                            insert into stock (variant_id, boutique_id, qty) values (p_variant, p_boutique, p_delta)
                                              on conflict (variant_id, boutique_id) do update set qty = stock.qty + excluded.qty
                                                returning qty into v_new;

                                                  insert into stock_movements (variant_id, boutique_id, delta, reason, ref_id, author_id)
                                                    values (p_variant, p_boutique, p_delta, p_reason, p_ref, p_author);

                                                      return v_new;
                                                      end $function$


CREATE OR REPLACE FUNCTION public.adjust_stock(p_variant integer, p_boutique integer, p_mode text, p_qty integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                        declare cur int; d int;
                                                                                        begin
                                                                                          p_boutique := 1;
                                                                                          if not me_can('stock') then raise exception 'Droit stock requis'; end if;
                                                                                            if p_mode not in ('add', 'remove', 'set') then raise exception 'Mode inconnu : %', p_mode; end if;
                                                                                              if p_qty < 0 then raise exception 'Quantité négative interdite'; end if;
                                                                                                select qty into cur from stock
                                                                                                  where variant_id = p_variant and boutique_id = p_boutique for update;
                                                                                                    cur := coalesce(cur, 0);
                                                                                                      d := case p_mode when 'add' then p_qty when 'remove' then -p_qty else p_qty - cur end;
                                                                                                        if d = 0 then return cur; end if;
                                                                                                          return apply_stock_movement(p_variant, p_boutique, d, 'adjustment', null, me_id());
                                                                                                          end $function$


CREATE OR REPLACE FUNCTION public.import_stock(p_boutique integer, p_mode text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                      declare
                        m jsonb; c jsonb; z jsonb; v_model int; v_var int; v_cur int; v_target int; v_price int; v_rc int; v_sib int; n_same int;
                          n_models int := 0; n_new int := 0; n_sep int := 0; n_var int := 0; n_units int := 0;
                          begin
                            p_boutique := 1;
                            if not (me_can('produits') and me_can('stock')) then raise exception 'Droits produits et stock requis'; end if;
                              if p_mode not in ('add', 'set') then raise exception 'Mode inconnu'; end if;
                                
                                  for m in select value from jsonb_array_elements(p_data) loop
                                      v_price := nullif(m ->> 'price', '')::int; v_model := null;
                                          select min(id), count(*) into v_sib, n_same from models where lower(name) = lower(m ->> 'name');
                                              if v_price is not null then
                                                    select id into v_model from models where lower(name) = lower(m ->> 'name') and price_fcfa = v_price order by id limit 1;
                                                        elsif n_same = 1 then v_model := v_sib;
                                                            elsif n_same > 1 then raise exception 'Plusieurs modèles « % » ont des prix différents : indiquez le prix', m ->> 'name';
                                                                end if;
                                                                    if v_model is null then
                                                                          if v_price is null then raise exception 'Prix requis pour le nouveau modèle %', m ->> 'name'; end if;
                                                                                insert into models (name, ref, category, price_fcfa, published)
                                                                                      values (m ->> 'name', nullif(m ->> 'ref', ''), coalesce(nullif(m ->> 'category', ''), (select category from models where id = v_sib)), v_price, false)
                                                                                            returning id into v_model;
                                                                                                  n_new := n_new + 1;
                                                                                                        if v_sib is not null then                       -- même nom, autre prix : modèle séparé qui reprend marque, catégorie et photos
                                                                                                                n_sep := n_sep + 1;
                                                                                                                        begin update models set category_id = (select category_id from models where id = v_sib) where id = v_model; exception when others then null; end;
                                                                                                                                begin insert into model_photos (model_id, color, url, thumb_url, position) select v_model, color, url, thumb_url, position from model_photos where model_id = v_sib; exception when others then null; end;
                                                                                                                                      end if;
                                                                                                                                          end if;
                                                                                                                                              n_models := n_models + 1;
                                                                                                                                                  for c in select value from jsonb_array_elements(m -> 'colors') loop
                                                                                                                                                        if nullif(c ->> 'hex', '') is not null then
                                                                                                                                                                insert into colors (name, hex) values (c ->> 'name', c ->> 'hex') on conflict (name) do update set hex = excluded.hex;
                                                                                                                                                                      end if;
                                                                                                                                                                            for z in select value from jsonb_array_elements(c -> 'sizes') loop
                                                                                                                                                                                    if (z ->> 'qty')::int < 0 then raise exception 'Quantité négative'; end if;
                                                                                                                                                                                            insert into variants (model_id, color, size) values (v_model, c ->> 'name', (z ->> 'size')::int) on conflict (model_id, color, size) do nothing;
                                                                                                                                                                                                    get diagnostics v_rc = row_count;
                                                                                                                                                                                                            n_var := n_var + v_rc;
                                                                                                                                                                                                                    select id into v_var from variants where model_id = v_model and color = c ->> 'name' and size = (z ->> 'size')::int;
                                                                                                                                                                                                                            v_cur := coalesce((select qty from stock where variant_id = v_var and boutique_id = p_boutique), 0);
                                                                                                                                                                                                                                    v_target := case p_mode when 'add' then v_cur + (z ->> 'qty')::int else (z ->> 'qty')::int end;
                                                                                                                                                                                                                                            if v_target <> v_cur then perform apply_stock_movement(v_var, p_boutique, v_target - v_cur, 'adjustment', null, me_id()); end if;
                                                                                                                                                                                                                                                    n_units := n_units + (z ->> 'qty')::int;
                                                                                                                                                                                                                                                          end loop;
                                                                                                                                                                                                                                                              end loop;
                                                                                                                                                                                                                                                                end loop;
                                                                                                                                                                                                                                                                  insert into audit_log (who, what, payload) values (me_id(), 'import_stock', jsonb_build_object('models', n_models, 'variants', n_var, 'units', n_units, 'separated', n_sep));
                                                                                                                                                                                                                                                                    return jsonb_build_object('models', n_models, 'models_created', n_new, 'models_separated', n_sep, 'variants_created', n_var, 'units', n_units);
                                                                                                                                                                                                                                                                    end $function$


CREATE OR REPLACE FUNCTION public.place_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := me_id();
    v_b int := 1;
      v_mode text := p ->> 'delivery_mode';
        v_pm text := coalesce(p ->> 'payment_method', 'momo');
          v_courier int := nullif(p ->> 'courier_id', '')::int;
            v_sub subscriptions%rowtype;
              v_fee int := 0; v_allow boolean; v_order bigint; v_num text;
                v_item jsonb; v_shoes int := 0; v_review boolean := false;
                  v_socks int; v_laces int; v_total int; r record; v_credit int; v_used int;
                  begin
                    if me_role() <> 'revendeur' then raise exception 'Réservé aux revendeurs'; end if;
                      v_b := 1;
                        if v_mode is null or v_mode not in ('retrait', 'mon_livreur', 'livreur') then raise exception 'Mode de livraison invalide'; end if;
                          if v_mode = 'livreur' and (v_courier is null or coalesce(p ->> 'client_phone', '') = '') then
                              raise exception 'Livreur et téléphone du client requis';
                                end if;
                                  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then raise exception 'Panier vide'; end if;

                                    select * into v_sub from subscriptions
                                      where reseller_id = v_me and status = 'active' and (plan = 'per_order' or ends_at >= current_date)
                                        order by id desc limit 1;
                                          if not found then raise exception 'Abonnement requis'; end if;
                                            if v_sub.plan = 'per_order' then
                                                select (value #>> '{}')::int into v_fee from settings where key = 'price_per_order';
                                                  end if;
                                                    if v_fee > 0 then
                                                        -- crédit de frais (annulation précédente) : déduit des frais de service de cette commande
                                                            select fee_credit into v_credit from profiles where id = v_me for update;
                                                                v_used := least(coalesce(v_credit, 0), v_fee);
                                                                    v_fee := v_fee - v_used;
                                                                        if v_used > 0 then update profiles set fee_credit = fee_credit - v_used where id = v_me; end if;
                                                                          end if;
                                                                            select coalesce((value #>> '{}')::boolean, false) into v_allow from settings where key = 'allow_zero_stock';

                                                                              insert into orders (reseller_id, boutique_id, delivery_mode, courier_id, quartier, client_phone,
                                                                                                    address_hint, instructions, wished_time, carton, service_fee)
                                                                                                      values (v_me, v_b, v_mode, v_courier, p ->> 'quartier', p ->> 'client_phone', p ->> 'address_hint',
                                                                                                                p ->> 'instructions', nullif(p ->> 'wished_time', '')::time,
                                                                                                                          coalesce((p ->> 'carton')::boolean, true), v_fee)
                                                                                                                            returning id, number into v_order, v_num;

                                                                                                                              for v_item in select value from jsonb_array_elements(p -> 'items') order by (value ->> 'variant')::int loop
                                                                                                                                  select * into r from allocate_item(v_order, v_b, (v_item ->> 'variant')::int, (v_item ->> 'qty')::int, v_allow, v_me);
                                                                                                                                      v_shoes := v_shoes + r.o_total;
                                                                                                                                          v_review := v_review or r.o_review;
                                                                                                                                            end loop;
                                                                                                                                              select * into r from add_options(v_order, p -> 'options');
                                                                                                                                                v_socks := r.o_socks; v_laces := r.o_laces;
                                                                                                                                                  v_total := v_shoes + v_socks + v_laces + v_fee;

                                                                                                                                                    update orders set shoes_total = v_shoes, socks_total = v_socks, laces_total = v_laces,
                                                                                                                                                                        total = v_total, needs_review = v_review
                                                                                                                                                                          where id = v_order;
                                                                                                                                                                            insert into payments (kind, order_id, method, amount_expected) values ('order', v_order, v_pm, v_total);
                                                                                                                                                                              if v_pm = 'livraison_livreur' and v_courier is not null then
                                                                                                                                                                                  insert into courier_collections (order_id, courier_id, amount_expected) values (v_order, v_courier, v_total);
                                                                                                                                                                                    end if;
                                                                                                                                                                                      insert into notes_entries (boutique_id, kind, variant_id, qty, unit_price, channel, payment_method, source, client, author_id)
                                                                                                                                                                                        select v_b, 'sale', oi.variant_assigned, oi.qty, oi.unit_price, 'offstep', v_pm, 'offstep_auto',
                                                                                                                                                                                                 (select name from profiles where id = v_me), v_me
                                                                                                                                                                                                   from order_items oi where oi.order_id = v_order;
                                                                                                                                                                                                     insert into audit_log (who, what, payload) values (v_me, 'place_order', jsonb_build_object('order', v_order, 'total', v_total));
                                                                                                                                                                                                       return jsonb_build_object('id', v_order, 'number', v_num, 'total', v_total);
                                                                                                                                                                                                       end $function$


CREATE OR REPLACE FUNCTION public.courier_message(p_order bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  ord orders%rowtype; v_txt text; it record; v_b_name text := 'OFFSTEP'; v_b_address text; v_pm text;
    v_name text; v_phone text; v_wait text; v_photo text; v_pay text; v_op text; v_ct text;
    begin
      select * into ord from orders where id = p_order;
        if not found or not (ord.reseller_id = me_id() or me_can('commandes')) then
            raise exception 'Commande introuvable';
              end if;
                select value #>> '{}' into v_b_address from settings where key = 'offstep_address';
                  select method into v_pm from payments where order_id = ord.id and kind = 'order' order by id limit 1;
                    select p.name, p.phone into v_name, v_phone from profiles p where p.id = ord.reseller_id;
                      select value #>> '{}' into v_wait from settings where key = 'courier_wait_minutes';
                        select value #>> '{}' into v_op from settings where key = 'offstep_phone';

                          v_txt := 'Commande ' || ord.number || E'\n';
                            for it in
                                select m.id as mid, m.name as mname, v.color, v.size, sum(i.qty)::int as q
                                    from order_items i join variants v on v.id = i.variant_requested join models m on m.id = v.model_id
                                        where i.order_id = ord.id group by m.id, m.name, v.color, v.size order by m.name, v.color, v.size
                                          loop
                                              v_txt := v_txt || '- ' || it.mname || ' · ' || it.color || ' · pointure ' || it.size || ' · x' || it.q || E'\n';
                                                  if v_photo is null then
                                                        select url into v_photo from model_photos
                                                              where model_id = it.mid order by (color = it.color) desc nulls last limit 1;
                                                                  end if;
                                                                    end loop;
                                                                      for it in
                                                                          select kind, color, subtype, sum(qty)::int as q from order_options
                                                                              where order_id = ord.id group by kind, color, subtype order by kind
                                                                                loop
                                                                                    v_txt := v_txt || '- ' || case it.kind when 'laces' then 'lacets' when 'socks_long' then 'chaussettes longues'
                                                                                                         else 'chaussettes coupées' end
                                                                                                                      || coalesce(' ' || it.color, '') || coalesce(' ' || it.subtype, '') || ' · x' || it.q || E'\n';
                                                                                                                        end loop;
                                                                                                                          v_txt := v_txt || 'Carton : ' || case when ord.carton then 'oui' else 'non' end || E'\n';
                                                                                                                            v_txt := v_txt || 'Récupérer à : ' || v_b_name || coalesce(' (' || v_b_address || ')', '') || E'\n';
                                                                                                                              v_ct := contacts_today(ord.boutique_id);
                                                                                                                                if v_ct is not null then v_txt := v_txt || 'Contact boutique : ' || v_ct || E'\n'; end if;
                                                                                                                                  v_txt := v_txt || 'Livrer à : ' || coalesce(ord.quartier, '') || coalesce(' · ' || ord.address_hint, '') || E'\n';
                                                                                                                                    v_txt := v_txt || 'Client : ' || coalesce(ord.client_phone, '') || E'\n';
                                                                                                                                      if ord.wished_time is not null then
                                                                                                                                          v_txt := v_txt || 'Horaire : ' || to_char(ord.wished_time, 'HH24:MI') || E'\n';
                                                                                                                                            end if;
                                                                                                                                              if coalesce(ord.instructions, '') <> '' then
                                                                                                                                                  v_txt := v_txt || 'Précisions : ' || ord.instructions || E'\n';
                                                                                                                                                    end if;

                                                                                                                                                      if v_pm = 'livraison_livreur' then
                                                                                                                                                          v_pay := 'À ENCAISSER : ' || ord.total || ' FCFA. Dès que vous avez encaissé, contactez OFFSTEP immédiatement au '
                                                                                                                                                                       || coalesce(v_op, '[numéro OFFSTEP]') || ', puis reversez la somme.';
                                                                                                                                                                         elsif v_pm = 'livraison_client' then
                                                                                                                                                                             v_pay := 'NE RIEN ENCAISSER. Attendre la confirmation de ' || coalesce(v_name, 'le revendeur')
                                                                                                                                                                                          || ' (' || coalesce(v_phone, '') || '). Sans réponse après '
                                                                                                                                                                                                       || coalesce(nullif(v_wait, ''), '[délai]') || ' min, appeler OFFSTEP.';
                                                                                                                                                                                                         elsif ord.payment_status = 'paye' then
                                                                                                                                                                                                             v_pay := 'DÉJÀ PAYÉ : ne rien encaisser.';
                                                                                                                                                                                                               else
                                                                                                                                                                                                                   v_pay := 'PAIEMENT EN VÉRIFICATION : ne rien encaisser, attendre la confirmation.';
                                                                                                                                                                                                                     end if;
                                                                                                                                                                                                                       return jsonb_build_object('text', v_txt || v_pay, 'photo', v_photo);
                                                                                                                                                                                                                       end $function$




-- Backward-compatible API: old clients see only the single OFFSTEP store.
CREATE OR REPLACE FUNCTION public.available_boutiques(p_items jsonb)
 RETURNS TABLE(boutique_id integer, boutique_name text, boutique_address text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ok boolean := true;
  v_allow boolean := false;
  v_it jsonb;
  v_have integer;
  v_address text;
begin
  if me_role() <> 'revendeur' then raise exception 'Réservé aux clients connectés'; end if;
  select coalesce((value #>> '{}')::boolean, false) into v_allow from settings where key = 'allow_zero_stock';
  for v_it in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    select coalesce(sum(greatest(s.qty, 0)), 0) into v_have
    from stock s
    where s.boutique_id = 1 and s.variant_id = any(substitute_order((v_it ->> 'variant')::int));
    if v_have < (v_it ->> 'qty')::int then v_ok := false; exit; end if;
  end loop;
  if v_ok or v_allow then
    select value #>> '{}' into v_address from settings where key = 'offstep_address';
    return query select 1, 'OFFSTEP'::text, coalesce(v_address, '')::text;
  end if;
end
$function$;

-- Transfers are no longer part of a one-store inventory.
DROP FUNCTION IF EXISTS public.create_transfer(integer, integer, integer, integer, uuid, date);
DROP TABLE IF EXISTS public.transfers;


-- Regrouper l'équipe sur le point de vente unique sans perdre ses horaires.
UPDATE public.staff_contacts SET boutique_id = 1 WHERE boutique_id IS DISTINCT FROM 1;
UPDATE public.staff_schedule SET boutique_id = 1 WHERE boutique_id IS DISTINCT FROM 1;

-- Catalogue public enrichi du prix catalogue pour le panier client.
CREATE OR REPLACE FUNCTION public.offstep_public_catalogue()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  select jsonb_build_object(
    'models',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'name', m.name,
          'ref', m.ref,
          'brand', m.category,
          'price_fcfa', m.price_fcfa,
          'description', m.description,
          'category_id', m.category_id
        ) order by m.name
      )
      from public.models m
      where m.published = true
    ), '[]'::jsonb),
    'variants',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', v.id,
          'model_id', v.model_id,
          'color', v.color,
          'size', v.size,
          'qty', coalesce(st.total_qty, 0)
        ) order by v.model_id, v.color, v.size
      )
      from public.variants v
      join public.models m on m.id = v.model_id and m.published = true
      left join (
        select s.variant_id, sum(greatest(s.qty, 0))::integer as total_qty
        from public.stock s
        group by s.variant_id
      ) st on st.variant_id = v.id
    ), '[]'::jsonb),
    'photos',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'model_id', p.model_id,
          'color', p.color,
          'url', p.url,
          'thumb_url', p.thumb_url,
          'position', p.position
        ) order by p.model_id, p.position, p.id
      )
      from public.model_photos p
      join public.models m on m.id = p.model_id and m.published = true
    ), '[]'::jsonb)
  );
$function$
;

-- Vente directe pour les comptes clients : pas d'abonnement ni de frais de service.
CREATE OR REPLACE FUNCTION public.place_customer_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := me_id();
  v_b int := 1;
  v_mode text := p ->> 'delivery_mode';
  v_pm text := coalesce(p ->> 'payment_method', 'momo');
  v_courier int := nullif(p ->> 'courier_id', '')::int;
  v_fee int := 0; v_allow boolean := false; v_order bigint; v_num text;
  v_item jsonb; v_shoes int := 0; v_review boolean := false;
  v_socks int; v_laces int; v_total int; r record;
begin
  if auth.uid() is null or v_me is null or me_role() <> 'revendeur' then raise exception 'Connexion client requise'; end if;
  if v_mode is null or v_mode not in ('retrait', 'livreur') then raise exception 'Mode de livraison invalide'; end if;
  if v_mode = 'livreur' then
    if v_courier is null or coalesce(p ->> 'client_phone', '') = '' or coalesce(p ->> 'quartier', '') = '' then
      raise exception 'Livreur, téléphone et quartier requis';
    end if;
    if not exists (select 1 from couriers where id = v_courier and active) then raise exception 'Livreur indisponible'; end if;
  end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then raise exception 'Panier vide'; end if;
  if v_pm not in ('momo', 'especes', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'retrait' and v_pm not in ('momo', 'especes') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'livreur' and v_pm not in ('momo', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;

  -- Vente directe : aucun abonnement, frais de service ou vente à découvert.
  select coalesce((value #>> '{}')::boolean, false) into v_allow from settings where key = 'allow_zero_stock';
  v_allow := false;

  insert into orders (reseller_id, boutique_id, delivery_mode, courier_id, quartier, client_phone,
    address_hint, instructions, wished_time, carton, service_fee)
  values (v_me, v_b, v_mode, v_courier, p ->> 'quartier', coalesce(nullif(p ->> 'client_phone',''), (select phone from profiles where id=v_me)),
    p ->> 'address_hint', p ->> 'instructions', nullif(p ->> 'wished_time', '')::time,
    coalesce((p ->> 'carton')::boolean, true), 0)
  returning id, number into v_order, v_num;

  for v_item in select value from jsonb_array_elements(p -> 'items') order by (value ->> 'variant')::int loop
    select * into r from allocate_item(v_order, v_b, (v_item ->> 'variant')::int, (v_item ->> 'qty')::int, v_allow, v_me);
    v_shoes := v_shoes + r.o_total;
    v_review := v_review or r.o_review;
  end loop;
  select * into r from add_options(v_order, p -> 'options');
  v_socks := r.o_socks; v_laces := r.o_laces;
  v_total := v_shoes + v_socks + v_laces;

  update orders set shoes_total = v_shoes, socks_total = v_socks, laces_total = v_laces,
    total = v_total, needs_review = v_review where id = v_order;
  insert into payments (kind, order_id, method, amount_expected) values ('order', v_order, v_pm, v_total);
  if v_pm = 'livraison_livreur' and v_courier is not null then
    insert into courier_collections (order_id, courier_id, amount_expected) values (v_order, v_courier, v_total);
  end if;
  insert into notes_entries (boutique_id, kind, variant_id, qty, unit_price, channel, payment_method, source, client, author_id)
    select v_b, 'sale', oi.variant_assigned, oi.qty, oi.unit_price, 'offstep', v_pm, 'offstep_auto',
      (select name from profiles where id = v_me), v_me
    from order_items oi where oi.order_id = v_order;
  insert into audit_log (who, what, payload) values (v_me, 'place_customer_order', jsonb_build_object('order', v_order, 'total', v_total));
  return jsonb_build_object('id', v_order, 'number', v_num, 'total', v_total);
end
$function$
;

-- Idempotence des commandes clients (évite les doubles validations).
CREATE OR REPLACE FUNCTION public.place_customer_order_once(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
        declare v_tok uuid := nullif(p ->> 'token', '')::uuid; v_old jsonb; v_res jsonb;
        begin
          if v_tok is null then raise exception 'Jeton de commande requis'; end if;
            perform pg_advisory_xact_lock(hashtext(v_tok::text));
              select result into v_old from order_tokens where token = v_tok and reseller_id = me_id();
                if v_old is not null then return v_old; end if;
                  v_res := place_customer_order(p);
                    insert into order_tokens (token, reseller_id, result) values (v_tok, me_id(), v_res);
                      return v_res;
                      end $function$
;

REVOKE ALL ON FUNCTION public.place_customer_order(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_customer_order_once(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_customer_order_once(jsonb) TO authenticated;


-- Corrected audit hook: audit_log is not a physical table in this project.
CREATE OR REPLACE FUNCTION public.place_customer_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := me_id();
  v_b int := 1;
  v_mode text := p ->> 'delivery_mode';
  v_pm text := coalesce(p ->> 'payment_method', 'momo');
  v_courier int := nullif(p ->> 'courier_id', '')::int;
  v_fee int := 0; v_allow boolean := false; v_order bigint; v_num text;
  v_item jsonb; v_shoes int := 0; v_review boolean := false;
  v_socks int; v_laces int; v_total int; r record;
begin
  if auth.uid() is null or v_me is null or me_role() <> 'revendeur' then raise exception 'Connexion client requise'; end if;
  if v_mode is null or v_mode not in ('retrait', 'livreur') then raise exception 'Mode de livraison invalide'; end if;
  if v_mode = 'livreur' then
    if v_courier is null or coalesce(p ->> 'client_phone', '') = '' or coalesce(p ->> 'quartier', '') = '' then
      raise exception 'Livreur, téléphone et quartier requis';
    end if;
    if not exists (select 1 from couriers where id = v_courier and active) then raise exception 'Livreur indisponible'; end if;
  end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then raise exception 'Panier vide'; end if;
  if v_pm not in ('momo', 'especes', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'retrait' and v_pm not in ('momo', 'especes') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'livreur' and v_pm not in ('momo', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;

  -- Vente directe : aucun abonnement, frais de service ou vente à découvert.
  select coalesce((value #>> '{}')::boolean, false) into v_allow from settings where key = 'allow_zero_stock';
  v_allow := false;

  insert into orders (reseller_id, boutique_id, delivery_mode, courier_id, quartier, client_phone,
    address_hint, instructions, wished_time, carton, service_fee)
  values (v_me, v_b, v_mode, v_courier, p ->> 'quartier', coalesce(nullif(p ->> 'client_phone',''), (select phone from profiles where id=v_me)),
    p ->> 'address_hint', p ->> 'instructions', nullif(p ->> 'wished_time', '')::time,
    coalesce((p ->> 'carton')::boolean, true), 0)
  returning id, number into v_order, v_num;

  for v_item in select value from jsonb_array_elements(p -> 'items') order by (value ->> 'variant')::int loop
    select * into r from allocate_item(v_order, v_b, (v_item ->> 'variant')::int, (v_item ->> 'qty')::int, v_allow, v_me);
    v_shoes := v_shoes + r.o_total;
    v_review := v_review or r.o_review;
  end loop;
  select * into r from add_options(v_order, p -> 'options');
  v_socks := r.o_socks; v_laces := r.o_laces;
  v_total := v_shoes + v_socks + v_laces;

  update orders set shoes_total = v_shoes, socks_total = v_socks, laces_total = v_laces,
    total = v_total, needs_review = v_review where id = v_order;
  insert into payments (kind, order_id, method, amount_expected) values ('order', v_order, v_pm, v_total);
  if v_pm = 'livraison_livreur' and v_courier is not null then
    insert into courier_collections (order_id, courier_id, amount_expected) values (v_order, v_courier, v_total);
  end if;
  insert into notes_entries (boutique_id, kind, variant_id, qty, unit_price, channel, payment_method, source, client, author_id)
    select v_b, 'sale', oi.variant_assigned, oi.qty, oi.unit_price, 'offstep', v_pm, 'offstep_auto',
      (select name from profiles where id = v_me), v_me
    from order_items oi where oi.order_id = v_order;
  perform public._audit_safe('place_customer_order', jsonb_build_object('order', v_order, 'total', v_total));
  return jsonb_build_object('id', v_order, 'number', v_num, 'total', v_total);
end
$function$
;


-- Tighten access to customer-only order entry points; disable legacy reseller checkout RPCs.
CREATE OR REPLACE FUNCTION public.place_customer_order_once(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
        declare v_tok uuid := nullif(p ->> 'token', '')::uuid; v_old jsonb; v_res jsonb;
        begin
          if auth.uid() is null or me_id() is null or me_role() <> 'revendeur' then raise exception 'Connexion client requise'; end if;
          if v_tok is null then raise exception 'Jeton de commande requis'; end if;
            perform pg_advisory_xact_lock(hashtext(v_tok::text));
              select result into v_old from order_tokens where token = v_tok and reseller_id = me_id();
                if v_old is not null then return v_old; end if;
                  v_res := place_customer_order(p);
                    insert into order_tokens (token, reseller_id, result) values (v_tok, me_id(), v_res);
                      return v_res;
                      end $function$
;
REVOKE ALL ON FUNCTION public.place_order(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_order_once(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_customer_order(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_customer_order_once(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_customer_order_once(jsonb) TO authenticated;


-- Customer allocation uses only the exact selected variant; no silent substitutions.
CREATE OR REPLACE FUNCTION public.allocate_customer_item(p_order bigint, p_variant integer, p_qty integer, p_me uuid, OUT o_total integer, OUT o_review boolean)
 RETURNS record
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_price integer;
  v_have integer;
BEGIN
  o_total := 0;
  o_review := false;
  IF p_qty IS NULL OR p_qty < 1 OR p_qty > 99 THEN RAISE EXCEPTION 'Quantité invalide'; END IF;

  -- Lock the selected variant so concurrent checkouts cannot oversell it.
  PERFORM 1 FROM variants WHERE id = p_variant FOR UPDATE;
  SELECT m.price_fcfa INTO v_price
  FROM variants v JOIN models m ON m.id = v.model_id
  WHERE v.id = p_variant AND m.published = true;
  IF v_price IS NULL OR v_price <= 0 THEN RAISE EXCEPTION 'Article indisponible'; END IF;

  SELECT coalesce(qty, 0) INTO v_have
  FROM stock WHERE variant_id = p_variant AND boutique_id = 1
  FOR UPDATE;
  v_have := coalesce(v_have, 0);
  IF v_have < p_qty THEN RAISE EXCEPTION 'Article indisponible'; END IF;

  PERFORM apply_stock_movement(p_variant, 1, -p_qty, 'sale_offstep', p_order, p_me);
  INSERT INTO order_items(order_id, variant_requested, variant_assigned, qty, unit_price, substituted, rule)
  VALUES (p_order, p_variant, p_variant, p_qty, v_price, false, null);

  o_total := v_price * p_qty;
END
$function$
;
REVOKE ALL ON FUNCTION public.allocate_customer_item(bigint, integer, integer, uuid) FROM PUBLIC, anon, authenticated;

-- Customer checkout uses the exact-variant allocator and server-side stock locks.
CREATE OR REPLACE FUNCTION public.place_customer_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_me uuid := me_id();
  v_b int := 1;
  v_mode text := p ->> 'delivery_mode';
  v_pm text := coalesce(p ->> 'payment_method', 'momo');
  v_courier int := nullif(p ->> 'courier_id', '')::int;
  v_fee int := 0; v_allow boolean := false; v_order bigint; v_num text;
  v_item jsonb; v_shoes int := 0; v_review boolean := false;
  v_socks int; v_laces int; v_total int; r record;
begin
  if auth.uid() is null or v_me is null or me_role() <> 'revendeur' then raise exception 'Connexion client requise'; end if;
  if v_mode is null or v_mode not in ('retrait', 'livreur') then raise exception 'Mode de livraison invalide'; end if;
  if v_mode = 'livreur' then
    if v_courier is null or coalesce(p ->> 'client_phone', '') = '' or coalesce(p ->> 'quartier', '') = '' then
      raise exception 'Livreur, téléphone et quartier requis';
    end if;
    if not exists (select 1 from couriers where id = v_courier and active) then raise exception 'Livreur indisponible'; end if;
  end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then raise exception 'Panier vide'; end if;
  if v_pm not in ('momo', 'especes', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'retrait' and v_pm not in ('momo', 'especes') then raise exception 'Mode de paiement invalide'; end if;
  if v_mode = 'livreur' and v_pm not in ('momo', 'livraison_livreur') then raise exception 'Mode de paiement invalide'; end if;

  -- Vente directe : aucun abonnement, frais de service ou vente à découvert.
  select coalesce((value #>> '{}')::boolean, false) into v_allow from settings where key = 'allow_zero_stock';
  v_allow := false;

  insert into orders (reseller_id, boutique_id, delivery_mode, courier_id, quartier, client_phone,
    address_hint, instructions, wished_time, carton, service_fee)
  values (v_me, v_b, v_mode, v_courier, p ->> 'quartier', coalesce(nullif(p ->> 'client_phone',''), (select phone from profiles where id=v_me)),
    p ->> 'address_hint', p ->> 'instructions', nullif(p ->> 'wished_time', '')::time,
    coalesce((p ->> 'carton')::boolean, true), 0)
  returning id, number into v_order, v_num;

  for v_item in select value from jsonb_array_elements(p -> 'items') order by (value ->> 'variant')::int loop
    select * into r from allocate_customer_item(v_order, (v_item ->> 'variant')::int, (v_item ->> 'qty')::int, v_me);
    v_shoes := v_shoes + r.o_total;
    v_review := v_review or r.o_review;
  end loop;
  select * into r from add_options(v_order, p -> 'options');
  v_socks := r.o_socks; v_laces := r.o_laces;
  v_total := v_shoes + v_socks + v_laces;

  update orders set shoes_total = v_shoes, socks_total = v_socks, laces_total = v_laces,
    total = v_total, needs_review = v_review where id = v_order;
  insert into payments (kind, order_id, method, amount_expected) values ('order', v_order, v_pm, v_total);
  if v_pm = 'livraison_livreur' and v_courier is not null then
    insert into courier_collections (order_id, courier_id, amount_expected) values (v_order, v_courier, v_total);
  end if;
  insert into notes_entries (boutique_id, kind, variant_id, qty, unit_price, channel, payment_method, source, client, author_id)
    select v_b, 'sale', oi.variant_assigned, oi.qty, oi.unit_price, 'offstep', v_pm, 'offstep_auto',
      (select name from profiles where id = v_me), v_me
    from order_items oi where oi.order_id = v_order;
  perform public._audit_safe('place_customer_order', jsonb_build_object('order', v_order, 'total', v_total));
  return jsonb_build_object('id', v_order, 'number', v_num, 'total', v_total);
end
$function$
;


-- Keep customer cancellation compatible with the audit helper.
CREATE OR REPLACE FUNCTION public.cancel_order(p_order bigint, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ord orders%rowtype; it record; v_cfee int; v_kept int := 0; v_credit int := 0; v_paid boolean;
begin
  select * into ord from orders where id = p_order for update;
    if not found then raise exception 'Commande introuvable'; end if;
      if not (ord.reseller_id = me_id() or me_can('commandes')) then raise exception 'Commande introuvable'; end if;
        if ord.status in ('annulee', 'refusee', 'terminee') then raise exception 'Commande non annulable'; end if;
          if ord.delivery_status not in ('a_preparer', 'prete', 'en_attente_retrait') then
              raise exception 'Commande déjà partie : contactez OFFSTEP';
                end if;
                  v_paid := ord.payment_status = 'paye';
                    if v_paid then
                        select coalesce((value #>> '{}')::int, 50) into v_cfee from settings where key = 'cancellation_fee';
                            v_kept := least(ord.service_fee, v_cfee);
                                v_credit := ord.service_fee - v_kept;
                                  end if;
                                    for it in
                                        select variant_assigned as v, sum(qty)::int as q from order_items
                                            where order_id = ord.id group by variant_assigned order by variant_assigned
                                              loop
                                                  perform apply_stock_movement(it.v, ord.boutique_id, it.q, 'correction', ord.id, me_id());
                                                      insert into notes_entries (boutique_id, kind, variant_id, qty, source, client, author_id)
                                                          values (ord.boutique_id, 'return', it.v, it.q, 'offstep_auto', 'Annulation N° ' || ord.number, me_id());
                                                            end loop;
                                                              update orders set status = 'annulee', delivery_status = 'annulee',
                                                                       payment_status = case when v_paid then 'a_rembourser' else 'annule' end
                                                                         where id = ord.id;
                                                                           if v_credit > 0 then
                                                                               update profiles set fee_credit = fee_credit + v_credit where id = ord.reseller_id;
                                                                                 end if;
                                                                                   perform public._audit_safe('cancel_order', jsonb_build_object('order', ord.id, 'reason', p_reason, 'kept', v_kept, 'credit', v_credit));
                                                                                       return jsonb_build_object('refund', case when v_paid then ord.total - ord.service_fee else 0 end,
                                                                                                                   'kept', v_kept, 'credit', v_credit);
                                                                                                                   end $function$
;
