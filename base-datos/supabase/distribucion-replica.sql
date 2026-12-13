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
