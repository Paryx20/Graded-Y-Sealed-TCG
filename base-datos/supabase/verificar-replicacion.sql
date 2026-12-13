select replica.aplicar_cambios();

select sincronizacion_id, modo, estado, filas_cambiadas, seq_hasta, retraso_segundos, milisegundos, terminada_en
  from replica.estado
 limit 5;

select replica.verificar(false);

select verificacion_id, en, tablas_revisadas, diferencias, reparadas, milisegundos
  from replica.verificaciones
 order by verificacion_id desc
 limit 5;

select count(*) filter (where cliente_ref is null) as ordenes_sin_seudonimo, count(*) as ordenes
  from public.ordenes_compra;

select table_name, column_name
  from information_schema.columns
 where table_schema = 'public'
   and column_name in ('usuario_id', 'cedula', 'email', 'telefono', 'detalle', 'datos_comprador_cifrados', 'token_tarjeta');
