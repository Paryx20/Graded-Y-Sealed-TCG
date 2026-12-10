# Guía de la base de datos avanzada (versión 29)

Esta guía explica qué se construyó sobre Supabase (PostgreSQL 17) para demostrar **Data Warehouse, replicación,
distribución y paralelismo**, dónde está cada pieza y cómo comprobarla en vivo.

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
| Réplica | `ihniatltljigvbmjccjr` (graded-sealed-replica) | sa-east-1 | Copia de las tablas de la tienda sin datos personales y el fragmento histórico 2024–2025 |

Los dos se conectan por el **Session pooler** de Supabase (IPv4). Las contraseñas de las bases solo las escribe el
dueño del proyecto en el SQL Editor (`create user mapping`); no están en el repositorio.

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

**Fragmentación horizontal** de `dw.fact_ventas`:

```
dw.fact_ventas                        (RANGE por fecha)
├── dw.fact_ventas_historico          2024-01-01 a 2026-01-01  → REMOTO, vive en la réplica
├── dw.fact_ventas_2026               (LIST por región)
│   ├── fact_ventas_2026_sierra
│   ├── fact_ventas_2026_costa
│   └── fact_ventas_2026_oriente_insular
└── dw.fact_ventas_2027
```

Cómo se armó el fragmento remoto:

1. En la réplica se crea la tabla real `dw.fact_ventas_historico`, con un CHECK de fechas.
2. En el principal, `postgres_fdw` define el servidor `nodo_replica` y el `user mapping`, que lleva la contraseña escrita por el dueño.
3. En el principal se declara una **tabla foránea** con las mismas columnas y los mismos CHECK.
4. `alter table dw.fact_ventas attach partition dw.fact_ventas_historico for values from ('2024-01-01') to ('2026-01-01')`.
5. `dw.generar_ventas('dw.fact_ventas_historico', …)` insertó 120 071 filas, que se guardan físicamente en la réplica.

**Transparencia de ubicación**: quien consulta `dw.fact_ventas` no sabe dónde están las filas. El plan lo demuestra:

```sql
explain (verbose, costs off)
select region, sum(subtotal) from dw.fact_ventas where fecha >= '2025-06-01' group by region;
```

El resultado muestra `Append` con un `Foreign Scan on dw.fact_ventas_historico`. Ese nodo lleva
`Remote SQL: SELECT region, subtotal … WHERE fecha >= '2025-06-01'`: el filtro se ejecuta en la réplica y solo viajan
las filas necesarias. Los fragmentos locales de 2026 se leen con `Seq Scan`.

## 5. Replicación

Archivos: `replicacion-principal.sql`, `replicacion-replica.sql` y `replicacion-extraccion.sql`.

La replicación lógica nativa (`CREATE PUBLICATION` + `CREATE SUBSCRIPTION`) se preparó, pero **no funciona entre dos
proyectos gratis**:

- La conexión directa de Supabase solo responde por IPv6 y rechaza a otro proyecto ("Connection refused").
- El pooler (IPv4) solo entiende SQL normal, no los comandos `CREATE_REPLICATION_SLOT` / `START_REPLICATION`.
- Hace falta el complemento IPv4 del plan Pro. La publicación `pub_tienda` queda creada para ese caso.

Se implementó **replicación por extracción**, que cumple lo mismo: principal → réplica, asíncrona y de solo lectura.

1. En la réplica, `origen.*` son 12 tablas foráneas que leen las tablas de la tienda en el principal a través del pooler.
2. `replica.sincronizar()` recorre las 12 tablas y hace un `MERGE` por cada una:
   - inserta lo nuevo;
   - actualiza solo lo que cambió (`is distinct from`);
   - borra lo que ya no existe.
3. `pg_cron` la ejecuta cada minuto (`sincronizar_replica_cada_minuto`).
4. Cada ejecución queda en `replica.sincronizaciones` (filas cambiadas, duración y estado). La vista `replica.estado`
   muestra las últimas y el retraso.
5. No se copian `usuarios`, `direcciones_envio` ni `metodos_pago_tokenizados`. De `ordenes_compra` no viajan la cédula,
   la dirección, el token de la tarjeta ni el detalle del comprador.

El retraso máximo es de un minuto más unos 9 segundos, que es lo que tarda en ir y volver entre Estados Unidos y Brasil.
El principal lee ese historial con la tabla foránea `dw.sincronizaciones_replica`. Como abrir la conexión con São Paulo tarda unos 3 s,
el panel no la consulta directamente: la tarea `estado_remoto_cada_minuto` guarda cada minuto en `dw.estado_remoto` las últimas
sincronizaciones y las filas del fragmento remoto, y Reportes → Replicación muestra esa copia.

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

## 7. Usuarios y roles

- `ADMIN_PRINCIPAL` (una sola cuenta) puede ver la pestaña **Usuarios** y cambiar el rol de los demás entre cliente y administrador.
- `ADMIN` usa el panel, pero no ve ni cambia roles (la RPC responde `SOLO_ADMIN_PRINCIPAL`).
- Nadie puede cambiar su propio rol ni el del administrador principal. Al quitar el rol de administrador se cierra la
  sesión de esa cuenta.
- El rol principal solo se asigna a mano (SQL Editor o `npm run crear-admin -- correo --principal`).

## 8. Lógica del negocio TCG en la base

Archivo: `logica-tcg.sql`.

- `v_catalogo.en_camino`: unidades de reposición que vienen en camino, por grado. La ficha muestra "Agotado · llegan 5 pronto".
- `verificar_bolsa(p_items)`: devuelve el stock, el precio y la reposición vigentes de cada producto de la bolsa. La tienda la llama:
  - al abrir la bolsa;
  - al pulsar "Ir a pagar";
  - justo antes de cobrar.

  Si otro cliente compró la última unidad, el producto se marca "Ya no está disponible" y no se puede pagar hasta quitarlo.
  `guardar_orden` sigue bloqueando con `SIN_STOCK` como última defensa.

## 9. Cómo demostrarlo en la defensa

1. **DW:** panel → Reportes. Mostrar el ROLLUP, el CUBE y el gráfico por mes. "Ejecutar ETL ahora" y ver la nueva fila de carga.
2. **Distribución:** en el SQL Editor del principal, el `explain verbose` de la sección 4. Después, en la réplica,
   `select count(*) from dw.fact_ventas_historico;` → las mismas 120 071 filas.
3. **Replicación:** cambiar el precio de un producto en el panel. Esperar un minuto y, en la réplica,
   `select precio from certificaciones_psa where …;` y `select * from replica.estado;`.
4. **Paralelismo:** Reportes → "Medir otra vez" y comparar los tiempos.
5. **Roles:** entrar con el administrador principal → pestaña Usuarios. Con un ADMIN normal la pestaña no aparece.
