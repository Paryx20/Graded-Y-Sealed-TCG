GRADED & SEALED TCG - GUIA DEL PANEL DE ADMINISTRACION Y DEL STOCK
===================================================================

El inventario vive en la base de datos (Supabase en la web publicada, SQLite con
`npm start`), en la tabla "certificaciones_psa": una fila por producto y grado
(raw, psa8, psa9, psa10 o sealed) con su precio, su "stock_disponible", su
"stock_minimo" y su "cantidad_reposicion".

La base de datos es la que manda: con conexion, la tienda muestra el precio y el
stock de la base. Los precios de js/modelos/data.js solo se usan sin conexion.
Si un grado tiene stock 0, desaparece de su categoria en el catalogo.


1) ENTRAR AL PANEL
------------------
Inicia sesion en la tienda con una cuenta que tenga el rol ADMIN. En la barra de
navegacion aparece el boton amarillo "Panel admin" (y en Mi perfil la tarjeta
"Administracion"). Los clientes normales no ven ese boton, y aunque escriban
pages/admin.html el servidor rechaza todas las acciones (_exigir_admin).

Si la sesion se inicio antes de la version 28, cierra sesion y vuelve a entrar
una vez: el rol llega con el inicio de sesion.

Dar el rol ADMIN (una sola vez):
  - Supabase, SQL Editor:  update usuarios set rol = 'ADMIN' where email = 'tu-correo@ejemplo.com';
  - SQLite:                npm run crear-admin -- tu-correo@ejemplo.com
Comprobar quien es administrador:
      select email, rol from usuarios where rol = 'ADMIN';


2) EL STOCK ES AUTOMATICO (nadie lo escribe a mano)
---------------------------------------------------
Cada cambio de stock pasa por _mover_stock y queda en "movimientos_stock":

  VENTA          una compra resta las unidades (guardar_orden).
  CANCELACION    si el cliente cancela, las unidades vuelven (cancelar_orden).
  REPOSICION     llega un pedido al proveedor y el stock sube solo.
  INGRESO        el administrador registra mercaderia que llego.

Reposicion automatica: despues de cada movimiento, si un grado queda con
stock igual o menor que su "stock_minimo" y no tiene un pedido en camino, se
crea una fila en "reposiciones" (EN_CAMINO) por "cantidad_reposicion" unidades
(5 por defecto). La llegada se simula a los 3 minutos: procesar_reposiciones()
la recibe cuando alguien abre la tienda, compra o entra al panel.

Stock minimo por defecto: Raw 2, sellado 1, PSA 0 (un slab se repone cuando se
agota). Se cambia por grado en el panel, en "Editar".


3) QUE SE HACE EN CADA PESTANA DEL PANEL
----------------------------------------
Resumen         productos a la venta, unidades, valor del inventario, productos
                con stock bajo y reposiciones en camino.
Productos       tabla con busqueda, filtros (categoria, estado) y 20 por pagina.
                Por producto: Editar, Registrar ingreso, Ocultar/Mostrar y Eliminar.
Nuevo producto  formulario para una carta o un sellado que llego.
Movimientos     historial de VENTA / CANCELACION / INGRESO / REPOSICION.
Reposiciones    pedidos al proveedor con cuenta regresiva hasta su llegada.

Editar: nombre, descripcion, imagen, numero, rareza, energia, precio y stock
minimo de cada grado. Con "Calcular los precios PSA automaticamente" los PSA se
recalculan desde el Raw (x1.6 PSA 8, x2.4 PSA 9, x4.5 PSA 10).

Eliminar: solo si el producto nunca se vendio. Si ya tiene ventas el servidor
responde PRODUCTO_CON_VENTAS y hay que usar "Ocultar".


4) AGREGAR UN PRODUCTO NUEVO
----------------------------
Pestana "Nuevo producto":
  a) Tipo: Carta o Sobre/caja sellada.
  b) Nombre. Para cartas, "Completar desde la API" trae numero, rareza, imagen y
     expansion desde la base publica de cartas.
  c) Expansion: una existente o "Otra expansion" con su nombre y ano.
  d) Precio y unidades recibidas por grado. Si el precio PSA queda vacio se
     calcula desde el Raw.
  e) "Crear producto". El SKU se genera desde el nombre y los certificados PSA
     los genera el servidor. Las unidades entran como INGRESO.
El producto aparece en la tienda al recargar (la tienda agrega los SKU que solo
existen en la base, con su imagen o el reverso de carta si no tiene).


5) SQL UTIL (solo lectura)
--------------------------
Grados en o bajo su minimo:
    select producto_sku, grado, stock_disponible, stock_minimo
    from certificaciones_psa
    where stock_disponible <= stock_minimo
    order by producto_sku;

Ultimos movimientos:
    select * from movimientos_stock order by creado_en desc limit 20;

Reposiciones en camino:
    select * from reposiciones where estado = 'EN_CAMINO';


6) BASE DE DATOS EXISTENTE (Supabase)
-------------------------------------
Sobre una base creada antes de la version 28 ejecuta una sola vez
base-datos/supabase/migracion-v28.sql (columnas de stock, tablas de
movimientos y reposiciones, v_catalogo ampliada, funciones nuevas y RPC del
panel). Para crear la base desde cero sigue el orden del README.
No ejecutes seed_catalogo.sql sobre una base con datos: pisaria lo cambiado en el panel.
