create or replace function public.admin_ver_entrega(p_token uuid, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.usuarios;
  o       public.ordenes_compra;
  v_datos jsonb;
begin
  v_actor := public._exigir_permiso(p_token, 'DATOS_CLIENTE_VER');
  select * into o from public.ordenes_compra where numero_orden = p_numero;
  if o.numero_orden is null then raise exception 'ORDEN_NO_ENCONTRADA'; end if;
  v_datos := coalesce(seguridad.descifrar(o.datos_comprador_cifrados)::jsonb, '{}'::jsonb);
  perform seguridad.auditar(v_actor.usuario_id, v_actor.rol, 'DATOS_CLIENTE_VISTOS', o.numero_orden,
                            jsonb_build_object('cliente', o.usuario_id, 'motivo', 'Preparar la entrega del pedido'));
  return jsonb_build_object(
    'numero', o.numero_orden,
    'metodo_entrega', o.metodo_entrega,
    'nombre', v_datos->>'buyerName',
    'telefono', v_datos->>'buyerPhone',
    'email', v_datos->>'buyerEmail',
    'direccion', case when o.metodo_entrega = 'pickup' then 'Retiro en tienda' else v_datos->>'shippingAddress' end,
    'cedula', seguridad.enmascarar_cedula(v_datos->>'buyerId'));
end $$;

create or replace function public.exportar_mis_datos(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  perform seguridad.auditar(u.usuario_id, u.rol, 'DATOS_EXPORTADOS', u.usuario_id::text);
  return jsonb_build_object(
    'generado_en', now(),
    'responsable', 'Graded & Sealed TCG (proyecto académico de la PUCE)',
    'ley', 'Ley Orgánica de Protección de Datos Personales del Ecuador (derecho de acceso y portabilidad)',
    'perfil', public._usuario_json(u.usuario_id, null) - 'token_sesion' - 'permisos' - 'sesion_expira_en',
    'direcciones', (select coalesce(jsonb_agg(jsonb_build_object(
                             'direccion', seguridad.descifrar(d.calle_cifrada), 'ciudad', d.ciudad,
                             'predeterminada', d.es_predeterminada, 'creada_en', d.creado_en) order by d.creado_en), '[]'::jsonb)
                      from public.direcciones_envio d where d.usuario_id = u.usuario_id),
    'tarjetas', (select coalesce(jsonb_agg(jsonb_build_object(
                          'marca', t.marca_tarjeta, 'terminacion', t.ultimos_4_digitos,
                          'titular', seguridad.descifrar(t.titular_cifrado),
                          'vence', lpad(t.mes_expiracion::text, 2, '0') || '/' || t.anio_expiracion) order by t.creado_en), '[]'::jsonb)
                   from public.metodos_pago_tokenizados t where t.usuario_id = u.usuario_id),
    'pedidos', (select coalesce(jsonb_agg(jsonb_build_object(
                         'numero', o.numero_orden, 'fecha', o.fecha_creacion, 'estado', o.estado, 'total', o.total,
                         'entrega', o.metodo_entrega,
                         'productos', (select coalesce(jsonb_agg(jsonb_build_object('sku', i.sku, 'grado', i.grado,
                                                                                     'cantidad', i.cantidad, 'precio', i.precio_unitario)), '[]'::jsonb)
                                         from public.items_orden i where i.numero_orden = o.numero_orden))
                       order by o.fecha_creacion desc), '[]'::jsonb)
                  from public.ordenes_compra o where o.usuario_id = u.usuario_id),
    'accesos_a_tus_datos', (select coalesce(jsonb_agg(jsonb_build_object(
                                     'fecha', a.ocurrido_en, 'accion', a.accion, 'por', coalesce(r.nombre, 'Tú')) order by a.ocurrido_en desc), '[]'::jsonb)
                              from seguridad.auditoria a
                              left join seguridad.roles r on r.codigo = a.actor_rol and a.actor_id is distinct from u.usuario_id
                             where a.objetivo = u.usuario_id::text
                                or a.detalle->>'cliente' = u.usuario_id::text));
end $$;

create or replace function public.eliminar_mi_cuenta(p_token uuid, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.usuarios := public._sesion(p_token);
begin
  if u.usuario_id is null then raise exception 'SESION_INVALIDA'; end if;
  if p_password is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
    raise exception 'PASSWORD_ACTUAL_INCORRECTA';
  end if;
  if u.rol <> 'CLIENTE_REGISTRADO' then raise exception 'CUENTA_DE_EMPLEADO'; end if;
  if exists (select 1 from public.ordenes_compra where usuario_id = u.usuario_id and paso_tracking in (1, 2, 3)) then
    raise exception 'PEDIDOS_EN_CURSO';
  end if;

  update public.ordenes_compra
     set datos_comprador_cifrados = null, token_tarjeta = null
   where usuario_id = u.usuario_id;
  delete from public.metodos_pago_tokenizados where usuario_id = u.usuario_id;
  update public.direcciones_envio
     set calle_cifrada = seguridad.cifrar('Dirección eliminada por el cliente'), es_predeterminada = false
   where usuario_id = u.usuario_id;
  update public.usuarios
     set nombre = 'Cliente eliminado',
         email = 'eliminado-' || usuario_id::text || '@anonimo.invalid',
         cedula_hash = seguridad.huella('eliminado:' || usuario_id::text),
         cedula_cifrada = null,
         telefono_cifrado = null,
         password_hash = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         token_hash = null,
         sesion_expira_en = null,
         eliminado_en = now(),
         actualizado_en = now()
   where usuario_id = u.usuario_id;
  perform seguridad.auditar(u.usuario_id, u.rol, 'CUENTA_ELIMINADA', u.usuario_id::text,
                            jsonb_build_object('pedidos_conservados', (select count(*) from public.ordenes_compra where usuario_id = u.usuario_id)));
  return jsonb_build_object('eliminada', true);
end $$;

revoke all on function public.admin_ver_entrega(uuid, text) from public;
revoke all on function public.exportar_mis_datos(uuid) from public;
revoke all on function public.eliminar_mi_cuenta(uuid, text) from public;
grant execute on function public.admin_ver_entrega(uuid, text) to anon, authenticated;
grant execute on function public.exportar_mis_datos(uuid) to anon, authenticated;
grant execute on function public.eliminar_mi_cuenta(uuid, text) to anon, authenticated;
