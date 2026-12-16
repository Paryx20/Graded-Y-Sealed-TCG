create extension if not exists postgres_fdw;

create schema if not exists dw;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_foreign_server where srvname = 'nodo_principal') then
    create server nodo_principal foreign data wrapper postgres_fdw
      options (host 'aws-1-us-west-2.pooler.supabase.com', port '5432', dbname 'postgres', sslmode 'require',
               fetch_size '5000', use_remote_estimate 'true');
  end if;
  if not exists (select 1 from pg_catalog.pg_foreign_server where srvname = 'nodo_archivo') then
    create server nodo_archivo foreign data wrapper postgres_fdw
      options (host 'aws-0-sa-east-1.pooler.supabase.com', port '5432', dbname 'postgres', sslmode 'require',
               fetch_size '5000', use_remote_estimate 'true');
  end if;
end $$;

create table if not exists dw.fact_ventas (
  venta_id        bigint not null,
  numero_orden    varchar(40) not null,
  fecha           date not null,
  tiempo_id       integer not null,
  producto_sku    varchar(80) not null,
  grado           varchar(10) not null,
  ciudad          varchar(60) not null,
  region          varchar(20) not null,
  metodo_entrega  varchar(20) not null,
  metodo_pago     varchar(20) not null,
  cantidad        smallint not null,
  precio_unitario numeric(12, 2) not null,
  subtotal        numeric(12, 2) not null,
  cancelada       boolean not null default false,
  origen          varchar(10) not null
) partition by range (fecha);

create table if not exists dw.fact_ventas_2023 partition of dw.fact_ventas
  for values from ('2023-01-01') to ('2024-01-01');
create unique index if not exists fact_ventas_2023_venta_idx on dw.fact_ventas_2023 (venta_id);
create index if not exists fact_ventas_2023_region_idx on dw.fact_ventas_2023 (region);

create foreign table if not exists dw.fact_ventas_2024 partition of dw.fact_ventas
  for values from ('2024-01-01') to ('2025-01-01')
  server nodo_archivo options (schema_name 'dw', table_name 'fact_ventas_2024');

create foreign table if not exists dw.fact_ventas_2025 partition of dw.fact_ventas
  for values from ('2025-01-01') to ('2026-01-01')
  server nodo_archivo options (schema_name 'dw', table_name 'fact_ventas_2025');

create foreign table if not exists dw.fact_ventas_2026 partition of dw.fact_ventas
  for values from ('2026-01-01') to ('2027-01-01')
  server nodo_principal options (schema_name 'dw', table_name 'fact_ventas_2026');

create foreign table if not exists dw.fact_ventas_2027 partition of dw.fact_ventas
  for values from ('2027-01-01') to ('2028-01-01')
  server nodo_principal options (schema_name 'dw', table_name 'fact_ventas_2027');

create or replace function dw.cargar_2023()
returns jsonb language plpgsql set search_path = '' as $$
declare v_filas integer;
begin
  truncate dw.fact_ventas_2023;
  insert into dw.fact_ventas_2023 (venta_id, numero_orden, fecha, tiempo_id, producto_sku, grado, ciudad, region,
                                   metodo_entrega, metodo_pago, cantidad, precio_unitario, subtotal, cancelada, origen)
  select 20230000000 + row_number() over (order by v.venta_id),
         replace(v.numero_orden, '24-', '23-'),
         (v.fecha - interval '1 year')::date,
         to_char(v.fecha - interval '1 year', 'YYYYMMDD')::integer,
         v.producto_sku, v.grado, v.ciudad, v.region, v.metodo_entrega, v.metodo_pago, v.cantidad,
         round(v.precio_unitario * 0.9, 2),
         round(v.precio_unitario * 0.9, 2) * v.cantidad,
         v.cancelada, 'SINTETICO'
    from dw.fact_ventas_2024 v;
  get diagnostics v_filas = row_count;
  analyze dw.fact_ventas_2023;
  return jsonb_build_object('filas_2023', v_filas, 'tomadas_de', 'dw.fact_ventas_2024 en São Paulo');
end $$;

create or replace view dw.mapa_fragmentos as
select c.relname as fragmento,
       pg_catalog.pg_get_expr(c.relpartbound, c.oid) as rango,
       case when s.srvname is null then 'Esta computadora (pgAdmin)'
            when s.srvname = 'nodo_principal' then 'Oregón (Supabase principal)'
            else 'São Paulo (Supabase archivo)' end as nodo,
       coalesce((select o.v from unnest(s.srvoptions) x, lateral (select substr(x, 6) as v) o where x like 'host=%'), 'localhost') as servidor,
       case when s.srvname is null then 'Tabla local' else 'Tabla foránea (postgres_fdw)' end as tipo
  from pg_catalog.pg_inherits i
  join pg_catalog.pg_class c on c.oid = i.inhrelid
  left join pg_catalog.pg_foreign_table ft on ft.ftrelid = c.oid
  left join pg_catalog.pg_foreign_server s on s.oid = ft.ftserver
 where i.inhparent = 'dw.fact_ventas'::regclass
 order by c.relname;
