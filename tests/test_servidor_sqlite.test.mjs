import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');
const { cedulaValida } = require('../servidor/modelos/usuario-modelo.js');

const CEDULA = '1710034065';
const PIKACHU = 'pikachu-crown-zenith';

const iniciar = async () => {
  const db = abrirBase(':memory:');
  const servidor = crearApp(db).listen(0);
  await new Promise(r => servidor.once('listening', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return { status: r.status, ...(await r.json()) };
  };
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, base, rpc, cerrar };
};

const registrar = rpc => rpc('registrar_usuario', {
  p_cedula: CEDULA, p_nombre: 'Cliente de Prueba', p_email: 'cliente@prueba.test', p_password: 'secreto123',
  p_telefono: '+593 991234567', p_ciudad: 'Quito', p_direccion: 'Av. Amazonas N24-100'
});

const orden = (id, precio, cantidad = 1) => ({
  p_orden: { orderId: id, trackingNumber: `TRK-${id}`, tax: 1, shipping: 0, total: precio * cantidad + 1, metodo_entrega: 'pickup' },
  p_items: [{ sku: PIKACHU, grado: 'raw', cantidad, precio, nombre: 'Pikachu' }],
  p_tarjeta: null
});

test('Cédula ecuatoriana: módulo 10 igual que en PostgreSQL', () => {
  assert.equal(cedulaValida(CEDULA), true);
  assert.equal(cedulaValida('1710034066'), false);
  assert.equal(cedulaValida('1710034065001'), true);
  assert.equal(cedulaValida('9910034065'), false);
});

test('La base se crea sola con el catálogo de data.js y el catálogo trae precios por grado', async () => {
  const s = await iniciar();
  try {
    const r = await fetch(`${s.base}/api/catalogo`).then(x => x.json());
    assert.ok(r.data.length >= 60);
    const pikachu = r.data.find(p => p.sku === PIKACHU);
    assert.deepEqual(Object.keys(pikachu.precios).sort(), ['psa10', 'psa8', 'psa9', 'raw']);
    assert.equal(pikachu.stock.raw, 6);
    assert.equal(pikachu.historial.length, 12);
  } finally { await s.cerrar(); }
});

test('Registro, login y errores de cuenta con los códigos de Supabase', async () => {
  const s = await iniciar();
  try {
    const reg = await registrar(s.rpc);
    assert.equal(reg.status, 200);
    assert.equal(reg.data.cedula_ruc, CEDULA);
    assert.equal(reg.data.direccion_principal, 'Av. Amazonas N24-100');
    assert.ok(reg.data.token_sesion);
    assert.equal((await registrar(s.rpc)).error, 'EMAIL_EXISTE');

    const mal = await s.rpc('iniciar_sesion', { p_email: 'cliente@prueba.test', p_password: 'otra-clave' });
    assert.deepEqual([mal.status, mal.error, mal.data], [200, 'CREDENCIALES_INVALIDAS', undefined], 'rechazo esperado sin error HTTP (consola limpia)');
    const ok = await s.rpc('iniciar_sesion', { p_email: 'CLIENTE@prueba.test', p_password: 'secreto123' });
    assert.notEqual(ok.data.token_sesion, reg.data.token_sesion, 'cada login renueva el token');

    const fila = s.db.prepare('select password_hash from usuarios').get();
    assert.match(fila.password_hash, /^\$2[aby]\$10\$/, 'la contraseña se guarda con bcrypt');
  } finally { await s.cerrar(); }
});

test('Compra: descuenta stock, rechaza precio cambiado y falta de stock sin crear la orden', async () => {
  const s = await iniciar();
  try {
    const token = (await registrar(s.rpc)).data.token_sesion;
    const precio = s.db.prepare("select precio from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).precio;

    const cambio = await s.rpc('guardar_orden', { p_token: token, ...orden('#GS-1', precio + 1) });
    assert.equal(cambio.error, 'PRECIO_CAMBIO:Pikachu');
    const sinStock = await s.rpc('guardar_orden', { p_token: token, ...orden('#GS-2', precio, 99) });
    assert.equal(sinStock.error, 'SIN_STOCK:Pikachu');
    assert.equal(s.db.prepare('select count(*) n from ordenes_compra').get().n, 0, 'la transacción se revierte');

    const ok = await s.rpc('guardar_orden', { p_token: token, ...orden('#GS-3', precio, 2) });
    assert.equal(ok.status, 200);
    assert.equal(s.db.prepare("select stock_disponible s from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).s, 4);

    const lista = await s.rpc('listar_mis_ordenes', { p_token: token });
    assert.equal(lista.data.length, 1);
    assert.equal(lista.data[0].trackingStep, 1);
    assert.equal(lista.data[0].status, 'En preparación');

    const rastreo = await s.rpc('rastrear_orden', { p_codigo: 'gs-3', p_cedula: CEDULA });
    assert.equal(rastreo.data.orderId, '#GS-3');
    assert.equal((await s.rpc('rastrear_orden', { p_codigo: 'GS-3', p_cedula: '1710034066' })).data, null);
  } finally { await s.cerrar(); }
});

test('Seguimiento no retrocede y cancelar devuelve el stock', async () => {
  const s = await iniciar();
  try {
    const token = (await registrar(s.rpc)).data.token_sesion;
    const precio = s.db.prepare("select precio from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).precio;
    await s.rpc('guardar_orden', { p_token: token, ...orden('#GS-4', precio) });

    const cancelada = await s.rpc('cancelar_orden', { p_token: token, p_codigo: '#GS-4' });
    assert.equal(cancelada.data.estado, 'Cancelado');
    assert.equal(s.db.prepare("select stock_disponible s from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).s, 6);
    assert.equal((await s.rpc('actualizar_estado_orden', { p_codigo: '#GS-4', p_cedula: CEDULA, p_orden: { trackingStep: 2 } })).data, false);
    assert.equal((await s.rpc('cancelar_orden', { p_token: token, p_codigo: '#GS-4' })).error, 'ORDEN_NO_CANCELABLE');

    await s.rpc('guardar_orden', { p_token: token, ...orden('#GS-5', precio) });
    assert.equal((await s.rpc('actualizar_estado_orden', { p_codigo: '#GS-5', p_cedula: CEDULA, p_orden: { trackingStep: 3, status: 'En reparto' } })).data, true);
    assert.equal((await s.rpc('actualizar_estado_orden', { p_codigo: '#GS-5', p_cedula: CEDULA, p_orden: { trackingStep: 2 } })).data, false);
  } finally { await s.cerrar(); }
});

test('Panel de inventario: solo ADMIN, y el cambio de precio se ve en el catálogo', async () => {
  const s = await iniciar();
  try {
    const token = (await registrar(s.rpc)).data.token_sesion;
    assert.equal((await s.rpc('admin_listar_productos', { p_token: token })).error, 'NO_AUTORIZADO');

    s.db.prepare("update usuarios set rol = 'ADMIN'").run();
    const lista = await s.rpc('admin_listar_productos', { p_token: token });
    assert.deepEqual(lista.data.find(p => p.sku === PIKACHU).grados.map(g => g.grado), ['raw', 'psa8', 'psa9', 'psa10']);

    assert.equal((await s.rpc('admin_actualizar_precio', { p_token: token, p_sku: PIKACHU, p_grado: 'raw', p_precio: 0, p_stock_minimo: 2 })).error, 'PRECIO_INVALIDO');
    await s.rpc('admin_actualizar_precio', { p_token: token, p_sku: PIKACHU, p_grado: 'raw', p_precio: 40.555, p_stock_minimo: 2 });
    assert.equal((await s.rpc('admin_registrar_ingreso', { p_token: token, p_sku: PIKACHU, p_grado: 'raw', p_cantidad: 0 })).error, 'CANTIDAD_INVALIDA');
    await s.rpc('admin_registrar_ingreso', { p_token: token, p_sku: PIKACHU, p_grado: 'raw', p_cantidad: 3, p_nota: 'Compra al proveedor' });
    await s.rpc('admin_cambiar_activo', { p_token: token, p_sku: 'charizard-ex-paldean', p_activo: false });

    const catalogo = (await fetch(`${s.base}/api/catalogo`).then(x => x.json())).data;
    const pikachu = catalogo.find(p => p.sku === PIKACHU);
    assert.deepEqual([pikachu.precios.raw, pikachu.stock.raw], [40.56, 9]);
    assert.ok(!catalogo.some(p => p.sku === 'charizard-ex-paldean'), 'el producto oculto no se muestra');
  } finally { await s.cerrar(); }
});

test('Express publica la tienda en modo SQLite y no expone la base ni el código del servidor', async () => {
  const s = await iniciar();
  try {
    const entorno = await fetch(`${s.base}/js/configuracion/entorno.js`).then(r => r.text());
    assert.match(entorno, /baseDatos: 'sqlite'/);
    assert.match(fs.readFileSync('js/configuracion/entorno.js', 'utf8'), /baseDatos: 'supabase'/, 'el archivo estático usa Supabase');
    assert.equal((await fetch(`${s.base}/pages/catalogo.html`)).status, 200);
    assert.equal((await fetch(`${s.base}/`)).status, 200);
    for (const ruta of ['/servidor/app.js', '/base-datos/sqlite/schema.sql', '/package.json', '/tests/test_harness.mjs', '/api/rpc/constructor']) {
      assert.equal((await fetch(s.base + ruta, { method: ruta.startsWith('/api') ? 'POST' : 'GET' })).status, 404, ruta);
    }
  } finally { await s.cerrar(); }
});
