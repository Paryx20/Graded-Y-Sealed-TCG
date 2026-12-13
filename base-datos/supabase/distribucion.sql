create extension if not exists postgres_fdw with schema extensions;
create extension if not exists dblink with schema extensions;

create server if not exists nodo_replica foreign data wrapper postgres_fdw
  options (host 'aws-0-sa-east-1.pooler.supabase.com', port '5432', dbname 'postgres',
           fetch_size '5000', batch_size '1000', use_remote_estimate 'true');

create user mapping if not exists for postgres server nodo_replica
  options (user 'distribuidor.ihniatltljigvbmjccjr', password 'CONTRASEÑA_DEL_DISTRIBUIDOR');

create or replace function dw._crear_fragmento_remoto(p_anio integer)
returns text language plpgsql set search_path = '' as $$
declare v_tabla text := format('fact_ventas_%s', p_anio);
begin
  perform t.tabla from extensions.dblink('nodo_replica', format('select dw.crear_archivo(%s)', p_anio)) as t(tabla text);
  execute format($t$
    create foreign table if not exists dw.%1$I (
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
      cantidad smallint not null,
      precio_unitario numeric(12, 2) not null,
      subtotal numeric(12, 2) not null,
      cancelada boolean not null,
      origen varchar(10) not null
    ) server nodo_replica options (schema_name 'dw', table_name %1$L)$t$, v_tabla);
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = ('dw.' || v_tabla)::regclass and conname = 'fact_ventas_cantidad_check') then
    execute format('alter foreign table dw.%I add constraint fact_ventas_cantidad_check check (cantidad > 0)', v_tabla);
    execute format($c$alter foreign table dw.%I add constraint fact_ventas_origen_check check (origen in ('REAL', 'SINTETICO'))$c$, v_tabla);
  end if;
  execute format('revoke all on dw.%I from public, anon, authenticated', v_tabla);
  return 'dw.' || v_tabla;
end $$;

create or replace function dw.archivar_anio(p_anio integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_tabla    text := format('fact_ventas_%s', p_anio);
  v_temporal text := format('fact_ventas_%s_por_archivar', p_anio);
  v_tipo     "char";
  v_filas    bigint;
  v_remotas  bigint;
  v_inicio   timestamptz := clock_timestamp();
begin
  if p_anio >= extract(year from now())::integer then raise exception 'ANIO_NO_CERRADO'; end if;
  select c.relkind into v_tipo from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'dw' and c.relname = v_tabla;
  if v_tipo is null then raise exception 'ANIO_SIN_DATOS'; end if;
  if v_tipo = 'f' then raise exception 'ANIO_YA_ARCHIVADO'; end if;

  execute format('alter table dw.fact_ventas detach partition dw.%I', v_tabla);
  execute format('alter table dw.%I rename to %I', v_tabla, v_temporal);
  perform dw._crear_fragmento_remoto(p_anio);
  execute format('select count(*) from dw.%I', v_temporal) into v_filas;
  execute format('insert into dw.%I select * from dw.%I', v_tabla, v_temporal);
  execute format('select count(*) from dw.%I', v_tabla) into v_remotas;
  if v_remotas <> v_filas then raise exception 'ARCHIVO_INCOMPLETO: % de % filas', v_remotas, v_filas; end if;
  execute format('alter table dw.fact_ventas attach partition dw.%I for values from (%L) to (%L)',
                 v_tabla, make_date(p_anio, 1, 1), make_date(p_anio + 1, 1, 1));
  execute format('drop table dw.%I cascade', v_temporal);
  return jsonb_build_object('anio', p_anio, 'filas_movidas', v_filas, 'nodo', 'réplica (São Paulo)',
                            'milisegundos', round(extract(epoch from clock_timestamp() - v_inicio) * 1000));
end $$;

do $$
begin
  if to_regclass('dw.fact_ventas_historico') is not null then
    execute 'alter table dw.fact_ventas detach partition dw.fact_ventas_historico';
    execute 'drop foreign table dw.fact_ventas_historico';
  end if;
end $$;

select dw._crear_fragmento_remoto(2024);
select dw._crear_fragmento_remoto(2025);

do $$
declare v_anio integer;
begin
  foreach v_anio in array array[2024, 2025] loop
    if not exists (select 1 from pg_catalog.pg_inherits where inhrelid = format('dw.fact_ventas_%s', v_anio)::regclass) then
      execute format('alter table dw.fact_ventas attach partition dw.%I for values from (%L) to (%L)',
                     format('fact_ventas_%s', v_anio), make_date(v_anio, 1, 1), make_date(v_anio + 1, 1, 1));
    end if;
  end loop;
end $$;

create foreign table if not exists dw.sincronizaciones_replica (
  sincronizacion_id bigint not null,
  iniciada_en timestamptz not null,
  terminada_en timestamptz,
  filas_cambiadas integer not null,
  estado varchar(10) not null,
  detalle jsonb not null
) server nodo_replica options (schema_name 'replica', table_name 'sincronizaciones');
alter foreign table dw.sincronizaciones_replica add column if not exists modo varchar(12);
alter foreign table dw.sincronizaciones_replica add column if not exists seq_hasta bigint;
alter foreign table dw.sincronizaciones_replica add column if not exists retraso_segundos numeric(10, 1);

create foreign table if not exists dw.verificaciones_replica (
  verificacion_id  bigint not null,
  en               timestamptz not null,
  tablas_revisadas smallint not null,
  diferencias      smallint not null,
  reparadas        text[] not null,
  detalle          jsonb not null,
  milisegundos     integer
) server nodo_replica options (schema_name 'replica', table_name 'verificaciones');

revoke all on dw.sincronizaciones_replica, dw.verificaciones_replica from public, anon, authenticated;
revoke all on function dw._crear_fragmento_remoto(integer) from public, anon, authenticated;
revoke all on function dw.archivar_anio(integer) from public, anon, authenticated;

select dw.generar_ventas('dw.fact_ventas_2024'::regclass, '2024-01-01', '2024-12-31', 30000, 'H24')
 where not exists (select 1 from dw.fact_ventas_2024 limit 1);
select dw.generar_ventas('dw.fact_ventas_2025'::regclass, '2025-01-01', '2025-12-31', 30000, 'H25')
 where not exists (select 1 from dw.fact_ventas_2025 limit 1);
select dw.cargar_dw();
