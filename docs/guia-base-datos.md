# Guía de la base de datos avanzada (versión 31)

Esta guía explica qué se construyó sobre Supabase (PostgreSQL 17) para demostrar **Data Warehouse, replicación,
distribución, paralelismo, seguridad con roles y protección de los datos del cliente**, dónde está cada pieza y cómo
comprobarla en vivo.

## 1. Por qué Supabase y no Oracle

| Criterio | Supabase (lo que usamos) | Oracle |
|---|---|---|
| Datos reales de la tienda | Ya están en la base: catálogo, stock, pedidos | Habría que migrar todo y reescribir las RPC en PL/SQL |
| La página web | No cambia: sigue llamando a las mismas RPC | El navegador no puede hablar con Oracle; habría que cambiar el backend |
| Particionamiento | Nativo (RANGE, LIST, HASH) y gratis | Opción de pago de la edición Enterprise |
| Base distribuida | `postgres_fdw` incluido | Database links, con licencia |
| Paralelismo | Consulta paralela nativa (2 workers en el plan gratis) | Parallel Query, limitado en Oracle Free |
| Costo | Plan gratis con dos proyectos | Instalación y licencias aparte |

## 2. Los dos servidores

| Servidor | Proyecto | Región | Qué guarda |
|---|---|---|---|
| Principal | `dlbsjkdolegcxcnwgike` | us-west-2 | La tienda (OLTP) y el Data Warehouse (esquema `dw`) con las ventas de 2026 en adelante |
| Réplica | `ihniatltljigvbmjccjr` (graded-sealed-replica) | sa-east-1 | Copia de las tablas de la tienda sin datos personales y el archivo de ventas de los años cerrados (2024 y 2025) |

Los dos se conectan por el **Session pooler** de Supabase (IPv4). Cada dirección usa un rol propio con lo mínimo:

- `distribuidor` (en la réplica): el principal lo usa para leer y llenar el archivo de ventas. Solo ve `dw.fact_ventas_AAAA` y el
  historial de replicación.
- `replicador` (en el principal): la réplica lo usa para leer los cambios. Solo ve `replicacion.cambios`, las vistas `replicacion.v_*`
  (sin datos personales) y las huellas, y solo puede escribir su punto de confirmación. No puede leer `usuarios` ni ejecutar el HMAC.

Las contraseñas de esos roles las escribe el dueño del proyecto en el SQL Editor (`alter role … password`, `alter user mapping`);
no están en el repositorio.

## 3. Data Warehouse

Archivos: `base-datos/supabase/dw-esquema.sql`, `dw-etl.sql`, `dw-olap.sql`.

**Modelo estrella** en el esquema `dw`:

- Hechos: `dw.fact_ventas` (grano: una línea de pedido) y `dw.fact_movimientos_stock`.
- Dimensiones: `dw.dim_tiempo` (1 461 días, 2024–2027), `dw.dim_producto` (182 combinaciones producto + grado),
  `dw.dim_ubicacion` (17 ciudades → provincia → región), `dw.dim_entrega`, `dw.dim_pago`.
- La ubicación sale de la ciudad del pedido; nunca se copian cédulas, correos ni direcciones.

**ETL** `dw.cargar_dw()`:

1. *Extrae* los pedidos y movimientos de la tienda.
2. *Transforma*: grado, ciudad → región, fecha → `tiempo_id`, pedidos cancelados marcados.
3. *Carga* sin duplicar (borra e inserta las filas reales de 2026 y agrega solo los movimientos nuevos).
4. Refresca las vistas materializadas y registra la ejecución en `dw.cargas`.

`pg_cron` lo ejecuta cada hora (`cargar_dw_cada_hora`, minuto 5). Desde el panel: Reportes → "Ejecutar ETL ahora".
El botón carga las ventas y los movimientos al instante (`dw.cargar_datos_dw()`), pero recalcular las vistas materializadas lee
también las filas de la réplica y tarda unos 25 s. Por eso ese paso queda en `dw.solicitudes_olap` y lo atiende en menos de un minuto
la tarea `atender_olap_cada_minuto`: Supabase corta a los 3 s las llamadas que hace el navegador. Las vistas se refrescan con
`refresh materialized view concurrently` (cada una tiene un índice único), así el panel puede leerlas mientras se recalculan.

Como la tienda tiene pocas ventas reales (16 líneas), `dw.generar_ventas()` crea historial **sintético** marcado con
`origen = 'SINTETICO'`. Hoy el DW tiene 269 983 líneas de venta.

**OLAP** (`dw.reporte_dw()`):

- `ROLLUP` de categoría y grado, con subtotales y total general.
- `ROLLUP` de región y provincia, con su participación.
- `CUBE` de región × forma de entrega.
- Ventanas: acumulado del año por mes (`sum() over`) y `rank()` del top de productos.
- Vistas materializadas: `mv_ventas_mes_categoria`, `mv_top_productos`, `mv_ventas_region`.

## 4. Distribución

Archivos: `distribucion.sql` (principal) y `distribucion-replica.sql` (réplica).

**Regla:** cada dato vive donde se usa, y los datos personales nunca salen del nodo principal. La tabla `dw.mapa_distribucion`
guarda la decisión de cada grupo de datos y el panel la muestra en Reportes → "Mapa de distribución".

| Datos | Dónde | Tipo | Por qué |
|---|---|---|---|
| `usuarios`, `direcciones_envio`, `metodos_pago_tokenizados` | Solo principal | Solo principal | Datos personales cifrados (LOPDP) |
| `seguridad.*` (roles, auditoría, intentos) | Solo principal | Solo principal | La auditoría vive junto a lo que protege |
| Catálogo, precios, stock, sets | Principal + réplica | Replicada | La lee todo el mundo y cambia poco |
| `movimientos_stock`, `reposiciones` | Principal + réplica | Replicada | El historial de bodega queda respaldado |
| `ordenes_compra`, `items_orden`, `eventos_tracking` | Principal completa, réplica sin datos personales | Fragmento **vertical** | En la réplica solo van importes, estado, entrega y `cliente_ref` |
| `dw.fact_ventas_2026` | Principal | Fragmento **horizontal** (LIST por región) | Datos calientes: el ETL escribe cada hora |
| `dw.fact_ventas_2027` | Principal | Fragmento horizontal | Listo para el 1 de enero |
| `dw.fact_ventas_2024`, `dw.fact_ventas_2025` | Réplica | Fragmento **horizontal** (RANGE, un año cada uno) | Datos fríos de solo lectura; liberan espacio del principal |

```
dw.fact_ventas                        (RANGE por fecha)
├── dw.fact_ventas_2024               2024  → REMOTO, vive en la réplica
├── dw.fact_ventas_2025               2025  → REMOTO, vive en la réplica
├── dw.fact_ventas_2026               (LIST por región)
│   ├── fact_ventas_2026_sierra
│   ├── fact_ventas_2026_costa
│   └── fact_ventas_2026_oriente_insular
└── dw.fact_ventas_2027
```

**Archivar un año que se cierra** (`dw.archivar_anio(2026)`, se ejecuta en enero):

1. Comprueba que el año ya terminó (`ANIO_NO_CERRADO`) y que no está archivado (`ANIO_YA_ARCHIVADO`).
2. Separa la partición local (`detach partition`).
3. Pide a la réplica, por `dblink`, que cree `dw.fact_ventas_AAAA` con el CHECK de ese año (`dw.crear_archivo`).
4. Crea en el principal la tabla foránea del año con los mismos CHECK que la tabla padre.
5. Copia las filas y cuenta las del otro lado: si no cuadran, aborta (`ARCHIVO_INCOMPLETO`) y todo vuelve atrás.
6. Adjunta la tabla foránea como partición y borra la copia local.

Se probó con un año 2023 de prueba: 589 filas movidas en 5,3 s y luego se quitó.

**Transparencia de ubicación**: quien consulta `dw.fact_ventas` no sabe dónde están las filas. El plan lo demuestra:

```sql
explain (verbose, costs off)
select region, sum(subtotal) from dw.fact_ventas where fecha >= '2025-06-01' group by region;
```

El resultado muestra `Append` con un `Foreign Scan on dw.fact_ventas_2025` y ninguno de 2024: el optimizador descarta el
año que no hace falta (*partition pruning*) y el filtro viaja a la réplica en `Remote SQL`. Los fragmentos locales de 2026 se
leen con `Seq Scan`.

**Distribución en otra computadora:** la PC (PostgreSQL 17 + pgAdmin 4) es un tercer nodo con el fragmento 2023 y el esquema global: 2024-2025 son tablas foráneas a São Paulo y 2026-2027 a Oregón. Una consulta a `dw.fact_ventas` desde la PC une los tres nodos. Scripts en `base-datos/pgadmin/` y pasos en `docs/distribucion-pgadmin.md`.

## 5. Replicación incremental (CDC por triggers)

Archivos: `replicacion-cambios.sql` (principal), `replicacion-aplicar.sql` (réplica) y `verificar-replicacion.sql`.
La carga completa (`replicacion-replica.sql` + `replicacion-extraccion.sql`) se usa solo para empezar y para reparar.

La replicación lógica nativa (`CREATE SUBSCRIPTION`) **no funciona entre dos proyectos gratis**: la conexión directa solo
responde por IPv6 y el pooler no habla el protocolo de replicación. La publicación `pub_tienda` queda creada para el plan Pro.
Por eso se construyó una replicación por **captura de cambios** (CDC), que es lo que hacen herramientas como Debezium:

**En el principal**

1. `replicacion.tablas` lista las 12 tablas replicadas con su clave y sus columnas (ninguna personal).
2. Un trigger `capturar_cambios` (`after insert or update or delete`) en cada tabla escribe en `replicacion.cambios`:
   - `seq`: número correlativo, da el orden global;
   - `tabla`, `op` (`I`, `U` o `D`), `clave` (jsonb) y `fila` (jsonb solo con las columnas replicables).
   Un `update` que no cambia ninguna columna replicable no se anota.
3. En `ordenes_compra` el comprador viaja como `cliente_ref`: los 32 primeros caracteres de un HMAC-SHA256 del
   `usuario_id` con la clave del Vault. Sirve para contar clientes recurrentes en la réplica, pero no se puede volver atrás.
4. `replicacion.confirmaciones` guarda hasta qué `seq` confirmó la réplica. `replicacion.purgar()` (cada hora) borra los cambios
   confirmados de más de un día.

**En la réplica**

1. `replica.aplicar_cambios()` (cada minuto, `aplicar_cambios_cada_minuto`):
   - lee `seq > punto_control` en lotes de 500, en orden;
   - aplica cada cambio de forma idempotente (`insert … on conflict do update` o `delete` por clave);
   - guarda el nuevo `replica.punto_control` y confirma el `seq` en el principal;
   - registra el lote en `replica.sincronizaciones` con modo `INCREMENTAL`, cuántos cambios y el retraso.
   Si un cambio falla, el lote entero se deshace y el punto de control no avanza.
   Solo lee cambios con más de 5 s, para no saltar una transacción que todavía no terminó.
2. `replica.verificar()` (cada 10 minutos, `verificar_replica_cada_10_minutos`) compara la **huella** de cada tabla:
   número de filas + md5 de todas las filas ordenadas por clave, calculada igual en los dos nodos. Si una tabla no coincide,
   `replica.resincronizar(tabla)` la repara con el `MERGE` completo y queda anotada como `REPARACION`.
3. **Solo lectura**: un trigger en las 12 tablas rechaza cualquier escritura con `REPLICA_SOLO_LECTURA`, salvo la del propio
   proceso de replicación.

**Pruebas hechas en vivo** (2026-12-13):

| Prueba | Resultado |
|---|---|
| Primera verificación tras la carga completa | 12 de 12 tablas idénticas |
| Cambiar la descripción de una categoría en el principal | Anotado como `seq 1`, aplicado y confirmado en la réplica |
| `update public.productos …` directo en la réplica | Rechazado: `REPLICA_SOLO_LECTURA` |
| Cambiar a propósito un precio en la réplica | La verificación detecta `certificaciones_psa` distinta y la repara; la siguiente da 12/12 |
| Columnas personales en la réplica | 0 (`usuario_id`, `cedula`, `email`, `telefono`, `detalle`…) |
| Ciclo sin cambios | Unos milisegundos más la conexión (antes cada minuto hacía un MERGE de 12 tablas, ~9 s) |

**Estado en el panel**: el principal sabe por sí mismo cuántos cambios faltan (`replicacion.estado()`: último `seq`, confirmado,
pendientes, hace cuánto confirmó). Las últimas sincronizaciones y verificaciones se copian cada minuto en `dw.estado_remoto`
(`estado_remoto_cada_minuto`), así Reportes → Replicación responde en ~60 ms sin abrir la conexión a São Paulo.

**Réplica en otra computadora:** la misma replicación funciona en un PostgreSQL 17 local con pgAdmin 4 (`base-datos/pgadmin/`). La computadora se conecta a Oregón con `replicador`, no confirma en el principal y hace la copia completa sola si faltan cambios ya purgados. Pasos y demostración en `docs/replica-pgadmin.md`.

## 6. Paralelismo

Archivo: `paralelismo.sql`.

`dw.medir_paralelismo()` ejecuta dos consultas sobre `dw.fact_ventas_2026` con `EXPLAIN (ANALYZE, FORMAT JSON)`, primero
con 0 workers y luego con 2. Guarda el plan y el tiempo en `dw.pruebas_paralelismo`.

| Consulta | Sin paralelo | Con 2 workers |
|---|---|---|
| Ingresos por categoría y región | 285 ms | 146 ms (≈ 2× más rápida) |
| Ventas grandes del año | 41 ms | 32 ms |

En el plan paralelo aparecen `Gather`, `Parallel Seq Scan` y `Partial/Finalize Aggregate`. Además se activa
`enable_partitionwise_aggregate`, para que cada partición se agregue por separado. Desde el panel: Reportes → "Medir otra vez".

## 7. Seguridad y roles de la tienda

Archivo: `seguridad.sql`.

Las tablas `seguridad.roles`, `seguridad.permisos` y `seguridad.rol_permisos` definen quién hace qué. Cada RPC del panel llama a
`_exigir_permiso(token, permiso)`, que responde `NO_AUTORIZADO` (sesión inválida o cliente) o `SIN_PERMISO`.

| Permiso | Dueño (`ADMIN_PRINCIPAL`) | Gerente (`ADMIN`) | Bodega | Ventas |
|---|---|---|---|---|
| Ver inventario y movimientos | ✓ | ✓ | ✓ | ✓ |
| Crear, editar o eliminar productos; precios | ✓ | ✓ | – | – |
| Registrar ingresos y ver reposiciones | ✓ | ✓ | ✓ | – |
| Pedidos: ver entrega, avanzar, cancelar | ✓ | ✓ | – | ✓ |
| Reportes y estado de la base | ✓ | ✓ | – | – |
| Usuarios, roles y auditoría | ✓ | – | – | – |

- El panel muestra solo las pestañas del rol. El login devuelve `permisos` y el botón "Panel" aparece para los 4 roles de empleado.
- El dueño asigna Cliente, Ventas, Bodega o Gerente. Nadie cambia su propio rol ni el del dueño. Cambiar un rol cierra la sesión
  de esa cuenta.
- **Sesiones**: la base guarda solo `sha256(token)`. Duran 8 h para empleados y 30 días para clientes.
- **Bloqueo**: 5 intentos fallidos en 15 min bloquean el login, la recuperación de contraseña o el rastreo sin sesión
  (`CUENTA_BLOQUEADA`).
- **Auditoría** (`seguridad.auditoria`): solo admite inserciones (un trigger responde `AUDITORIA_INMUTABLE`). Registra cambios
  de rol, consulta de datos de entrega, precios, eliminaciones, bloqueos, exportación y borrado de cuentas. El dueño la ve en la
  pestaña "Auditoría".

## 8. Protección de los datos del cliente

Archivo: `datos-personales.sql` (y la migración de datos dentro de `migracion-v31.sql`, con respaldo previo en `respaldo_v30`).

- La clave primaria de `usuarios` es `usuario_id` (uuid). La cédula ya no se copia a pedidos, direcciones ni tarjetas.
- **Cifrado** con `pgp_sym_encrypt` (AES-256) y la clave guardada en Supabase Vault (`clave_datos_clientes`): cédula, teléfono,
  calle de la dirección, titular de la tarjeta y los datos del comprador de cada pedido.
- **Búsqueda sin descifrar**: `cedula_hash` = HMAC-SHA256 de la cédula, para el rastreo sin sesión y la recuperación de contraseña.
- **Máscaras por rol**: Ventas y Gerente ven `17******01` y `pa***@correo`. Ventas ve la dirección completa solo de un pedido
  concreto, y cada consulta queda en la auditoría.
- **Derechos LOPDP** en "Mi perfil → Mis datos":
  - "Descargar mis datos (PDF)" (`exportar_mis_datos`): un PDF legible con la cuenta, las direcciones, las tarjetas enmascaradas,
    los pedidos y quién consultó sus datos (derecho de acceso). El enlace "formato JSON" descarga lo mismo en un formato que otro
    servicio puede leer (derecho de portabilidad). Lo tienen todas las cuentas, no solo el personal.
  - "Eliminar mi cuenta" (`eliminar_mi_cuenta`): borra los datos personales y las tarjetas. Los pedidos se conservan para la
    contabilidad, con el cliente anonimizado.
- En SQLite (servidor Express) se hace lo mismo con AES-256-GCM de `node:crypto` y la clave en
  `base-datos/sqlite/clave-datos.key`, que se crea sola y no se sube a git.

## 9. Lógica del negocio TCG en la base

Archivo: `logica-tcg.sql`.

- `v_catalogo.en_camino`: unidades de reposición que vienen en camino, por grado. La ficha muestra "Agotado · llegan 5 pronto".
- `verificar_bolsa(p_items)`: devuelve el stock, el precio y la reposición vigentes de cada producto de la bolsa. La tienda la llama:
  - al abrir la bolsa;
  - al pulsar "Ir a pagar";
  - justo antes de cobrar.

  Si otro cliente compró la última unidad, el producto se marca "Ya no está disponible" y no se puede pagar hasta quitarlo.
  `guardar_orden` sigue bloqueando con `SIN_STOCK` como última defensa.

## 10. Cómo demostrarlo en la defensa

1. **DW:** panel → Reportes. Mostrar el ROLLUP, el CUBE y el gráfico por mes. "Ejecutar ETL ahora" y ver la nueva fila de carga.
2. **Distribución:** Reportes → "Mapa de distribución" y "Distribución de la tabla de hechos". En el SQL Editor del principal,
   el `explain verbose` de la sección 4. En la réplica, `select count(*) from dw.fact_ventas_2024;` y `…_2025`.
3. **Replicación:**
   1. En el panel, cambiar el precio de un producto.
   2. En el principal: `select * from replicacion.cambios order by seq desc limit 3;` → el cambio con su `seq`.
   3. Esperar un minuto. En la réplica, ejecutar `verificar-replicacion.sql`: el lote `INCREMENTAL`, el precio nuevo y 12/12 tablas iguales.
   4. En la réplica, `update public.productos set nombre = 'x';` → `REPLICA_SOLO_LECTURA`.
   5. Reportes → Replicación: "Réplica al día", confirmado hasta el último `seq` y la última verificación.
4. **Paralelismo:** Reportes → "Medir otra vez" y comparar los tiempos.
5. **Roles:** entrar con una cuenta de cada rol. Bodega no ve Pedidos ni Reportes; Ventas ve Pedidos y, al abrir la entrega,
   aparece una fila en Auditoría (pestaña del dueño).
6. **Datos personales:** en el SQL Editor, `select telefono_cifrado from usuarios limit 1;` → bytes cifrados. En la tienda el
   perfil se ve normal. "Mis datos → Descargar mis datos".
