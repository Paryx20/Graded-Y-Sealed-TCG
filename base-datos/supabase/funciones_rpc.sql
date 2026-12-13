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

drop function if exists public._usuario_json(text);
create or replace function public._usuario_json(p_usuario uuid, p_token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'cedula_ruc', seguridad.descifrar(u.cedula_cifrada), 'nombre', u.nombre, 'email', u.email,
    'telefono', seguridad.descifrar(u.telefono_cifrado),
    'ciudad', d.ciudad, 'direccion_principal', seguridad.descifrar(d.calle_cifrada),
    'token_sesion', p_token, 'creado_en', u.creado_en, 'rol', u.rol,
    'permisos', public._permisos_de(u.rol), 'sesion_expira_en', u.sesion_expira_en)
    from public.usuarios u
    left join public.direcciones_envio d on d.usuario_id = u.usuario_id and d.es_predeterminada
   where u.usuario_id = p_usuario;
$$;

drop function if exists public._guardar_direccion(text, text, text);
create or replace function public._guardar_direccion(p_usuario uuid, p_calle text, p_ciudad text)
returns integer language plpgsql set search_path = '' as $$
declare v_id integer;
begin
  if coalesce(trim(p_calle), '') = '' then return null; end if;
  if length(trim(p_calle)) < 8 then raise exception 'DIRECCION_INVALIDA'; end if;
  update public.direcciones_envio
     set calle_cifrada = seguridad.cifrar(p_calle), ciudad = coalesce(nullif(trim(p_ciudad), ''), ciudad)
   where usuario_id = p_usuario and es_predeterminada
  returning direccion_id into v_id;
  if v_id is null then
    insert into public.direcciones_envio (usuario_id, calle_cifrada, ciudad, es_predeterminada)
    values (p_usuario, seguridad.cifrar(p_calle), coalesce(nullif(trim(p_ciudad), ''), 'Quito'), true)
    returning direccion_id into v_id;
  end if;
  return v_id;
end $$;

create or replace function public._orden_json(o public.ordenes_compra)
returns jsonb language sql stable set search_path = '' as $$
  select o.detalle
      || coalesce(seguridad.descifrar(o.datos_comprador_cifrados)::jsonb, '{}'::jsonb)
      || jsonb_build_object('trackingStep', o.paso_tracking, 'status', o.estado, 'fecha_creacion', o.fecha_creacion);
$$;

create or replace function public._usuario_por_cedula(p_cedula text)
returns uuid language sql stable set search_path = '' as $$
  select u.usuario_id from public.usuarios u
   where u.cedula_hash = seguridad.huella(p_cedula) and u.eliminado_en is null;
$$;

create or replace function public.registrar_usuario(
  p_cedula text, p_nombre text, p_email text, p_password text,
  p_telefono text default null, p_ciudad text default null, p_direccion text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cedula text := trim(coalesce(p_cedula, ''));
  v_id     uuid;
begin
  if not public._cedula_valida(v_cedula) then raise exception 'CEDULA_INVALIDA'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if exists (select 1 from public.usuarios where lower(email) = lower(trim(p_email))) then
    raise exception 'EMAIL_EXISTE';
  end if;
  if exists (select 1 from public.usuarios where cedula_hash = seguridad.huella(v_cedula)) then
    raise exception 'CEDULA_EXISTE';
  end if;
  insert into public.usuarios (cedula_hash, cedula_cifrada, nombre, email, telefono_cifrado, password_hash)
  values (seguridad.huella(v_cedula), seguridad.cifrar(v_cedula), trim(p_nombre), lower(trim(p_email)),
          seguridad.cifrar(p_telefono), extensions.crypt(p_password, extensions.gen_salt('bf')))
  returning usuario_id into v_id;
  perform public._guardar_direccion(v_id, p_direccion, p_ciudad);
  return public._usuario_json(v_id, public._abrir_sesion(v_id));
end $$;

create or replace function public.iniciar_sesion(p_email text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios;
  v_clave text := 'login:' || seguridad.huella(p_email);
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into u from public.usuarios where lower(email) = lower(trim(p_email)) and eliminado_en is null;
  if u.usuario_id is null or u.password_hash <> extensions.crypt(coalesce(p_password, ''), u.password_hash) then
    if seguridad.registrar_fallo(v_clave) then
      perform seguridad.auditar(u.usuario_id, u.rol, 'LOGIN_BLOQUEADO',
                                coalesce(u.usuario_id::text, 'cuenta inexistente'), jsonb_build_object('minutos', 15));
      return jsonb_build_object('error', 'CUENTA_BLOQUEADA');
    end if;
    return jsonb_build_object('error', 'CREDENCIALES_INVALIDAS');
  end if;
  perform seguridad.limpiar_intentos(v_clave);
  return public._usuario_json(u.usuario_id, public._abrir_sesion(u.usuario_id));
end $$;

drop function if exists public.actualizar_perfil(uuid, text, text, text, text);
create or replace function public.actualizar_perfil(
  p_token uuid, p_nombre text, p_telefono text, p_ciudad text, p_direccion text,
  p_email text default null, p_password text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios := public._sesion(p_token);
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;

  if v_email <> '' and v_email <> lower(u.email) then
    if p_password is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
      raise exception 'PASSWORD_INCORRECTA';
    end if;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'EMAIL_INVALIDO'; end if;
    if exists (select 1 from public.usuarios where lower(email) = v_email and usuario_id <> u.usuario_id) then
      raise exception 'EMAIL_EXISTE';
    end if;
  else
    v_email := lower(u.email);
  end if;

  update public.usuarios
     set nombre = trim(p_nombre), telefono_cifrado = seguridad.cifrar(p_telefono), email = v_email, actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform public._guardar_direccion(u.usuario_id, p_direccion, p_ciudad);
  return public._usuario_json(u.usuario_id, p_token);
end $$;

create or replace function public.cambiar_password(p_token uuid, p_actual text, p_nueva text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if p_actual is null or u.password_hash <> extensions.crypt(p_actual, u.password_hash) then
    raise exception 'PASSWORD_ACTUAL_INCORRECTA';
  end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  if u.password_hash = extensions.crypt(p_nueva, u.password_hash) then raise exception 'PASSWORD_IGUAL'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')), actualizado_en = now()
   where usuario_id = u.usuario_id;
  return true;
end $$;

drop function if exists public.restablecer_password(text, text, text);
create or replace function public.restablecer_password(p_email text, p_cedula text, p_nueva text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u       public.usuarios;
  v_clave text := 'recuperar:' || seguridad.huella(p_email);
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into u from public.usuarios
   where lower(email) = lower(trim(p_email)) and cedula_hash = seguridad.huella(p_cedula) and eliminado_en is null;
  if u.usuario_id is null then
    if seguridad.registrar_fallo(v_clave) then return jsonb_build_object('error', 'CUENTA_BLOQUEADA'); end if;
    return jsonb_build_object('error', 'DATOS_NO_COINCIDEN');
  end if;
  if length(coalesce(p_nueva, '')) < 8 then raise exception 'PASSWORD_CORTA'; end if;
  update public.usuarios
     set password_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf')),
         token_hash = null, sesion_expira_en = null, actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform seguridad.limpiar_intentos(v_clave);
  perform seguridad.auditar(u.usuario_id, u.rol, 'PASSWORD_RESTABLECIDA', u.usuario_id::text);
  return to_jsonb(true);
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
  u           public.usuarios := public._sesion(p_token);
  v_entrega   text := coalesce(p_orden->>'metodo_entrega', 'courier');
  v_dir       integer;
  v_token     text;
  v_subtotal  numeric(10, 2) := 0;
  v_precio    numeric(10, 2);
  v_item      jsonb;
  v_cant      int;
  v_numero    text := p_orden->>'orderId';
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'ORDEN_VACIA'; end if;
  perform public.procesar_reposiciones();

  if v_entrega <> 'pickup' then
    v_dir := public._guardar_direccion(u.usuario_id, p_orden->>'shippingStreet', p_orden->>'shippingCity');
  end if;

  if p_tarjeta is not null then
    insert into public.metodos_pago_tokenizados
      (token_tarjeta, usuario_id, marca_tarjeta, ultimos_4_digitos, titular_cifrado, mes_expiracion, anio_expiracion)
    values ('tok_' || replace(gen_random_uuid()::text, '-', ''), u.usuario_id, p_tarjeta->>'marca', p_tarjeta->>'ultimos4',
            seguridad.cifrar(upper(p_tarjeta->>'titular')), (p_tarjeta->>'mes')::smallint, (p_tarjeta->>'anio')::smallint)
    on conflict (usuario_id, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
      do update set titular_cifrado = excluded.titular_cifrado
    returning token_tarjeta into v_token;
  end if;

  insert into public.ordenes_compra (numero_orden, usuario_id, estado, subtotal, impuesto_iva, tarifa_envio,
    total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, guia_tracking,
    datos_comprador_cifrados, detalle)
  values (v_numero, u.usuario_id, 'En preparación', 0, (p_orden->>'tax')::numeric, (p_orden->>'shipping')::numeric,
    (p_orden->>'total')::numeric, case when p_tarjeta is null then 'EFECTIVO' else 'TARJETA' end, v_token,
    v_entrega, v_dir, p_orden->>'trackingNumber',
    seguridad.cifrar(public._datos_comprador(p_orden)::text), public._sin_datos_comprador(p_orden));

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
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  return (select coalesce(jsonb_agg(public._orden_json(o) order by o.fecha_creacion desc), '[]'::jsonb)
            from public.ordenes_compra o where o.usuario_id = u.usuario_id);
end $$;

drop function if exists public.rastrear_orden(text, text);
create or replace function public.rastrear_orden(p_codigo text, p_cedula text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o       public.ordenes_compra;
  v_clave text := 'rastreo:' || upper(trim(coalesce(p_codigo, '')));
begin
  perform seguridad.revisar_bloqueo(v_clave);
  select * into o from public.ordenes_compra
   where upper(numero_orden) in (upper(trim(p_codigo)), upper('#' || trim(p_codigo)))
      or upper(guia_tracking) = upper(trim(p_codigo))
   limit 1;
  if o.numero_orden is null then return null; end if;
  if o.usuario_id is distinct from public._usuario_por_cedula(p_cedula) then
    if seguridad.registrar_fallo(v_clave) then return jsonb_build_object('error', 'CUENTA_BLOQUEADA'); end if;
    return null;
  end if;
  perform seguridad.limpiar_intentos(v_clave);
  return public._orden_json(o);
end $$;

create or replace function public.actualizar_estado_orden(p_codigo text, p_cedula text, p_orden jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  o      public.ordenes_compra;
  v_paso smallint := coalesce((p_orden->>'trackingStep')::smallint, 1);
begin
  select * into o from public.ordenes_compra
   where numero_orden = p_codigo and usuario_id = public._usuario_por_cedula(p_cedula);
  if o.numero_orden is null then return false; end if;
  if o.paso_tracking = 0 or v_paso not in (1, 2, 3, 4) or v_paso <= o.paso_tracking then return false; end if;
  perform public._registrar_paso(o, v_paso, coalesce(p_orden->>'status', o.estado));
  return true;
end $$;

create or replace function public._registrar_paso(o public.ordenes_compra, p_paso smallint, p_estado text)
returns void language plpgsql set search_path = '' as $$
begin
  update public.ordenes_compra
     set paso_tracking = p_paso,
         estado = p_estado,
         detalle = detalle || jsonb_build_object('trackingStep', p_paso, 'status', p_estado)
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, p_paso, case p_paso
    when 2 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En camino' end
    when 3 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro en tienda' else 'En reparto' end
    when 4 then case when o.metodo_entrega = 'pickup' then 'Retirado en tienda' else 'Entregado' end
    else coalesce(p_estado, 'Cambio de estado') end);
end $$;

create or replace function public._devolver_stock_de_orden(o public.ordenes_compra, p_motivo text)
returns void language plpgsql set search_path = '' as $$
declare v_item record;
begin
  for v_item in select sku, grado, cantidad from public.items_orden where numero_orden = o.numero_orden loop
    perform public._mover_stock(v_item.sku, v_item.grado, 'CANCELACION', v_item.cantidad, o.numero_orden, p_motivo);
  end loop;

  update public.ordenes_compra
     set paso_tracking = 0, estado = 'Cancelado',
         detalle = detalle || jsonb_build_object('trackingStep', 0, 'status', 'Cancelado',
                    'cancelledAt', to_char(now() at time zone 'America/Guayaquil', 'DD/MM/YYYY HH24:MI'))
   where numero_orden = o.numero_orden;

  insert into public.eventos_tracking (numero_orden, paso, descripcion)
  values (o.numero_orden, 0, p_motivo || '; stock devuelto');
end $$;

create or replace function public.cancelar_orden(p_token uuid, p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u public.usuarios := public._sesion(p_token);
  o public.ordenes_compra;
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;

  select * into o from public.ordenes_compra
   where numero_orden = p_codigo and usuario_id = u.usuario_id
   for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking <> 1 or now() - o.fecha_creacion > interval '2 minutes' then
    raise exception 'ORDEN_NO_CANCELABLE';
  end if;

  perform public._devolver_stock_de_orden(o, 'Pedido cancelado por el cliente');
  return jsonb_build_object('numero_orden', o.numero_orden, 'estado', 'Cancelado');
end $$;

revoke all on function public._cedula_valida(text) from public, anon, authenticated;
revoke all on function public.reponer_stock(text, text, integer) from public, anon, authenticated;
revoke all on function public._revisar_reposicion(text, text) from public, anon, authenticated;
revoke all on function public._mover_stock(text, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public._usuario_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public._guardar_direccion(uuid, text, text) from public, anon, authenticated;
revoke all on function public._orden_json(public.ordenes_compra) from public, anon, authenticated;
revoke all on function public._usuario_por_cedula(text) from public, anon, authenticated;
revoke all on function public._registrar_paso(public.ordenes_compra, smallint, text) from public, anon, authenticated;
revoke all on function public._devolver_stock_de_orden(public.ordenes_compra, text) from public, anon, authenticated;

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
