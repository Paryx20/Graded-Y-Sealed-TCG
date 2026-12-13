create schema if not exists dw;
revoke all on schema dw from public, anon, authenticated;

create or replace function dw.crear_archivo(p_anio integer)
returns text language plpgsql security definer set search_path = '' as $$
declare v_tabla text := format('fact_ventas_%s', p_anio);
begin
  if p_anio < 2020 or p_anio >= extract(year from now())::integer then raise exception 'ANIO_NO_CERRADO'; end if;
  execute format($t$
    create table if not exists dw.%1$I (
      venta_id bigint not null,
      numero_orden varchar(40) not null,
      fecha date not null check (fecha >= %2$L and fecha < %3$L),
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
    )$t$, v_tabla, make_date(p_anio, 1, 1), make_date(p_anio + 1, 1, 1));
  execute format('create index if not exists %I on dw.%I (fecha)', v_tabla || '_fecha_idx', v_tabla);
  execute format('create index if not exists %I on dw.%I (region)', v_tabla || '_region_idx', v_tabla);
  execute format('alter table dw.%I enable row level security', v_tabla);
  execute format('revoke all on dw.%I from public, anon, authenticated', v_tabla);
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'distribuidor') then
    execute format('grant select, insert, delete on dw.%I to distribuidor', v_tabla);
    execute format('drop policy if exists distribuidor_archivo on dw.%I', v_tabla);
    execute format('create policy distribuidor_archivo on dw.%I for all to distribuidor using (true) with check (true)', v_tabla);
  end if;
  return 'dw.' || v_tabla;
end $$;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'distribuidor') then
    create role distribuidor nologin;
  end if;
end $$;

select dw.crear_archivo(2024);
select dw.crear_archivo(2025);

do $$
begin
  if to_regclass('dw.fact_ventas_historico') is not null then
    insert into dw.fact_ventas_2024 select * from dw.fact_ventas_historico where fecha < '2025-01-01'
      and not exists (select 1 from dw.fact_ventas_2024 limit 1);
    insert into dw.fact_ventas_2025 select * from dw.fact_ventas_historico where fecha >= '2025-01-01'
      and not exists (select 1 from dw.fact_ventas_2025 limit 1);
  end if;
end $$;

revoke all on function dw.crear_archivo(integer) from public, anon, authenticated;
grant usage on schema dw to distribuidor;
grant execute on function dw.crear_archivo(integer) to distribuidor;
grant select, insert, delete on all tables in schema dw to distribuidor;

alter table public.ordenes_compra add column if not exists cliente_ref varchar(32);
create index if not exists ordenes_compra_cliente_ref_idx on public.ordenes_compra (cliente_ref);

do $$
declare v_tabla text;
begin
  foreach v_tabla in array array['categorias_producto', 'sets_expansiones', 'productos', 'detalles_cartas', 'detalles_sellados',
                                 'certificaciones_psa', 'historial_precios', 'ordenes_compra', 'items_orden', 'eventos_tracking',
                                 'movimientos_stock', 'reposiciones'] loop
    execute format('alter foreign table origen.%I options (set schema_name %L, set table_name %L)', v_tabla, 'replicacion', 'v_' || v_tabla);
  end loop;
end $$;

alter foreign table origen.ordenes_compra add column if not exists cliente_ref varchar(32);

create foreign table if not exists origen.cambios (
  seq   bigint not null,
  tabla text not null,
  op    char(1) not null,
  clave jsonb not null,
  fila  jsonb,
  en    timestamptz not null
) server nodo_principal options (schema_name 'replicacion', table_name 'cambios');

create foreign table if not exists origen.confirmaciones (
  nodo          text not null,
  seq           bigint not null,
  confirmado_en timestamptz,
  verificado_en timestamptz
) server nodo_principal options (schema_name 'replicacion', table_name 'confirmaciones');

create foreign table if not exists origen.huellas (
  tabla  text not null,
  filas  bigint,
  huella text
) server nodo_principal options (schema_name 'replicacion', table_name 'huellas');

alter table replica.sincronizaciones add column if not exists modo varchar(12) not null default 'COMPLETA';
alter table replica.sincronizaciones add column if not exists seq_hasta bigint;
alter table replica.sincronizaciones add column if not exists retraso_segundos numeric(10, 1);

create table if not exists replica.punto_control (
  id            boolean primary key default true check (id),
  seq           bigint not null default 0,
  aplicado_en   timestamptz,
  revisado_en   timestamptz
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

alter table replica.punto_control enable row level security;
alter table replica.verificaciones enable row level security;

create or replace function replica.tablas()
returns text[] language sql immutable set search_path = '' as $$
  select array['categorias_producto', 'sets_expansiones', 'productos', 'detalles_cartas', 'detalles_sellados',
               'certificaciones_psa', 'historial_precios', 'ordenes_compra', 'items_orden', 'eventos_tracking',
               'movimientos_stock', 'reposiciones'];
$$;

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
  update origen.confirmaciones set seq = v_punto, confirmado_en = now() where nodo = 'replica_sao_paulo';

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
  update origen.confirmaciones set verificado_en = now() where nodo = 'replica_sao_paulo';
  return jsonb_build_object('verificacion', v_id, 'tablas', (select count(*) from jsonb_object_keys(v_detalle)),
                            'diferencias', v_diferentes, 'reparadas', v_reparadas);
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

drop view if exists replica.estado;
create view replica.estado as
select s.sincronizacion_id, s.modo, s.iniciada_en, s.terminada_en, s.estado, s.filas_cambiadas, s.seq_hasta, s.retraso_segundos, s.detalle,
       round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000) as milisegundos
  from replica.sincronizaciones s
 order by s.sincronizacion_id desc
 limit 20;

revoke all on all functions in schema replica from public, anon, authenticated;
revoke all on all tables in schema replica, origen from public, anon, authenticated;
grant usage on schema replica to distribuidor;
grant select on replica.sincronizaciones, replica.verificaciones to distribuidor;
drop policy if exists distribuidor_lee on replica.sincronizaciones;
create policy distribuidor_lee on replica.sincronizaciones for select to distribuidor using (true);
drop policy if exists distribuidor_lee on replica.verificaciones;
create policy distribuidor_lee on replica.verificaciones for select to distribuidor using (true);

select cron.unschedule(jobid) from cron.job where jobname in ('sincronizar_replica_cada_minuto', 'aplicar_cambios_cada_minuto', 'verificar_replica_cada_10_minutos');
select cron.schedule('aplicar_cambios_cada_minuto', '* * * * *', 'select replica.aplicar_cambios()');
select cron.schedule('verificar_replica_cada_10_minutos', '*/10 * * * *', 'select replica.verificar()');

select replica.sincronizar();
select replica.verificar();
