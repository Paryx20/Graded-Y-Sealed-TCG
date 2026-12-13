create schema if not exists replicacion;
revoke all on schema replicacion from public, anon, authenticated;

create table if not exists replicacion.tablas (
  tabla    text primary key,
  clave    text[] not null,
  columnas text[] not null,
  orden    smallint not null unique
);

insert into replicacion.tablas (tabla, clave, columnas, orden) values
  ('categorias_producto', '{slug_categoria}', '{slug_categoria,nombre_categoria,descripcion,orden}', 1),
  ('sets_expansiones', '{codigo_set}', '{codigo_set,nombre_set,era,anio_lanzamiento}', 2),
  ('productos', '{sku}', '{sku,nombre,tipo_discriminador,slug_categoria,codigo_set,descripcion,imagen_url,rendimiento_anual,origen,activo,creado_en}', 3),
  ('detalles_cartas', '{producto_sku}', '{producto_sku,numero_carta,rareza,tipo_energia}', 4),
  ('detalles_sellados', '{producto_sku}', '{producto_sku,gramaje_gramos,cantidad_sobres_interior,tiene_celofan,es_pesado_verificado,estado_sellado}', 5),
  ('certificaciones_psa', '{producto_sku,grado}', '{producto_sku,grado,numero_certificacion,precio,stock_disponible,stock_minimo,cantidad_reposicion}', 6),
  ('historial_precios', '{producto_sku,grado,mes}', '{producto_sku,grado,mes,precio_usd}', 7),
  ('ordenes_compra', '{numero_orden}', '{numero_orden,fecha_creacion,estado,subtotal,impuesto_iva,tarifa_envio,total,metodo_pago,metodo_entrega,paso_tracking}', 8),
  ('items_orden', '{numero_orden,sku,grado}', '{numero_orden,sku,grado,cantidad,precio_unitario,subtotal}', 9),
  ('eventos_tracking', '{evento_id}', '{evento_id,numero_orden,paso,descripcion,creado_en}', 10),
  ('movimientos_stock', '{movimiento_id}', '{movimiento_id,producto_sku,grado,tipo,cantidad,stock_resultante,referencia,nota,creado_en}', 11),
  ('reposiciones', '{reposicion_id}', '{reposicion_id,producto_sku,grado,cantidad,estado,fecha_pedido,fecha_llegada,recibida_en}', 12)
on conflict (tabla) do update set clave = excluded.clave, columnas = excluded.columnas, orden = excluded.orden;

create table if not exists replicacion.cambios (
  seq   bigserial primary key,
  tabla text not null references replicacion.tablas (tabla),
  op    char(1) not null check (op in ('I', 'U', 'D')),
  clave jsonb not null,
  fila  jsonb,
  en    timestamptz not null default clock_timestamp()
);
create index if not exists cambios_en_idx on replicacion.cambios (en);

create table if not exists replicacion.confirmaciones (
  nodo          text primary key,
  seq           bigint not null default 0,
  confirmado_en timestamptz,
  verificado_en timestamptz
);
insert into replicacion.confirmaciones (nodo) values ('replica_sao_paulo') on conflict (nodo) do nothing;

alter table replicacion.tablas enable row level security;
alter table replicacion.cambios enable row level security;
alter table replicacion.confirmaciones enable row level security;

create or replace function replicacion._clave_de(p_tabla text, p_registro jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_object_agg(k, p_registro -> k)
    from replicacion.tablas t, unnest(t.clave) k
   where t.tabla = p_tabla;
$$;

create or replace function replicacion.cliente_ref(p_usuario_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(seguridad.huella('cliente:' || p_usuario_id::text), 32);
$$;

create or replace function replicacion._fila(p_tabla text, p_registro jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(k, p_registro -> k)
         || case when p_tabla = 'ordenes_compra'
                 then jsonb_build_object('cliente_ref', replicacion.cliente_ref((p_registro ->> 'usuario_id')::uuid))
                 else '{}'::jsonb end
    from replicacion.tablas t, unnest(t.columnas) k
   where t.tabla = p_tabla;
$$;

create or replace function replicacion._capturar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_nuevo jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_viejo jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_fila  jsonb;
begin
  if tg_op = 'DELETE' then
    insert into replicacion.cambios (tabla, op, clave) values (tg_table_name, 'D', replicacion._clave_de(tg_table_name, v_viejo));
    return null;
  end if;
  v_fila := replicacion._fila(tg_table_name, v_nuevo);
  if tg_op = 'UPDATE' then
    if v_fila = replicacion._fila(tg_table_name, v_viejo) then return null; end if;
    if replicacion._clave_de(tg_table_name, v_viejo) <> replicacion._clave_de(tg_table_name, v_nuevo) then
      insert into replicacion.cambios (tabla, op, clave) values (tg_table_name, 'D', replicacion._clave_de(tg_table_name, v_viejo));
    end if;
  end if;
  insert into replicacion.cambios (tabla, op, clave, fila)
  values (tg_table_name, left(tg_op, 1), replicacion._clave_de(tg_table_name, v_nuevo), v_fila);
  return null;
end $$;

do $$
declare v_tabla text;
begin
  for v_tabla in select tabla from replicacion.tablas order by orden loop
    execute format('drop trigger if exists capturar_cambios on public.%I', v_tabla);
    execute format('create trigger capturar_cambios after insert or update or delete on public.%I
                      for each row execute function replicacion._capturar()', v_tabla);
    execute format('create or replace view replicacion.%I as select %s%s from public.%I',
                   'v_' || v_tabla,
                   (select string_agg(quote_ident(c), ', ') from replicacion.tablas t, unnest(t.columnas) c where t.tabla = v_tabla),
                   case when v_tabla = 'ordenes_compra'
                        then ', replicacion.cliente_ref(usuario_id) as cliente_ref' else '' end,
                   v_tabla);
  end loop;
end $$;

create or replace function replicacion.huella_de(p_tabla text)
returns table (filas bigint, huella text)
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
begin
  return query execute format(
    'select count(*), md5(coalesce(string_agg(x.f::text, ''|'' order by x.c::text), ''''))
       from (select replicacion._fila(%1$L, to_jsonb(t)) as f, replicacion._clave_de(%1$L, to_jsonb(t)) as c from public.%1$I t) x',
    p_tabla);
end $$;

create or replace view replicacion.huellas as
select t.tabla, h.filas, h.huella
  from replicacion.tablas t
  cross join lateral replicacion.huella_de(t.tabla) h;

create or replace function replicacion.estado()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'modo', 'CDC por triggers (cambios incrementales)',
    'tablas', (select count(*) from replicacion.tablas),
    'ultimo_cambio', (select max(seq) from replicacion.cambios),
    'confirmado', c.seq,
    'pendientes', (select count(*) from replicacion.cambios x where x.seq > c.seq),
    'mas_antiguo_pendiente_segundos', (select round(extract(epoch from now() - min(x.en))) from replicacion.cambios x where x.seq > c.seq),
    'confirmado_hace_segundos', round(extract(epoch from now() - c.confirmado_en)),
    'verificado_hace_segundos', round(extract(epoch from now() - c.verificado_en)),
    'cambios_24h', (select count(*) from replicacion.cambios x where x.en > now() - interval '24 hours'))
    from replicacion.confirmaciones c
   where c.nodo = 'replica_sao_paulo';
$$;

create or replace function replicacion.purgar()
returns integer language plpgsql set search_path = '' as $$
declare v_borrados integer;
begin
  delete from replicacion.cambios
   where seq <= (select min(seq) from replicacion.confirmaciones)
     and en < now() - interval '1 day';
  get diagnostics v_borrados = row_count;
  return v_borrados;
end $$;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'replicador') then
    create role replicador nologin;
  end if;
end $$;

drop policy if exists replicador_lee_cambios on replicacion.cambios;
create policy replicador_lee_cambios on replicacion.cambios for select to replicador using (true);
drop policy if exists replicador_confirma on replicacion.confirmaciones;
create policy replicador_confirma on replicacion.confirmaciones for all to replicador
  using (nodo = 'replica_sao_paulo') with check (nodo = 'replica_sao_paulo');

revoke all on all tables in schema replicacion from public, anon, authenticated;
revoke all on all functions in schema replicacion from public, anon, authenticated;
grant usage on schema replicacion to replicador;
grant select on replicacion.cambios, replicacion.huellas to replicador;
grant execute on function replicacion.cliente_ref(uuid), replicacion.huella_de(text) to replicador;
grant select, update (seq, confirmado_en, verificado_en) on replicacion.confirmaciones to replicador;
grant select on replicacion.v_categorias_producto, replicacion.v_sets_expansiones, replicacion.v_productos,
  replicacion.v_detalles_cartas, replicacion.v_detalles_sellados, replicacion.v_certificaciones_psa,
  replicacion.v_historial_precios, replicacion.v_ordenes_compra, replicacion.v_items_orden,
  replicacion.v_eventos_tracking, replicacion.v_movimientos_stock, replicacion.v_reposiciones to replicador;

select cron.unschedule(jobid) from cron.job where jobname = 'purgar_cambios_replicados';
select cron.schedule('purgar_cambios_replicados', '17 * * * *', 'select replicacion.purgar()');
