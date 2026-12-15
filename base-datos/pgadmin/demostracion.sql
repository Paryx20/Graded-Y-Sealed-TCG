select replica.aplicar_cambios();

select 'productos' as tabla, count(*) as filas from public.productos
union all select 'certificaciones_psa', count(*) from public.certificaciones_psa
union all select 'ordenes_compra', count(*) from public.ordenes_compra
union all select 'items_orden', count(*) from public.items_orden
union all select 'historial_precios', count(*) from public.historial_precios;

select p.sku, p.nombre, c.grado, c.precio, c.stock_disponible
  from public.productos p
  join public.certificaciones_psa c on c.producto_sku = p.sku
 order by c.precio desc
 limit 10;

select numero_orden, fecha_creacion, estado, total, cliente_ref
  from public.ordenes_compra
 order by fecha_creacion desc
 limit 5;

select seq, aplicado_en, revisado_en from replica.punto_control;
select * from replica.estado;

select replica.verificar();
select verificacion_id, en, tablas_revisadas, diferencias, reparadas from replica.verificaciones order by verificacion_id desc limit 1;

update public.productos set activo = activo;

select table_name, column_name
  from information_schema.columns
 where table_schema = 'public'
   and column_name in ('usuario_id', 'cedula', 'cedula_hash', 'cedula_cifrada', 'telefono', 'email', 'calle_principal',
                       'datos_comprador_cifrados', 'password_hash');

call replica.seguir(5, 10);
