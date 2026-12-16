select orden, datos, nodo, tipo, criterio, motivo
  from dw.mapa_distribucion
 order by orden;

select t.level as nivel, c.relname as fragmento,
       case c.relkind when 'p' then 'particionada' when 'f' then 'REMOTA (tabla foránea)' else 'local' end as ubicacion,
       pg_get_expr(c.relpartbound, c.oid) as limite,
       s.srvname as servidor
  from pg_partition_tree('dw.fact_ventas') t
  join pg_class c on c.oid = t.relid
  left join pg_foreign_table ft on ft.ftrelid = c.oid
  left join pg_foreign_server s on s.oid = ft.ftserver
 order by t.level, c.relname;

select tableoid::regclass as fragmento, count(*) as filas, min(fecha) as desde, max(fecha) as hasta
  from dw.fact_ventas
 group by tableoid
 order by desde;

select (select count(*) from dw.fact_ventas) as filas_tabla_global,
       (select count(*) from dw.fact_ventas_2024) + (select count(*) from dw.fact_ventas_2025)
     + (select count(*) from dw.fact_ventas_2026) + (select count(*) from dw.fact_ventas_2027) as suma_de_fragmentos;

select 'filas de 2025 fuera de su rango' as prueba, count(*) as filas
  from dw.fact_ventas_2025 where fecha < '2025-01-01' or fecha >= '2026-01-01'
union all
select 'filas de Sierra con otra región', count(*) from dw.fact_ventas_2026_sierra where region <> 'Sierra'
union all
select 'ventas repetidas entre fragmentos', count(*) - count(distinct venta_id) from dw.fact_ventas;

explain (verbose, costs off)
select region, sum(subtotal) from dw.fact_ventas where fecha >= '2025-06-01' group by region;

select region, count(*) as ventas, sum(subtotal) as total
  from dw.fact_ventas
 where fecha >= '2026-01-01'
 group by region
 order by total desc;

select srvname as servidor, array_to_string(srvoptions, ', ') as opciones
  from pg_foreign_server;

select column_name as columnas_que_van_a_la_replica
  from information_schema.columns
 where table_schema = 'replicacion' and table_name = 'v_ordenes_compra'
 order by ordinal_position;

select replicacion.estado();

select seq, tabla, op, clave, en
  from replicacion.cambios
 order by seq desc
 limit 10;

select nodo, seq as confirmado_hasta, confirmado_en, verificado_en
  from replicacion.confirmaciones;

select tabla, filas, huella from replicacion.huellas;

select jobname, schedule, command from cron.job order by jobname;

select carga_id, iniciada_en, ventas_reales, movimientos, estado, detalle
  from dw.cargas
 order by carga_id desc
 limit 5;

select coalesce(extract(year from fecha)::text, 'TOTAL') as anio,
       coalesce(region, 'Todas') as region,
       sum(subtotal) as ventas
  from dw.fact_ventas
 group by rollup (extract(year from fecha), region)
 order by anio, region;

select p.categoria, f.metodo_entrega, sum(f.subtotal) as ventas
  from dw.fact_ventas f
  join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado
 where f.fecha >= '2026-01-01'
 group by cube (p.categoria, f.metodo_entrega)
 order by p.categoria nulls last, f.metodo_entrega nulls last;

select p.nombre, p.grado, sum(f.subtotal) as ventas,
       rank() over (order by sum(f.subtotal) desc) as puesto
  from dw.fact_ventas f
  join dw.dim_producto p on p.producto_sku = f.producto_sku and p.grado = f.grado
 where f.fecha >= '2026-01-01'
 group by p.nombre, p.grado
 order by puesto
 limit 10;

select prueba_id, ejecutada_en, consulta, workers_pedidos, workers_usados, milisegundos
  from dw.pruebas_paralelismo
 order by prueba_id desc
 limit 6;

select r.codigo as rol, r.nombre, string_agg(rp.permiso, ', ' order by rp.permiso) as permisos
  from seguridad.roles r
  left join seguridad.rol_permisos rp on rp.rol = r.codigo
 group by r.codigo, r.nombre, r.orden
 order by r.orden;

select rol, count(*) as cuentas from public.usuarios group by rol order by cuentas desc;

select c.relname as tabla, c.relrowsecurity as rls_activo,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as politicas
  from pg_class c
 where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
 order by c.relname;

select left(encode(cedula_cifrada, 'hex'), 32) as cedula_guardada,
       left(encode(telefono_cifrado, 'hex'), 32) as telefono_guardado,
       left(cedula_hash, 16) as cedula_para_buscar
  from public.usuarios
 where cedula_cifrada is not null
 limit 3;

select ocurrido_en, actor_rol, accion
  from seguridad.auditoria
 order by auditoria_id desc
 limit 10;

set role anon;
select count(*) as usuarios_visibles_para_anon from public.usuarios;
reset role;
