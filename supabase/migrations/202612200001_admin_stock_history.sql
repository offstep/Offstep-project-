grant execute on function public.offstep_public_catalogue() to anon, authenticated;
notify pgrst, 'reload schema';

create or replace function public.admin_stock_history()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if not public.me_can('stock') then
    raise exception 'Droit stock requis';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', sm.id,
    'variant_id', sm.variant_id,
    'boutique_id', sm.boutique_id,
    'delta', sm.delta,
    'reason', sm.reason,
    'created_at', sm.created_at,
    'model', m.name,
    'color', v.color,
    'size', v.size,
    'author', coalesce(p.name, p.phone, 'Utilisateur')
  ) order by sm.created_at desc), '[]'::jsonb)
  into result
  from (
    select *
    from public.stock_movements
    order by created_at desc
    limit 150
  ) sm
  join public.variants v on v.id = sm.variant_id
  join public.models m on m.id = v.model_id
  left join public.profiles p on p.id = sm.author_id;

  return result;
end;
$$;

revoke all on function public.admin_stock_history() from public, anon;
grant execute on function public.admin_stock_history() to authenticated;
