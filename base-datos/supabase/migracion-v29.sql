create schema if not exists dw;
revoke all on schema dw from public, anon, authenticated;

create table if not exists dw.dim_tiempo (
  tiempo_id integer primary key,
  fecha date not null unique,
  anio smallint not null,
  trimestre smallint not null,
  mes smallint not null,
  nombre_mes varchar(12) not null,
  semana smallint not null,
  dia_semana smallint not null,
  nombre_dia varchar(12) not null,
  es_fin_de_semana boolean not null
);

create table if not exists dw.dim_ubicacion (
  ciudad varchar(60) primary key,
  provincia varchar(60) not null,
  region varchar(20) not null check (region in ('Sierra', 'Costa', 'Amazonía', 'Insular')),
  peso_ventas smallint not null default 1
);

create table if not exists dw.dim_producto (
  producto_sku varchar(80) not null,
  grado varchar(10) not null,
  nombre varchar(200) not null,
  tipo varchar(30) not null,
  categoria varchar(20) not null,
  expansion varchar(120),
  era varchar(20),
  anio_lanzamiento smallint,
  precio_actual numeric(12, 2),
  primary key (producto_sku, grado)
);

create table if not exists dw.dim_entrega (
  metodo_entrega varchar(20) primary key,
  descripcion varchar(60) not null
);

create table if not exists dw.dim_pago (
  metodo_pago varchar(20) primary key,
  descripcion varchar(60) not null
);

create table if not exists dw.fact_ventas (
  venta_id bigint not null,
  numero_orden varchar(40) not null,
  fecha date not null,
  tiempo_id integer not null,
  producto_sku varchar(80) not null,
  grado varchar(10) not null,
  ciudad varchar(60) not null,
  region varchar(20) not null,
  metodo_entrega varchar(20) not null,
  metodo_pago varchar(20) not null,
  cantidad smallint not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null,
  subtotal numeric(12, 2) not null,
  cancelada boolean not null default false,
  origen varchar(10) not null check (origen in ('REAL', 'SINTETICO'))
) partition by range (fecha);

create table if not exists dw.fact_ventas_2026 partition of dw.fact_ventas
  for values from ('2026-01-01') to ('2027-01-01') partition by list (region);
create table if not exists dw.fact_ventas_2026_sierra partition of dw.fact_ventas_2026 for values in ('Sierra');
create table if not exists dw.fact_ventas_2026_costa partition of dw.fact_ventas_2026 for values in ('Costa');
create table if not exists dw.fact_ventas_2026_oriente_insular partition of dw.fact_ventas_2026 for values in ('Amazonía', 'Insular');
create table if not exists dw.fact_ventas_2027 partition of dw.fact_ventas
  for values from ('2027-01-01') to ('2028-01-01');

create index if not exists fact_ventas_fecha_idx on dw.fact_ventas (fecha);
create index if not exists fact_ventas_sku_idx on dw.fact_ventas (producto_sku, grado);
create index if not exists fact_ventas_orden_idx on dw.fact_ventas (numero_orden);

create sequence if not exists dw.venta_id_seq;

create table if not exists dw.fact_movimientos_stock (
  movimiento_id bigint primary key,
  fecha date not null,
  tiempo_id integer not null,
  producto_sku varchar(80) not null,
  grado varchar(10) not null,
  tipo varchar(20) not null,
  cantidad integer not null,
  stock_resultante integer not null
);

create table if not exists dw.cargas (
  carga_id bigserial primary key,
  iniciada_en timestamptz not null default now(),
  terminada_en timestamptz,
  ventas_reales integer not null default 0,
  movimientos integer not null default 0,
  estado varchar(20) not null default 'EN_CURSO',
  detalle text
);

create table if not exists dw.pruebas_paralelismo (
  prueba_id bigserial primary key,
  ejecutada_en timestamptz not null default now(),
  consulta varchar(60) not null,
  workers_pedidos smallint not null,
  workers_usados smallint not null,
  milisegundos numeric(12, 2) not null,
  nodo_raiz varchar(60) not null,
  plan jsonb not null
);

insert into dw.dim_ubicacion (ciudad, provincia, region, peso_ventas) values
  ('Quito', 'Pichincha', 'Sierra', 30),
  ('Guayaquil', 'Guayas', 'Costa', 25),
  ('Cuenca', 'Azuay', 'Sierra', 9),
  ('Ambato', 'Tungurahua', 'Sierra', 4),
  ('Loja', 'Loja', 'Sierra', 3),
  ('Ibarra', 'Imbabura', 'Sierra', 3),
  ('Riobamba', 'Chimborazo', 'Sierra', 3),
  ('Latacunga', 'Cotopaxi', 'Sierra', 2),
  ('Manta', 'Manabí', 'Costa', 5),
  ('Portoviejo', 'Manabí', 'Costa', 3),
  ('Machala', 'El Oro', 'Costa', 4),
  ('Santo Domingo', 'Santo Domingo de los Tsáchilas', 'Costa', 3),
  ('Esmeraldas', 'Esmeraldas', 'Costa', 2),
  ('Tena', 'Napo', 'Amazonía', 1),
  ('Puyo', 'Pastaza', 'Amazonía', 1),
  ('Nueva Loja', 'Sucumbíos', 'Amazonía', 1),
  ('Puerto Ayora', 'Galápagos', 'Insular', 1)
on conflict (ciudad) do nothing;

insert into dw.dim_entrega (metodo_entrega, descripcion) values
  ('pickup', 'Retiro en tienda'),
  ('quito', 'Envío dentro de Quito'),
  ('courier', 'Courier a todo el país')
on conflict (metodo_entrega) do nothing;

insert into dw.dim_pago (metodo_pago, descripcion) values
  ('TARJETA', 'Tarjeta de crédito o débito'),
  ('EFECTIVO', 'Efectivo al retirar')
on conflict (metodo_pago) do nothing;

insert into dw.dim_tiempo
select to_char(d, 'YYYYMMDD')::integer, d::date,
       extract(year from d), extract(quarter from d), extract(month from d),
       (array['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'])[extract(month from d)],
       extract(week from d), extract(isodow from d),
       (array['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'])[extract(isodow from d)],
       extract(isodow from d) in (6, 7)
  from generate_series('2024-01-01'::date, '2027-12-31'::date, interval '1 day') d
on conflict (tiempo_id) do nothing;

alter table dw.dim_tiempo enable row level security;
alter table dw.dim_ubicacion enable row level security;
alter table dw.dim_producto enable row level security;
alter table dw.dim_entrega enable row level security;
alter table dw.dim_pago enable row level security;
alter table dw.fact_ventas enable row level security;
alter table dw.fact_movimientos_stock enable row level security;
alter table dw.cargas enable row level security;
alter table dw.pruebas_paralelismo enable row level security;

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

create or replace function dw.refrescar_olap()
returns text language plpgsql set search_path = '' as $$
begin
  refresh materialized view dw.mv_ventas_mes_categoria;
  refresh materialized view dw.mv_top_productos;
  refresh materialized view dw.mv_ventas_region;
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
create unique index if not exists mv_ventas_mes_categoria_idx on dw.mv_ventas_mes_categoria (mes, categoria);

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

create or replace function dw._consultas_paralelismo()
returns table (nombre text, consulta text) language sql immutable set search_path = '' as $$
  values
    ('Ingresos por categoría y región',
     'select p.categoria, f.region, sum(f.subtotal), count(*) from dw.fact_ventas_2026 f join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado group by p.categoria, f.region'),
    ('Ventas grandes del año',
     'select count(*), avg(f.subtotal) from dw.fact_ventas_2026 f where f.subtotal > 100 and not f.cancelada');
$$;

create or replace function dw._ejecutar_plan(p_consulta text, p_workers integer)
returns jsonb language plpgsql set search_path = '' as $$
declare v_plan jsonb;
begin
  perform set_config('max_parallel_workers_per_gather', p_workers::text, true);
  perform set_config('parallel_setup_cost', '0', true);
  perform set_config('parallel_tuple_cost', '0', true);
  perform set_config('min_parallel_table_scan_size', '0', true);
  perform set_config('enable_partitionwise_aggregate', 'on', true);
  execute 'explain (analyze, format json) ' || p_consulta into v_plan;
  return v_plan;
end $$;

create or replace function dw.medir_paralelismo()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_consulta record;
  v_workers integer;
  v_plan jsonb;
  v_usados integer;
  v_resultados jsonb := '[]'::jsonb;
begin
  for v_consulta in select * from dw._consultas_paralelismo() loop
    foreach v_workers in array array[0, 2] loop
      v_plan := dw._ejecutar_plan(v_consulta.consulta, v_workers);
      select coalesce(sum(valor::integer), 0) into v_usados
        from jsonb_path_query(v_plan, 'strict $.**."Workers Launched"') valor;
      insert into dw.pruebas_paralelismo (consulta, workers_pedidos, workers_usados, milisegundos, nodo_raiz, plan)
      values (v_consulta.nombre, v_workers, v_usados, (v_plan->0->>'Execution Time')::numeric,
              v_plan->0->'Plan'->>'Node Type', v_plan);
      v_resultados := v_resultados || jsonb_build_object(
        'consulta', v_consulta.nombre, 'workers_pedidos', v_workers, 'workers_usados', v_usados,
        'milisegundos', round((v_plan->0->>'Execution Time')::numeric, 2),
        'nodo_raiz', v_plan->0->'Plan'->>'Node Type');
    end loop;
  end loop;
  perform set_config('max_parallel_workers_per_gather', '1', true);
  return v_resultados;
end $$;

revoke all on all functions in schema dw from public, anon, authenticated;

alter table public.usuarios drop constraint if exists usuarios_rol_check;
alter table public.usuarios
  add constraint usuarios_rol_check check (rol in ('CLIENTE_REGISTRADO', 'ADMIN', 'ADMIN_PRINCIPAL'));

create or replace function public._exigir_admin(p_token uuid)
returns text language plpgsql stable set search_path = '' as $$
declare v_cedula text;
begin
  select cedula_ruc into v_cedula from public.usuarios
   where token_sesion = p_token
     and (rol = 'ADMIN' or rol = 'ADMIN_PRINCIPAL')
     and ultimo_acceso > now() - interval '8 hours';
  if v_cedula is null then raise exception 'NO_AUTORIZADO'; end if;
  return v_cedula;
end $$;

create or replace function public._exigir_admin_principal(p_token uuid)
returns text language plpgsql stable set search_path = '' as $$
declare v_cedula text;
begin
  select cedula_ruc into v_cedula from public.usuarios
   where token_sesion = p_token
     and rol = 'ADMIN_PRINCIPAL'
     and ultimo_acceso > now() - interval '8 hours';
  if v_cedula is null then raise exception 'SOLO_ADMIN_PRINCIPAL'; end if;
  return v_cedula;
end $$;

create or replace function public._slug(p_texto text)
returns text language sql immutable set search_path = '' as $$
  select left(trim(both '-' from regexp_replace(
           translate(lower(coalesce(p_texto, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')), 50);
$$;

create or replace function public._precio_psa_desde_raw(p_grado text, p_raw numeric)
returns numeric language sql immutable set search_path = '' as $$
  select round(p_raw * case p_grado when 'psa8' then 1.6 when 'psa9' then 2.4 when 'psa10' then 4.5 end, 2);
$$;

create or replace function public._grados_json(p_sku text)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'grado', c.grado,
           'precio', c.precio,
           'stock', c.stock_disponible,
           'stock_minimo', c.stock_minimo,
           'cantidad_reposicion', c.cantidad_reposicion,
           'en_camino', (select coalesce(sum(r.cantidad), 0) from public.reposiciones r
                          where r.producto_sku = c.producto_sku and r.grado = c.grado and r.estado = 'EN_CAMINO'))
         order by array_position(array['raw','psa8','psa9','psa10','sealed']::text[], c.grado::text)), '[]'::jsonb)
    from public.certificaciones_psa c where c.producto_sku = p_sku;
$$;

create or replace function public.admin_listar_productos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  perform public.procesar_reposiciones();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'sku', p.sku,
             'nombre', p.nombre,
             'categoria', p.slug_categoria,
             'tipo', p.tipo_discriminador,
             'set', s.nombre_set,
             'codigo_set', p.codigo_set,
             'imagen', p.imagen_url,
             'descripcion', p.descripcion,
             'numero', dc.numero_carta,
             'rareza', dc.rareza,
             'energia', dc.tipo_energia,
             'activo', p.activo,
             'vendidos', (select coalesce(sum(i.cantidad), 0) from public.items_orden i where i.sku = p.sku),
             'grados', public._grados_json(p.sku)
           ) order by p.nombre), '[]'::jsonb)
      from public.productos p
      left join public.sets_expansiones s on s.codigo_set = p.codigo_set
      left join public.detalles_cartas dc on dc.producto_sku = p.sku
     where p.origen = 'BOVEDA');
end $$;

create or replace function public.admin_listar_sets(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'codigo', s.codigo_set, 'nombre', s.nombre_set, 'era', s.era, 'anio', s.anio_lanzamiento)
                 order by s.anio_lanzamiento desc, s.nombre_set), '[]'::jsonb)
            from public.sets_expansiones s);
end $$;

create or replace function public._set_para_producto(p_producto jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  v_codigo text := nullif(trim(coalesce(p_producto->>'codigo_set', '')), '');
  v_nuevo  text := nullif(trim(coalesce(p_producto->>'set_nuevo', '')), '');
  v_anio   integer := coalesce(nullif(p_producto->>'anio', '')::integer, extract(year from now())::integer);
begin
  if v_codigo is not null then
    if not exists (select 1 from public.sets_expansiones where codigo_set = v_codigo) then
      raise exception 'SET_INVALIDO';
    end if;
    return v_codigo;
  end if;
  if v_nuevo is null then return null; end if;
  if v_anio not between 1996 and 2100 then raise exception 'SET_INVALIDO'; end if;
  insert into public.sets_expansiones (codigo_set, nombre_set, era, anio_lanzamiento)
  values (public._slug(v_nuevo), v_nuevo, case when v_anio < 2010 then 'vintage' else 'modern' end, v_anio)
  on conflict do nothing;
  select codigo_set into v_codigo from public.sets_expansiones
   where codigo_set = public._slug(v_nuevo) or lower(nombre_set) = lower(v_nuevo)
   limit 1;
  return v_codigo;
end $$;

create or replace function public._sku_libre(p_nombre text)
returns text language plpgsql stable set search_path = '' as $$
declare
  v_base text := public._slug(p_nombre);
  v_sku  text := v_base;
  v_n    integer := 1;
begin
  while exists (select 1 from public.productos where sku = v_sku) loop
    v_n := v_n + 1;
    v_sku := left(v_base, 45) || '-' || v_n;
  end loop;
  return v_sku;
end $$;

create or replace function public._crear_grado(p_sku text, p_grado jsonb, p_es_sellado boolean, p_precio_raw numeric)
returns void language plpgsql set search_path = '' as $$
declare
  v_grado  text := p_grado->>'grado';
  v_precio numeric := nullif(p_grado->>'precio', '')::numeric;
  v_stock  integer := coalesce(nullif(p_grado->>'stock', '')::integer, 0);
  v_minimo integer := coalesce(nullif(p_grado->>'stock_minimo', '')::integer,
                               case when p_grado->>'grado' like 'psa%' then 0 when p_grado->>'grado' = 'sealed' then 1 else 2 end);
begin
  if (p_es_sellado and v_grado <> 'sealed') or (not p_es_sellado and v_grado not in ('raw', 'psa8', 'psa9', 'psa10')) then
    raise exception 'GRADO_INVALIDO';
  end if;
  if v_precio is null and v_grado like 'psa%' and p_precio_raw > 0 then
    v_precio := public._precio_psa_desde_raw(v_grado, p_precio_raw);
  end if;
  if v_precio is null or v_precio <= 0 then raise exception 'PRECIO_INVALIDO'; end if;
  if v_stock < 0 then raise exception 'STOCK_INVALIDO'; end if;
  if v_minimo < 0 then raise exception 'STOCK_MINIMO_INVALIDO'; end if;

  insert into public.certificaciones_psa (producto_sku, grado, numero_certificacion, precio, stock_disponible, stock_minimo)
  values (p_sku, v_grado,
          case when v_grado like 'psa%' then 'GS' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10)) end,
          round(v_precio, 2), 0, v_minimo);
  insert into public.historial_precios (producto_sku, grado, mes, precio_usd)
  values (p_sku, v_grado, date_trunc('month', now())::date, round(v_precio, 2));
  if v_stock > 0 then
    perform public._mover_stock(p_sku, v_grado, 'INGRESO', v_stock, null, 'Ingreso inicial del producto');
  end if;
end $$;

create or replace function public.admin_crear_producto(p_token uuid, p_producto jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre  text := trim(coalesce(p_producto->>'nombre', ''));
  v_sellado boolean := p_producto->>'tipo' = 'PRODUCTO_SELLADO';
  v_grados  jsonb := coalesce(p_producto->'grados', '[]'::jsonb);
  v_sku     text;
  v_set     text;
  v_raw     numeric;
  v_grado   jsonb;
begin
  perform public._exigir_admin(p_token);
  if length(v_nombre) < 3 then raise exception 'NOMBRE_INVALIDO'; end if;
  if jsonb_typeof(v_grados) <> 'array' or jsonb_array_length(v_grados) = 0 then raise exception 'SIN_GRADOS'; end if;

  v_set := public._set_para_producto(p_producto);
  v_sku := public._sku_libre(v_nombre);
  insert into public.productos (sku, nombre, tipo_discriminador, slug_categoria, codigo_set, descripcion, imagen_url)
  values (v_sku, v_nombre,
          case when v_sellado then 'PRODUCTO_SELLADO' else 'CARTA_INDIVIDUAL' end,
          case when v_sellado then 'sealed' when p_producto->>'categoria' = 'psa' then 'psa' else 'raw' end,
          v_set, nullif(trim(coalesce(p_producto->>'descripcion', '')), ''), nullif(trim(coalesce(p_producto->>'imagen', '')), ''));

  if v_sellado then
    insert into public.detalles_sellados (producto_sku, cantidad_sobres_interior)
    values (v_sku, greatest(coalesce(nullif(p_producto->>'sobres', '')::integer, 1), 1));
  else
    insert into public.detalles_cartas (producto_sku, numero_carta, rareza, tipo_energia)
    values (v_sku, nullif(trim(coalesce(p_producto->>'numero', '')), ''),
            coalesce(nullif(trim(coalesce(p_producto->>'rareza', '')), ''), 'Común'),
            coalesce(nullif(trim(coalesce(p_producto->>'energia', '')), ''), 'Incoloro'));
  end if;

  select nullif(g->>'precio', '')::numeric into v_raw
    from jsonb_array_elements(v_grados) g where g->>'grado' = 'raw' limit 1;
  for v_grado in select * from jsonb_array_elements(v_grados) loop
    perform public._crear_grado(v_sku, v_grado, v_sellado, v_raw);
  end loop;

  return jsonb_build_object('sku', v_sku, 'nombre', v_nombre);
end $$;

create or replace function public.admin_editar_producto(p_token uuid, p_sku text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := nullif(trim(coalesce(p_datos->>'nombre', '')), '');
  v_set    text;
begin
  perform public._exigir_admin(p_token);
  if v_nombre is not null and length(v_nombre) < 3 then raise exception 'NOMBRE_INVALIDO'; end if;
  v_set := public._set_para_producto(p_datos);

  update public.productos
     set nombre = coalesce(v_nombre, nombre),
         descripcion = case when p_datos ? 'descripcion' then nullif(trim(p_datos->>'descripcion'), '') else descripcion end,
         imagen_url = coalesce(nullif(trim(coalesce(p_datos->>'imagen', '')), ''), imagen_url),
         codigo_set = coalesce(v_set, codigo_set)
   where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;

  update public.detalles_cartas
     set numero_carta = case when p_datos ? 'numero' then nullif(trim(p_datos->>'numero'), '') else numero_carta end,
         rareza = coalesce(nullif(trim(coalesce(p_datos->>'rareza', '')), ''), rareza),
         tipo_energia = coalesce(nullif(trim(coalesce(p_datos->>'energia', '')), ''), tipo_energia)
   where producto_sku = p_sku;

  return jsonb_build_object('sku', p_sku);
end $$;

create or replace function public.admin_actualizar_precio(
  p_token uuid, p_sku text, p_grado text, p_precio numeric, p_stock_minimo integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_mes date := date_trunc('month', now())::date;
begin
  perform public._exigir_admin(p_token);
  if p_precio is null or p_precio <= 0 then raise exception 'PRECIO_INVALIDO'; end if;
  if p_stock_minimo is null or p_stock_minimo < 0 then raise exception 'STOCK_MINIMO_INVALIDO'; end if;

  update public.certificaciones_psa
     set precio = round(p_precio, 2), stock_minimo = p_stock_minimo
   where producto_sku = p_sku and grado = p_grado;
  if not found then raise exception 'GRADO_NO_DISPONIBLE:%', p_sku; end if;

  insert into public.historial_precios (producto_sku, grado, mes, precio_usd)
  values (p_sku, p_grado, v_mes, round(p_precio, 2))
  on conflict (producto_sku, grado, mes) do update set precio_usd = excluded.precio_usd;

  perform public._revisar_reposicion(p_sku, p_grado);
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'precio', round(p_precio, 2), 'stock_minimo', p_stock_minimo);
end $$;

create or replace function public.admin_registrar_ingreso(
  p_token uuid, p_sku text, p_grado text, p_cantidad integer, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_stock integer;
begin
  perform public._exigir_admin(p_token);
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  v_stock := public._mover_stock(p_sku, p_grado, 'INGRESO', p_cantidad, null,
                                 coalesce(nullif(trim(coalesce(p_nota, '')), ''), 'Ingreso de mercadería'));
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'stock', v_stock);
end $$;

create or replace function public.admin_eliminar_producto(p_token uuid, p_sku text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  if exists (select 1 from public.items_orden where sku = p_sku) then raise exception 'PRODUCTO_CON_VENTAS'; end if;
  delete from public.productos where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  return true;
end $$;

create or replace function public.admin_cambiar_activo(p_token uuid, p_sku text, p_activo boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  update public.productos set activo = coalesce(p_activo, activo) where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  return p_activo;
end $$;

create or replace function public.admin_listar_movimientos(p_token uuid, p_sku text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return (select coalesce(jsonb_agg(fila order by (fila->>'fecha') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', m.movimiento_id, 'sku', m.producto_sku, 'nombre', p.nombre, 'grado', m.grado,
                     'tipo', m.tipo, 'cantidad', m.cantidad, 'stock', m.stock_resultante,
                     'referencia', m.referencia, 'nota', m.nota, 'fecha', m.creado_en) as fila
              from public.movimientos_stock m
              join public.productos p on p.sku = m.producto_sku
             where p_sku is null or m.producto_sku = p_sku
             order by m.creado_en desc
             limit 150) t);
end $$;

create or replace function public.admin_listar_reposiciones(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  perform public.procesar_reposiciones();
  return (select coalesce(jsonb_agg(fila order by (fila->>'estado') desc, (fila->>'fecha_pedido') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', r.reposicion_id, 'sku', r.producto_sku, 'nombre', p.nombre, 'grado', r.grado,
                     'cantidad', r.cantidad, 'estado', r.estado, 'fecha_pedido', r.fecha_pedido,
                     'fecha_llegada', r.fecha_llegada, 'recibida_en', r.recibida_en,
                     'segundos_restantes', greatest(0, extract(epoch from r.fecha_llegada - now())::integer)) as fila
              from public.reposiciones r
              join public.productos p on p.sku = r.producto_sku
             where r.estado = 'EN_CAMINO' or r.recibida_en > now() - interval '7 days'
             order by r.fecha_pedido desc
             limit 60) t);
end $$;

create or replace function public.admin_listar_usuarios(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_yo text;
begin
  v_yo := public._exigir_admin_principal(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'nombre', u.nombre,
                   'email', u.email,
                   'rol', u.rol,
                   'creado_en', u.creado_en,
                   'ultimo_acceso', u.ultimo_acceso,
                   'pedidos', (select count(*) from public.ordenes_compra o where o.usuario_cedula = u.cedula_ruc),
                   'es_yo', u.cedula_ruc = v_yo)
                 order by array_position(array['ADMIN_PRINCIPAL','ADMIN','CLIENTE_REGISTRADO']::text[], u.rol::text), u.nombre), '[]'::jsonb)
            from public.usuarios u);
end $$;

create or replace function public.admin_cambiar_rol(p_token uuid, p_email text, p_rol text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo text;
  v_usuario public.usuarios%rowtype;
begin
  v_yo := public._exigir_admin_principal(p_token);
  if p_rol not in ('CLIENTE_REGISTRADO', 'ADMIN') then raise exception 'ROL_NO_VALIDO'; end if;
  select * into v_usuario from public.usuarios where lower(email) = lower(trim(p_email));
  if not found then raise exception 'USUARIO_NO_EXISTE'; end if;
  if v_usuario.cedula_ruc = v_yo then raise exception 'NO_PUEDES_CAMBIAR_TU_ROL'; end if;
  if v_usuario.rol = 'ADMIN_PRINCIPAL' then raise exception 'USUARIO_PROTEGIDO'; end if;
  update public.usuarios
     set rol = p_rol,
         token_sesion = case when v_usuario.rol = 'ADMIN' and p_rol = 'CLIENTE_REGISTRADO' then null else token_sesion end,
         actualizado_en = now()
   where cedula_ruc = v_usuario.cedula_ruc;
  return jsonb_build_object('nombre', v_usuario.nombre, 'email', v_usuario.email, 'rol', p_rol, 'rol_anterior', v_usuario.rol);
end $$;

create or replace function public.admin_reporte_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return dw.reporte_dw();
end $$;

create or replace function public.admin_actualizar_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return dw.cargar_dw();
end $$;

create or replace function public.admin_medir_paralelismo(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return dw.medir_paralelismo();
end $$;

create or replace function public._filas_remotas()
returns bigint language plpgsql set search_path = '' as $$
declare v_filas bigint;
begin
  if to_regclass('dw.fact_ventas_historico') is null then return null; end if;
  perform set_config('statement_timeout', '8s', true);
  execute 'select count(*) from dw.fact_ventas_historico' into v_filas;
  return v_filas;
exception when others then
  return -1;
end $$;

create or replace function public._sincronizaciones_remotas()
returns jsonb language plpgsql set search_path = '' as $$
declare v_resultado jsonb;
begin
  if to_regclass('dw.sincronizaciones_replica') is null then return null; end if;
  perform set_config('statement_timeout', '8s', true);
  execute $q$
    select jsonb_build_object(
      'conectada', true,
      'cada', '1 minuto',
      'total', (select count(*) from dw.sincronizaciones_replica),
      'ultimas', coalesce(jsonb_agg(jsonb_build_object(
                   'id', s.sincronizacion_id, 'terminada_en', s.terminada_en, 'estado', s.estado,
                   'filas', s.filas_cambiadas, 'detalle', s.detalle,
                   'milisegundos', round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000),
                   'hace_segundos', round(extract(epoch from (now() - s.terminada_en))))
                 order by s.sincronizacion_id desc), '[]'::jsonb))
      from (select * from dw.sincronizaciones_replica order by sincronizacion_id desc limit 5) s
  $q$ into v_resultado;
  return v_resultado;
exception when others then
  return jsonb_build_object('conectada', false);
end $$;

create or replace function public.admin_estado_bd(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin(p_token);
  return jsonb_build_object(
    'motor', current_setting('server_version'),
    'ultima_carga', (select to_jsonb(c) from dw.cargas c order by c.carga_id desc limit 1),
    'cargas_programadas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', j.jobname, 'horario', j.schedule, 'activa', j.active)), '[]'::jsonb) from cron.job j),
    'fragmentos', (select coalesce(jsonb_agg(jsonb_build_object(
                            'tabla', t.relid::text,
                            'nivel', t.level,
                            'tipo', case c.relkind when 'f' then 'REMOTO (réplica)' when 'p' then 'PARTICIONADA' else 'LOCAL' end,
                            'rango', pg_catalog.pg_get_expr(c.relpartbound, c.oid),
                            'filas', case c.relkind
                                       when 'f' then public._filas_remotas()
                                       when 'p' then null
                                       else greatest(c.reltuples, 0)::bigint end)
                          order by t.level, t.relid::text), '[]'::jsonb)
                     from pg_catalog.pg_partition_tree('dw.fact_ventas') t
                     join pg_catalog.pg_class c on c.oid = t.relid
                    where t.level > 0),
    'replicacion', jsonb_build_object(
      'extraccion', public._sincronizaciones_remotas(),
      'publicacion', (select jsonb_build_object('nombre', p.pubname,
                                                'tablas', (select count(*) from pg_catalog.pg_publication_tables pt where pt.pubname = p.pubname))
                        from pg_catalog.pg_publication p where p.pubname = 'pub_tienda'),
      'suscriptores', (select coalesce(jsonb_agg(jsonb_build_object(
                                'nombre', r.application_name, 'estado', r.state,
                                'retraso_escritura', r.write_lag, 'retraso_aplicacion', r.replay_lag,
                                'ultima_respuesta', r.reply_time)), '[]'::jsonb)
                         from pg_catalog.pg_stat_replication r),
      'slots', (select coalesce(jsonb_agg(jsonb_build_object(
                         'nombre', s.slot_name, 'activo', s.active,
                         'wal_retenido', pg_catalog.pg_size_pretty(pg_catalog.pg_wal_lsn_diff(pg_catalog.pg_current_wal_lsn(), s.restart_lsn)))), '[]'::jsonb)
                  from pg_catalog.pg_replication_slots s where s.slot_type = 'logical')),
    'paralelismo', jsonb_build_object(
      'workers_maximos', current_setting('max_parallel_workers')::integer,
      'pruebas', (select coalesce(jsonb_agg(jsonb_build_object(
                           'consulta', x.consulta, 'workers_pedidos', x.workers_pedidos,
                           'workers_usados', x.workers_usados, 'milisegundos', x.milisegundos,
                           'nodo_raiz', x.nodo_raiz, 'ejecutada_en', x.ejecutada_en)
                         order by x.consulta, x.workers_pedidos), '[]'::jsonb)
                    from (select distinct on (consulta, workers_pedidos) *
                            from dw.pruebas_paralelismo
                           order by consulta, workers_pedidos, prueba_id desc) x))
  );
end $$;

drop function if exists public.admin_actualizar_grado(uuid, text, text, numeric, integer);

revoke all on function public._exigir_admin(uuid) from public, anon, authenticated;
revoke all on function public._slug(text) from public, anon, authenticated;
revoke all on function public._precio_psa_desde_raw(text, numeric) from public, anon, authenticated;
revoke all on function public._grados_json(text) from public, anon, authenticated;
revoke all on function public._set_para_producto(jsonb) from public, anon, authenticated;
revoke all on function public._sku_libre(text) from public, anon, authenticated;
revoke all on function public._crear_grado(text, jsonb, boolean, numeric) from public, anon, authenticated;
grant execute on function public.admin_listar_productos(uuid) to anon, authenticated;
grant execute on function public.admin_listar_sets(uuid) to anon, authenticated;
grant execute on function public.admin_crear_producto(uuid, jsonb) to anon, authenticated;
grant execute on function public.admin_editar_producto(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.admin_actualizar_precio(uuid, text, text, numeric, integer) to anon, authenticated;
grant execute on function public.admin_registrar_ingreso(uuid, text, text, integer, text) to anon, authenticated;
grant execute on function public.admin_eliminar_producto(uuid, text) to anon, authenticated;
grant execute on function public.admin_cambiar_activo(uuid, text, boolean) to anon, authenticated;
grant execute on function public.admin_listar_movimientos(uuid, text) to anon, authenticated;
grant execute on function public.admin_listar_reposiciones(uuid) to anon, authenticated;
revoke all on function public._exigir_admin_principal(uuid) from public, anon, authenticated;
revoke all on function public._filas_remotas() from public, anon, authenticated;
revoke all on function public._sincronizaciones_remotas() from public, anon, authenticated;
grant execute on function public.admin_listar_usuarios(uuid) to anon, authenticated;
grant execute on function public.admin_cambiar_rol(uuid, text, text) to anon, authenticated;
grant execute on function public.admin_reporte_dw(uuid) to anon, authenticated;
grant execute on function public.admin_actualizar_dw(uuid) to anon, authenticated;
grant execute on function public.admin_medir_paralelismo(uuid) to anon, authenticated;
grant execute on function public.admin_estado_bd(uuid) to anon, authenticated;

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

drop publication if exists pub_tienda;
create publication pub_tienda for table
  public.categorias_producto,
  public.sets_expansiones,
  public.productos,
  public.detalles_cartas,
  public.detalles_sellados,
  public.certificaciones_psa,
  public.historial_precios,
  public.ordenes_compra (numero_orden, fecha_creacion, estado, subtotal, impuesto_iva, tarifa_envio, total,
                         metodo_pago, metodo_entrega, paso_tracking),
  public.items_orden,
  public.eventos_tracking,
  public.movimientos_stock,
  public.reposiciones;
