create extension if not exists postgres_fdw;

create schema if not exists origen;
create schema if not exists replica;
revoke all on schema origen, replica from public;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_foreign_server where srvname = 'nodo_principal') then
    create server nodo_principal foreign data wrapper postgres_fdw
      options (host 'aws-1-us-west-2.pooler.supabase.com', port '5432', dbname 'postgres', sslmode 'require', fetch_size '5000');
  end if;
end $$;

create table if not exists public.categorias_producto (
  slug_categoria varchar(20) primary key,
  nombre_categoria varchar(80) not null,
  descripcion text,
  orden smallint not null
);

create table if not exists public.sets_expansiones (
  codigo_set varchar(40) primary key,
  nombre_set varchar(120) not null,
  era varchar(10) not null,
  anio_lanzamiento smallint not null
);

create table if not exists public.productos (
  sku varchar(60) primary key,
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
);

create table if not exists public.detalles_cartas (
  producto_sku varchar(60) primary key,
  numero_carta varchar(20),
  rareza varchar(60) not null,
  tipo_energia varchar(30) not null
);

create table if not exists public.detalles_sellados (
  producto_sku varchar(60) primary key,
  gramaje_gramos numeric(7, 1),
  cantidad_sobres_interior smallint not null,
  tiene_celofan boolean not null,
  es_pesado_verificado boolean not null,
  estado_sellado varchar(120) not null
);

create table if not exists public.certificaciones_psa (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  numero_certificacion varchar(20),
  precio numeric(10, 2) not null,
  stock_disponible integer not null,
  stock_minimo integer not null,
  cantidad_reposicion integer not null,
  primary key (producto_sku, grado)
);

create table if not exists public.historial_precios (
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  mes date not null,
  precio_usd numeric(10, 2) not null,
  primary key (producto_sku, grado, mes)
);

create table if not exists public.ordenes_compra (
  numero_orden varchar(30) primary key,
  fecha_creacion timestamptz not null,
  estado varchar(60) not null,
  subtotal numeric(10, 2) not null,
  impuesto_iva numeric(10, 2) not null,
  tarifa_envio numeric(6, 2) not null,
  total numeric(10, 2) not null,
  metodo_pago varchar(10) not null,
  metodo_entrega varchar(10) not null,
  paso_tracking smallint not null
);

create table if not exists public.items_orden (
  numero_orden varchar(30) not null,
  sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad smallint not null,
  precio_unitario numeric(10, 2) not null,
  subtotal numeric(10, 2),
  primary key (numero_orden, sku, grado)
);

create table if not exists public.eventos_tracking (
  evento_id bigint primary key,
  numero_orden varchar(30) not null,
  paso smallint not null,
  descripcion varchar(200) not null,
  creado_en timestamptz not null
);

create table if not exists public.movimientos_stock (
  movimiento_id bigint primary key,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  tipo varchar(15) not null,
  cantidad integer not null,
  stock_resultante integer not null,
  referencia varchar(40),
  nota varchar(200),
  creado_en timestamptz not null
);

create table if not exists public.reposiciones (
  reposicion_id bigint primary key,
  producto_sku varchar(60) not null,
  grado varchar(10) not null,
  cantidad integer not null,
  estado varchar(10) not null,
  fecha_pedido timestamptz not null,
  fecha_llegada timestamptz not null,
  recibida_en timestamptz
);


alter table public.ordenes_compra add column if not exists cliente_ref varchar(32);
create index if not exists ordenes_compra_cliente_ref_idx on public.ordenes_compra (cliente_ref);

create table if not exists replica.sincronizaciones (
  sincronizacion_id   bigserial primary key,
  iniciada_en         timestamptz not null default clock_timestamp(),
  terminada_en        timestamptz,
  filas_cambiadas     integer not null default 0,
  estado              varchar(10) not null default 'EN_CURSO',
  modo                varchar(12) not null default 'COMPLETA',
  detalle             jsonb not null default '{}'::jsonb,
  seq_hasta           bigint,
  retraso_segundos    numeric(10, 1),
  ultima_venta_origen timestamptz
);

create table if not exists replica.punto_control (
  id              boolean primary key default true check (id),
  seq             bigint not null default 0,
  inicializado_en timestamptz,
  aplicado_en     timestamptz,
  revisado_en     timestamptz
);
insert into replica.punto_control (id) values (true) on conflict (id) do nothing;

create table if not exists replica.verificaciones (
  verificacion_id  bigserial primary key,
  en               timestamptz not null default clock_timestamp(),
  tablas_revisadas smallint not null,
  diferencias      smallint not null,
  reparadas        text[] not null default '{}',
  detalle          jsonb not null,
  milisegundos     integer
);

create or replace function replica.tablas()
returns text[] language sql immutable set search_path = '' as $$
  select array['categorias_producto', 'sets_expansiones', 'productos', 'detalles_cartas', 'detalles_sellados',
               'certificaciones_psa', 'historial_precios', 'ordenes_compra', 'items_orden', 'eventos_tracking',
               'movimientos_stock', 'reposiciones'];
$$;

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

do $$
declare v_tabla text;
begin
  foreach v_tabla in array replica.tablas() loop
    execute format('create foreign table if not exists origen.%I (%s) server nodo_principal options (schema_name %L, table_name %L)',
                   v_tabla,
                   (select string_agg(format('%I %s', a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod)), ', ' order by a.attnum)
                      from pg_catalog.pg_attribute a
                     where a.attrelid = ('public.' || v_tabla)::regclass and a.attnum > 0 and not a.attisdropped),
                   'replicacion', 'v_' || v_tabla);
  end loop;
end $$;

create foreign table if not exists origen.cambios (
  seq   bigint not null,
  tabla text not null,
  op    char(1) not null,
  clave jsonb not null,
  fila  jsonb,
  en    timestamptz not null
) server nodo_principal options (schema_name 'replicacion', table_name 'cambios');

create foreign table if not exists origen.huellas (
  tabla  text not null,
  filas  bigint,
  huella text
) server nodo_principal options (schema_name 'replicacion', table_name 'huellas');

create or replace function replica._solo_lectura()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('replica.aplicando', true), '') <> 'si' then
    raise exception 'REPLICA_SOLO_LECTURA' using hint = 'La réplica solo cambia por replicación desde el nodo principal.';
  end if;
  return null;
end $$;

do $$
declare v_tabla text;
begin
  foreach v_tabla in array replica.tablas() loop
    execute format('drop trigger if exists solo_lectura on public.%I', v_tabla);
    execute format('create trigger solo_lectura before insert or update or delete or truncate on public.%I
                      for each statement execute function replica._solo_lectura()', v_tabla);
  end loop;
end $$;

create or replace function replica.sincronizar_tabla(p_tabla text)
returns integer language plpgsql set search_path = '' as $$
declare
  v_columnas text[] := replica._columnas(p_tabla);
  v_clave    text[] := replica._clave(p_tabla);
  v_union    text;
  v_cambio   text;
  v_asignar  text;
  v_filas    integer;
begin
  select string_agg(format('d.%s = s.%s', c, c), ' and ') into v_union from unnest(v_clave) c;
  select format('(%s) is distinct from (%s)', string_agg('d.' || c, ', '), string_agg('s.' || c, ', ')),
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
  v_id      bigint;
  v_tabla   text;
  v_filas   integer;
  v_total   integer := 0;
  v_detalle jsonb := '{}'::jsonb;
begin
  perform set_config('replica.aplicando', 'si', true);
  insert into replica.sincronizaciones (modo) values ('COMPLETA') returning sincronizacion_id into v_id;
  begin
    foreach v_tabla in array replica.tablas() loop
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

create or replace function replica.inicializar()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_seq       bigint;
  v_resultado jsonb;
begin
  select coalesce(max(c.seq), 0) into v_seq from origen.cambios c;
  v_resultado := replica.sincronizar();
  if v_resultado ? 'error' then return v_resultado; end if;
  update replica.punto_control set seq = v_seq, inicializado_en = now(), aplicado_en = now(), revisado_en = now();
  return v_resultado || jsonb_build_object('punto_control', v_seq);
end $$;

create or replace function replica._sql_aplicar(p_tabla text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'upsert', format('insert into public.%1$I select * from jsonb_populate_record(null::public.%1$I, $1) on conflict (%2$s) do update set %3$s',
                     p_tabla,
                     array_to_string(replica._clave(p_tabla), ', '),
                     (select string_agg(format('%s = excluded.%s', c, c), ', ')
                        from unnest(replica._columnas(p_tabla)) c
                       where c <> all (replica._clave(p_tabla)))),
    'borrar', format('delete from public.%1$I d using jsonb_populate_record(null::public.%1$I, $1) k where %2$s',
                     p_tabla,
                     (select string_agg(format('d.%s = k.%s', c, c), ' and ') from unnest(replica._clave(p_tabla)) c)));
$$;

create or replace function replica._necesita_copia_completa(p_punto bigint)
returns boolean language sql stable set search_path = '' as $$
  select (select p.inicializado_en from replica.punto_control p) is null
      or p_punto < coalesce((select min(c.seq) from origen.cambios c), p_punto + 1) - 1;
$$;

create or replace function replica.aplicar_cambios(p_lote integer default 500, p_lotes_maximos integer default 20)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_inicio   timestamptz := clock_timestamp();
  v_limite   timestamptz := now() - interval '5 seconds';
  v_punto    bigint;
  v_desde    bigint;
  v_cambio   record;
  v_en_curso bigint;
  v_sql      jsonb := '{}'::jsonb;
  v_detalle  jsonb := '{}'::jsonb;
  v_total    integer := 0;
  v_lote     integer;
  v_lotes    integer := 0;
  v_ultimo   timestamptz;
  v_id       bigint;
begin
  perform set_config('replica.aplicando', 'si', true);
  select seq into v_punto from replica.punto_control;
  v_desde := v_punto;
  begin
    if replica._necesita_copia_completa(v_punto) then
      return jsonb_build_object('copia_completa', replica.inicializar());
    end if;
    loop
      v_lote := 0;
      for v_cambio in
        select c.seq, c.tabla, c.op, c.clave, c.fila, c.en
          from origen.cambios c
         where c.seq > v_punto and c.en < v_limite
         order by c.seq
         limit p_lote
      loop
        v_en_curso := v_cambio.seq;
        if not v_sql ? v_cambio.tabla then
          v_sql := v_sql || jsonb_build_object(v_cambio.tabla, replica._sql_aplicar(v_cambio.tabla));
        end if;
        if v_cambio.op = 'D' then
          execute v_sql -> v_cambio.tabla ->> 'borrar' using v_cambio.clave;
        else
          execute v_sql -> v_cambio.tabla ->> 'upsert' using v_cambio.fila;
        end if;
        v_detalle := jsonb_set(v_detalle, array[v_cambio.tabla], to_jsonb(coalesce((v_detalle ->> v_cambio.tabla)::integer, 0) + 1));
        v_punto := v_cambio.seq;
        v_ultimo := v_cambio.en;
        v_lote := v_lote + 1;
      end loop;
      v_total := v_total + v_lote;
      v_lotes := v_lotes + 1;
      exit when v_lote < p_lote or v_lotes >= p_lotes_maximos;
    end loop;
  exception when others then
    insert into replica.sincronizaciones (iniciada_en, terminada_en, estado, modo, detalle, seq_hasta)
    values (v_inicio, clock_timestamp(), 'ERROR', 'INCREMENTAL', jsonb_build_object('error', sqlerrm, 'seq', v_en_curso), v_desde);
    return jsonb_build_object('error', sqlerrm, 'seq', v_en_curso);
  end;

  update replica.punto_control
     set seq = v_punto, revisado_en = now(), aplicado_en = case when v_total > 0 then now() else aplicado_en end;

  if v_total > 0 or (select s.estado from replica.sincronizaciones s order by s.iniciada_en desc limit 1) = 'ERROR' then
    insert into replica.sincronizaciones (iniciada_en, terminada_en, filas_cambiadas, estado, modo, detalle, seq_hasta, retraso_segundos,
                                          ultima_venta_origen)
    values (v_inicio, clock_timestamp(), v_total, 'OK', 'INCREMENTAL', v_detalle || jsonb_build_object('desde_seq', v_desde), v_punto,
            round(extract(epoch from clock_timestamp() - v_ultimo)::numeric, 1),
            (select max(fecha_creacion) from public.ordenes_compra))
    returning sincronizacion_id into v_id;
  end if;
  return jsonb_build_object('aplicados', v_total, 'desde_seq', v_desde, 'hasta_seq', v_punto, 'sincronizacion', v_id,
                            'milisegundos', round(extract(epoch from clock_timestamp() - v_inicio) * 1000));
end $$;

create or replace function replica.huella_de(p_tabla text)
returns table (filas bigint, huella text)
language plpgsql stable set search_path = '' set timezone = 'UTC' as $$
declare v_clave text;
begin
  select string_agg(format('%L, t.%s', c, c), ', ') into v_clave from unnest(replica._clave(p_tabla)) c;
  return query execute format(
    'select count(*), md5(coalesce(string_agg(to_jsonb(t)::text, ''|'' order by jsonb_build_object(%2$s)::text), ''''))
       from public.%1$I t',
    p_tabla, v_clave);
end $$;

create or replace function replica.resincronizar(p_tabla text)
returns integer language plpgsql set search_path = '' as $$
declare
  v_inicio timestamptz := clock_timestamp();
  v_filas  integer;
begin
  if p_tabla <> all (replica.tablas()) then raise exception 'TABLA_NO_REPLICADA'; end if;
  perform set_config('replica.aplicando', 'si', true);
  v_filas := replica.sincronizar_tabla(p_tabla);
  insert into replica.sincronizaciones (iniciada_en, terminada_en, filas_cambiadas, estado, modo, detalle)
  values (v_inicio, clock_timestamp(), v_filas, 'OK', 'REPARACION', jsonb_build_object(p_tabla, v_filas));
  return v_filas;
end $$;

create or replace function replica.verificar(p_reparar boolean default true)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_inicio     timestamptz := clock_timestamp();
  v_origen     record;
  v_local      record;
  v_detalle    jsonb := '{}'::jsonb;
  v_diferentes text[] := '{}';
  v_reparadas  text[] := '{}';
  v_tabla      text;
  v_id         bigint;
begin
  perform replica.aplicar_cambios();
  for v_origen in select h.tabla, h.filas, h.huella from origen.huellas h loop
    select * into v_local from replica.huella_de(v_origen.tabla);
    v_detalle := v_detalle || jsonb_build_object(v_origen.tabla, jsonb_build_object(
                   'filas_principal', v_origen.filas, 'filas_replica', v_local.filas,
                   'igual', v_origen.huella = v_local.huella));
    if v_origen.huella <> v_local.huella then v_diferentes := v_diferentes || v_origen.tabla; end if;
  end loop;

  if p_reparar then
    foreach v_tabla in array v_diferentes loop
      perform replica.resincronizar(v_tabla);
      v_reparadas := v_reparadas || v_tabla;
      v_detalle := jsonb_set(v_detalle, array[v_tabla, 'reparada'], 'true'::jsonb);
    end loop;
  end if;

  insert into replica.verificaciones (en, tablas_revisadas, diferencias, reparadas, detalle, milisegundos)
  values (v_inicio, (select count(*) from jsonb_object_keys(v_detalle)), cardinality(v_diferentes), v_reparadas, v_detalle,
          round(extract(epoch from clock_timestamp() - v_inicio) * 1000))
  returning verificacion_id into v_id;
  return jsonb_build_object('verificacion', v_id, 'tablas', (select count(*) from jsonb_object_keys(v_detalle)),
                            'diferencias', v_diferentes, 'reparadas', v_reparadas);
end $$;

create or replace procedure replica.seguir(p_minutos integer default 5, p_cada_segundos integer default 10)
language plpgsql as $$
declare
  v_fin       timestamptz := clock_timestamp() + make_interval(mins => p_minutos);
  v_resultado jsonb;
begin
  raise notice 'Replicando desde Oregón durante % minutos, cada % segundos', p_minutos, p_cada_segundos;
  while clock_timestamp() < v_fin loop
    v_resultado := replica.aplicar_cambios();
    if v_resultado ? 'error' or v_resultado ? 'copia_completa' or (v_resultado ->> 'aplicados')::integer > 0 then
      raise notice '% %', to_char(clock_timestamp(), 'HH24:MI:SS'), v_resultado;
    end if;
    commit;
    perform pg_catalog.pg_sleep(p_cada_segundos);
  end loop;
  raise notice 'Fin: la réplica quedó en el cambio #%', (select p.seq from replica.punto_control p);
end $$;

drop view if exists replica.estado;
create view replica.estado as
select s.sincronizacion_id, s.modo, s.iniciada_en, s.terminada_en, s.estado, s.filas_cambiadas, s.seq_hasta, s.retraso_segundos, s.detalle,
       round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000) as milisegundos
  from replica.sincronizaciones s
 order by s.sincronizacion_id desc
 limit 20;
