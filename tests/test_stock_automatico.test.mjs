import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');

const CEDULA = '1710034065';
const PIKACHU = 'pikachu-crown-zenith';

const iniciar = async () => {
  const db = abrirBase(':memory:');
  const servidor = crearApp(db).listen(0);
  await new Promise(r => servidor.once('listening', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.json();
  };
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, base, rpc, cerrar };
};

const crearAdmin = async s => {
  const registro = await s.rpc('registrar_usuario', {
    p_cedula: CEDULA, p_nombre: 'Administrador de Prueba', p_email: 'admin@prueba.test', p_password: 'secreto123',
    p_telefono: '+593 991234567', p_ciudad: 'Quito', p_direccion: 'Av. Amazonas N24-100'
  });
  s.db.prepare("update usuarios set rol = 'ADMIN'").run();
  return registro.data.token_sesion;
};

const comprar = (s, token, numero, sku, grado, precio, cantidad) => s.rpc('guardar_orden', {
  p_token: token,
  p_orden: { orderId: numero, trackingNumber: `TRK-${numero}`, tax: 0, shipping: 0, total: precio * cantidad, metodo_entrega: 'pickup' },
  p_items: [{ sku, grado, cantidad, precio, nombre: sku }],
  p_tarjeta: null
});

const precioDe = (s, sku, grado) => s.db.prepare('select precio from certificaciones_psa where producto_sku = ? and grado = ?').get(sku, grado).precio;
const stockDe = (s, sku, grado) => s.db.prepare('select stock_disponible s from certificaciones_psa where producto_sku = ? and grado = ?').get(sku, grado).s;

test('El login devuelve el rol para mostrar el botón del panel', async () => {
  const s = await iniciar();
  try {
    await crearAdmin(s);
    const login = await s.rpc('iniciar_sesion', { p_email: 'admin@prueba.test', p_password: 'secreto123' });
    assert.equal(login.data.rol, 'ADMIN');
  } finally { await s.cerrar(); }
});

test('Una venta registra el movimiento y, bajo el mínimo, pide reposición sola', async () => {
  const s = await iniciar();
  try {
    const token = await crearAdmin(s);
    const precio = precioDe(s, PIKACHU, 'raw');
    await comprar(s, token, '#GS-10', PIKACHU, 'raw', precio, 4);

    assert.equal(stockDe(s, PIKACHU, 'raw'), 2);
    const movimientos = (await s.rpc('admin_listar_movimientos', { p_token: token, p_sku: PIKACHU })).data;
    assert.deepEqual([movimientos[0].tipo, movimientos[0].cantidad, movimientos[0].stock], ['VENTA', -4, 2]);

    const reposiciones = (await s.rpc('admin_listar_reposiciones', { p_token: token })).data;
    assert.equal(reposiciones.length, 1);
    assert.deepEqual([reposiciones[0].sku, reposiciones[0].grado, reposiciones[0].estado, reposiciones[0].cantidad], [PIKACHU, 'raw', 'EN_CAMINO', 5]);

    await comprar(s, token, '#GS-11', PIKACHU, 'raw', precio, 1);
    assert.equal((await s.rpc('admin_listar_reposiciones', { p_token: token })).data.length, 1, 'no se duplica la reposición en camino');
  } finally { await s.cerrar(); }
});

test('Cuando llega la reposición el stock sube solo y queda en el historial', async () => {
  const s = await iniciar();
  try {
    const token = await crearAdmin(s);
    await comprar(s, token, '#GS-12', PIKACHU, 'raw', precioDe(s, PIKACHU, 'raw'), 5);
    s.db.prepare("update reposiciones set fecha_llegada = '2000-01-01T00:00:00.000Z'").run();

    const catalogo = (await fetch(`${s.base}/api/catalogo`).then(r => r.json())).data;
    assert.equal(catalogo.find(p => p.sku === PIKACHU).stock.raw, 6);
    const reposicion = (await s.rpc('admin_listar_reposiciones', { p_token: token })).data[0];
    assert.equal(reposicion.estado, 'RECIBIDA');
    const movimientos = (await s.rpc('admin_listar_movimientos', { p_token: token, p_sku: PIKACHU })).data;
    assert.equal(movimientos[0].tipo, 'REPOSICION');
  } finally { await s.cerrar(); }
});

test('Cancelar un pedido devuelve el stock con un movimiento CANCELACION', async () => {
  const s = await iniciar();
  try {
    const token = await crearAdmin(s);
    await comprar(s, token, '#GS-13', PIKACHU, 'raw', precioDe(s, PIKACHU, 'raw'), 1);
    await s.rpc('cancelar_orden', { p_token: token, p_codigo: '#GS-13' });
    assert.equal(stockDe(s, PIKACHU, 'raw'), 6);
    const movimientos = (await s.rpc('admin_listar_movimientos', { p_token: token, p_sku: PIKACHU })).data;
    assert.equal(movimientos[0].tipo, 'CANCELACION');
  } finally { await s.cerrar(); }
});

test('CRUD: crear un producto nuevo con PSA calculado desde Raw, editarlo, venderlo y no poder borrarlo', async () => {
  const s = await iniciar();
  try {
    const token = await crearAdmin(s);
    const sinNombre = await s.rpc('admin_crear_producto', { p_token: token, p_producto: { nombre: 'ab', grados: [{ grado: 'raw', precio: 10 }] } });
    assert.equal(sinNombre.error, 'NOMBRE_INVALIDO');

    const creado = (await s.rpc('admin_crear_producto', {
      p_token: token,
      p_producto: {
        nombre: 'Mewtwo Ex #58', tipo: 'CARTA_INDIVIDUAL', categoria: 'psa', set_nuevo: 'Colección de Prueba', anio: 2025,
        numero: '58', rareza: 'Double Rare', energia: 'Psíquico', descripcion: 'Carta recibida del proveedor.',
        imagen: 'https://images.pokemontcg.io/sv3pt5/58.png',
        grados: [{ grado: 'raw', precio: 20, stock: 2 }, { grado: 'psa10', stock: 1 }]
      }
    })).data;
    assert.equal(creado.sku, 'mewtwo-ex-58');
    assert.equal(precioDe(s, 'mewtwo-ex-58', 'psa10'), 90);

    const catalogo = (await fetch(`${s.base}/api/catalogo`).then(r => r.json())).data;
    const nuevo = catalogo.find(p => p.sku === 'mewtwo-ex-58');
    assert.equal(nuevo.nombre_set, 'Colección de Prueba');
    assert.equal(nuevo.rareza, 'Double Rare');
    assert.deepEqual(nuevo.stock, { raw: 2, psa10: 1 });

    await s.rpc('admin_editar_producto', { p_token: token, p_sku: 'mewtwo-ex-58', p_datos: { nombre: 'Mewtwo ex #58', descripcion: 'Nueva descripción' } });
    assert.equal(s.db.prepare("select nombre from productos where sku = 'mewtwo-ex-58'").get().nombre, 'Mewtwo ex #58');

    const lista = (await s.rpc('admin_listar_productos', { p_token: token })).data;
    const enLista = lista.find(p => p.sku === 'mewtwo-ex-58');
    assert.equal(enLista.descripcion, 'Nueva descripción');
    assert.equal(enLista.grados.find(g => g.grado === 'raw').en_camino, 5, 'el stock inicial en el mínimo ya pide reposición');
    assert.equal(enLista.grados.find(g => g.grado === 'psa10').stock_minimo, 0, 'un slab se repone cuando se agota');

    await comprar(s, token, '#GS-14', 'mewtwo-ex-58', 'raw', 20, 1);
    assert.equal((await s.rpc('admin_eliminar_producto', { p_token: token, p_sku: 'mewtwo-ex-58' })).error, 'PRODUCTO_CON_VENTAS');

    const sobre = (await s.rpc('admin_crear_producto', {
      p_token: token, p_producto: { nombre: 'Sobre de prueba', tipo: 'PRODUCTO_SELLADO', grados: [{ grado: 'sealed', precio: 6, stock: 10 }] }
    })).data;
    assert.equal((await s.rpc('admin_eliminar_producto', { p_token: token, p_sku: sobre.sku })).data, true);
    assert.equal(s.db.prepare('select count(*) n from productos where sku = ?').get(sobre.sku).n, 0);
  } finally { await s.cerrar(); }
});

test('Las RPC nuevas de Supabase exigen el rol y la venta pasa por los movimientos de stock', () => {
  const admin = fs.readFileSync('base-datos/supabase/admin_rpc.sql', 'utf8');
  for (const fn of ['admin_crear_producto', 'admin_editar_producto', 'admin_actualizar_precio', 'admin_registrar_ingreso',
    'admin_eliminar_producto', 'admin_listar_movimientos', 'admin_listar_reposiciones', 'admin_listar_sets']) {
    const cuerpo = admin.slice(admin.indexOf(`function public.${fn}(`));
    assert.match(cuerpo.slice(0, 900), /_exigir_permiso\(p_token, '(INVENTARIO_VER|INVENTARIO_EDITAR|STOCK_INGRESAR)'\)/, `${fn} valida el permiso`);
  }
  const rpc = fs.readFileSync('base-datos/supabase/funciones_rpc.sql', 'utf8');
  const guardar = rpc.slice(rpc.indexOf('function public.guardar_orden('));
  assert.match(guardar, /_mover_stock\(v_item->>'sku', v_item->>'grado', 'VENTA'/);
  assert.match(rpc, /'rol', u\.rol/);
  assert.match(rpc, /'permisos', public\._permisos_de\(u\.rol\)/);
});

test('Los archivos SQL de Supabase cierran bien cada función ($$ … $$;)', () => {
  for (const archivo of ['schema.sql', 'funciones_rpc.sql', 'admin_rpc.sql', 'migracion-v28.sql']) {
    const sql = fs.readFileSync(`base-datos/supabase/${archivo}`, 'utf8');
    assert.equal((sql.match(/\$\$/g) || []).length % 2, 0, `${archivo} tiene un $$ sin pareja`);
    assert.doesNotMatch(sql, /(^|[^$])\$;\s*$/m, `${archivo} tiene un "$;" que debería ser "$$;"`);
    assert.doesNotMatch(sql, /as \$\s*$/m, `${archivo} abre una función con "$" en vez de "$$"`);
  }
});
