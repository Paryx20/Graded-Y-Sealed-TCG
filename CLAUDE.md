# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tienda online de cartas Pokémon "Graded & Sealed TCG" (singles Raw, slabs PSA, producto sellado y sets).
Proyecto académico de IHC (PUCE): solo lo verán el profesor y compañeros, no se lanzará al mercado,
pero debe verse y funcionar como un e-commerce profesional real. Textos de la interfaz en español.

## Comandos

```bash
python -m http.server 5500                      # servidor estático, base Supabase (config "web" en .claude/launch.json); file:// no funciona
npm install && npm start                        # servidor Express en :3000, base SQLite (config "express")
npm run reiniciar-base                          # recrea base-datos/sqlite/tienda.sqlite con el catálogo inicial
npm run crear-admin -- correo [--rol=VENTAS|BODEGA|ADMIN | --principal]   # rol de empleado en la base SQLite
npm run compilar-react                          # compila js/vistas/react/*.jsx a .js con esbuild (después de cada cambio en un .jsx)
node --test tests/*.test.mjs                    # todos los tests (Node 18+)
node --test tests/test_pdp.test.mjs             # un solo archivo
node --test --test-name-pattern="PSA" tests/test_pdp.test.mjs   # tests por nombre
node tools/generar_seed.js                      # regenera base-datos/supabase/seed_catalogo.sql desde js/modelos/data.js
node tools/generar_seed.js --solo id1,id2 --salida base-datos/supabase/seed-x.sql   # solo esos productos, con on conflict do nothing
node tools/generar_cajas.js                     # regenera los SVG de las cajas en assets/img/sealed/<id>/
node tools/generar_sobres.js                    # SVG provisionales de los sobres con fotoProvisional: true
python tools/optimizar_sobres.py assets/img/packs/_originales   # fotos de sobres -> WebP 800x1200 en assets/img/packs/
```

No hay bundler ni linter: Tailwind, Lucide, `@supabase/supabase-js` y React 18 se cargan por CDN. El único paso de
compilación es `npm run compilar-react` (JSX → JS, sin empaquetar).
Dependencias npm: `express` y `bcryptjs` (servidor); `react`, `react-dom` y `esbuild` solo como devDependencies (tests y compilar JSX). SQLite es `node:sqlite` (Node 22.13+), sin compilar nada.

Base de datos desde cero (editor SQL de Supabase), en este orden:
`base-datos/supabase/schema.sql` → `seguridad.sql` → `funciones_rpc.sql` → `admin_rpc.sql` → `datos-personales.sql` →
`seed_catalogo.sql` (antes de `seguridad.sql` hay que crear en Vault el secreto `clave_datos_clientes` con un valor aleatorio generado
en SQL; nunca en el repositorio). Luego, para el DW y los dos nodos, los archivos de la versión 29 y los de la 31 (ver abajo).
Sobre la BD que ya existía (v23) se aplicaron el 2026-11-06 `base-datos/supabase/migracion-v24.sql` (cancelaciones, contraseñas,
seguimiento) y `base-datos/supabase/seed-sobres-v24.sql` (8 sobres + 5 cartas). Los sobres tienen 5 unidades de stock.
`base-datos/supabase/migracion-v28.sql` (stock automático, CRUD del panel, `rol` en el login) se genera desde
`schema.sql` + `funciones_rpc.sql` + `admin_rpc.sql`; se aplicó a la BD en vivo el 2026-12-07 (los cambios futuros en las
RPC necesitan su propia migración y la confirmación del usuario).
`base-datos/supabase/migracion-v29.sql` (Data Warehouse, paralelismo, roles, Reportes, publicación y `logica-tcg.sql`) se
genera concatenando `dw-esquema.sql`, `dw-etl.sql`, `dw-olap.sql`, `paralelismo.sql`, `admin_rpc.sql`, `logica-tcg.sql` y la
publicación de `replicacion-principal.sql`; se aplicó el 2026-12-09. Ver "Versión 29" más abajo y `docs/guia-base-datos.md`.
`base-datos/supabase/migracion-v30.sql` (aplicada el 2026-12-09) quita del panel las consultas a la réplica: `anon` corta a los 3 s
y abrir la conexión a São Paulo ya tarda ~3 s. Ver "Reportes sin esperar a la réplica" en la sección de la versión 29.
`base-datos/supabase/migracion-v31.sql` (principal) y `migracion-v31-replica.sql` (réplica) se aplicaron el 2026-12-13 (seguridad,
roles, datos cifrados, distribución por año y replicación CDC). La del principal se genera concatenando `seguridad.sql`, la migración
de datos (respaldo `respaldo_v30` + cifrado, solo existe dentro de la migración), `funciones_rpc.sql`, `admin_rpc.sql`,
`datos-personales.sql`, el mapa y `refrescar_estado_remoto` de `dw-esquema.sql`/`dw-etl.sql`, `distribucion.sql` (sin la carga
sintética del final) y `replicacion-cambios.sql`; la de la réplica, `distribucion-replica.sql` + `replicacion-aplicar.sql`.
El esquema `respaldo_v30` (datos de v30 en texto plano) solo se borra con la aprobación del usuario.

## Estado de los tests

Hoy pasan 318 de 318 (las suites heredadas de Google Sign-In, router hash, Dexie y sesión simulada se borraron en la
versión 29 con aprobación del usuario). Un cambio no debe dejar ningún test en rojo.
Antes de borrar o reescribir una suite heredada, consultar al usuario.

`tests/test_harness.mjs` no usa navegador: `createMockEnvironment()` simula DOM/localStorage y
`loadProjectFile()` ejecuta los scripts de `js/` dentro de un `vm` sandbox. Por eso los scripts son
globales clásicos (no módulos ES) y los tests dependen de ids, clases y atributos concretos del HTML generado:
mantener esos selectores.

## Arquitectura

**Multipágina con renderizado por JS.** Cada sección es un HTML propio (`index.html` en la raíz y el resto
en `pages/`), pero todos tienen la misma estructura: navbar y footer estáticos, `<body data-page="…">` y un
`<main id="app-view">` vacío. Al cargar, `app.handleRoute()` (`js/controladores/app.js`) lee `data-page` y los parámetros
de la URL (`?id=`, `?cat=`, `?era=`, `?set=`, `?page=`, `?q=`, `?order=`, `?tab=`), los vuelca en `Store.data` y
`app.renderCurrentView()` inyecta el HTML de la vista (`HomeView.render()`, `CatalogView.render()`,
`PDPView.render()`…) y luego llama a su `afterRender()`. Cada interacción que cambia el estado vuelve a
renderizar la vista (se guarda y restaura el foco con `getFocusKey/restoreFocus`).

- Para navegar entre páginas usar `app.url(route, params)` / `app.go(route, params)`; el mapa ruta → archivo
  está en `app.PAGES`. Los nombres de ruta internos (`home`, `catalog`, `pdp`, `cart`, `checkout`,
  `confirmation`, `error`, `auth`, `profile`, `tracking`, `search-results`, `guide`) son los valores de `data-page`.
- **Todos los HTML de `pages/` tienen `<base href="../">`**: las rutas se escriben siempre relativas a la raíz
  (`js/controladores/app.js`, `pages/catalogo.html`, `assets/…`), nunca con `../`.
- Carpetas MVC del frontend (en español): `js/configuracion/` (supabase-config, entorno), `js/modelos/` (data, state,
  validators, local-api, supabase-api, pokemon-api), `js/vistas/` (solo render y efectos visuales: visor 3D, brillo,
  animaciones) y `js/controladores/`: `app.js` (controlador frontal) + un controlador por página con funciones flecha
  (`CatalogoControlador`, `ProductoControlador`, `CheckoutControlador`, `CuentaControlador`, `PerfilControlador`,
  `SeguimientoControlador`, `BusquedaControlador`, `AdminControlador`). Los `onclick` de las plantillas llaman al
  controlador (`ProductoControlador.addToCart()`); tras `afterRender()`, `app.enlazarControlador(view)` llama a su
  `enlazar()` si existe (`app.CONTROLADORES`). Una acción nueva del usuario va en el controlador, no en la vista.
- Hoy cada HTML carga el mismo conjunto completo de scripts (porque `renderCurrentView` referencia todas las
  vistas). El orden importa: `configuracion/supabase-config.js` → `configuracion/entorno.js` → `modelos/local-api.js` →
  `modelos/supabase-api.js` → `modelos/data.js` → `modelos/state.js` → `modelos/validators.js` →
  `modelos/pokemon-api.js` → `vistas/*.js` → `controladores/*-controlador.js` → `controladores/app.js` (último).
  `admin.html` carga `vistas/admin.js` + `controladores/admin-controlador.js` (que arranca el panel).
- Tests y controladores: las suites cargan la vista y su controlador juntos (`controladorDeVista()` en
  `tests/test_harness.mjs` y lecturas concatenadas en cada suite) y exponen las acciones también con el nombre de la
  vista (`PDPView.addToCart` → `ProductoControlador.addToCart`) mediante accesores compartidos. Al mover una acción
  de una vista a su controlador no hace falta tocar las llamadas de los tests.
- Funciones flecha en todo el código; los métodos de objetos que usan `this` se dejan como `metodo() {}`.
- Cada HTML tiene una meta `Content-Security-Policy`: un dominio externo nuevo (CDN, API, imágenes) debe
  añadirse en los 12 HTML (11 de la tienda + `pages/guia.html`; `admin.html` aparte).

**Estado.** `js/modelos/state.js` define `Store` (`Store.data.currentUser`, `cart`, `catalogFilters`, `favorites`,
`orders`…). La sesión se guarda en localStorage (`gstcg_user`) y una sesión sin `token` se descarta.

**Dos bases de datos.** `js/configuracion/entorno.js` (estático) fija `window.ENTORNO.baseDatos = 'supabase'`; el servidor
Express responde esa misma ruta con `'sqlite'`. `SupabaseAPI.client()` devuelve entonces `LocalAPI.cliente()`
(`js/modelos/local-api.js`), que imita `{ data, error }` de supabase-js contra `POST api/rpc/:accion` y
`GET api/catalogo`. Así vistas y `Store` no cambian. Servidor en `servidor/` (Express, MVC, arranca en `servidor/servidor.js`):
`rutas/api.js` → `controladores/*-controlador.js` (mapean los `p_…` de cada RPC) → `modelos/*-modelo.js`
(replican en JS las funciones de `base-datos/supabase/*.sql` con los mismos códigos de error). La base
`base-datos/sqlite/tienda.sqlite` (gitignored) se crea sola desde `base-datos/sqlite/schema.sql` + `generarSeed()`
de `servidor/base-datos/semilla.js` (`tools/generar_seed.js` es solo la línea de comandos). Un cambio en una RPC de Supabase debe replicarse en el modelo del servidor.
Express solo publica `index.html`, `favicon.ico`, `pages/`, `js/`, `css/` y `assets/`.

**Datos y backend.** Todo acceso a datos pasa por `SupabaseAPI` (`js/modelos/supabase-api.js`); las vistas no
llaman a Supabase directamente. Las tablas no son legibles desde el navegador: todo va por funciones RPC
definidas en `base-datos/supabase/funciones_rpc.sql` (registro/login con bcrypt en el servidor, órdenes, tracking, catálogo).
Es decir, el login **no** usa Supabase Auth sino RPC propias que devuelven un token. Los errores de la BD llegan
como códigos (`EMAIL_EXISTE`, `SIN_STOCK`, `PRECIO_CAMBIO`…) que `SupabaseAPI.ERRORS` traduce a español.
Si no hay conexión, `app.showOfflineNotice()` avisa y la web sigue con el catálogo local. No existe
`db-client.js` ni Dexie (aunque el harness y algunas suites heredadas los mencionen).
Solo la publishable/anon key va en `js/configuracion/supabase-config.js`; nunca la service_role.

**Catálogo y precios.** `js/modelos/data.js` define `POKEMON_CARDS_CATALOG_10` + `POKEMON_CARDS_EXTRA` (40 cartas),
`SEALED_PRODUCTS` y el array final `PRODUCTS` (nombres, fotos, descripciones). Con conexión, precio y stock
vienen de Supabase (`v_catalogo`, fusionado en `Store.loadCatalogFromServer`): **la BD es la fuente de verdad**
y los precios de `data.js` (Raw real de TCGplayer a `PRECIOS_FECHA`, PSA = Raw × 1.6 / 2.4 / 4.5 según
`MULTIPLICADORES_PSA`) son solo el respaldo sin conexión y la base del seed. `guardar_orden` revalida el precio
contra `certificaciones_psa` y rechaza SKU que no estén activos en el inventario (`PRODUCTO_NO_DISPONIBLE`);
`Store.repriceCart()` ajusta la bolsa al precio vigente al cargar. `node tools/generar_seed.js` solo sirve para
crear la BD desde cero: aplicarlo sobre una BD con datos pisaría los cambios hechos en el panel de inventario.

**Stock por grado.** `CatalogView.inStock / availableGrades / matchesCategory / getDisplayOption`
(`js/vistas/catalog.js`) deciden qué se muestra: Slabs PSA = stock en psa8/9/10, Raw = stock raw,
Sellados = stock sealed, Todo = stock en algún grado. Stock desconocido (sin conexión) cuenta como disponible.
Inicio, buscador de la navbar y ficha (grados "Agotado") usan los mismos helpers. Ya no hay filtro por letra.
En "Slabs PSA" la tarjeta se dibuja como estuche (`.catalog-slab`). Con el orden "Destacados", Slabs PSA y Cartas raw
usan `CatalogView.ordenMezclado(lista, categoria)`: una mezcla fija por categoría (hash de `categoria:id`) para que
las dos listas no se vean iguales; es estable entre páginas. "Todo", "Sellados" y los demás órdenes no cambian.

**Expansiones y paginación.** `EXPANSIONES` (`js/modelos/data.js`) agrupa los `set` en expansiones con `slug`; cada
producto recibe `expansion`. Hay un solo menú "Catálogo" en la navbar: el botón `#catalog-toggle` abre hacia abajo
`#catalog-menu` (`app.renderCatalogMenu()`: categorías Todo/Slabs PSA/Raw/Sellados + expansiones de
`app.renderExpansionsMenu()` que llevan a `catalogo.html?set=<slug>`); se maneja con flechas, Esc y clic fuera. El catálogo muestra
`CatalogView.PAGE_SIZE` (12) productos por página con `?page=`; `getFilteredProducts()` sigue devolviendo la
lista completa (los tests lo usan) y `paginate()` corta solo al renderizar.

**Dos buscadores.** El de la navbar (`app.renderLiveSearchDropdown` / `executeGlobalSearch`) busca solo en el
inventario y lleva a `pages/catalogo.html?q=`. "Explorar cartas" (`pages/busqueda.html`, `SearchResultsView`)
consulta la API pública vía `PokemonAPI` (pokemontcg.io → TCGdex) solo como referencia, sin compra. Muestra el
precio de mercado real de la API (`precioMercado`, TCGplayer/Cardmarket; con TCGdex se pide al abrir el detalle
con `PokemonAPI.fetchMarketPrice`), nunca el `precioEstimado` calculado;
enlaza a la ficha si la carta coincide (nombre + número o set) con un producto en stock.
Los resultados van de la expansión más nueva a la más antigua: pokemontcg.io con `orderBy=-set.releaseDate` y TCGdex
con `PokemonAPI.ordenarPorExpansion` (posición del set en `/v2/en/sets`, máx. 3 cartas por expansión, sin sets de
TCG Pocket). El selector "Expansión" (`SelectorExpansion`, lista de `PokemonAPI.instance.fetchExpansions()`) filtra
por expansión (`?exp=<id TCGdex>`); con expansión elegida se puede buscar sin texto.

**Pedidos y seguimiento.** `pages/seguimiento.html` (`TrackingView`) muestra "Mis pedidos" con sesión y el
detalle con `?order=`. El avance es simulado por tiempo desde `fecha_creacion` (`MILESTONES_MIN`: 2/5/10 min)
y se guarda con `actualizar_estado_orden` (nunca retrocede). Paso 0 = cancelado (`cancelar_orden`, solo en
preparación, devuelve stock). Ya no se pide la cédula al entregar: la cédula solo sirve para la factura y para
buscar un pedido sin sesión. Efectivo + retiro muestra "Pago pendiente". El pago con tarjeta se puede
cancelar desde el diálogo (`CheckoutControlador.cancelPayment`) y la tarjeta `4000 0000 0000 0226` simula una
cancelación del banco. Contraseñas: `cambiar_password` (perfil) y `restablecer_password` (login `?tab=recover`,
verifica correo + cédula, sin correo electrónico).

**Checkout.** Solo con cuenta: "Ir a pagar" (`CheckoutControlador.irAPagar`) lleva sin sesión a
`login.html?volver=checkout` y `app.destinoTrasSesion()` devuelve al checkout tras entrar o registrarse
(`Store.data.volverA`, también `admin`). Sin sesión el checkout muestra `#checkout-bloqueado`. El paso 1 es
"¿Cómo quieres recibir tu pedido?": `deliveryMethod` empieza en `''` (sin costo de envío hasta elegir) y se guarda en
sessionStorage; con `pickup` no se piden dirección ni ciudad (`CheckoutView.billingRules()`) y se muestra la tienda.
Nombre único: "Retiro en tienda" (`Store.nombreEntrega()`). Los datos de facturación salen de la cuenta
(`#checkout-use-account`, campos en solo lectura) y solo se guardan en el perfil con `#checkout-save-profile`.

**Panel de administración.** `pages/admin.html` (navbar y footer de la tienda, `data-page="admin"`, `noindex`) +
`js/vistas/admin.js` (estado) + `js/controladores/admin-controlador.js` + `js/vistas/react/panel-inventario.jsx`
(pestañas Resumen, Productos, Nuevo producto, Movimientos, Reposiciones, Pedidos, Reportes, Usuarios, Auditoría, cada una con
su permiso y su grupo en `AdminView.PESTANAS`; `AdminView.gruposDePestanas()` las agrupa en Inventario/Ventas/Análisis/Administración
y la barra se ajusta en varias líneas en vez de desplazarse; diálogos con `<dialog>`). El botón `#btn-nav-admin` está oculto en los 13 HTML y
`app.mostrarBotonAdmin()` lo muestra si el rol está en `app.ROLES_DEL_PANEL` (el login devuelve `rol` y `permisos`). Usa la sesión de
la tienda (`AdminControlador.enlazar`) y las RPC de `base-datos/supabase/admin_rpc.sql` (CRUD: `admin_crear_producto`,
`admin_editar_producto`, `admin_actualizar_precio`, `admin_registrar_ingreso`, `admin_eliminar_producto` →
`PRODUCTO_CON_VENTAS`, `admin_cambiar_activo`), que exigen un permiso con `_exigir_permiso(p_token, 'PERMISO')` (ver "Versión 31").
El rol solo se asigna a mano (SQL Editor o `npm run crear-admin`); nunca escribir correos reales en el repositorio.
Los productos que solo existen en la BD entran a la tienda con `Store.agregarProductosNuevos()`.

**Stock automático.** El stock nunca se escribe a mano: `_mover_stock` (Supabase) / `stock.moverStock()`
(`servidor/modelos/stock-modelo.js`) cambia `stock_disponible`, registra `movimientos_stock` (VENTA, CANCELACION,
INGRESO, REPOSICION) y, si queda en o bajo `stock_minimo`, crea una fila en `reposiciones` (EN_CAMINO, llega a los
3 min, `cantidad_reposicion` = 5). `procesar_reposiciones()` recibe las vencidas (al cargar el catálogo, al comprar y
en el panel). Mínimo por defecto: Raw 2, sellado 1, PSA 0 (`stockMinimoPorGrado` en `servidor/base-datos/semilla.js`).

**React.** Solo en el panel de inventario y en "Explorar cartas". React 18.3.1 UMD + ReactDOM desde unpkg
(React 19 ya no publica UMD). Los componentes se escriben en JSX en `js/vistas/react/*.jsx` (`base-react.jsx`: `Icono`
con los iconos de `lucide.icons`, `usarVista`, `montar`; `panel-inventario.jsx`; `explorar-cartas.jsx`) y
`npm run compilar-react` (esbuild, `React.createElement`, sin `@__PURE__`) genera los `.js` de la misma carpeta, que son
los que cargan las páginas y los tests. **Los `.js` de `vistas/react/` son generados: editar siempre el `.jsx` y
compilar**; se suben a git porque GitHub Pages no compila (`test_react_y_orden` comprueba que estén al día). El estado vive en la vista (`AdminView`, `SearchResultsView`, con `suscribir/notificar/version`);
el controlador lo cambia y llama a `notificar()`; los componentes leen con `usarVista()` (useSyncExternalStore).
`SearchResultsView.render()` devuelve `<div id="raiz-busqueda">` y `afterRender()` monta `ExplorarCartas`; el diálogo
de la carta sigue usando `app.openDialog/closeDialog`. En los componentes usar nombres de React (`className`, `htmlFor`,
`onClick`), nunca `onclick` en texto ni `innerHTML`. Los tests dibujan los componentes con `prepararReact(sandbox)` de
`tests/test_harness.mjs` (react-dom/server) y leen `ComponentesBusqueda` / `PanelInventario`; el texto sale escapado
(`"` → `&quot;`).

**Imágenes.** Cartas en `assets/img/cards/` (con URL externa de `images.pokemontcg.io` como fallback),
sellados en `assets/img/sealed/<id>/` (vistas frontal/lateral/superior/perspectiva para el visor 3D),
fotos de sobres en `assets/img/packs/` como WebP (`tools/optimizar_sobres.py`); los sobres con
`fotoProvisional: true` usan un SVG de `tools/generar_sobres.js` hasta tener foto.
La carta 3D explicativa (`js/vistas/card-explainer.js`, home y guía) usa `assets/img/cards/blastoise-ex-151.webp`.

**Home y guía.** El home es corto: hero, ventajas, "¿Qué son las cartas Pokémon?" (lenguaje para público
general), la carta 3D con puntos explicativos, destacados, sobres y expansiones; las secciones `.reveal` aparecen
al hacer scroll (sin animación con reduced-motion). Ya no hay pantalla de carga. `pages/guia.html` (`GuideView`) explica productos,
partes de una carta, estados, notas PSA, cómo comprar, qué significa cada color y preguntas frecuentes.

**Logo.** `assets/img/logo/logo.png` (mono con caja de cartas, trazo blanco sobre transparente, para la navbar y el footer
navy) sale de `assets/img/logo/logo-original.jpeg`; `favicon.ico`, `assets/img/icons/favicon-32.png` y
`apple-touch-icon.png` lo llevan sobre un cuadrado navy. Los HTML enlazan los iconos con `?v=27` para que el navegador no use el icono
viejo guardado en caché: si se cambia el icono, subir ese número en los 13 HTML.

**Documentación.** `docs/guia-del-codigo.md` (explicación del código para la defensa),
`docs/tarjetas-de-prueba.md` (tarjetas para el checkout), `docs/guia-inventario.md` (panel de administración y
stock automático), `docs/guia-base-datos.md` (Data Warehouse, replicación, distribución, paralelismo, roles y datos personales), `docs/replica-pgadmin.md` (réplica en otra computadora), `docs/distribucion-pgadmin.md` (distribución en otra computadora). Los manuales de usuario y técnico (.docx) están fuera del repositorio, en la carpeta `IHC/`. Ya no hay plan de trabajo ni capturas. No guardar en `docs/` prompts ni planes internos de trabajo con IA.

**Zip de entrega.** Para enviar la página: `index.html`, `favicon.ico`, `pages/`, `css/`, `js/`, `assets/`,
`servidor/`, `base-datos/` (sin `.sqlite`), `package.json` (sin `test` ni `devDependencies`), `package-lock.json`, `README.md`
y `GUIA-DEL-CODIGO.md` (copia de `docs/guia-del-codigo.md`); sin `CLAUDE.md`,
`.claude/`, `tests/`, `tools/`, `docs/` ni `node_modules/`.

**Versión 29: base de datos avanzada (Supabase).** Dos proyectos gratis: principal `dlbsjkdolegcxcnwgike` (tienda + esquema
`dw`) y réplica `ihniatltljigvbmjccjr` ("graded-sealed-replica", sa-east-1). Las contraseñas de la base las escribe siempre el
usuario en el SQL Editor (user mappings); nunca van en el repositorio.
- Data Warehouse (`dw-esquema.sql`, `dw-etl.sql`, `dw-olap.sql`): estrella con `dw.fact_ventas` (RANGE por fecha, LIST por región)
  y dimensiones; `dw.cargar_dw()` (pg_cron `cargar_dw_cada_hora`) carga las ventas reales de 2026 y refresca las vistas
  materializadas; `dw.generar_ventas()` crea historial sintético (`origen = 'SINTETICO'`); `dw.reporte_dw()` usa ROLLUP, CUBE y ventanas.
- Paralelismo (`paralelismo.sql`): `dw.medir_paralelismo()` compara 0 y 2 workers y guarda los planes en `dw.pruebas_paralelismo`.
- Distribución (`distribucion.sql` en el principal, `distribucion-replica.sql` en la réplica): `postgres_fdw` (servidor
  `nodo_replica` por el pooler `aws-0-sa-east-1`) y `dblink`. Desde v31 cada año cerrado es su propia tabla foránea
  (`dw.fact_ventas_2024`, `dw.fact_ventas_2025`; 120 071 filas en la réplica). Una partición foránea necesita los mismos CHECK que la
  tabla padre.
- Replicación: `CREATE SUBSCRIPTION` no funciona entre proyectos gratis (directo solo IPv6 y el pooler no habla el protocolo de
  replicación). En v29 era por extracción (`replicacion-replica.sql` + `replicacion-extraccion.sql`, MERGE completo); desde v31 ese
  MERGE solo sirve para la carga inicial y para reparar, y la replicación es incremental (CDC, ver "Versión 31"). La publicación
  `pub_tienda` queda creada para un plan de pago.
- Panel: pestaña "Reportes" (`admin_reporte_dw`, `admin_estado_bd`, `admin_actualizar_dw`, `admin_medir_paralelismo`) y pestaña
  "Usuarios" solo para `ADMIN_PRINCIPAL` (`admin_listar_usuarios`, `admin_cambiar_rol`). SQLite calcula los reportes en
  `servidor/modelos/reporte-modelo.js` y responde `SOLO_SUPABASE` para réplica y paralelismo; `npm run crear-admin -- correo --principal`.
- Reportes sin esperar a la réplica (v30): ninguna RPC del panel consulta tablas foráneas. pg_cron `estado_remoto_cada_minuto`
  (`dw.refrescar_estado_remoto`) guarda en `dw.estado_remoto` las filas del fragmento remoto y las últimas sincronizaciones, y
  `admin_estado_bd` las lee de ahí. "Ejecutar ETL ahora" (`dw.cargar_datos_dw`) carga los datos al instante y deja el refresco de las
  vistas OLAP (~25 s, leen las filas remotas) en `dw.solicitudes_olap`, que atiende `atender_olap_cada_minuto`. Las vistas se
  refrescan con `refresh materialized view concurrently` (`dw.refrescar_vista`, cada una tiene índice único) para que Reportes
  pueda leerlas mientras se recalculan.

**Versión 31: seguridad, datos del cliente, distribución con criterio y replicación CDC.** Guía completa en
`docs/guia-base-datos.md`.
- Roles (`seguridad.sql`): `ADMIN_PRINCIPAL` (Dueño), `ADMIN` (Gerente), `VENTAS`, `BODEGA`, `CLIENTE_REGISTRADO`. Matriz en
  `seguridad.rol_permisos` (INVENTARIO_VER, INVENTARIO_EDITAR, STOCK_INGRESAR, PEDIDOS_GESTIONAR, REPORTES_VER, USUARIOS_ADMINISTRAR,
  AUDITORIA_VER); `AdminView.PERMISOS_POR_ROL` es su copia en el frontend. Errores `NO_AUTORIZADO`, `SIN_PERMISO`,
  `SOLO_ADMIN_PRINCIPAL`. Sesiones por `token_hash` (sha256), 8 h empleados / 30 días clientes. 5 fallos en 15 min →
  `CUENTA_BLOQUEADA` (login, `restablecer_password`, `rastrear_orden`); esas RPC devuelven `{error}` en jsonb para que el contador
  persista y `SupabaseAPI.rpc` lo convierte en error. `seguridad.auditoria` es de solo inserción (`AUDITORIA_INMUTABLE`).
- Datos personales (`datos-personales.sql`): PK `usuarios.usuario_id` (uuid); cédula en `cedula_hash` (HMAC, para buscar) +
  `cedula_cifrada`; teléfono, calle, titular de la tarjeta y comprador de cada pedido (`datos_comprador_cifrados`) cifrados con
  pgcrypto y la clave del Vault (`seguridad.cifrar/descifrar/huella`). Máscaras por rol; `admin_ver_entrega` descifra un pedido y lo
  audita. Perfil → "Mis datos": `exportar_mis_datos` (PDF con `ProfileView.documentoMisDatos` y jsPDF 2.5.2 cargado desde jsDelivr solo al
  pulsar el botón, más un enlace JSON para la portabilidad) y `eliminar_mi_cuenta` (anonimiza, conserva los pedidos). SQLite: AES-256-GCM
  (`servidor/modelos/seguridad-modelo.js`) con la clave en `base-datos/sqlite/clave-datos.key` (gitignored, se crea sola).
- Distribución: `dw.mapa_distribucion` (en `dw-esquema.sql`) explica dónde vive cada dato y por qué; Reportes lo muestra.
  `dw.archivar_anio(p_anio)` mueve un año cerrado a la réplica (`dw.crear_archivo` por dblink, copia, compara conteos, adjunta).
  `estado_remoto.filas_por_fragmento` guarda las filas de cada fragmento remoto.
- Replicación CDC: en el principal (`replicacion-cambios.sql`) el trigger `capturar_cambios` de 12 tablas anota en
  `replicacion.cambios` (seq, tabla, op, clave, fila sin datos personales; el comprador como `cliente_ref`, HMAC). En la réplica
  (`replicacion-aplicar.sql`) `replica.aplicar_cambios()` (cron `aplicar_cambios_cada_minuto`, lotes de 500, punto de control y
  confirmación en `replicacion.confirmaciones`), `replica.verificar()` (cron `verificar_replica_cada_10_minutos`, huellas
  conteo + md5, repara con `replica.resincronizar`) y el trigger `solo_lectura` (`REPLICA_SOLO_LECTURA`). Script de comprobación:
  `verificar-replicacion.sql`. Consultas para la defensa (solo lectura, sin datos personales en claro): `consultas-principal.sql`
  (distribución, replicación, DW, paralelismo, seguridad) y `consultas-replica.sql`. El panel lee `replicacion.estado()` (local) y la copia de `dw.estado_remoto`, nunca la réplica en vivo.
- Réplica en otra computadora (pgAdmin 4, PostgreSQL 17+ local): `base-datos/pgadmin/replica-pc.sql` (12 tablas, `origen` y `replica`,
  sin pg_cron), `conectar-principal.sql` (user mapping con `replicador`; el usuario pone la contraseña y no guarda el archivo) y
  `demostracion.sql`. No confirma en `replicacion.confirmaciones`: guarda su propio punto de control y, si faltan cambios purgados,
  `replica._necesita_copia_completa` hace la copia completa. `call replica.seguir(min, seg)` replica en vivo. Guía: `docs/replica-pgadmin.md`.
- Distribución en otra computadora (pgAdmin 4): `base-datos/pgadmin/distribucion-pc.sql` crea en la PC `dw.fact_ventas` particionada
  con 2023 local (`call dw.cargar_2023()`, procedimiento que copia 2024 de São Paulo mes a mes con commit y hasta 3 reintentos por mes), 2024-2025 foráneas en São Paulo (`nodo_archivo`, `distribuidor`) y
  2026-2027 foráneas en Oregón (`nodo_principal`, `replicador`), más `dw.mapa_fragmentos`; `conectar-distribucion.sql` y
  `demostracion-distribucion.sql`. En Oregón, `supabase/distribucion-pc-principal.sql` (aplicado el 2026-12-16) da a `replicador`
  solo SELECT sobre `dw.fact_ventas_2026/2027` y añade la fila 9 de `dw.mapa_distribucion`. Guía: `docs/distribucion-pgadmin.md`.
- Roles de conexión mínimos: `replicador` (principal) y `distribuidor` (réplica), creados NOLOGIN; el usuario les pone contraseña
  y cambia los user mappings a mano. Nunca leer ni escribir esas contraseñas ni consultar las opciones de los user mappings.

**Lógica TCG (v29).** `logica-tcg.sql`: `v_catalogo.en_camino` (unidades de reposición por grado, `_en_camino_por_grado`) y la RPC
`verificar_bolsa(p_items)` (stock, precio y reposición vigentes por ítem; en SQLite `productos.verificarBolsa`). `Store.verificarBolsa()`
ajusta cantidades y precios; `Store.estadoItemBolsa()` marca `agotado`/`ajustar` y la bolsa no deja pagar hasta resolverlo
(`CheckoutControlador.revisarBolsa` al abrir la bolsa, en "Ir a pagar" y antes de cobrar). "Quedan N" (1 a 3 unidades,
`CatalogView.POCAS_UNIDADES`) en tarjetas, buscador, botones de grado y ficha. La ficha de una carta tiene "Compara los grados"
(`PDPView.comparacionDeGrados`, se repinta con `ProductoControlador.pintarComparador`) y la de una caja "Precio por sobre"
(`PDPView.analisisDeSellado`: compara con el sobre suelto de la misma expansión y la misma edición 1st/Unlimited). En los botones de
grado el precio lleva `.grado-precio` y el aviso `.grado-aviso`.

**Estilo visual.** Colores con significado: verde `#047857` (hover `#065F46`) para avanzar/comprar/éxito, rojo
`#BE123C` solo para cancelar, eliminar, errores y "Agotado", ámbar `#B45309` sobre `#FEF3C7` para avisos, azul
`#1D4ED8` para enlaces y navy `#0F172A` para navegación y botones secundarios. Letra base más grande:
`tailwind.config` de cada HTML redefine `xs` 14px, `sm` 16px y `base` 17px. Sin degradados ni brillos decorativos, esquinas `rounded-lg` (tarjetas)
y `rounded-md` (botones/inputs), sombras suaves, textos de tienda (sin "bóveda/inversión"). El footer no se toca.

## Decisiones vigentes

- **Google Sign-In / GIS está DESCARTADO.** No añadir ni mantener código de Google. Si aparece código GIS,
  consultar antes de eliminarlo.
- **El router por hash está DESCARTADO.** La navegación es multipágina con enlaces normales; JS solo aporta
  la lógica de cada página. Si queda código del router hash, proponer eliminarlo.
- **El proyecto debe seguir siendo multipágina** (requisito académico): no fusionar los HTML en uno.
  Navbar y footer iguales en todas las páginas.
- Archivos en `kebab-case`, sin espacios ni sufijos tipo `-v2`, `-final`, `-copia`; cada archivo nuevo en su
  carpeta (`pages/`, `js/modelos/`, `js/vistas/`, `js/controladores/`, `servidor/…`, `base-datos/…`, `assets/img/…`,
  `tests/`, `docs/`, `tools/`).
- Cero errores en consola.
- Sin comentarios en el código (JS, CSS, HTML, SQL, Python, tests y tools): los nombres de funciones y variables deben
  explicar lo que hacen. Funciones largas se parten en funciones pequeñas con nombre en español.

## Requisitos de calidad que hay que mantener

- Logo oficial de Pokémon en `assets/img/logo/`. Footer con el aviso: "Pokémon y sus marcas pertenecen a
  Nintendo, Creatures Inc. y GAME FREAK. Proyecto académico sin fines comerciales."
- Iconos Lucide coherentes (mismo tamaño y grosor); decorativos con `aria-hidden="true"`, botones solo-icono
  con `aria-label`.
- Imágenes con `alt` descriptivo, `loading="lazy"`, tamaño definido y fallback si fallan.
- WCAG 2.2 AA: HTML semántico (`button` real, no `div` clicables), contraste ≥ 4.5:1, foco visible y no tapado
  por elementos fijos, objetivos táctiles ≥ 24×24 px, formularios con `label` y errores en `aria-live`,
  sin pedir datos repetidos, alternativa sin arrastre para el visor 3D, respetar `prefers-reduced-motion`.
- Teclado: todo usable con Tab/Shift+Tab/Enter/Espacio/Esc; enlace "Saltar al contenido"; diálogos y drawer
  atrapan el foco (`app.openDialog/closeDialog`), cierran con Esc y devuelven el foco; visor 3D girable con
  flechas; al cargar una página el foco va al encabezado de la vista.

## Forma de trabajar

- Para cambios grandes, proponer un plan antes de editar.
- Nunca borrar archivos sin aprobación explícita del usuario; antes, verificar con grep que no estén
  referenciados en HTML, JS, tests ni tools.
- Ejecutar los tests después de cada cambio relevante.
