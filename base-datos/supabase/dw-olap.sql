drop materialized view if exists dw.mv_ventas_mes_categoria;
create materialized view dw.mv_ventas_mes_categoria as
select date_trunc('month', f.fecha)::date as mes,
       p.categoria,
       sum(f.cantidad)::integer as unidades,
       sum(f.subtotal) as ingresos,
       count(distinct f.numero_orden)::integer as ordenes
  from dw.fact_ventas f
  join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado
 where not f.cancelada
 group by 1, 2
with no data;
create unique index if not exists mv_ventas_mes_categoria_idx on dw.mv_ventas_mes_categoria (mes, categoria) nulls not distinct;

drop materialized view if exists dw.mv_top_productos;
create materialized view dw.mv_top_productos as
select ranking.*
  from (select f.producto_sku, p.nombre, p.categoria, p.expansion,
               sum(f.cantidad)::integer as unidades,
               sum(f.subtotal) as ingresos,
               rank() over (order by sum(f.subtotal) desc)::integer as puesto
          from dw.fact_ventas f
          join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado
         where not f.cancelada
         group by f.producto_sku, p.nombre, p.categoria, p.expansion) ranking
 where ranking.puesto <= 50
with no data;
create unique index if not exists mv_top_productos_idx on dw.mv_top_productos (producto_sku, nombre, categoria, expansion) nulls not distinct;

drop materialized view if exists dw.mv_ventas_region;
create materialized view dw.mv_ventas_region as
select extract(year from f.fecha)::smallint as anio,
       f.region,
       u.provincia,
       f.metodo_entrega,
       sum(f.cantidad)::integer as unidades,
       sum(f.subtotal) as ingresos,
       count(distinct f.numero_orden)::integer as ordenes
  from dw.fact_ventas f
  left join dw.dim_ubicacion u on u.ciudad = f.ciudad
 where not f.cancelada
 group by 1, 2, 3, 4
with no data;
create unique index if not exists mv_ventas_region_idx on dw.mv_ventas_region (anio, region, provincia, metodo_entrega) nulls not distinct;

create or replace function dw.reporte_dw()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'kpis', (select jsonb_build_object(
                      'ingresos', coalesce(sum(r.ingresos), 0),
                      'unidades', coalesce(sum(r.unidades), 0),
                      'ordenes', coalesce(sum(r.ordenes), 0),
                      'ticket_promedio', round(coalesce(sum(r.ingresos), 0) / nullif(sum(r.ordenes), 0), 2),
                      'desde', (select min(mes) from dw.mv_ventas_mes_categoria),
                      'hasta', (select max(mes) from dw.mv_ventas_mes_categoria))
               from dw.mv_ventas_region r),
    'ventas_mes', (select coalesce(jsonb_agg(jsonb_build_object(
                            'mes', m.mes, 'ingresos', m.ingresos, 'unidades', m.unidades,
                            'acumulado_anual', m.acumulado) order by m.mes), '[]'::jsonb)
                     from (select mes, sum(ingresos) as ingresos, sum(unidades) as unidades,
                                  sum(sum(ingresos)) over (partition by extract(year from mes) order by mes) as acumulado
                             from dw.mv_ventas_mes_categoria
                            where mes >= date_trunc('month', now()) - interval '23 months'
                            group by mes) m),
    'categorias', (select coalesce(jsonb_agg(jsonb_build_object(
                            'anio', r.anio, 'categoria', r.categoria, 'ingresos', r.ingresos,
                            'unidades', r.unidades, 'es_total', r.es_total) order by r.anio nulls last, r.es_total, r.ingresos desc), '[]'::jsonb)
                     from (select extract(year from mes)::smallint as anio,
                                  coalesce(categoria, 'Total') as categoria,
                                  sum(ingresos) as ingresos, sum(unidades) as unidades,
                                  grouping(categoria) = 1 as es_total
                             from dw.mv_ventas_mes_categoria
                            group by rollup (extract(year from mes), categoria)) r),
    'top_productos', (select coalesce(jsonb_agg(jsonb_build_object(
                               'puesto', t.puesto, 'sku', t.producto_sku, 'nombre', t.nombre,
                               'categoria', t.categoria, 'unidades', t.unidades, 'ingresos', t.ingresos) order by t.puesto), '[]'::jsonb)
                        from dw.mv_top_productos t where t.puesto <= 10),
    'regiones', (select coalesce(jsonb_agg(jsonb_build_object(
                          'region', r.region, 'provincia', r.provincia, 'ingresos', r.ingresos,
                          'participacion', r.participacion, 'es_total_region', r.es_total_region)
                          order by r.total_region desc, r.es_total_region desc, r.ingresos desc), '[]'::jsonb)
                   from (select region, provincia, sum(ingresos) as ingresos,
                                grouping(provincia) = 1 as es_total_region,
                                round(100 * sum(ingresos) / nullif((select sum(ingresos) from dw.mv_ventas_region), 0), 1) as participacion,
                                max(sum(ingresos)) over (partition by region) as total_region
                           from dw.mv_ventas_region
                          group by rollup (region, provincia)
                         having grouping(region) = 0) r),
    'entrega_cube', (select coalesce(jsonb_agg(jsonb_build_object(
                              'region', coalesce(c.region, 'Todas'), 'entrega', coalesce(c.metodo_entrega, 'Todas'),
                              'ingresos', c.ingresos) order by c.region nulls last, c.metodo_entrega nulls last), '[]'::jsonb)
                       from (select region, metodo_entrega, sum(ingresos) as ingresos
                               from dw.mv_ventas_region
                              group by cube (region, metodo_entrega)) c)
  );
$$;

revoke all on all functions in schema dw from public, anon, authenticated;
