# Guía del código

Explicación de cómo está organizado el código de Graded & Sealed TCG y qué hace cada parte.

## 1. Idea general

Es una tienda **multipágina**: cada sección tiene su propio HTML (`index.html` y `pages/*.html`). Todas las páginas
tienen la misma navbar y el mismo footer, y un `<main id="app-view">` vacío que llena JavaScript.

El código sigue el patrón **Modelo–Vista–Controlador (MVC)**:

| Capa | Carpeta | Qué hace |
|---|---|---|
| Modelo | `js/modelos/` | Los datos y cómo se leen o guardan: catálogo, bolsa, sesión, validaciones y APIs |
| Vista | `js/vistas/` | Dibuja el HTML de cada página y sus efectos visuales (visor 3D, brillo, animaciones) |
| Controlador | `js/controladores/` | Recibe clics y formularios, cambia el modelo y pide a la vista que se vuelva a dibujar |

## 2. Cómo arranca una página

1. El navegador carga el HTML, por ejemplo `pages/producto.html?id=charizard-base`.
2. Al final de la página se cargan los scripts en orden: configuración → modelos → vistas → controladores → `app.js`.
3. `app.js` (el **controlador frontal**) lee `<body data-page="pdp">` y los parámetros de la URL (`?id=`) y los
   guarda en `Store.data`.
4. `app.renderCurrentView()` busca la vista en la tabla `app.VISTAS`, llama a `pintar()` (el `render()` de la vista)
   y pone el HTML en `#app-view`.
5. Después llama a `despues()` (el `afterRender()` de la vista, por ejemplo para activar el visor 3D) y a
   `enlazarControlador()`, que conecta el controlador de esa página.

## 3. Recorrido de una compra

| Paso | Qué hace el usuario | Código que se ejecuta |
|---|---|---|
| 1 | Filtra el catálogo | `CatalogoControlador.updateFilter()` cambia `Store.data.catalogFilters` y la vista `CatalogView` se redibuja |
| 2 | Elige PSA 10 en la ficha | `ProductoControlador.selectCondition('psa10')` guarda el grado, calcula el precio con `PDPView.getConditionPrices()` y actualiza precio, stock y botones |
| 3 | Añade a la bolsa | `ProductoControlador.addToCart()` → `app.addToCart()` agrega el producto a `Store.data.cart` y `Store.saveCart()` la guarda en `localStorage` |
| 4 | Paga | `CheckoutControlador.processPayment()` sigue estos pasos con funciones pequeñas: `validarAntesDePagar()` → `leerFacturacion()` → `leerTarjeta()` → `prepararCuenta()` → `consultarBanco()` → `finalizeOrder()` |
| 5 | Se guarda la orden | `finalizeOrder()` arma la orden con `crearOrden()` y la envía con `SupabaseAPI.saveOrder()`; el servidor revisa stock y precio |
| 6 | Sigue el pedido | `pages/seguimiento.html` (`TrackingView` y `SeguimientoControlador`) muestra el avance y permite cancelar |

## 4. Las dos bases de datos

| Cómo se abre la tienda | Base que usa |
|---|---|
| El link de GitHub Pages o `python -m http.server 5500` | **Supabase** (PostgreSQL en la nube) |
| `npm start` (servidor Express en el puerto 3000) | **SQLite** (`base-datos/sqlite/tienda.sqlite`) |

- `js/configuracion/entorno.js` dice `'supabase'`. Cuando la página la sirve Express, esa misma ruta responde
  `'sqlite'`.
- `SupabaseAPI` (`js/modelos/supabase-api.js`) es la **única puerta a los datos**. Si la base es SQLite, usa
  `LocalAPI` (`js/modelos/local-api.js`), que responde con el mismo formato `{ data, error }`. Las vistas no saben
  qué base hay detrás.
- Las dos bases no se sincronizan: una cuenta creada en `localhost:3000` solo existe en SQLite.

## 5. Las APIs

| API | Dónde está | Para qué |
|---|---|---|
| Funciones RPC de Supabase | `base-datos/supabase/funciones_rpc.sql` y `admin_rpc.sql` | Registro, login con bcrypt, órdenes, seguimiento e inventario |
| API de Express | `servidor/rutas/api.js` → `servidor/controladores/` → `servidor/modelos/` | Las mismas funciones, pero sobre SQLite: `GET /api/catalogo` y `POST /api/rpc/:accion` |
| API pública de cartas | `js/modelos/pokemon-api.js` | "Explorar cartas": busca en pokemontcg.io y, si falla, en TCGdex |

El servidor Express también es MVC: la **ruta** recibe la petición, el **controlador** lee los parámetros
`p_…` y el **modelo** hace la consulta SQLite con las mismas reglas y códigos de error que la función de Supabase.

## 6. React

React se usa en dos páginas: el **panel de inventario** (`pages/admin.html`) y **Explorar cartas**
(`pages/busqueda.html`). React 18 y ReactDOM se cargan por CDN. Los componentes se escriben en archivos **`.jsx`**
con JSX:

```jsx
const EstadoVacio = ({ consulta }) => (
  <div id="search-zero-state">
    <h2>No encontramos resultados para "{consulta}"</h2>
  </div>
);
```

El navegador no entiende JSX, así que `npm run compilar-react` (esbuild) convierte cada `.jsx` en un `.js` en la misma
carpeta (`<div>` pasa a ser `React.createElement('div', …)`). Las páginas cargan ese `.js`. Si se cambia un `.jsx`
hay que volver a compilar; el test `test_react_y_orden` avisa si el `.js` quedó desactualizado.

- `js/vistas/react/base-react.jsx`: `Icono` (iconos Lucide como SVG), `usarVista` (vuelve a dibujar el componente
  cuando cambia el estado) y `montar` (crea la raíz de React).
- `js/vistas/react/panel-inventario.jsx`: `PanelInventario` → `CabeceraAdmin`, `FormularioAcceso`, `Inventario`,
  `FiltrosInventario`, `TablaInventario`, `FilaProducto` y `CampoGrado`.
- `js/vistas/react/explorar-cartas.jsx`: `ExplorarCartas` → `BuscadorCartas` (con `SelectorExpansion`),
  `BusquedasRapidas`, `ResultadosBusqueda` (`EsqueletoCarga`, `EstadoVacio`, `EstadoError`, `GrillaResultados`,
  `TarjetaCarta`) y `DetalleCarta`.

El MVC se mantiene con React:

1. El estado vive en la vista (`AdminView`, `SearchResultsView`): productos, filtros, resultados, mensajes.
2. Los componentes llaman al controlador (`AdminControlador.saveRow()`, `BusquedaControlador.handleInput()`).
3. El controlador cambia el estado y llama a `notificar()`.
4. `usarVista()` detecta el cambio y React vuelve a dibujar solo lo que cambió.

Dentro de cada fila del panel, los valores que se están escribiendo (precio y stock) son estado local del
componente con `React.useState`, y se envían al controlador al pulsar "Guardar cambios".

En Explorar cartas los resultados salen de la expansión más nueva a la más antigua, y el selector "Expansión"
permite buscar solo dentro de una expansión (`BusquedaControlador.cambiarExpansion()`, `?exp=` en la URL).

## 7. Dónde buscar cada cosa

| Quiero ver… | Archivo |
|---|---|
| El catálogo de productos y sus precios de respaldo | `js/modelos/data.js` |
| La bolsa, la sesión y los filtros | `js/modelos/state.js` (`Store`) |
| Las validaciones (cédula, tarjeta, teléfono) | `js/modelos/validators.js` |
| La navegación, la navbar y los diálogos | `js/controladores/app.js` |
| El orden mezclado de Slabs PSA y Cartas raw | `js/vistas/catalog.js` (`ordenMezclado`) |
| El visor 3D de la carta | `js/vistas/pdp.js` (`bindCard3DController`) |
| El pago con tarjeta | `js/controladores/checkout-controlador.js` |
| La conexión con SQLite | `servidor/base-datos/conexion.js` |
| Las tablas | `base-datos/supabase/schema.sql` y `base-datos/sqlite/schema.sql` |
