create or replace function dw._ciudad_de_orden(p_detalle jsonb, p_metodo_entrega text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(initcap(trim(p_detalle->>'shippingCity')), ''),
                  case when p_metodo_entrega = 'courier' then 'Guayaquil' else 'Quito' end);
$$;

create or replace function dw.cargar_dimensiones()
returns integer language plpgsql set search_path = '' as $$
declare v_filas integer;
begin
  insert into dw.dim_producto (producto_sku, grado, nombre, tipo, categoria, expansion, era, anio_lanzamiento, precio_actual)
  select c.producto_sku, c.grado, p.nombre, p.tipo_discriminador,
         case when c.grado like 'psa%' then 'psa' when c.grado = 'sealed' then 'sealed' else 'raw' end,
         s.nombre_set, s.era, s.anio_lanzamiento, c.precio
    from public.certificaciones_psa c
    join public.productos p on p.sku = c.producto_sku
    left join public.sets_expansiones s on s.codigo_set = p.codigo_set
  on conflict (producto_sku, grado) do update
     set nombre = excluded.nombre, tipo = excluded.tipo, categoria = excluded.categoria,
         expansion = excluded.expansion, era = excluded.era,
         anio_lanzamiento = excluded.anio_lanzamiento, precio_actual = excluded.precio_actual;
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;

create or replace function dw.cargar_ventas_reales()
returns integer language plpgsql set search_path = '' as $$
declare v_filas integer;
begin
  delete from dw.fact_ventas where origen = 'REAL' and fecha >= '2026-01-01';
  insert into dw.fact_ventas (venta_id, numero_orden, fecha, tiempo_id, producto_sku, grado, ciudad, region,
                              metodo_entrega, metodo_pago, cantidad, precio_unitario, subtotal, cancelada, origen)
  select nextval('dw.venta_id_seq'), o.numero_orden, o.fecha_creacion::date,
         to_char(o.fecha_creacion, 'YYYYMMDD')::integer, i.sku, i.grado,
         dw._ciudad_de_orden(o.detalle, o.metodo_entrega),
         coalesce(u.region, 'Sierra'),
         coalesce(o.metodo_entrega, 'pickup'), coalesce(o.metodo_pago, 'TARJETA'),
         i.cantidad, i.precio_unitario, i.subtotal,
         o.estado = 'Cancelado', 'REAL'
    from public.items_orden i
    join public.ordenes_compra o on o.numero_orden = i.numero_orden
    left join dw.dim_ubicacion u on u.ciudad = dw._ciudad_de_orden(o.detalle, o.metodo_entrega)
   where o.fecha_creacion >= '2026-01-01' and o.fecha_creacion < '2028-01-01';
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;

create or replace function dw.cargar_movimientos()
returns integer language plpgsql set search_path = '' as $$
declare v_filas integer;
begin
  insert into dw.fact_movimientos_stock (movimiento_id, fecha, tiempo_id, producto_sku, grado, tipo, cantidad, stock_resultante)
  select m.movimiento_id, m.creado_en::date, to_char(m.creado_en, 'YYYYMMDD')::integer,
         m.producto_sku, m.grado, m.tipo, m.cantidad, m.stock_resultante
    from public.movimientos_stock m
   where m.movimiento_id > coalesce((select max(movimiento_id) from dw.fact_movimientos_stock), 0);
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;

create or replace function dw.refrescar_vista(p_vista regclass)
returns void language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from pg_catalog.pg_matviews m
              where format('%I.%I', m.schemaname, m.matviewname)::regclass = p_vista and m.ispopulated) then
    execute format('refresh materialized view concurrently %s', p_vista);
  else
    execute format('refresh materialized view %s', p_vista);
  end if;
end $$;

create or replace function dw.refrescar_olap()
returns text language plpgsql set search_path = '' as $$
begin
  perform dw.refrescar_vista('dw.mv_ventas_mes_categoria');
  perform dw.refrescar_vista('dw.mv_top_productos');
  perform dw.refrescar_vista('dw.mv_ventas_region');
  return 'OK';
exception when others then
  return 'Vistas OLAP sin refrescar: ' || sqlerrm;
end $$;

create or replace function dw.cargar_dw()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_carga bigint;
  v_productos integer;
  v_ventas integer;
  v_movimientos integer;
  v_olap text;
begin
  insert into dw.cargas default values returning carga_id into v_carga;
  v_productos := dw.cargar_dimensiones();
  v_ventas := dw.cargar_ventas_reales();
  v_movimientos := dw.cargar_movimientos();
  v_olap := dw.refrescar_olap();
  update dw.cargas
     set terminada_en = clock_timestamp(), ventas_reales = v_ventas, movimientos = v_movimientos,
         estado = case when v_olap = 'OK' then 'OK' else 'PARCIAL' end, detalle = v_olap
   where carga_id = v_carga;
  return jsonb_build_object('carga', v_carga, 'productos', v_productos, 'ventas_reales', v_ventas,
                            'movimientos', v_movimientos, 'olap', v_olap);
end $$;

create or replace function dw.cargar_datos_dw()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_carga bigint;
  v_productos integer;
  v_ventas integer;
  v_movimientos integer;
begin
  insert into dw.cargas default values returning carga_id into v_carga;
  v_productos := dw.cargar_dimensiones();
  v_ventas := dw.cargar_ventas_reales();
  v_movimientos := dw.cargar_movimientos();
  update dw.cargas
     set terminada_en = clock_timestamp(), ventas_reales = v_ventas, movimientos = v_movimientos,
         estado = 'OLAP_EN_COLA', detalle = 'Datos cargados; las vistas OLAP se recalculan en segundo plano.'
   where carga_id = v_carga;
  insert into dw.solicitudes_olap (carga_id) values (v_carga);
  return jsonb_build_object('carga', v_carga, 'productos', v_productos, 'ventas_reales', v_ventas,
                            'movimientos', v_movimientos, 'olap', 'EN_COLA');
end $$;

create or replace function dw.atender_solicitudes_olap()
returns integer language plpgsql set search_path = '' as $$
declare
  v_cargas bigint[];
  v_olap text;
begin
  select array_agg(carga_id) into v_cargas from dw.solicitudes_olap where atendida_en is null;
  if v_cargas is null then return 0; end if;
  v_olap := dw.refrescar_olap();
  update dw.solicitudes_olap set atendida_en = clock_timestamp() where carga_id = any (v_cargas);
  update dw.cargas
     set terminada_en = clock_timestamp(),
         estado = case when v_olap = 'OK' then 'OK' else 'PARCIAL' end, detalle = v_olap
   where carga_id = any (v_cargas);
  return array_length(v_cargas, 1);
end $$;

create or replace function dw.refrescar_estado_remoto()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_fragmentos jsonb := public._filas_por_fragmento();
  v_filas bigint;
  v_sincronizaciones jsonb := public._sincronizaciones_remotas();
begin
  select case when bool_or(v::bigint < 0) then -1 else sum(v::bigint) end into v_filas
    from jsonb_each_text(v_fragmentos) as f(k, v);
  insert into dw.estado_remoto (id, filas_historico, filas_por_fragmento, sincronizaciones, actualizado_en)
  values (true, v_filas, v_fragmentos, v_sincronizaciones, now())
  on conflict (id) do update
     set filas_historico = excluded.filas_historico,
         filas_por_fragmento = excluded.filas_por_fragmento,
         sincronizaciones = excluded.sincronizaciones,
         actualizado_en = excluded.actualizado_en;
  return jsonb_build_object('filas_remotas', v_filas, 'conectada', v_sincronizaciones -> 'conectada');
end $$;

create or replace function dw.generar_ventas(p_tabla regclass, p_desde date, p_hasta date, p_ordenes integer, p_prefijo text)
returns integer language plpgsql set search_path = '' as $$
declare
  v_skus text[];
  v_grados text[];
  v_precios numeric[];
  v_ciudades text[];
  v_regiones text[];
  v_filas integer;
begin
  select array_agg(c.producto_sku), array_agg(c.grado), array_agg(c.precio)
    into v_skus, v_grados, v_precios
    from public.certificaciones_psa c
    join public.productos p on p.sku = c.producto_sku and p.activo
    cross join lateral generate_series(1, case c.grado when 'raw' then 4 when 'sealed' then 3
                                                       when 'psa8' then 2 when 'psa9' then 2 else 1 end) peso
   where c.precio > 0;
  select array_agg(u.ciudad), array_agg(u.region)
    into v_ciudades, v_regiones
    from dw.dim_ubicacion u
    cross join lateral generate_series(1, u.peso_ventas) peso;
  if v_skus is null or v_ciudades is null then raise exception 'SIN_DATOS_BASE'; end if;

  execute format($sql$
    insert into %s (venta_id, numero_orden, fecha, tiempo_id, producto_sku, grado, ciudad, region,
                    metodo_entrega, metodo_pago, cantidad, precio_unitario, subtotal, cancelada, origen)
    select nextval('dw.venta_id_seq'), o.numero, o.fecha, to_char(o.fecha, 'YYYYMMDD')::integer,
           $1[pr.i], $2[pr.i], $4[o.ic], $5[o.ic], o.entrega,
           case when o.entrega = 'pickup' and random() < 0.4 then 'EFECTIVO' else 'TARJETA' end,
           it.cantidad, it.precio, it.precio * it.cantidad,
           random() < 0.03, 'SINTETICO'
      from (select $6 || '-' || g as numero, f.fecha, c.ic,
                   case when $4[c.ic] = 'Quito' then (case when random() < 0.6 then 'pickup' else 'quito' end)
                        else 'courier' end as entrega
              from generate_series(1, $7) g
              cross join lateral (select g as gc, 1 + floor(random() * array_length($4, 1))::integer as ic) c
              cross join lateral (select g as gb, $8 + floor(random() * ($9 - $8 + 1))::integer as base) b
              cross join lateral (select case when random() < 0.2 and extract(month from b.base) < 11
                                              then least($9, make_date(extract(year from b.base)::integer, 12, 1 + floor(random() * 28)::integer))
                                              else b.base end as fecha) f) o
      cross join lateral generate_series(1, 1 + floor(random() * 3)::integer + 0 * length(o.numero)) linea
      cross join lateral (select 1 + floor(random() * array_length($1, 1))::integer as i, linea) pr
      cross join lateral (select case when random() < 0.8 then 1 else 2 + floor(random() * 2)::integer end as cantidad,
                                 round($3[pr.i] * (0.85 + random() * 0.3)::numeric, 2) as precio, pr.i) it
  $sql$, p_tabla)
  using v_skus, v_grados, v_precios, v_ciudades, v_regiones, p_prefijo, p_ordenes, p_desde, p_hasta;
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;

revoke all on all functions in schema dw from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'cargar_dw_cada_hora';
select cron.schedule('cargar_dw_cada_hora', '5 * * * *', 'select dw.cargar_dw()');
select cron.unschedule(jobid) from cron.job where jobname in ('atender_olap_cada_minuto', 'estado_remoto_cada_minuto');
select cron.schedule('atender_olap_cada_minuto', '* * * * *', 'select dw.atender_solicitudes_olap()');
select cron.schedule('estado_remoto_cada_minuto', '* * * * *', 'select dw.refrescar_estado_remoto()');
