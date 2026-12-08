# Graded & Sealed TCG

Tienda online de cartas Pokémon: singles raw, slabs certificados PSA, producto sellado y sets.
Proyecto académico de la materia Interacción Humano-Computador (PUCE). No tiene fines comerciales.

> Pokémon y sus marcas pertenecen a Nintendo, Creatures Inc. y GAME FREAK.

## Funcionalidades

- Catálogo con filtros por categoría, era, energía y precio; solo muestra lo que tiene stock en cada grado.
- Ficha de producto con visor 3D de la carta o de la caja sellada.
- Menú "Catálogo" desplegable con las categorías y las expansiones.
- Bolsa de compras con control de stock y opción de deshacer.
- Checkout solo con cuenta: primero se elige envío o retiro en tienda y los datos de facturación salen del perfil.
- Panel de administración (botón visible solo para el rol ADMIN) con alta, edición, ocultar y borrado de productos.
- Stock automático: ventas, cancelaciones, ingresos y reposiciones al proveedor quedan en un historial; nadie escribe el stock a mano.
- Registro e inicio de sesión con contraseñas cifradas con bcrypt (funciones RPC en Supabase o API de Express con SQLite).
- Perfil con historial de órdenes y seguimiento de pedidos.
- Buscador de la tienda (solo inventario) y página "Explorar cartas", que consulta la API pública de Pokémon TCG solo como referencia.

## Stack

- **Frontend:** HTML5, JavaScript (ES6+, funciones flecha), Tailwind CSS y Lucide Icons por CDN.
- **React 18 (framework del frontend):** dibuja el panel de inventario (`pages/admin.html`) y "Explorar cartas"
  (`pages/busqueda.html`). Los componentes se escriben en JSX (`.jsx`) y `npm run compilar-react` (esbuild) los convierte a `.js`.
- **Servidor (framework):** Express.js, organizado en rutas → controladores → modelos.
- **Bases de datos (dos):**
  - **Supabase** (PostgreSQL en la nube): la usa la tienda cuando se abre con el link o con un servidor estático.
  - **SQLite** (archivo local `base-datos/sqlite/tienda.sqlite`): la usa la tienda cuando se abre con `npm start`.
    Funciona sin internet y se crea sola la primera vez con el mismo catálogo que Supabase.
- **Tests:** `node:test`, el runner que viene con Node.js.

## Estructura (Modelo–Vista–Controlador)

```
index.html, pages/              Páginas HTML (una por sección, con navbar y footer iguales)
css/                            Estilos propios
assets/                         Logo, iconos, cartas, sellados, sobres y video
js/
  configuracion/                supabase-config.js (clave pública) y entorno.js (qué base usar)
  modelos/                      MODELO: datos y acceso a datos
                                data.js (catálogo), state.js (Store: bolsa, sesión, filtros), validators.js,
                                supabase-api.js (interfaz común de las dos bases), local-api.js (SQLite vía Express),
                                pokemon-api.js (API pública de cartas)
  vistas/                       VISTA: un archivo por página que dibuja el HTML (render) y sus efectos visuales
    react/                      componentes React en JSX: base-react.jsx (Icono, usarVista, montar),
                                panel-inventario.jsx y explorar-cartas.jsx; los .js son la versión compilada
  controladores/                CONTROLADOR: reciben clics y formularios, cambian el modelo y redibujan la vista
    app.js                      controlador frontal: lee la página y la URL, elige la vista, navbar, bolsa y diálogos
    catalogo-controlador.js     filtros, orden, páginas y "añadir rápido"
    producto-controlador.js     grado, cantidad y añadir a la bolsa
    checkout-controlador.js     entrega, tarjeta, pago y cancelación del pago
    cuenta-controlador.js       iniciar sesión, registro y recuperar contraseña
    perfil-controlador.js       datos del perfil y cambio de contraseña
    seguimiento-controlador.js  buscar y cancelar pedidos
    busqueda-controlador.js     "Explorar cartas" (API pública)
    admin-controlador.js        panel de inventario
servidor/                       Servidor Express (también en MVC)
  servidor.js, app.js           arranque y configuración de Express
  rutas/api.js                  rutas de la API (/api/catalogo, /api/rpc/:accion)
  controladores/                catalogo, usuarios, ordenes y admin: reciben la petición y llaman al modelo
  modelos/                      producto, usuario y orden: reglas de negocio y consultas SQLite
  base-datos/                   conexión, semilla del catálogo, crear-admin y reiniciar-base
base-datos/
  supabase/                     esquema, funciones RPC, migraciones y seed de PostgreSQL (Supabase)
  sqlite/                       esquema de SQLite (tienda.sqlite se genera sola, no se sube a git)
tests/                          pruebas unitarias y de integración
tools/                          scripts para regenerar el seed y las imágenes provisionales
docs/                           guía del código, guía de inventario y tarjetas de prueba
```

La explicación paso a paso del código (MVC, recorrido de una compra, las dos bases, las APIs y React) está en
[docs/guia-del-codigo.md](docs/guia-del-codigo.md).

Ejemplo del flujo al elegir PSA 10 en la ficha de un producto: el clic en `pages/producto.html` llama a
`ProductoControlador.selectCondition('psa10')` (controlador), que actualiza `Store` (modelo), y `PDPView`
(vista) muestra el nuevo precio y stock.

Los controladores y el código suelto usan funciones flecha (`const f = (x) => …`). En las vistas y en `Store`,
los métodos que usan `this` (`render() {}`, `save() {}`) se escriben como método abreviado: con una flecha
`this` dejaría de apuntar al objeto.

## Cómo ejecutarlo

### Opción 1 · Con el link o un servidor estático (base: Supabase)

Si la página está publicada (por ejemplo en GitHub Pages), basta abrir el link: usa Supabase y solo necesita internet.
En local, desde la raíz del proyecto (abrir el HTML con `file://` no funciona):

```bash
python -m http.server 5500
```

y abre <http://localhost:5500>.

> El plan gratuito de Supabase **pausa el proyecto tras 7 días sin uso**. Si la tienda muestra el aviso
> "catálogo sin conexión", entra al panel de Supabase y pulsa *Restore project*.

### Opción 2 · Desde el zip, con Express (base: SQLite, sin internet)

Necesita [Node.js](https://nodejs.org) 22.13 o superior (la versión LTS actual sirve). En la carpeta del proyecto:

```bash
npm install
npm start
```

y abre <http://localhost:3000>. La primera vez se crea `base-datos/sqlite/tienda.sqlite` con el catálogo inicial;
las cuentas y pedidos que se hagan quedan guardados ahí. No hace falta instalar PostgreSQL ni conocer ninguna contraseña.

Comandos útiles (con el servidor detenido):

```bash
npm run reiniciar-base                     # vuelve la base SQLite al catálogo inicial
npm run crear-admin -- correo@ejemplo.com  # da acceso al panel de inventario (pages/admin.html) a una cuenta
```

### Para enviar el proyecto a otra persona

Comprime la carpeta **sin** `node_modules/` ni `base-datos/sqlite/tienda.sqlite` (se crean solos con
`npm install` y `npm start`). Para que la página funcione bastan `index.html`, `favicon.ico`, `pages/`, `css/`,
`js/`, `assets/`, `servidor/`, `base-datos/`, `package.json` y `package-lock.json`.

Para los tests y para compilar los componentes también se instalan `react`, `react-dom` y `esbuild` como
dependencias de desarrollo (en el navegador React se carga por CDN). Después de cambiar un `.jsx` hay que ejecutar
`npm run compilar-react`.

### Base de datos en Supabase desde cero

La conexión está en `js/configuracion/supabase-config.js` y solo usa la clave pública (*publishable key*).
En el editor SQL de Supabase ejecuta, en orden, `base-datos/supabase/schema.sql`, `funciones_rpc.sql`,
`admin_rpc.sql` y `seed_catalogo.sql`. Sobre una base creada antes de la versión 28, ejecuta una sola vez
`base-datos/supabase/migracion-v28.sql`.

Las tarjetas de prueba para el checkout están en [docs/tarjetas-de-prueba.md](docs/tarjetas-de-prueba.md), y la guía
del panel de administración y del stock automático en [docs/guia-inventario.md](docs/guia-inventario.md).

## Tests

```bash
npm test
```
