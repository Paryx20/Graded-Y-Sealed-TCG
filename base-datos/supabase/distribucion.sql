create extension if not exists postgres_fdw with schema extensions;

create server if not exists nodo_replica foreign data wrapper postgres_fdw
  options (host 'aws-0-sa-east-1.pooler.supabase.com', port '5432', dbname 'postgres',
           fetch_size '5000', batch_size '1000', use_remote_estimate 'true');

create user mapping for postgres server nodo_replica
  options (user 'postgres.ihniatltljigvbmjccjr', password 'CONTRASEÑA_DE_LA_REPLICA');

create foreign table if not exists dw.fact_ventas_historico (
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
) server nodo_replica options (schema_name 'dw', table_name 'fact_ventas_historico');

alter foreign table dw.fact_ventas_historico add constraint fact_ventas_cantidad_check check (cantidad > 0);
alter foreign table dw.fact_ventas_historico add constraint fact_ventas_origen_check check (origen in ('REAL', 'SINTETICO'));

alter table dw.fact_ventas attach partition dw.fact_ventas_historico
  for values from ('2024-01-01') to ('2026-01-01');

create foreign table if not exists dw.sincronizaciones_replica (
  sincronizacion_id bigint not null,
  iniciada_en timestamptz not null,
  terminada_en timestamptz,
  filas_cambiadas integer not null,
  estado varchar(10) not null,
  detalle jsonb not null
) server nodo_replica options (schema_name 'replica', table_name 'sincronizaciones');
revoke all on dw.sincronizaciones_replica from public, anon, authenticated;

select dw.generar_ventas('dw.fact_ventas_historico'::regclass, '2024-01-01', '2025-12-31', 60000, 'HIS');
select dw.cargar_dw();

explain (verbose, costs off)
select region, sum(subtotal) from dw.fact_ventas where fecha >= '2025-06-01' group by region;
