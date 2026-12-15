# Réplica de Oregón en otra computadora (pgAdmin 4)

Objetivo: demostrar que la tienda (nodo principal en Supabase, Oregón) se replica en **otra computadora** con PostgreSQL y pgAdmin 4.
Es la misma replicación CDC de la réplica de São Paulo: el principal anota cada cambio en `replicacion.cambios` y la réplica los lee y
aplica en orden. El Data Warehouse **no** se copia: se queda en el principal porque se recalcula desde la tienda con el ETL.

| | Réplica de São Paulo | Réplica en la computadora |
|---|---|---|
| Dónde | Supabase (sa-east-1) | PostgreSQL 17 local + pgAdmin 4 |
| Quién abre la conexión | São Paulo → Oregón | La computadora → Oregón (Supabase no puede entrar a una PC) |
| Usuario | `replicador` | El mismo `replicador` (solo lectura de lo replicable) |
| Cada cuánto | pg_cron, cada minuto | `call replica.seguir(5, 10)` mientras se demuestra |
| Confirma en el principal | Sí (`replicacion.confirmaciones`) | No: guarda su propio punto de control y no toca el principal |
| Datos personales | Ninguno (`cliente_ref`) | Ninguno (`cliente_ref`) |

## 1. Instalar

1. Descargar **PostgreSQL 17** (o más nuevo) para Windows desde postgresql.org → Download → Windows (instalador de EDB).
2. En el instalador dejar marcados *PostgreSQL Server*, *pgAdmin 4* y *Command Line Tools*. La contraseña que pide es la del
   usuario `postgres` **de esa computadora** (no es la de Supabase).
3. La computadora necesita internet; la conexión sale por el puerto 5432 hacia `aws-1-us-west-2.pooler.supabase.com`.
   Algunas redes de universidad bloquean ese puerto: si falla, probar con el hotspot del celular.

## 2. Crear la base y la réplica

1. Abrir pgAdmin 4 → *Servers* → *PostgreSQL 17* → clic derecho en *Databases* → *Create* → *Database…* → nombre `graded_replica` → *Save*.
2. Clic en `graded_replica` → *Tools* → *Query Tool*.
3. Abrir (icono de carpeta) `base-datos/pgadmin/replica-pc.sql` y ejecutar todo con **F5**.
   Crea las 12 tablas de la tienda, los esquemas `origen` (tablas foráneas a Oregón) y `replica` (funciones), y el servidor `nodo_principal`.
   Se puede volver a ejecutar sin romper nada.

## 3. Conectar con Oregón

1. Abrir `base-datos/pgadmin/conectar-principal.sql` en el Query Tool.
2. Cambiar `CONTRASEÑA_DE_REPLICADOR` por la contraseña del rol `replicador` (la misma que se puso en Supabase). **No guardar el
   archivo con la contraseña**: ejecutar con F5 y cerrar sin guardar.
3. Debe mostrar `cambios_visibles` con un número. Si dice `password authentication failed`, la contraseña no coincide.

## 4. Demostración para el ingeniero

Abrir `base-datos/pgadmin/demostracion.sql` y ejecutar cada consulta por separado (seleccionarla y F5):

1. `select replica.aplicar_cambios();` → la primera vez hace la **copia completa** (`copia_completa`, `punto_control`).
2. Conteos de tablas, productos con su precio PSA y últimas órdenes: los mismos datos que la tienda, con `cliente_ref` en lugar del cliente.
3. `replica.estado` y `replica.punto_control`: cada sincronización, su modo (COMPLETA o INCREMENTAL) y hasta qué cambio llegó.
4. `select replica.verificar();` → compara las huellas (conteo + md5) de las 12 tablas con Oregón: `"diferencias": []`.
5. `update public.productos set activo = activo;` → error `REPLICA_SOLO_LECTURA`: la réplica solo cambia por replicación.
6. La consulta de columnas personales no devuelve filas: no hay cédula, teléfono, correo ni dirección.
7. **En vivo:** `call replica.seguir(5, 10);` replica durante 5 minutos cada 10 segundos. Mientras corre, cambiar un precio en el
   panel de administración de la tienda (o hacer una compra). En la pestaña *Messages* de pgAdmin aparece
   `{"aplicados": 1, ...}` y en otra pestaña del Query Tool la consulta del producto ya muestra el precio nuevo.

## 5. Qué decir en la defensa

- "La computadora es un nodo réplica: se conecta a Oregón con un rol de solo lectura y aplica los cambios en orden, por número de secuencia."
- "Si la computadora estuvo apagada y el principal ya purgó cambios viejos, la réplica lo detecta (`_necesita_copia_completa`) y hace
  una copia completa sola."
- "Si se corta internet, la sincronización queda en ERROR y al volver se pone al día sin perder nada; la tienda nunca espera a la réplica."
- "El Data Warehouse no se replica: es analítico y se recalcula desde la tienda, por eso vive junto al origen."

## 6. Programarla sin pgAdmin abierto (opcional)

En Windows no existe pg_cron. Dos opciones:

- **pgAgent** (Stack Builder → *Add-ons* → *pgAgent*): en pgAdmin aparece *pgAgent Jobs*; crear un job con un paso SQL
  `select replica.aplicar_cambios();` en la base `graded_replica` y un horario cada minuto.
- **Programador de tareas de Windows**: una tarea cada minuto que ejecute
  `"C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d graded_replica -c "select replica.aplicar_cambios()"`
  (la contraseña local va en `%APPDATA%\postgresql\pgpass.conf`, nunca en la tarea).

## 7. Al terminar

Para borrar la réplica de la computadora: clic derecho en `graded_replica` → *Delete*. En Oregón no queda nada que limpiar,
porque esta réplica no se registra en `replicacion.confirmaciones`.
