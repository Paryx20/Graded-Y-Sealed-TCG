create or replace function public._cedula_valida(p text)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  base text;
  suma int := 0;
  v int;
begin
  if p !~ '^\d{10}(\d{3})?$' then return false; end if;
  if length(p) = 13 and right(p, 3) <> '001' then return false; end if;
  base := left(p, 10);
  if substr(base, 1, 2)::int not between 1 and 24 or substr(base, 3, 1)::int >= 6 then return false; end if;
  for i in 1..9 loop
    v := substr(base, i, 1)::int * case when i % 2 = 1 then 2 else 1 end;
    suma := suma + case when v >= 10 then v - 9 else v end;
  end loop;
  return (10 - suma % 10) % 10 = substr(base, 10, 1)::int;
end $$;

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

create or replace function public._guardar_direccion(p_cedula text, p_calle text, p_ciudad text)
returns integer language plpgsql set search_path = '' as $$
declare v_id integer;
begin
  if coalesce(trim(p_calle), '') = '' then return null; end if;
  update public.direcciones_envio
     set calle_principal = trim(p_calle), ciudad = coalesce(nullif(trim(p_ciudad), ''), ciudad)
   where usuario_cedula = p_cedula and es_predeterminada
  returning direccion_id into v_id;
  if v_id is null then
    insert into public.direcciones_envio (usuario_cedula, calle_principal, ciudad, es_predeterminada)
    values (p_cedula, trim(p_calle), coalesce(nullif(trim(p_ciudad), ''), 'Quito'), true)
    returning direccion_id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public._orden_json(o public.ordenes_compra)
returns jsonb language sql stable set search_path = '' as $$
  select o.detalle || jsonb_build_object(
    'trackingStep', o.paso_tracking,
    'status', o.estado,
    'fecha_creacion', o.fecha_creacion);
$$;

create or replace function public.registrar_usuario(
  p_cedula text, p_nombre text, p_email text, p_password text,
  p_telefono text default null, p_ciudad text default null, p_direccion text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public._cedula_valida(trim(p_cedula)) then raise exception 'CEDULA_INVALIDA'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if exists (select 1 from public.usuarios where lower(email) = lower(trim(p_email))) then
    raise exception 'EMAIL_EXISTE';
  end if;
  if exists (select 1 from public.usuarios where cedula_ruc = trim(p_cedula)) then
    raise exception 'CEDULA_EXISTE';
  end if;
  insert into public.usuarios (cedula_ruc, nombre, email, telefono, password_hash, token_sesion, ultimo_acceso)
  values (trim(p_cedula), trim(p_nombre), lower(trim(p_email)), p_telefono,
          extensions.crypt(p_password, extensions.gen_salt('bf')), gen_random_uuid(), now());
  perform public._guardar_direccion(trim(p_cedula), p_direccion, p_ciudad);
  return public._usuario_json(trim(p_cedula));
end $$;

create or replace function public.iniciar_sesion(p_email text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios;
begin
  select * into u from public.usuarios where lower(email) = lower(trim(p_email));
  if u.cedula_ruc is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
    raise exception 'CREDENCIALES_INVALIDAS';
  end if;
  update public.usuarios set token_sesion = gen_random_uuid(), ultimo_acceso = now()
   where cedula_ruc = u.cedula_ruc;
  return public._usuario_json(u.cedula_ruc);
end $$;

drop function if exists public.actualizar_perfil(uuid, text, text, text, text);
create or replace function public.actualizar_perfil(
  p_token uuid, p_nombre text, p_telefono text, p_ciudad text, p_direccion text,
  p_email text default null, p_password text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u public.usuarios;
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  select * into u from public.usuarios where token_sesion = p_token;
  if u.cedula_ruc is null then raise exception 'SESION_INVALIDA'; end if;

  if v_email <> '' and v_email <> lower(u.email) then
    if p_password is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
      raise exception 'PASSWORD_INCORRECTA';
    end if;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'EMAIL_INVALIDO'; end if;
    if exists (select 1 from public.usuarios where lower(email) = v_email and cedula_ruc <> u.cedula_ruc) then
      raise exception 'EMAIL_EXISTE';
    end if;
  else
    v_email := lower(u.email);
  end if;

  update public.usuarios
     set nombre = trim(p_nombre), telefono = p_telefono, email = v_email, actualizado_en = now()
   where cedula_ruc = u.cedula_ruc;
  perform public._guardar_direccion(u.cedula_ruc, p_direccion, p_ciudad);
  return public._usuario_json(u.cedula_ruc);
end $$;

create or replace function public.cambiar_password(p_token uuid, p_actual text, p_nueva text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare u public.usuarios;
begin
  select * into u from public.usuarios where token_sesion = p_token;
  if u.cedula_ruc is null then raise exception 'SESION_INVALIDA'; end if;
  if p_actual is null or u.password_hash <> extensions.crypt(p_actual, u.password_hash) then
    raise exception 'PASSWORD_ACTUAL_INCORRECTA';
  end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if u.password_hash = extensions.crypt(p_nueva, u.password_hash) then raise exception 'PASSWORD_IGUAL'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')), actualizado_en = now()
   where cedula_ruc = u.cedula_ruc;
  return true;
end $$;

create or replace function public.restablecer_password(p_email text, p_cedula text, p_nueva text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare u public.usuarios;
begin
  select * into u from public.usuarios
   where lower(email) = lower(trim(p_email)) and cedula_ruc = trim(p_cedula);
  if u.cedula_ruc is null then raise exception 'DATOS_NO_COINCIDEN'; end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')),
         token_sesion = gen_random_uuid(), actualizado_en = now()
   where cedula_ruc = u.cedula_ruc;
  return true;
end $$;

create or replace function public.reponer_stock(p_sku text, p_grado text, p_cantidad integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_stock integer;
begin
  update public.certificaciones_psa
     set stock_disponible = stock_disponible + p_cantidad
   where producto_sku = p_sku and grado = p_grado
  returning stock_disponible into v_stock;
  if v_stock is null then
    raise exception 'No existe el producto % con grado %', p_sku, p_grado;
  end if;
  return v_stock;
end $$;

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

create or replace function public.listar_mis_ordenes(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_cedula text;
begin
  select cedula_ruc into v_cedula from public.usuarios where token_sesion = p_token;
  if v_cedula is null then raise exception 'SESION_INVALIDA'; end if;
  return (select coalesce(jsonb_agg(public._orden_json(o) order by o.fecha_creacion desc), '[]'::jsonb)
            from public.ordenes_compra o where o.usuario_cedula = v_cedula);
end $$;

create or replace function public.rastrear_orden(p_codigo text, p_cedula text)
returns jsonb language sql security definer set search_path = '' as $$
  select public._orden_json(o) from public.ordenes_compra o
   where (upper(o.numero_orden) in (upper(trim(p_codigo)), upper('#' || trim(p_codigo)))
          or upper(o.guia_tracking) = upper(trim(p_codigo)))
     and o.usuario_cedula = trim(p_cedula)
   limit 1;
$$;

create or replace function public.actualizar_estado_orden(p_codigo text, p_cedula text, p_orden jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  o      public.ordenes_compra;
  v_paso smallint := coalesce((p_orden->>'trackingStep')::smallint, 1);
begin
  select * into o from public.ordenes_compra where numero_orden = p_codigo and usuario_cedula = trim(p_cedula);
  if o.numero_orden is null then return false; end if;
  if o.paso_tracking = 0 or v_paso not in (1, 2, 3, 4) or v_paso <= o.paso_tracking then return false; end if;

  update public.ordenes_compra
     set paso_tracking = v_paso,
         estado = coalesce(p_orden->>'status', estado),
         detalle = detalle || jsonb_build_object('trackingStep', v_paso, 'status', coalesce(p_orden->>'status', estado))
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, v_paso, case v_paso
    when 2 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En camino' end
    when 3 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En reparto' end
    when 4 then case when o.metodo_entrega = 'pickup' then 'Retirado en tienda' else 'Entregado' end
    else coalesce(p_orden->>'status', 'Cambio de estado') end);
  return true;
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

revoke all on function public._cedula_valida(text) from public, anon, authenticated;
revoke all on function public.reponer_stock(text, text, integer) from public, anon, authenticated;
revoke all on function public._revisar_reposicion(text, text) from public, anon, authenticated;
revoke all on function public._mover_stock(text, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public._usuario_json(text) from public, anon, authenticated;
revoke all on function public._guardar_direccion(text, text, text) from public, anon, authenticated;
revoke all on function public._orden_json(public.ordenes_compra) from public, anon, authenticated;

grant execute on function public.registrar_usuario(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.iniciar_sesion(text, text) to anon, authenticated;
grant execute on function public.actualizar_perfil(uuid, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.guardar_orden(uuid, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function public.procesar_reposiciones() to anon, authenticated;
grant execute on function public.listar_mis_ordenes(uuid) to anon, authenticated;
grant execute on function public.rastrear_orden(text, text) to anon, authenticated;
grant execute on function public.actualizar_estado_orden(text, text, jsonb) to anon, authenticated;
grant execute on function public.cancelar_orden(uuid, text) to anon, authenticated;
grant execute on function public.cambiar_password(uuid, text, text) to anon, authenticated;
grant execute on function public.restablecer_password(text, text, text) to anon, authenticated;

create or replace function public.verificar_bolsa(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'BOLSA_NO_VALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 50 then raise exception 'BOLSA_MUY_GRANDE'; end if;
  perform public.procesar_reposiciones();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'sku', i.sku,
             'grado', i.grado,
             'disponible', p.sku is not null and c.producto_sku is not null,
             'stock', case when p.sku is null then 0 else coalesce(c.stock_disponible, 0) end,
             'precio', c.precio,
             'en_camino', coalesce((public._en_camino_por_grado(i.sku) ->> i.grado)::integer, 0))
           order by e.n)
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as e(item, n)
      cross join lateral (select e.item ->> 'sku' as sku, e.item ->> 'grado' as grado) i
      left join public.productos p on p.sku = i.sku and p.activo and p.origen = 'BOVEDA'
      left join public.certificaciones_psa c on c.producto_sku = i.sku and c.grado = i.grado
  ), '[]'::jsonb);
end $$;
revoke all on function public.verificar_bolsa(jsonb) from public;
grant execute on function public.verificar_bolsa(jsonb) to anon, authenticated;
