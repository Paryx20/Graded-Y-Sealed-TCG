create extension if not exists postgres_fdw with schema extensions;
create extension if not exists pg_cron;

create schema if not exists origen;
create schema if not exists replica;
revoke all on schema origen, replica from public, anon, authenticated;

create server if not exists nodo_principal foreign data wrapper postgres_fdw
  options (host 'aws-1-us-west-2.pooler.supabase.com', port '5432', dbname 'postgres', fetch_size '5000');

create foreign table if not exists origen.categorias_producto (
  slug_categoria varchar(20) not null,
  nombre_categoria varchar(80) not null,
  descripcion text,
  orden smallint not null
) server nodo_principal options (schema_name 'public', table_name 'categorias_producto');

create foreign table if not exists origen.sets_expansiones (
  codigo_set varchar(40) not null,
  nombre_set varchar(120) not null,
  era varchar(10) not null,
  anio_lanzamiento smallint not null
) server nodo_principal options (schema_name 'public', table_name 'sets_expansiones');

create foreign table if not exists origen.productos (
  sku varchar(60) not null,
  nombre varchar(160) not null,
  tipo_discriminador varchar(20) not null,
  slug_categoria varchar(20) not null,
  codigo_set varchar(40),
  descripcion text,
  imagen_url text,
  rendimiento_anual numeric(5, 2),
  origen varchar(10) not null,
  activo boolean not null,
  creado_en timestamptz not null
) server nodo_principal options (schema_name 'public', table_name 'productos');

create foreign table if not exists origen.detalles_cartas (
  producto_sku varchar(60) not null,
  numero_carta varchar(20),
  rareza varchar(60) not null,
  tipo_energia varchar(30) not null
) server nodo_principal options (schema_name 'public', table_name 'detalles_cartas');

create foreign table if not exists origen.detalles_sellados (
  producto_sku varchar(60) not null,
  gramaje_gramos numeric(7, 1),
  cantidad_sobres_interior smallint not null,
  tiene_celofan boolean not null,
  es_pesado_verificado boolean not null,
  estado_sellado varchar(120) not null
) server nodo_principal options (schema_name 'public', table_name 'detalles_sellados');

create foreign table if not exists origen.certificaciones_psa (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  numero_certificacion varchar(20),
  precio numeric(10, 2) not null,
  stock_disponible integer not null,
  stock_minimo integer not null,
  cantidad_reposicion integer not null
) server nodo_principal options (schema_name 'public', table_name 'certificaciones_psa');

create foreign table if not exists origen.historial_precios (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  mes date not null,
  precio_usd numeric(10, 2) not null
) server nodo_principal options (schema_name 'public', table_name 'historial_precios');

create foreign table if not exists origen.ordenes_compra (
  numero_orden varchar(30) not null,
  fecha_creacion timestamptz not null,
  estado varchar(60) not null,
  subtotal numeric(10, 2) not null,
  impuesto_iva numeric(10, 2) not null,
  tarifa_envio numeric(6, 2) not null,
  total numeric(10, 2) not null,
  metodo_pago varchar(10) not null,
  metodo_entrega varchar(10) not null,
  paso_tracking smallint not null
) server nodo_principal options (schema_name 'public', table_name 'ordenes_compra');

create foreign table if not exists origen.items_orden (
  numero_orden varchar(30) not null,
  sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad smallint not null,
  precio_unitario numeric(10, 2) not null,
  subtotal numeric(10, 2)
) server nodo_principal options (schema_name 'public', table_name 'items_orden');

create foreign table if not exists origen.eventos_tracking (
  evento_id bigint not null,
  numero_orden varchar(30) not null,
  paso smallint not null,
  descripcion varchar(200) not null,
  creado_en timestamptz not null
) server nodo_principal options (schema_name 'public', table_name 'eventos_tracking');

create foreign table if not exists origen.movimientos_stock (
  movimiento_id bigint not null,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  tipo varchar(15) not null,
  cantidad integer not null,
  stock_resultante integer not null,
  referencia varchar(40),
  nota varchar(200),
  creado_en timestamptz not null
) server nodo_principal options (schema_name 'public', table_name 'movimientos_stock');

create foreign table if not exists origen.reposiciones (
  reposicion_id bigint not null,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad integer not null,
  estado varchar(10) not null,
  fecha_pedido timestamptz not null,
  fecha_llegada timestamptz not null,
  recibida_en timestamptz
) server nodo_principal options (schema_name 'public', table_name 'reposiciones');

create table if not exists replica.sincronizaciones (
  sincronizacion_id bigserial primary key,
  iniciada_en timestamptz not null default clock_timestamp(),
  terminada_en timestamptz,
  filas_cambiadas integer not null default 0,
  estado varchar(10) not null default 'EN_CURSO',
  detalle jsonb not null default '{}'::jsonb,
  ultima_venta_origen timestamptz
);
alter table replica.sincronizaciones enable row level security;

create or replace function replica._columnas(p_tabla text)
returns text[] language sql stable set search_path = '' as $$
  select array_agg(quote_ident(a.attname) order by a.attnum)
    from pg_catalog.pg_attribute a
   where a.attrelid = ('public.' || p_tabla)::regclass and a.attnum > 0 and not a.attisdropped;
$$;

create or replace function replica._clave(p_tabla text)
returns text[] language sql stable set search_path = '' as $$
  select array_agg(quote_ident(a.attname) order by array_position(i.indkey::int2[], a.attnum))
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
   where i.indrelid = ('public.' || p_tabla)::regclass and i.indisprimary;
$$;

create or replace function replica.sincronizar_tabla(p_tabla text)
returns integer language plpgsql set search_path = '' as $$
declare
  v_columnas text[] := replica._columnas(p_tabla);
  v_clave text[] := replica._clave(p_tabla);
  v_union text;
  v_cambio text;
  v_asignar text;
  v_filas integer;
begin
  select string_agg(format('d.%s = s.%s', c, c), ' and ') into v_union from unnest(v_clave) c;
  select format('(%s) is distinct from (%s)',
                string_agg('d.' || c, ', '), string_agg('s.' || c, ', ')),
         string_agg(format('%s = s.%s', c, c), ', ')
    into v_cambio, v_asignar
    from unnest(v_columnas) c;
  execute format(
    'merge into public.%1$I d using origen.%1$I s on %2$s
       when matched and %3$s then update set %4$s
       when not matched by target then insert (%5$s) values (%6$s)
       when not matched by source then delete',
    p_tabla, v_union, v_cambio, v_asignar,
    array_to_string(v_columnas, ', '),
    (select string_agg('s.' || c, ', ') from unnest(v_columnas) c));
  get diagnostics v_filas = row_count;
  return v_filas;
end $$;

create or replace function replica.sincronizar()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id bigint;
  v_tabla text;
  v_filas integer;
  v_total integer := 0;
  v_detalle jsonb := '{}'::jsonb;
begin
  insert into replica.sincronizaciones default values returning sincronizacion_id into v_id;
  begin
    foreach v_tabla in array array[
      'categorias_producto',
      'sets_expansiones',
      'productos',
      'detalles_cartas',
      'detalles_sellados',
      'certificaciones_psa',
      'historial_precios',
      'ordenes_compra',
      'items_orden',
      'eventos_tracking',
      'movimientos_stock',
      'reposiciones'
    ] loop
      v_filas := replica.sincronizar_tabla(v_tabla);
      v_total := v_total + v_filas;
      if v_filas > 0 then v_detalle := v_detalle || jsonb_build_object(v_tabla, v_filas); end if;
    end loop;
  exception when others then
    update replica.sincronizaciones
       set terminada_en = clock_timestamp(), estado = 'ERROR', detalle = jsonb_build_object('error', sqlerrm)
     where sincronizacion_id = v_id;
    return jsonb_build_object('sincronizacion', v_id, 'error', sqlerrm);
  end;
  update replica.sincronizaciones
     set terminada_en = clock_timestamp(), filas_cambiadas = v_total, estado = 'OK', detalle = v_detalle,
         ultima_venta_origen = (select max(fecha_creacion) from public.ordenes_compra)
   where sincronizacion_id = v_id;
  return jsonb_build_object('sincronizacion', v_id, 'filas_cambiadas', v_total, 'detalle', v_detalle);
end $$;

create or replace view replica.estado as
select s.sincronizacion_id, s.iniciada_en, s.terminada_en, s.estado, s.filas_cambiadas, s.detalle,
       round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000) as milisegundos,
       now() - s.terminada_en as retraso
  from replica.sincronizaciones s
 order by s.sincronizacion_id desc
 limit 20;

drop view if exists public.estado_replica;
revoke all on all functions in schema replica from public, anon, authenticated;
revoke all on all tables in schema replica, origen from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'sincronizar_replica_cada_minuto';
select cron.schedule('sincronizar_replica_cada_minuto', '* * * * *', 'select replica.sincronizar()');
select replica.sincronizar();
select * from replica.estado;
