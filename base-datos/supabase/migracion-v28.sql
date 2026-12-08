do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'certificaciones_psa' and column_name = 'stock_minimo') then
    alter table public.certificaciones_psa add column stock_minimo integer not null default 2 check (stock_minimo >= 0);
    update public.certificaciones_psa
       set stock_minimo = case when grado like 'psa%' then 0 when grado = 'sealed' then 1 else 2 end;
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'certificaciones_psa' and column_name = 'cantidad_reposicion') then
    alter table public.certificaciones_psa add column cantidad_reposicion integer not null default 5 check (cantidad_reposicion > 0);
  end if;
end $$;

create table if not exists movimientos_stock (
  movimiento_id    bigserial primary key,
  producto_sku     varchar(60) not null,
  grado            varchar(10) not null,
  tipo             varchar(15) not null check (tipo in ('VENTA', 'CANCELACION', 'INGRESO', 'REPOSICION')),
  cantidad         integer not null check (cantidad <> 0),
  stock_resultante integer not null check (stock_resultante >= 0),
  referencia       varchar(40),
  nota             varchar(200),
  creado_en        timestamptz not null default now(),
  foreign key (producto_sku, grado) references certificaciones_psa (producto_sku, grado) on delete cascade
);
create index if not exists idx_movimientos_producto on movimientos_stock (producto_sku, creado_en desc);

create table if not exists reposiciones (
  reposicion_id bigserial primary key,
  producto_sku  varchar(60) not null,
  grado         varchar(10) not null,
  cantidad      integer not null check (cantidad > 0),
  estado        varchar(10) not null default 'EN_CAMINO' check (estado in ('EN_CAMINO', 'RECIBIDA')),
  fecha_pedido  timestamptz not null default now(),
  fecha_llegada timestamptz not null,
  recibida_en   timestamptz,
  foreign key (producto_sku, grado) references certificaciones_psa (producto_sku, grado) on delete cascade
);
create unique index if not exists ux_reposicion_en_camino on reposiciones (producto_sku, grado) where estado = 'EN_CAMINO';

alter table movimientos_stock enable row level security;
alter table reposiciones enable row level security;

drop view if exists v_catalogo;
create view v_catalogo with (security_invoker = true) as
select p.sku,
       p.nombre,
       p.slug_categoria,
       p.tipo_discriminador,
       s.nombre_set,
       s.era,
       p.imagen_url,
       p.rendimiento_anual,
       (select jsonb_object_agg(c.grado, c.precio) from certificaciones_psa c where c.producto_sku = p.sku) as precios,
       (select jsonb_object_agg(c.grado, c.stock_disponible) from certificaciones_psa c where c.producto_sku = p.sku) as stock,
       (select jsonb_agg(h.precio_usd order by h.mes) from historial_precios h
         where h.producto_sku = p.sku and h.grado = case when p.tipo_discriminador = 'PRODUCTO_SELLADO' then 'sealed' else 'psa10' end) as historial,
       p.descripcion,
       p.codigo_set,
       s.anio_lanzamiento,
       dc.numero_carta,
       dc.rareza,
       dc.tipo_energia,
       ds.cantidad_sobres_interior
  from productos p
  left join sets_expansiones s on s.codigo_set = p.codigo_set
  left join detalles_cartas dc on dc.producto_sku = p.sku
  left join detalles_sellados ds on ds.producto_sku = p.sku
 where p.activo and p.origen = 'BOVEDA';

grant select on v_catalogo to anon, authenticated;

create or replace function public._usuario_json(p_cedula text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cedula_ruc', u.cedula_ruc, 'nombre', u.nombre, 'email', u.email, 'telefono', u.telefono,
    'ciudad', d.ciudad, 'direccion_principal', d.calle_principal,
    'token_sesion', u.token_sesion, 'creado_en', u.creado_en, 'rol', u.rol)
    from public.usuarios u
    left join public.direcciones_envio d on d.usuario_cedula = u.cedula_ruc and d.es_predeterminada
   where u.cedula_ruc = p_cedula;
$$;

create or replace function public._revisar_reposicion(p_sku text, p_grado text)
returns void language sql set search_path = '' as $$
  insert into public.reposiciones (producto_sku, grado, cantidad, fecha_llegada)
  select c.producto_sku, c.grado, c.cantidad_reposicion, now() + interval '3 minutes'
    from public.certificaciones_psa c
    join public.productos p on p.sku = c.producto_sku and p.activo
   where c.producto_sku = p_sku and c.grado = p_grado
     and c.stock_disponible <= c.stock_minimo
     and not exists (select 1 from public.reposiciones r
                      where r.producto_sku = c.producto_sku and r.grado = c.grado and r.estado = 'EN_CAMINO');
$$;

create or replace function public._mover_stock(
  p_sku text, p_grado text, p_tipo text, p_cantidad integer, p_referencia text default null, p_nota text default null)
returns integer language plpgsql set search_path = '' as $$
declare v_stock integer;
begin
  update public.certificaciones_psa
     set stock_disponible = stock_disponible + p_cantidad
   where producto_sku = p_sku and grado = p_grado
  returning stock_disponible into v_stock;
  if v_stock is null then raise exception 'GRADO_NO_DISPONIBLE:%', p_sku; end if;

  insert into public.movimientos_stock (producto_sku, grado, tipo, cantidad, stock_resultante, referencia, nota)
  values (p_sku, p_grado, p_tipo, p_cantidad, v_stock, p_referencia, p_nota);

  perform public._revisar_reposicion(p_sku, p_grado);
  return v_stock;
end $$;

create or replace function public.procesar_reposiciones()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r       record;
  v_total integer := 0;
begin
  for r in select * from public.reposiciones
            where estado = 'EN_CAMINO' and fecha_llegada <= now()
            order by fecha_llegada
            for update skip locked loop
    update public.reposiciones set estado = 'RECIBIDA', recibida_en = now() where reposicion_id = r.reposicion_id;
    perform public._mover_stock(r.producto_sku, r.grado, 'REPOSICION', r.cantidad,
                                'REP-' || r.reposicion_id, 'Llegó el pedido de reposición del proveedor');
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

create or replace function public.guardar_orden(p_token uuid, p_orden jsonb, p_items jsonb, p_tarjeta jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cedula    text;
  v_entrega   text := coalesce(p_orden->>'metodo_entrega', 'courier');
  v_dir       integer;
  v_token     text;
  v_subtotal  numeric(10, 2) := 0;
  v_precio    numeric(10, 2);
  v_item      jsonb;
  v_cant      int;
  v_numero    text := p_orden->>'orderId';
begin
  select cedula_ruc into v_cedula from public.usuarios where token_sesion = p_token;
  if v_cedula is null then raise exception 'SESION_INVALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'ORDEN_VACIA'; end if;
  perform public.procesar_reposiciones();

  if v_entrega <> 'pickup' then
    v_dir := public._guardar_direccion(v_cedula, p_orden->>'shippingStreet', p_orden->>'shippingCity');
  end if;

  if p_tarjeta is not null then
    insert into public.metodos_pago_tokenizados
      (token_tarjeta, usuario_cedula, marca_tarjeta, ultimos_4_digitos, titular, mes_expiracion, anio_expiracion)
    values ('tok_' || replace(gen_random_uuid()::text, '-', ''), v_cedula, p_tarjeta->>'marca', p_tarjeta->>'ultimos4',
            upper(p_tarjeta->>'titular'), (p_tarjeta->>'mes')::smallint, (p_tarjeta->>'anio')::smallint)
    on conflict (usuario_cedula, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
      do update set titular = excluded.titular
    returning token_tarjeta into v_token;
  end if;

  insert into public.ordenes_compra (numero_orden, usuario_cedula, estado, subtotal, impuesto_iva, tarifa_envio,
    total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, guia_tracking, detalle)
  values (v_numero, v_cedula, 'En preparación', 0, (p_orden->>'tax')::numeric, (p_orden->>'shipping')::numeric,
    (p_orden->>'total')::numeric, case when p_tarjeta is null then 'EFECTIVO' else 'TARJETA' end, v_token,
    v_entrega, v_dir, p_orden->>'trackingNumber', p_orden);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cantidad')::int;

    if not exists (select 1 from public.productos
                    where sku = v_item->>'sku' and activo and origen = 'BOVEDA') then
      raise exception 'PRODUCTO_NO_DISPONIBLE:%', v_item->>'nombre';
    end if;

    select precio into v_precio from public.certificaciones_psa
     where producto_sku = v_item->>'sku' and grado = v_item->>'grado';

    if not found then
      raise exception 'GRADO_NO_DISPONIBLE:%', v_item->>'nombre';
    end if;
    if abs(v_precio - (v_item->>'precio')::numeric) > 0.009 then
      raise exception 'PRECIO_CAMBIO:%', v_item->>'nombre';
    end if;

    perform public._mover_stock(v_item->>'sku', v_item->>'grado', 'VENTA', -v_cant, v_numero, null);

    insert into public.items_orden (numero_orden, sku, grado, cantidad, precio_unitario)
    values (v_numero, v_item->>'sku', v_item->>'grado', v_cant, v_precio);
    v_subtotal := v_subtotal + v_precio * v_cant;
  end loop;

  update public.ordenes_compra set subtotal = v_subtotal where numero_orden = v_numero;
  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (v_numero, 1, case when p_tarjeta is null
    then 'Pedido recibido: pago pendiente en efectivo al retirar'
    else 'Pedido recibido y pago con tarjeta aprobado' end);

  return jsonb_build_object('numero_orden', v_numero, 'subtotal', v_subtotal);
exception
  when check_violation then
    if sqlerrm like '%stock_disponible%' then
      raise exception 'SIN_STOCK:%', v_item->>'nombre';
    end if;
    raise;
end $$;

create or replace function public.cancelar_orden(p_token uuid, p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cedula text;
  o        public.ordenes_compra;
  v_item   record;
begin
  select cedula_ruc into v_cedula from public.usuarios where token_sesion = p_token;
  if v_cedula is null then raise exception 'SESION_INVALIDA'; end if;

  select * into o from public.ordenes_compra
   where numero_orden = p_codigo and usuario_cedula = v_cedula
   for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking <> 1 or now() - o.fecha_creacion > interval '2 minutes' then
    raise exception 'ORDEN_NO_CANCELABLE';
  end if;

  for v_item in select sku, grado, cantidad from public.items_orden where numero_orden = o.numero_orden loop
    perform public._mover_stock(v_item.sku, v_item.grado, 'CANCELACION', v_item.cantidad,
                                o.numero_orden, 'Pedido cancelado por el cliente');
  end loop;

  update public.ordenes_compra
     set paso_tracking = 0, estado = 'Cancelado',
         detalle = detalle || jsonb_build_object('trackingStep', 0, 'status', 'Cancelado',
                    'cancelledAt', to_char(now() at time zone 'America/Guayaquil', 'DD/MM/YYYY HH24:MI'))
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, 0, 'Pedido cancelado por el cliente; stock devuelto');

  return jsonb_build_object('numero_orden', o.numero_orden, 'estado', 'Cancelado');
end $$;

revoke all on function public._revisar_reposicion(text, text) from public, anon, authenticated;
revoke all on function public._mover_stock(text, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public._usuario_json(text) from public, anon, authenticated;
grant execute on function public.procesar_reposiciones() to anon, authenticated;
grant execute on function public.guardar_orden(uuid, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.cancelar_orden(uuid, text) to anon, authenticated;

alter table public.usuarios drop constraint if exists usuarios_rol_check;
alter table public.usuarios
  add constraint usuarios_rol_check check (rol in ('CLIENTE_REGISTRADO', 'ADMIN'));

create or replace function public._exigir_admin(p_token uuid)
returns text language plpgsql stable set search_path = '' as $$
declare v_cedula text;
begin
  select cedula_ruc into v_cedula from public.usuarios
   where token_sesion = p_token
     and rol = 'ADMIN'
     and ultimo_acceso > now() - interval '8 hours';
  if v_cedula is null then raise exception 'NO_AUTORIZADO'; end if;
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
