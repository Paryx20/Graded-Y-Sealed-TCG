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
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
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
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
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
  v_actor   public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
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
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_CREADO', v_sku, jsonb_build_object('nombre', v_nombre));

  return jsonb_build_object('sku', v_sku, 'nombre', v_nombre);
end $$;

create or replace function public.admin_editar_producto(p_token uuid, p_sku text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := nullif(trim(coalesce(p_datos->>'nombre', '')), '');
  v_set    text;
  v_actor  public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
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

  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_EDITADO', p_sku, p_datos - 'descripcion');
  return jsonb_build_object('sku', p_sku);
end $$;

create or replace function public.admin_actualizar_precio(
  p_token uuid, p_sku text, p_grado text, p_precio numeric, p_stock_minimo integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_mes      date := date_trunc('month', now())::date;
  v_actor    public.usuarios;
  v_anterior numeric;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if p_precio is null or p_precio <= 0 then raise exception 'PRECIO_INVALIDO'; end if;
  if p_stock_minimo is null or p_stock_minimo < 0 then raise exception 'STOCK_MINIMO_INVALIDO'; end if;

  select precio into v_anterior from public.certificaciones_psa where producto_sku = p_sku and grado = p_grado;
  update public.certificaciones_psa
     set precio = round(p_precio, 2), stock_minimo = p_stock_minimo
   where producto_sku = p_sku and grado = p_grado;
  if not found then raise exception 'GRADO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRECIO_CAMBIADO', p_sku || ' ' || p_grado,
                            jsonb_build_object('antes', v_anterior, 'despues', round(p_precio, 2), 'stock_minimo', p_stock_minimo));

  insert into public.historial_precios (producto_sku, grado, mes, precio_usd)
  values (p_sku, p_grado, v_mes, round(p_precio, 2))
  on conflict (producto_sku, grado, mes) do update set precio_usd = excluded.precio_usd;

  perform public._revisar_reposicion(p_sku, p_grado);
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'precio', round(p_precio, 2), 'stock_minimo', p_stock_minimo);
end $$;

create or replace function public.admin_registrar_ingreso(
  p_token uuid, p_sku text, p_grado text, p_cantidad integer, p_nota text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_stock integer;
  v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'STOCK_INGRESAR');
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  v_stock := public._mover_stock(p_sku, p_grado, 'INGRESO', p_cantidad, null,
                                 coalesce(nullif(trim(coalesce(p_nota, '')), ''), 'Ingreso de mercadería'));
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'INGRESO_STOCK', p_sku || ' ' || p_grado,
                            jsonb_build_object('cantidad', p_cantidad, 'stock', v_stock));
  return jsonb_build_object('sku', p_sku, 'grado', p_grado, 'stock', v_stock);
end $$;

create or replace function public.admin_eliminar_producto(p_token uuid, p_sku text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  if exists (select 1 from public.items_orden where sku = p_sku) then raise exception 'PRODUCTO_CON_VENTAS'; end if;
  delete from public.productos where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PRODUCTO_ELIMINADO', p_sku);
  return true;
end $$;

create or replace function public.admin_cambiar_activo(p_token uuid, p_sku text, p_activo boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'INVENTARIO_EDITAR');
  update public.productos set activo = coalesce(p_activo, activo) where sku = p_sku and origen = 'BOVEDA';
  if not found then raise exception 'PRODUCTO_NO_DISPONIBLE:%', p_sku; end if;
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, case when p_activo then 'PRODUCTO_VISIBLE' else 'PRODUCTO_OCULTO' end, p_sku);
  return p_activo;
end $$;

create or replace function public.admin_listar_movimientos(p_token uuid, p_sku text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'INVENTARIO_VER');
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
  perform public._exigir_permiso(p_token, 'STOCK_INGRESAR');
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

create or replace function public.admin_listar_usuarios(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_yo public.usuarios;
begin
  v_yo := public._exigir_permiso(p_token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
  return (select coalesce(jsonb_agg(jsonb_build_object(
                   'nombre', u.nombre,
                   'email', u.email,
                   'cedula', seguridad.enmascarar_cedula(seguridad.descifrar(u.cedula_cifrada)),
                   'rol', u.rol,
                   'rol_nombre', r.nombre,
                   'creado_en', u.creado_en,
                   'ultimo_acceso', u.ultimo_acceso,
                   'pedidos', (select count(*) from public.ordenes_compra o where o.usuario_id = u.usuario_id),
                   'es_yo', u.usuario_id = v_yo.usuario_id)
                 order by r.orden, u.nombre), '[]'::jsonb)
            from public.usuarios u
            join seguridad.roles r on r.codigo = u.rol
           where u.eliminado_en is null);
end $$;

create or replace function public.admin_cambiar_rol(p_token uuid, p_email text, p_rol text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_yo      public.usuarios;
  v_usuario public.usuarios;
begin
  v_yo := public._exigir_permiso(p_token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
  if p_rol not in ('CLIENTE_REGISTRADO', 'ADMIN', 'BODEGA', 'VENTAS') then raise exception 'ROL_NO_VALIDO'; end if;
  select * into v_usuario from public.usuarios where lower(email) = lower(trim(p_email)) and eliminado_en is null;
  if v_usuario.usuario_id is null then raise exception 'USUARIO_NO_EXISTE'; end if;
  if v_usuario.usuario_id = v_yo.usuario_id then raise exception 'NO_PUEDES_CAMBIAR_TU_ROL'; end if;
  if v_usuario.rol = 'ADMIN_PRINCIPAL' then raise exception 'USUARIO_PROTEGIDO'; end if;
  update public.usuarios
     set rol = p_rol,
         token_hash = case when rol = p_rol then token_hash end,
         sesion_expira_en = case when rol = p_rol then sesion_expira_en end,
         actualizado_en = now()
   where usuario_id = v_usuario.usuario_id;
  perform seguridad.auditar(v_yo.usuario_id, v_yo.rol, 'ROL_CAMBIADO', v_usuario.usuario_id::text,
                            jsonb_build_object('cuenta', seguridad.enmascarar_email(v_usuario.email),
                                               'antes', v_usuario.rol, 'despues', p_rol));
  return jsonb_build_object('nombre', v_usuario.nombre, 'email', v_usuario.email, 'rol', p_rol, 'rol_anterior', v_usuario.rol);
end $$;

create or replace function public.admin_listar_pedidos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  return (select coalesce(jsonb_agg(fila order by (fila->>'fecha') desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'numero', o.numero_orden,
                     'fecha', o.fecha_creacion,
                     'estado', o.estado,
                     'paso', o.paso_tracking,
                     'total', o.total,
                     'metodo_pago', o.metodo_pago,
                     'metodo_entrega', o.metodo_entrega,
                     'ciudad', case when o.metodo_entrega = 'pickup' then 'Retiro en tienda'
                                    else coalesce(nullif(o.detalle->>'shippingCity', ''), 'Sin ciudad') end,
                     'cliente', case when u.eliminado_en is null then seguridad.enmascarar_nombre(u.nombre) else 'Cliente eliminado' end,
                     'unidades', (select coalesce(sum(i.cantidad), 0) from public.items_orden i where i.numero_orden = o.numero_orden),
                     'productos', (select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'nombre', p.nombre, 'grado', i.grado, 'cantidad', i.cantidad)), '[]'::jsonb)
                                     from public.items_orden i join public.productos p on p.sku = i.sku
                                    where i.numero_orden = o.numero_orden),
                     'puede_ver_datos', public._tiene_permiso(v_actor.rol, 'DATOS_CLIENTE_VER') and o.datos_comprador_cifrados is not null) as fila
              from public.ordenes_compra o
              join public.usuarios u on u.usuario_id = o.usuario_id
             order by o.fecha_creacion desc
             limit 100) t);
end $$;

create or replace function public.admin_avanzar_pedido(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
  v_paso  smallint;
  v_estado text;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  select * into o from public.ordenes_compra where numero_orden = p_numero for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking not in (1, 2, 3) then raise exception 'PEDIDO_NO_AVANZA'; end if;
  v_paso := o.paso_tracking + 1;
  v_estado := case v_paso
    when 2 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro' else 'En camino' end
    when 3 then case when o.metodo_entrega = 'pickup' then 'Listo para retiro' else 'En reparto' end
    else case when o.metodo_entrega = 'pickup' then 'Retirado en tienda' else 'Entregado' end end;
  perform public._registrar_paso(o, v_paso, v_estado);
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PEDIDO_AVANZADO', o.numero_orden,
                            jsonb_build_object('paso', v_paso, 'estado', v_estado));
  return jsonb_build_object('numero', o.numero_orden, 'paso', v_paso, 'estado', v_estado);
end $$;

create or replace function public.admin_cancelar_pedido(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
begin
  v_actor := public._exigir_permiso(p_token, 'PEDIDOS_GESTIONAR');
  select * into o from public.ordenes_compra where numero_orden = p_numero for update;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  if o.paso_tracking not in (1, 2) then raise exception 'ORDEN_NO_CANCELABLE'; end if;
  perform public._devolver_stock_de_orden(o, 'Pedido cancelado por la tienda');
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'PEDIDO_CANCELADO', o.numero_orden);
  return jsonb_build_object('numero', o.numero_orden, 'estado', 'Cancelado');
end $$;

create or replace function public.admin_listar_auditoria(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'AUDITORIA_VER', 'SOLO_ADMIN_PRINCIPAL');
  return (select coalesce(jsonb_agg(fila order by (fila->>'id')::bigint desc), '[]'::jsonb) from (
            select jsonb_build_object(
                     'id', a.auditoria_id,
                     'fecha', a.ocurrido_en,
                     'accion', a.accion,
                     'actor', coalesce(u.nombre, 'Sistema'),
                     'rol', coalesce(r.nombre, a.actor_rol),
                     'objetivo', case when a.objetivo ~ '^[0-9a-f-]{36}$'
                                      then coalesce((select seguridad.enmascarar_nombre(x.nombre) from public.usuarios x
                                                      where x.usuario_id::text = a.objetivo), 'Cuenta')
                                      else a.objetivo end,
                     'detalle', a.detalle) as fila
              from seguridad.auditoria a
              left join public.usuarios u on u.usuario_id = a.actor_id
              left join seguridad.roles r on r.codigo = a.actor_rol
             order by a.auditoria_id desc
             limit 200) t);
end $$;

create or replace function public.admin_reporte_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return dw.reporte_dw();
end $$;

create or replace function public.admin_actualizar_dw(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor public.usuarios;
begin
  v_actor := public._exigir_permiso(p_token, 'REPORTES_VER');
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'ETL_EJECUTADO', 'dw.cargar_datos_dw');
  return dw.cargar_datos_dw();
end $$;

create or replace function public.admin_medir_paralelismo(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return dw.medir_paralelismo();
end $$;

create or replace function public._filas_por_fragmento()
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_tabla   text;
  v_filas   bigint;
  v_conteos jsonb := '{}'::jsonb;
begin
  perform set_config('statement_timeout', '20s', true);
  for v_tabla in
    select c.oid::regclass::text from pg_catalog.pg_partition_tree('dw.fact_ventas') t
      join pg_catalog.pg_class c on c.oid = t.relid where c.relkind = 'f'
  loop
    begin
      execute format('select count(*) from %s', v_tabla) into v_filas;
    exception when others then
      v_filas := -1;
    end;
    v_conteos := v_conteos || jsonb_build_object(v_tabla, v_filas);
  end loop;
  return v_conteos;
end $$;

create or replace function public._filas_remotas()
returns bigint language sql set search_path = '' as $$
  select case when bool_or(v::bigint < 0) then -1 else sum(v::bigint) end
    from jsonb_each_text(public._filas_por_fragmento()) as f(k, v);
$$;

create or replace function public._sincronizaciones_remotas()
returns jsonb language plpgsql set search_path = '' as $$
declare v_resultado jsonb;
begin
  if to_regclass('dw.sincronizaciones_replica') is null then return null; end if;
  perform set_config('statement_timeout', '8s', true);
  execute $q$
    select jsonb_build_object(
      'conectada', true,
      'cada', '1 minuto',
      'total', (select count(*) from dw.sincronizaciones_replica),
      'ultimas', coalesce(jsonb_agg(jsonb_build_object(
                   'id', s.sincronizacion_id, 'modo', s.modo, 'terminada_en', s.terminada_en, 'estado', s.estado,
                   'filas', s.filas_cambiadas, 'seq_hasta', s.seq_hasta, 'retraso_segundos', s.retraso_segundos, 'detalle', s.detalle,
                   'milisegundos', round(extract(epoch from (s.terminada_en - s.iniciada_en)) * 1000))
                 order by s.sincronizacion_id desc), '[]'::jsonb),
      'verificaciones', (select coalesce(jsonb_agg(jsonb_build_object(
                                  'id', v.verificacion_id, 'en', v.en, 'tablas', v.tablas_revisadas, 'diferencias', v.diferencias,
                                  'reparadas', v.reparadas, 'milisegundos', v.milisegundos, 'detalle', v.detalle)
                                order by v.verificacion_id desc), '[]'::jsonb)
                           from (select * from dw.verificaciones_replica order by verificacion_id desc limit 3) v))
      from (select * from dw.sincronizaciones_replica order by sincronizacion_id desc limit 5) s
  $q$ into v_resultado;
  return v_resultado;
exception when others then
  return jsonb_build_object('conectada', false);
end $$;

create or replace function public._estado_cdc()
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_estado jsonb;
begin
  if to_regprocedure('replicacion.estado()') is null then return null; end if;
  execute 'select replicacion.estado()' into v_estado;
  return v_estado;
end $$;

create or replace function public._sincronizaciones_guardadas()
returns jsonb language plpgsql stable set search_path = '' as $$
declare v_resultado jsonb;
begin
  if to_regclass('dw.estado_remoto') is null then return null; end if;
  execute $q$
    select e.sincronizaciones
           || jsonb_build_object(
                'leido_hace_segundos', round(extract(epoch from (now() - e.actualizado_en))),
                'ultimas', coalesce((select jsonb_agg(u.fila || jsonb_build_object(
                                            'hace_segundos', round(extract(epoch from (now() - (u.fila ->> 'terminada_en')::timestamptz))))
                                            order by u.orden)
                                       from jsonb_array_elements(e.sincronizaciones -> 'ultimas') with ordinality u(fila, orden)), '[]'::jsonb),
                'verificaciones', coalesce((select jsonb_agg(v.fila || jsonb_build_object(
                                                   'hace_segundos', round(extract(epoch from (now() - (v.fila ->> 'en')::timestamptz))))
                                                   order by v.orden)
                                              from jsonb_array_elements(e.sincronizaciones -> 'verificaciones') with ordinality v(fila, orden)), '[]'::jsonb))
      from dw.estado_remoto e
  $q$ into v_resultado;
  return v_resultado;
end $$;

create or replace function public.admin_estado_bd(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_permiso(p_token, 'REPORTES_VER');
  return jsonb_build_object(
    'motor', current_setting('server_version'),
    'ultima_carga', (select to_jsonb(c) from dw.cargas c order by c.carga_id desc limit 1),
    'cargas_programadas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', j.jobname, 'horario', j.schedule, 'activa', j.active)), '[]'::jsonb) from cron.job j),
    'fragmentos', (select coalesce(jsonb_agg(jsonb_build_object(
                            'tabla', t.relid::text,
                            'nivel', t.level,
                            'tipo', case c.relkind when 'f' then 'REMOTO (réplica)' when 'p' then 'PARTICIONADA' else 'LOCAL' end,
                            'rango', pg_catalog.pg_get_expr(c.relpartbound, c.oid),
                            'filas', case c.relkind
                                       when 'f' then (select (e.filas_por_fragmento ->> t.relid::text)::bigint from dw.estado_remoto e)
                                       when 'p' then null
                                       else greatest(c.reltuples, 0)::bigint end)
                          order by t.level, t.relid::text), '[]'::jsonb)
                     from pg_catalog.pg_partition_tree('dw.fact_ventas') t
                     join pg_catalog.pg_class c on c.oid = t.relid
                    where t.level > 0),
    'distribucion', (select coalesce(jsonb_agg(jsonb_build_object(
                              'datos', m.datos, 'nodo', m.nodo, 'tipo', m.tipo, 'criterio', m.criterio, 'motivo', m.motivo)
                            order by m.orden), '[]'::jsonb)
                       from dw.mapa_distribucion m),
    'replicacion', jsonb_build_object(
      'cambios', public._estado_cdc(),
      'extraccion', public._sincronizaciones_guardadas(),
      'publicacion', (select jsonb_build_object('nombre', p.pubname,
                                                'tablas', (select count(*) from pg_catalog.pg_publication_tables pt where pt.pubname = p.pubname))
                        from pg_catalog.pg_publication p where p.pubname = 'pub_tienda'),
      'suscriptores', (select coalesce(jsonb_agg(jsonb_build_object(
                                'nombre', r.application_name, 'estado', r.state,
                                'retraso_escritura', r.write_lag, 'retraso_aplicacion', r.replay_lag,
                                'ultima_respuesta', r.reply_time)), '[]'::jsonb)
                         from pg_catalog.pg_stat_replication r),
      'slots', (select coalesce(jsonb_agg(jsonb_build_object(
                         'nombre', s.slot_name, 'activo', s.active,
                         'wal_retenido', pg_catalog.pg_size_pretty(pg_catalog.pg_wal_lsn_diff(pg_catalog.pg_current_wal_lsn(), s.restart_lsn)))), '[]'::jsonb)
                  from pg_catalog.pg_replication_slots s where s.slot_type = 'logical')),
    'paralelismo', jsonb_build_object(
      'workers_maximos', current_setting('max_parallel_workers')::integer,
      'pruebas', (select coalesce(jsonb_agg(jsonb_build_object(
                           'consulta', x.consulta, 'workers_pedidos', x.workers_pedidos,
                           'workers_usados', x.workers_usados, 'milisegundos', x.milisegundos,
                           'nodo_raiz', x.nodo_raiz, 'ejecutada_en', x.ejecutada_en)
                         order by x.consulta, x.workers_pedidos), '[]'::jsonb)
                    from (select distinct on (consulta, workers_pedidos) *
                            from dw.pruebas_paralelismo
                           order by consulta, workers_pedidos, prueba_id desc) x))
  );
end $$;

drop function if exists public.admin_actualizar_grado(uuid, text, text, numeric, integer);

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
revoke all on function public._filas_remotas() from public, anon, authenticated;
revoke all on function public._filas_por_fragmento() from public, anon, authenticated;
revoke all on function public._estado_cdc() from public, anon, authenticated;
revoke all on function public._sincronizaciones_remotas() from public, anon, authenticated;
revoke all on function public._sincronizaciones_guardadas() from public, anon, authenticated;
grant execute on function public.admin_listar_usuarios(uuid) to anon, authenticated;
grant execute on function public.admin_cambiar_rol(uuid, text, text) to anon, authenticated;
grant execute on function public.admin_reporte_dw(uuid) to anon, authenticated;
grant execute on function public.admin_actualizar_dw(uuid) to anon, authenticated;
grant execute on function public.admin_medir_paralelismo(uuid) to anon, authenticated;
grant execute on function public.admin_estado_bd(uuid) to anon, authenticated;
grant execute on function public.admin_listar_pedidos(uuid) to anon, authenticated;
grant execute on function public.admin_avanzar_pedido(uuid, text) to anon, authenticated;
grant execute on function public.admin_cancelar_pedido(uuid, text) to anon, authenticated;
grant execute on function public.admin_listar_auditoria(uuid) to anon, authenticated;
