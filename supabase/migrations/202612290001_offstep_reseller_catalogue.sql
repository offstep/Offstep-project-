-- OFFSTEP B2B: le catalogue public ne doit jamais exposer les variantes internes ni le stock.
CREATE OR REPLACE FUNCTION public.offstep_public_catalogue()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT jsonb_build_object(
    'models',
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'name', m.name,
          'ref', m.ref,
          'brand', m.category,
          'price_fcfa', m.price_fcfa,
          'description', m.description,
          'category_id', m.category_id,
          'colors', COALESCE((
            SELECT jsonb_agg(c.color ORDER BY c.color)
            FROM (
              SELECT DISTINCT v.color
              FROM public.variants v
              WHERE v.model_id = m.id
                AND NULLIF(BTRIM(v.color), '') IS NOT NULL
            ) c
          ), '[]'::jsonb)
        ) ORDER BY m.name
      )
      FROM public.models m
      WHERE m.published = true
    ), '[]'::jsonb),
    'photos',
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'model_id', p.model_id,
          'color', p.color,
          'url', p.url,
          'thumb_url', p.thumb_url,
          'position', p.position
        ) ORDER BY p.model_id, p.position, p.id
      )
      FROM public.model_photos p
      JOIN public.models m ON m.id = p.model_id AND m.published = true
    ), '[]'::jsonb)
  );
$function$;

COMMENT ON FUNCTION public.offstep_public_catalogue() IS
  'OFFSTEP reseller catalogue. Exposes published product data, price, color labels and photos only; never exposes variant IDs, sizes, quantities, stock totals or stock state.';

REVOKE ALL ON FUNCTION public.offstep_public_catalogue() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.offstep_public_catalogue() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.offstep_public_catalogue() TO anon, authenticated;
