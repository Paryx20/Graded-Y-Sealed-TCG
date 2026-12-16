select c.relname as tabla_del_archivo, c.reltuples::bigint as filas_aproximadas,
       pg_get_constraintdef(k.oid) as regla_del_fragmento
  from pg_class c
  join pg_constraint k on k.conrelid = c.oid and k.contype = 'c'
 where c.relnamespace = 'dw'::regnamespace and c.relname like 'fact_ventas_%'
   and pg_get_constraintdef(k.oid) like '%fecha%'
 order by c.relname;

select extract(year from fecha) as anio, count(*) as ventas, sum(subtotal) as total
  from dw.fact_ventas_2024
 group by 1
union all
select extract(year from fecha), count(*), sum(subtotal)
  from dw.fact_ventas_2025
 group by 1
 order by anio;

select seq as punto_de_control, aplicado_en, revisado_en from replica.punto_control;

select sincronizacion_id, modo, estado, filas_cambiadas, seq_hasta, retraso_segundos, terminada_en
  from replica.sincronizaciones
 order by sincronizacion_id desc
 limit 10;

select verificacion_id, en, tablas_revisadas, diferencias, reparadas
  from replica.verificaciones
 order by verificacion_id desc
 limit 5;

select replica.aplicar_cambios();

select replica.verificar();

select numero_orden, fecha_creacion, estado, total, cliente_ref
  from public.ordenes_compra
 order by fecha_creacion desc
 limit 5;

select table_name, column_name
  from information_schema.columns
 where table_schema = 'public'
   and column_name in ('usuario_id', 'cedula', 'cedula_hash', 'cedula_cifrada', 'telefono_cifrado', 'email', 'calle_cifrada',
                       'datos_comprador_cifrados', 'password_hash', 'token_hash');

update public.productos set activo = activo;

select jobname, schedule, command from cron.job order by jobname;
