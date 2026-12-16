# Distribución en otra computadora (pgAdmin 4)

Objetivo: mostrar que la tabla de hechos `dw.fact_ventas` está **repartida en tres nodos** y que una sola consulta, hecha desde
otra computadora con pgAdmin 4, la reconstruye sin que el usuario sepa dónde está cada fila.

| Fragmento | Nodo | Tipo |
|---|---|---|
| `dw.fact_ventas_2023` | **Esta computadora** (PostgreSQL 17 local) | Tabla local |
| `dw.fact_ventas_2024`, `dw.fact_ventas_2025` | São Paulo (Supabase, archivo) | Tablas foráneas, usuario `distribuidor` |
| `dw.fact_ventas_2026` (Sierra, Costa, Oriente-Insular), `dw.fact_ventas_2027` | Oregón (Supabase, principal) | Tablas foráneas, usuario `replicador` (solo lectura) |

Es fragmentación **horizontal por rango de fecha** (un año en cada fragmento) con **asignación por uso**: el año más viejo en la
computadora, los años cerrados en São Paulo y el año en curso en Oregón.

**Por qué la computadora es la que consulta:** Supabase no puede abrir una conexión hacia una PC (no tiene IP pública), pero la PC sí
puede conectarse a Supabase. Por eso en la PC vive el esquema global (`dw.fact_ventas` particionada) y los demás nodos aparecen como
tablas foráneas. Oregón registra el fragmento de la PC en `dw.mapa_distribucion` (fila 9) para que el panel lo muestre.

Es distinto de la réplica en otra computadora (`docs/replica-pgadmin.md`): la réplica **copia** las tablas de la tienda; la
distribución **reparte** las ventas sin copiarlas. Se pueden montar en bases distintas de la misma PC.

## 1. Instalar

PostgreSQL 17 o más nuevo para Windows (el instalador trae pgAdmin 4). La computadora necesita salida a internet por el puerto 5432;
si la red de la universidad lo bloquea, usar el hotspot del celular.

## 2. Crear los nodos en la computadora

1. pgAdmin 4 → *Databases* → *Create* → *Database…* → `graded_distribucion`.
2. *Tools* → *Query Tool* → abrir `base-datos/pgadmin/distribucion-pc.sql` → **F5**.
   Crea `dw.fact_ventas` particionada por fecha, el fragmento local 2023, las cuatro particiones foráneas, los servidores
   `nodo_principal` (Oregón) y `nodo_archivo` (São Paulo), el procedimiento `dw.cargar_2023()` y la vista `dw.mapa_fragmentos`.
3. Abrir `base-datos/pgadmin/conectar-distribucion.sql`, cambiar `CONTRASEÑA_DE_REPLICADOR` y `CONTRASEÑA_DE_DISTRIBUIDOR` por las
   contraseñas de esos roles, ejecutar y **cerrar sin guardar**. Debe mostrar las filas de São Paulo y de Oregón.

## 3. Demostración para el ingeniero

`base-datos/pgadmin/demostracion-distribucion.sql`, cada consulta por separado:

1. `call dw.cargar_2023();` → llena el fragmento local con el historial sintético de 2023 (se arma a partir de 2024 de São Paulo,
   un año antes y con precios 10 % más bajos). Copia mes a mes y guarda cada mes por separado: si la red se corta, reintenta ese
   mes hasta 3 veces. En la pestaña **Messages** se ve el avance (`2023-01 -> 5012 filas`…). Solo la primera vez.
2. `select * from dw.mapa_fragmentos;` → cada fragmento, su rango, su nodo y su servidor.
3. Filas por fragmento con `tableoid`: 2023 en la PC, 2024 y 2025 en São Paulo, 2026 en Oregón.
4. **Completitud:** filas de `dw.fact_ventas` = suma de los fragmentos.
5. **Disyunción:** 0 filas de 2023 fuera de su rango y 0 `venta_id` repetidos.
6. `explain` de junio 2023 a junio 2024 → `Seq Scan` local de 2023 + `Foreign Scan` de 2024 en São Paulo con el filtro en
   `Remote SQL`; 2025 y 2026 no aparecen (**poda de particiones**).
7. `explain` desde 2026 → solo `Foreign Scan` a Oregón.
8. `ROLLUP` por año y región: un solo reporte con datos de los tres nodos (**transparencia de ubicación**).
9. El `insert` de una venta de 2026 falla con `permission denied`: desde la PC solo se puede leer el principal.

## 4. Qué decir en la defensa

- "La tabla de ventas está fragmentada horizontalmente por año y asignada a tres nodos según su uso."
- "En la computadora vive el esquema global: los fragmentos remotos son tablas foráneas de postgres_fdw y el optimizador decide a qué
  nodo preguntar; el filtro viaja al nodo remoto (pushdown)."
- "Se cumplen las tres reglas: completitud, reconstrucción (Append en el plan) y disyunción (rangos que no se cruzan)."
- "Cada conexión usa un rol mínimo: `distribuidor` en São Paulo y `replicador` con solo SELECT sobre las ventas en Oregón."

## 5. Al terminar

Borrar la base `graded_distribucion` en pgAdmin. En Oregón quedan el permiso de lectura de `replicador` sobre
`dw.fact_ventas_2026/2027` y la fila 9 del mapa (`base-datos/supabase/distribucion-pc-principal.sql`).
