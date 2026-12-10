import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');

const ROOT = process.cwd();
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const memoria = () => {
  const mapa = new Map();
  return {
    getItem: k => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    removeItem: k => mapa.delete(k)
  };
};

const cargarTienda = ({ verificar = async () => [] } = {}) => {
  const avisos = [];
  const llamadas = [];
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    localStorage: memoria(),
    sessionStorage: memoria(),
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: { location: { href: '' } },
    SupabaseAPI: {
      isOnline: () => true,
      verificarBolsa: async items => { llamadas.push(items); return verificar(items); }
    }
  };
  vm.createContext(sandbox);
  vm.runInContext([
    read('js/modelos/data.js'),
    read('js/modelos/state.js'),
    read('js/vistas/catalog.js'),
    read('js/vistas/pdp.js'),
    read('js/controladores/producto-controlador.js'),
    read('js/vistas/cart.js'),
    read('js/controladores/checkout-controlador.js'),
    `const app = {
      url: (ruta, params) => ruta + (params ? '?' + new URLSearchParams(params).toString() : ''),
      refreshIcons() {}, updateCartBadge() {}, renderCurrentView() { globalThis.__renders = (globalThis.__renders || 0) + 1; },
      showToast(mensaje, tipo) { globalThis.__avisos.push({ mensaje, tipo }); },
      go() {}
    };`,
    'globalThis.__out = { PRODUCTS, Store, CatalogView, PDPView, CartView, CheckoutControlador };'
  ].join('\n;\n').replace('globalThis.__avisos.push', '__avisos.push'), Object.assign(sandbox, { __avisos: avisos }));
  return { ...sandbox.__out, avisos, llamadas, sandbox };
};

const cartaConGrados = PRODUCTS => PRODUCTS.find(p => p.tipo_discriminador === 'CARTA_INDIVIDUAL'
  && p.precios.raw && p.precios.psa8 && p.precios.psa9 && p.precios.psa10);

const itemDeBolsa = (producto, grado, cantidad, precio) => ({
  id: `${producto.id}-${grado}`,
  name: producto.nombre,
  condition: grado,
  price: precio,
  quantity: cantidad,
  imageLocal: producto.imagenLocal,
  imageFallback: producto.imagenFallbackUrl
});

test('El comparador de grados calcula cuántas veces vale cada nota frente a Raw', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.precios = { raw: 100, psa8: 160, psa9: 240, psa10: 450 };
  carta.stock = { raw: 8, psa8: 2, psa9: 0, psa10: 1 };
  carta.enCamino = { psa9: 5 };
  const filas = PDPView.comparacionDeGrados(carta);
  assert.deepEqual([...filas.map(f => f.grado)], ['raw', 'psa8', 'psa9', 'psa10']);
  assert.equal(filas[0].veces, null);
  assert.equal(filas[1].veces, 1.6);
  assert.equal(filas[3].veces, 4.5);
  assert.equal(filas[3].diferencia, 350);
  assert.equal(filas[2].agotado, true);
  assert.equal(PDPView.textoDisponibilidad(filas[2]), 'Agotado · llegan 5 pronto');
  assert.equal(PDPView.textoDisponibilidad(filas[1]), 'Quedan 2');
  assert.equal(PDPView.textoDisponibilidad(filas[3]), 'Queda 1');
  assert.equal(PDPView.textoDisponibilidad(filas[0]), '8 disponibles');
});

test('La tabla de grados marca el elegido y no ofrece elegir lo agotado', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.precios = { raw: 100, psa8: 160, psa9: 240, psa10: 450 };
  carta.stock = { raw: 8, psa8: 2, psa9: 0, psa10: 1 };
  const html = PDPView.renderComparadorGrados(carta, 'psa10');
  assert.ok(html.includes('id="pdp-comparador-grados"'));
  assert.ok(html.includes('Compara los grados'));
  assert.ok(html.includes('×4.5 · +$350.00'));
  assert.ok(html.includes('Elegido'));
  assert.ok(html.includes("ProductoControlador.selectCondition('psa8')"));
  assert.ok(!html.includes("ProductoControlador.selectCondition('psa9')"), 'un grado agotado no se puede elegir');
  assert.ok(!html.includes("ProductoControlador.selectCondition('psa10')"), 'el grado elegido no repite el botón');
});

test('La ficha de una carta incluye el comparador y la de un sellado no', () => {
  const { PRODUCTS, PDPView, Store } = cargarTienda();
  Store.data.currentPdpProduct = cartaConGrados(PRODUCTS);
  Store.data.pdpSelectedCondition = 'raw';
  assert.ok(PDPView.render().includes('pdp-comparador-grados'));
  Store.data.currentPdpProduct = PRODUCTS.find(p => p.id === 'booster-team-rocket');
  assert.ok(!PDPView.render().includes('pdp-comparador-grados'));
});

test('"Quedan N" aparece solo con 1 a 3 unidades', () => {
  const { PRODUCTS, CatalogView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 2, psa8: 0, psa9: 3, psa10: 10 };
  assert.equal(CatalogView.pocasUnidades(carta, 'raw'), 2);
  assert.equal(CatalogView.pocasUnidades(carta, 'psa9'), 3);
  assert.equal(CatalogView.pocasUnidades(carta, 'psa8'), null);
  assert.equal(CatalogView.pocasUnidades(carta, 'psa10'), null);
  assert.equal(CatalogView.textoPocasUnidades(1), 'Queda 1');
  assert.ok(CatalogView.renderPocasUnidades(carta, 'raw').includes('Quedan 2'));
  assert.equal(CatalogView.renderPocasUnidades(carta, 'psa10'), '');
});

test('La tarjeta del catálogo avisa cuando quedan pocas unidades', () => {
  const { PRODUCTS, CatalogView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 1, psa8: 0, psa9: 0, psa10: 0 };
  const html = CatalogView.renderCardsGrid([carta]);
  assert.ok(html.includes('pocas-unidades') && html.includes('Queda 1'));
});

test('La insignia de stock de la ficha muestra lo que llega cuando el grado está agotado', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 0, psa10: 3 };
  carta.enCamino = { raw: 5 };
  assert.ok(PDPView.renderStockBadge(carta, 'raw').includes('Agotado · llegan 5 unidades pronto'));
  assert.ok(PDPView.renderStockBadge(carta, 'psa10').includes('Quedan 3 unidades'));
});

test('Una caja calcula el precio por sobre y el ahorro frente a los sobres sueltos', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const caja = PRODUCTS.find(p => p.id === 'booster-team-rocket');
  const analisis = PDPView.analisisDeSellado(caja);
  assert.equal(analisis.sobres, 36);
  assert.equal(analisis.porSobre, Math.round((caja.precioUnitario / 36) * 100) / 100);
  assert.equal(analisis.sobre.id, 'booster-pack-team-rocket-1999');
  assert.ok(analisis.diferenciaPct > 0);
  const html = PDPView.renderFactorySpecs(caja);
  assert.ok(html.includes('id="pdp-precio-por-sobre"'));
  assert.ok(html.includes(`Ahorras ${analisis.diferenciaPct}%`));
});

test('Una caja 1st Edition no se compara con sobres Unlimited y un sobre suelto no muestra precio por sobre', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const fossil = PDPView.analisisDeSellado(PRODUCTS.find(p => p.id === 'booster-box-fossil-1999'));
  assert.equal(fossil.sobre, null);
  assert.equal(PDPView.analisisDeSellado(PRODUCTS.find(p => p.id === 'booster-pack-151-2023')), null);
});

test('Cuando la caja cuesta más que sus sobres explica por qué', () => {
  const { PRODUCTS, PDPView } = cargarTienda();
  const etb = PRODUCTS.find(p => p.id === 'etb-crown-zenith');
  const analisis = PDPView.analisisDeSellado(etb);
  assert.ok(analisis.diferenciaPct <= 0);
  assert.ok(PDPView.renderPrecioPorSobre(etb).includes('promo y accesorios'));
});

test('verificar_bolsa ajusta cantidades, precios y marca lo agotado', async () => {
  const { PRODUCTS, Store } = cargarTienda({
    verificar: async items => items.map(item => (item.grado === 'raw'
      ? { ...item, disponible: true, stock: 1, precio: 120, en_camino: 0 }
      : { ...item, disponible: true, stock: 0, precio: 450, en_camino: 5 }))
  });
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 5, psa10: 5 };
  Store.data.cart = [itemDeBolsa(carta, 'raw', 3, 100), itemDeBolsa(carta, 'psa10', 1, 450)];
  const cambios = await Store.verificarBolsa();
  assert.deepEqual([...cambios.ajustados], [carta.nombre]);
  assert.deepEqual([...cambios.precios], [carta.nombre]);
  assert.deepEqual([...cambios.agotados], [carta.nombre]);
  assert.equal(Store.data.cart[0].quantity, 1);
  assert.equal(Store.data.cart[0].price, 120);
  assert.equal(Store.estadoItemBolsa(Store.data.cart[1]), 'agotado');
  assert.equal(Store.getEnCamino(carta.id, 'psa10'), 5);
  assert.equal(Store.itemsAgotados().length, 1);
});

test('La bolsa marca lo agotado y no deja ir a pagar hasta quitarlo', () => {
  const { PRODUCTS, Store, CartView } = cargarTienda();
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 0, psa10: 4 };
  carta.enCamino = { raw: 5 };
  Store.data.cart = [itemDeBolsa(carta, 'raw', 1, 100), itemDeBolsa(carta, 'psa10', 1, 450)];
  const html = CartView.render();
  assert.ok(html.includes('Ya no está disponible: llegan 5 unidades pronto'));
  assert.ok(html.includes('id="cart-blocked-hint"'));
  assert.ok(/id="cart-checkout-btn"\s+disabled/.test(html));
  Store.data.cart = [itemDeBolsa(carta, 'psa10', 1, 450)];
  const libre = CartView.render();
  assert.ok(!libre.includes('cart-blocked-hint'));
  assert.ok(libre.includes('CheckoutControlador.irAPagar()'));
});

test('Ir a pagar se detiene y avisa si otro cliente se llevó la última unidad', async () => {
  const { PRODUCTS, Store, CheckoutControlador, avisos, sandbox } = cargarTienda({
    verificar: async items => items.map(item => ({ ...item, disponible: true, stock: 0, precio: 100, en_camino: 0 }))
  });
  const carta = cartaConGrados(PRODUCTS);
  carta.stock = { raw: 1 };
  Store.data.cart = [itemDeBolsa(carta, 'raw', 1, carta.precios.raw)];
  Store.data.currentUser = { token: 't' };
  await CheckoutControlador.irAPagar();
  assert.equal(sandbox.__renders, 1);
  assert.equal(avisos[0].tipo, 'error');
  assert.ok(avisos[0].mensaje.includes('se acaba de agotar'));
});

test('Sin conexión la bolsa no se verifica ni bloquea', async () => {
  const { PRODUCTS, Store, sandbox } = cargarTienda();
  sandbox.SupabaseAPI.isOnline = () => false;
  const carta = cartaConGrados(PRODUCTS);
  Store.data.cart = [itemDeBolsa(carta, 'raw', 1, carta.precios.raw)];
  assert.equal(await Store.verificarBolsa(), null);
});

const iniciarServidor = async () => {
  const db = abrirBase(':memory:');
  const servidor = crearApp(db).listen(0);
  await new Promise(r => servidor.once('listening', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return { status: r.status, cuerpo: await r.json() };
  };
  const catalogo = async () => (await (await fetch(`${base}/api/catalogo`)).json()).data;
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, rpc, catalogo, cerrar };
};

test('SQLite: verificar_bolsa devuelve stock, precio y reposición en camino como Supabase', async () => {
  const s = await iniciarServidor();
  try {
    const fila = s.db.prepare("select producto_sku as sku, grado, precio from certificaciones_psa where grado = 'raw' limit 1").get();
    s.db.prepare('update certificaciones_psa set stock_disponible = 0 where producto_sku = ? and grado = ?').run(fila.sku, fila.grado);
    s.db.prepare('insert into reposiciones (producto_sku, grado, cantidad, fecha_llegada) values (?, ?, ?, ?)')
      .run(fila.sku, fila.grado, 5, new Date(Date.now() + 3600000).toISOString());
    const { status, cuerpo } = await s.rpc('verificar_bolsa', {
      p_items: [{ sku: fila.sku, grado: fila.grado }, { sku: 'no-existe', grado: 'raw' }]
    });
    assert.equal(status, 200);
    const filas = cuerpo.data || cuerpo;
    assert.equal(filas.length, 2);
    assert.equal(filas[0].disponible, true);
    assert.equal(filas[0].stock, 0);
    assert.equal(filas[0].precio, fila.precio);
    assert.equal(filas[0].en_camino, 5);
    assert.equal(filas[1].disponible, false);
    assert.equal(filas[1].stock, 0);
    const producto = (await s.catalogo()).find(p => p.sku === fila.sku);
    assert.equal(producto.en_camino[fila.grado], 5);
  } finally {
    await s.cerrar();
  }
});

test('SQLite: verificar_bolsa rechaza bolsas mal formadas o enormes', async () => {
  const s = await iniciarServidor();
  try {
    const malo = await s.rpc('verificar_bolsa', { p_items: { sku: 'x' } });
    assert.ok(JSON.stringify(malo.cuerpo).includes('BOLSA_NO_VALIDA'));
    const enorme = await s.rpc('verificar_bolsa', { p_items: Array.from({ length: 51 }, () => ({ sku: 'x', grado: 'raw' })) });
    assert.ok(JSON.stringify(enorme.cuerpo).includes('BOLSA_MUY_GRANDE'));
  } finally {
    await s.cerrar();
  }
});
