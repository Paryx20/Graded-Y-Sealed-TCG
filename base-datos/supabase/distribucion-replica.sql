create schema if not exists dw;
revoke all on schema dw from public, anon, authenticated;

create table if not exists dw.fact_ventas_historico (
  venta_id bigint not null,
  numero_orden varchar(40) not null,
  fecha date not null check (fecha >= '2024-01-01' and fecha < '2026-01-01'),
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
);

create index if not exists fact_ventas_historico_fecha_idx on dw.fact_ventas_historico (fecha);
create index if not exists fact_ventas_historico_region_idx on dw.fact_ventas_historico (region);
alter table dw.fact_ventas_historico enable row level security;
