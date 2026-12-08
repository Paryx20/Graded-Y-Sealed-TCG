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
npm run crear-admin -- correo                   # rol ADMIN en la base SQLite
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
`base-datos/supabase/schema.sql` → `base-datos/supabase/funciones_rpc.sql` → `base-datos/supabase/admin_rpc.sql` → `base-datos/supabase/seed_catalogo.sql`.
Sobre la BD que ya existía (v23) se aplicaron el 2026-11-06 `base-datos/supabase/migracion-v24.sql` (cancelaciones, contraseñas,
seguimiento) y `base-datos/supabase/seed-sobres-v24.sql` (8 sobres + 5 cartas). Los sobres tienen 5 unidades de stock.
`base-datos/supabase/migracion-v28.sql` (stock automático, CRUD del panel, `rol` en el login) se genera desde
`schema.sql` + `funciones_rpc.sql` + `admin_rpc.sql`; se aplicó a la BD en vivo el 2026-12-07 (los cambios futuros en las
RPC necesitan su propia migración y la confirmación del usuario).

## Estado de los tests

Hoy pasan 412 de 549. Los 137 fallos están en suites heredadas que prueban funciones ya descartadas
(Google Sign-In/GIS, `decodeJwtResponse`, rutas hash `#tracking`, persistencia Dexie, sesión simulada,
y la compra de cartas de la API con precio estimado):
`challenger_*`, `e2e_requirements_*`, `test_production_*`, `test_reviewer_*`, `test_adversarial_*`, entre otras.
Un cambio no debe aumentar el número de fallos ni romper las suites que hoy están en verde
(`test_pdp_3d_drag`, `test_keyboard_nav`, `test_catalog_stock`, `test_admin`, `test_catalogo_ampliado`,
`test_card_images`, `test_sealed_packs`, `test_condition_pricing`, `test_validations`, `test_cart_toast`,
`test_e2e_suite`, `test_servidor_sqlite`, `test_react_y_orden`, …).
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
(pestañas Resumen, Productos, Nuevo producto, Movimientos de stock, Reposiciones; diálogos con `<dialog>`). El botón
`#btn-nav-admin` está oculto en los 13 HTML y `app.mostrarBotonAdmin()` lo muestra si `currentUser.rol === 'ADMIN'`
(el login devuelve `rol`; una sesión anterior a v28 debe volver a entrar). Usa la sesión de la tienda
(`AdminControlador.enlazar`) y las RPC de `base-datos/supabase/admin_rpc.sql` (CRUD: `admin_crear_producto`,
`admin_editar_producto`, `admin_actualizar_precio`, `admin_registrar_ingreso`, `admin_eliminar_producto` →
`PRODUCTO_CON_VENTAS`, `admin_cambiar_activo`), que exigen `usuarios.rol = 'ADMIN'` (`_exigir_admin`, sesión de 8 h).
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
stock automático). Los manuales de usuario y técnico (.docx) están fuera del repositorio, en la carpeta `IHC/`. Ya no hay plan de trabajo ni capturas. No guardar en `docs/` prompts ni planes internos de trabajo con IA.

**Zip de entrega.** Para enviar la página: `index.html`, `favicon.ico`, `pages/`, `css/`, `js/`, `assets/`,
`servidor/`, `base-datos/` (sin `.sqlite`), `package.json` (sin `test` ni `devDependencies`), `package-lock.json`, `README.md`
y `GUIA-DEL-CODIGO.md` (copia de `docs/guia-del-codigo.md`); sin `CLAUDE.md`,
`.claude/`, `tests/`, `tools/`, `docs/` ni `node_modules/`.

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
