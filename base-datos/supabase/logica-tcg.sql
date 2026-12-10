create or replace function public._en_camino_por_grado(p_sku text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(r.grado, r.total), '{}'::jsonb)
    from (select grado, sum(cantidad)::integer as total
            from public.reposiciones
           where producto_sku = p_sku and estado = 'EN_CAMINO'
           group by grado) r;
$$;
revoke all on function public._en_camino_por_grado(text) from public;
grant execute on function public._en_camino_por_grado(text) to anon, authenticated;

create or replace view public.v_catalogo with (security_invoker = true) as
select p.sku,
       p.nombre,
       p.slug_categoria,
       p.tipo_discriminador,
       s.nombre_set,
       s.era,
       p.imagen_url,
       p.rendimiento_anual,
       (select jsonb_object_agg(c.grado, c.precio) from public.certificaciones_psa c where c.producto_sku = p.sku) as precios,
       (select jsonb_object_agg(c.grado, c.stock_disponible) from public.certificaciones_psa c where c.producto_sku = p.sku) as stock,
       (select jsonb_agg(h.precio_usd order by h.mes) from public.historial_precios h
         where h.producto_sku = p.sku and h.grado = case when p.tipo_discriminador = 'PRODUCTO_SELLADO' then 'sealed' else 'psa10' end) as historial,
       p.descripcion,
       p.codigo_set,
       s.anio_lanzamiento,
       dc.numero_carta,
       dc.rareza,
       dc.tipo_energia,
       ds.cantidad_sobres_interior,
       public._en_camino_por_grado(p.sku) as en_camino
  from public.productos p
  left join public.sets_expansiones s on s.codigo_set = p.codigo_set
  left join public.detalles_cartas dc on dc.producto_sku = p.sku
  left join public.detalles_sellados ds on ds.producto_sku = p.sku
 where p.activo and p.origen = 'BOVEDA';

grant select on public.v_catalogo to anon, authenticated;

create or replace function public.verificar_bolsa(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'BOLSA_NO_VALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 50 then raise exception 'BOLSA_MUY_GRANDE'; end if;
  perform public.procesar_reposiciones();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'sku', i.sku,
             'grado', i.grado,
             'disponible', p.sku is not null and c.producto_sku is not null,
             'stock', case when p.sku is null then 0 else coalesce(c.stock_disponible, 0) end,
             'precio', c.precio,
             'en_camino', coalesce((public._en_camino_por_grado(i.sku) ->> i.grado)::integer, 0))
           order by e.n)
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as e(item, n)
      cross join lateral (select e.item ->> 'sku' as sku, e.item ->> 'grado' as grado) i
      left join public.productos p on p.sku = i.sku and p.activo and p.origen = 'BOVEDA'
      left join public.certificaciones_psa c on c.producto_sku = i.sku and c.grado = i.grado
  ), '[]'::jsonb);
end $$;
revoke all on function public.verificar_bolsa(jsonb) from public;
grant execute on function public.verificar_bolsa(jsonb) to anon, authenticated;
