create or replace function public.offstep_public_catalogue()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select jsonb_build_object(
    'models',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'name', m.name,
          'ref', m.ref,
          'brand', m.category,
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
$function$;

comment on function public.offstep_public_catalogue() is
  'Public read-only OFFSTEP catalogue. Exposes published shoe models, photos, sizes and aggregate stock across all boutiques; never exposes boutique identifiers or individual stock rows.';

revoke all on function public.offstep_public_catalogue() from public;
revoke all on function public.offstep_public_catalogue() from anon, authenticated;
grant execute on function public.offstep_public_catalogue() to anon, authenticated;
