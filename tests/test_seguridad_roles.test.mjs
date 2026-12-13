import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { prepararReact } from './test_harness.mjs';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');

const read = rel => fs.readFileSync(rel, 'utf8');
const PIKACHU = 'pikachu-crown-zenith';

const cedulaConDigito = nueveDigitos => {
  const suma = [...nueveDigitos].reduce((acc, d, i) => {
    const v = Number(d) * (i % 2 === 0 ? 2 : 1);
    return acc + (v >= 10 ? v - 9 : v);
  }, 0);
  return nueveDigitos + ((10 - (suma % 10)) % 10);
};

const PERSONAL = [
  { rol: 'ADMIN_PRINCIPAL', nombre: 'Duena de la Tienda', email: 'duena@prueba.test', cedula: cedulaConDigito('171003406') },
  { rol: 'ADMIN', nombre: 'Gerente de Prueba', email: 'gerente@prueba.test', cedula: cedulaConDigito('092668785') },
  { rol: 'VENTAS', nombre: 'Vendedor de Prueba', email: 'ventas@prueba.test', cedula: cedulaConDigito('010203040') },
  { rol: 'BODEGA', nombre: 'Bodeguero de Prueba', email: 'bodega@prueba.test', cedula: cedulaConDigito('170000000') },
  { rol: 'CLIENTE_REGISTRADO', nombre: 'Cliente Comprador', email: 'cliente@prueba.test', cedula: cedulaConDigito('060000000') }
];

const iniciar = async () => {
  const db = abrirBase(':memory:');
  const servidor = crearApp(db).listen(0);
  await new Promise(r => servidor.once('listening', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.json();
  };
  const tokens = {};
  for (const persona of PERSONAL) {
    await rpc('registrar_usuario', {
      p_cedula: persona.cedula, p_nombre: persona.nombre, p_email: persona.email, p_password: 'secreto123',
      p_telefono: '+593 991234567', p_ciudad: 'Quito', p_direccion: 'Av. Amazonas N24-100'
    });
    db.prepare('update usuarios set rol = ? where email = ?').run(persona.rol, persona.email);
    tokens[persona.rol] = (await rpc('iniciar_sesion', { p_email: persona.email, p_password: 'secreto123' })).data.token_sesion;
  }
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, rpc, tokens, cerrar };
};

const comprarComoCliente = (s, numero) => {
  const precio = s.db.prepare("select precio from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).precio;
  return s.rpc('guardar_orden', {
    p_token: s.tokens.CLIENTE_REGISTRADO,
    p_orden: {
      orderId: numero, trackingNumber: `TRK-${numero}`, tax: 0, shipping: 5, total: precio + 5, metodo_entrega: 'courier',
      shippingStreet: 'Av. Amazonas N24-100', shippingCity: 'Quito', shippingAddress: 'Av. Amazonas N24-100, Quito',
      buyerName: 'Cliente Comprador', buyerId: PERSONAL[4].cedula, buyerEmail: 'cliente@prueba.test', buyerPhone: '+593 991234567'
    },
    p_items: [{ sku: PIKACHU, grado: 'raw', cantidad: 1, precio, nombre: 'Pikachu' }],
    p_tarjeta: { marca: 'Visa', ultimos4: '4242', titular: 'Cliente Comprador', mes: 12, anio: 2030 }
  });
};

test('Cada rol recibe sus permisos al iniciar sesión', async () => {
  const s = await iniciar();
  try {
    const permisos = async email => (await s.rpc('iniciar_sesion', { p_email: email, p_password: 'secreto123' })).data.permisos;
    assert.equal((await permisos('duena@prueba.test')).length, 8);
    assert.deepEqual(await permisos('bodega@prueba.test'), ['INVENTARIO_VER', 'STOCK_INGRESAR']);
    assert.deepEqual(await permisos('ventas@prueba.test'), ['DATOS_CLIENTE_VER', 'INVENTARIO_VER', 'PEDIDOS_GESTIONAR']);
    assert.deepEqual(await permisos('cliente@prueba.test'), []);
  } finally { await s.cerrar(); }
});

test('La base revisa el permiso en cada acción: ocultar un botón no basta', async () => {
  const s = await iniciar();
  try {
    const { tokens } = s;
    assert.ok(Array.isArray((await s.rpc('admin_listar_productos', { p_token: tokens.BODEGA })).data));
    assert.equal((await s.rpc('admin_registrar_ingreso', { p_token: tokens.BODEGA, p_sku: PIKACHU, p_grado: 'raw', p_cantidad: 2 })).data.stock, 8);
    assert.equal((await s.rpc('admin_actualizar_precio', { p_token: tokens.BODEGA, p_sku: PIKACHU, p_grado: 'raw', p_precio: 1, p_stock_minimo: 1 })).error, 'SIN_PERMISO');
    assert.equal((await s.rpc('admin_listar_pedidos', { p_token: tokens.BODEGA })).error, 'SIN_PERMISO');
    assert.equal((await s.rpc('admin_reporte_dw', { p_token: tokens.VENTAS })).error, 'SIN_PERMISO');
    assert.equal((await s.rpc('admin_crear_producto', { p_token: tokens.VENTAS, p_producto: {} })).error, 'SIN_PERMISO');
    assert.equal((await s.rpc('admin_ver_entrega', { p_token: tokens.ADMIN, p_numero: '#X' })).error, 'SIN_PERMISO', 'el gerente no ve datos personales');
    assert.equal((await s.rpc('admin_listar_usuarios', { p_token: tokens.ADMIN })).error, 'SOLO_ADMIN_PRINCIPAL');
    assert.equal((await s.rpc('admin_listar_auditoria', { p_token: tokens.VENTAS })).error, 'SOLO_ADMIN_PRINCIPAL');
    assert.equal((await s.rpc('admin_listar_productos', { p_token: tokens.CLIENTE_REGISTRADO })).error, 'NO_AUTORIZADO');
  } finally { await s.cerrar(); }
});

test('Ventas gestiona un pedido: ve el nombre enmascarado, abre la entrega y queda auditado', async () => {
  const s = await iniciar();
  try {
    await comprarComoCliente(s, '#GS-500');
    const pedidos = (await s.rpc('admin_listar_pedidos', { p_token: s.tokens.VENTAS })).data;
    assert.equal(pedidos[0].cliente, 'Cliente C.');
    assert.equal(pedidos[0].puede_ver_datos, true);
    assert.equal((await s.rpc('admin_listar_pedidos', { p_token: s.tokens.ADMIN })).data[0].puede_ver_datos, false);
    const entrega = (await s.rpc('admin_ver_entrega', { p_token: s.tokens.VENTAS, p_numero: '#GS-500' })).data;
    assert.equal(entrega.direccion, 'Av. Amazonas N24-100, Quito');
    assert.match(entrega.cedula, /^06\*{6}\d{2}$/);
    const avance = (await s.rpc('admin_avanzar_pedido', { p_token: s.tokens.VENTAS, p_numero: '#GS-500' })).data;
    assert.deepEqual([avance.paso, avance.estado], [2, 'En camino']);
    const auditoria = (await s.rpc('admin_listar_auditoria', { p_token: s.tokens.ADMIN_PRINCIPAL })).data;
    assert.deepEqual(auditoria.slice(0, 2).map(a => a.accion), ['PEDIDO_AVANZADO', 'DATOS_CLIENTE_VISTOS']);
    assert.equal(auditoria[1].rol, 'Ventas');
    const cancelado = await s.rpc('admin_cancelar_pedido', { p_token: s.tokens.VENTAS, p_numero: '#GS-500' });
    assert.equal(cancelado.data.estado, 'Cancelado');
    assert.equal((await s.rpc('admin_avanzar_pedido', { p_token: s.tokens.VENTAS, p_numero: '#GS-500' })).error, 'PEDIDO_NO_AVANZA');
  } finally { await s.cerrar(); }
});

test('Cinco contraseñas malas bloquean la cuenta 15 minutos, aunque luego se escriba la correcta', async () => {
  const s = await iniciar();
  try {
    const intento = password => s.rpc('iniciar_sesion', { p_email: 'cliente@prueba.test', p_password: password });
    for (let i = 0; i < 4; i += 1) assert.equal((await intento('mala')).error, 'CREDENCIALES_INVALIDAS');
    assert.equal((await intento('mala')).error, 'CUENTA_BLOQUEADA');
    assert.equal((await intento('secreto123')).error, 'CUENTA_BLOQUEADA');
    assert.ok(s.db.prepare("select 1 from auditoria where accion = 'LOGIN_BLOQUEADO'").get());
    s.db.prepare("update intentos set bloqueado_hasta = '2000-01-01T00:00:00.000Z'").run();
    assert.ok((await intento('secreto123')).data.token_sesion);
  } finally { await s.cerrar(); }
});

test('La auditoría no se puede editar ni borrar y el token se guarda solo como hash', async () => {
  const s = await iniciar();
  try {
    await s.rpc('admin_cambiar_rol', { p_token: s.tokens.ADMIN_PRINCIPAL, p_email: 'bodega@prueba.test', p_rol: 'VENTAS' });
    assert.throws(() => s.db.prepare("update auditoria set accion = 'OTRA'").run(), /AUDITORIA_INMUTABLE/);
    assert.throws(() => s.db.prepare('delete from auditoria').run(), /AUDITORIA_INMUTABLE/);
    const fila = s.db.prepare("select token_hash from usuarios where email = 'cliente@prueba.test'").get();
    assert.match(fila.token_hash, /^[0-9a-f]{64}$/);
    assert.notEqual(fila.token_hash, s.tokens.CLIENTE_REGISTRADO);
    const sesion = s.db.prepare("select sesion_expira_en from usuarios where email = 'gerente@prueba.test'").get();
    const horas = (Date.parse(sesion.sesion_expira_en) - Date.now()) / 3600000;
    assert.ok(horas > 7.9 && horas <= 8, 'el personal tiene sesiones de 8 horas');
  } finally { await s.cerrar(); }
});

const cargarPanel = rol => {
  const sandbox = {
    console,
    Store: { data: { currentUser: { rol, token: 'tok' } } },
    SupabaseConfig: { getClient: () => ({ rpc: async () => ({ data: [], error: null }) }) },
    document: { getElementById: () => null, querySelector: () => null }
  };
  vm.createContext(sandbox);
  const dibujar = prepararReact(sandbox);
  vm.runInContext([
    read('js/modelos/supabase-api.js'),
    read('js/vistas/admin.js'),
    read('js/controladores/admin-controlador.js'),
    read('js/vistas/react/panel-inventario.js'),
    'globalThis.__out = { AdminView, AdminControlador, PanelInventario, SupabaseAPI };'
  ].join('\n;\n'), sandbox);
  return { ...sandbox.__out, dibujar };
};

test('El panel muestra solo las pestañas del rol y bodega no ve los botones de editar', () => {
  const pestanas = rol => [...cargarPanel(rol).AdminView.pestanasVisibles().map(p => p.id)];
  assert.deepEqual(pestanas('BODEGA'), ['resumen', 'productos', 'movimientos', 'reposiciones']);
  assert.deepEqual(pestanas('VENTAS'), ['resumen', 'productos', 'movimientos', 'pedidos']);
  assert.deepEqual(pestanas('ADMIN'), ['resumen', 'productos', 'nuevo', 'movimientos', 'reposiciones', 'pedidos', 'reportes']);
  assert.ok(pestanas('ADMIN_PRINCIPAL').includes('auditoria'));
  const bodega = cargarPanel('BODEGA');
  bodega.AdminView.panelVisible = true;
  bodega.AdminView.pestana = 'productos';
  bodega.AdminView.products = [{ sku: 'p-1', nombre: 'Pikachu', categoria: 'raw', activo: true, grados: [{ grado: 'raw', precio: 10, stock: 5 }] }];
  const pantalla = bodega.dibujar(bodega.PanelInventario);
  assert.ok(pantalla.includes('data-action="incoming"'));
  assert.ok(!pantalla.includes('data-action="edit"') && !pantalla.includes('data-action="delete"'));
  assert.ok(pantalla.includes('Bodega'));
});

test('Las pestañas del panel se agrupan por área y se ajustan sin barra de desplazamiento', () => {
  const grupos = rol => cargarPanel(rol).AdminView.gruposDePestanas().map(g => `${g.titulo}:${g.pestanas.length}`).join(' ');
  assert.equal(grupos('ADMIN_PRINCIPAL'), 'Inventario:5 Ventas:1 Análisis:1 Administración:2');
  assert.equal(grupos('BODEGA'), 'Inventario:4');
  const dueno = cargarPanel('ADMIN_PRINCIPAL');
  dueno.AdminView.panelVisible = true;
  dueno.AdminView.pestana = 'resumen';
  const pantalla = dueno.dibujar(dueno.PanelInventario);
  assert.ok(pantalla.includes('role="tablist"') && pantalla.includes('flex-wrap') && !pantalla.includes('overflow-x-auto border-b'));
  assert.ok(pantalla.includes('id="tab-auditoria"') && pantalla.includes('aria-selected="true"'));
});

test('Una pestaña sin permiso no se dibuja aunque se pida por nombre', () => {
  const ventas = cargarPanel('VENTAS');
  ventas.AdminView.panelVisible = true;
  ventas.AdminView.pestana = 'reportes';
  const pantalla = ventas.dibujar(ventas.PanelInventario);
  assert.ok(!pantalla.includes('Reportes del Data Warehouse'));
  assert.ok(!pantalla.includes('id="tab-reportes"'));
});

test('La tabla de pedidos ofrece avanzar, ver entrega y cancelar según el estado', () => {
  const { AdminView, PanelInventario, dibujar } = cargarPanel('VENTAS');
  AdminView.panelVisible = true;
  AdminView.pestana = 'pedidos';
  AdminView.pedidos = [
    { numero: '#GS-1', fecha: '2026-12-01T10:00:00Z', estado: 'En preparación', paso: 1, total: 20, metodo_pago: 'TARJETA', metodo_entrega: 'courier', ciudad: 'Quito', cliente: 'Ana P.', productos: [], puede_ver_datos: true },
    { numero: '#GS-2', fecha: '2026-12-01T09:00:00Z', estado: 'Entregado', paso: 4, total: 30, metodo_pago: 'TARJETA', metodo_entrega: 'courier', ciudad: 'Quito', cliente: 'Luis M.', productos: [], puede_ver_datos: true }
  ];
  let pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('Marcar enviado') && pantalla.includes('data-action="entrega"') && pantalla.includes('data-action="cancelar"'));
  assert.ok(!pantalla.includes('#GS-2'), 'por defecto solo se ven los pedidos en curso');
  AdminView.filtroPedidos = 'cerrados';
  pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('#GS-2') && !pantalla.includes('data-action="avanzar"'));
});

test('SupabaseAPI convierte las respuestas { error } de la base en errores con código', async () => {
  const sandbox = {
    console,
    SupabaseConfig: { getClient: () => ({ rpc: async () => ({ data: { error: 'CUENTA_BLOQUEADA' }, error: null }) }) }
  };
  vm.createContext(sandbox);
  vm.runInContext(read('js/modelos/supabase-api.js') + '\nglobalThis.__api = SupabaseAPI;', sandbox);
  await assert.rejects(() => sandbox.__api.login('a@b.ec', 'x'), err => err.code === 'CUENTA_BLOQUEADA' && /15 minutos/.test(err.message));
});

test('El SQL de Supabase define la matriz de permisos, el Vault y la auditoría inmutable', () => {
  const sql = read('base-datos/supabase/seguridad.sql');
  assert.match(sql, /create table if not exists seguridad\.rol_permisos/);
  assert.match(sql, /vault\.create_secret/);
  assert.match(sql, /AUDITORIA_INMUTABLE/);
  assert.match(sql, /select 'BODEGA', unnest\(array\['INVENTARIO_VER', 'STOCK_INGRESAR'\]\)/);
  assert.match(sql, /select 'VENTAS', unnest\(array\['INVENTARIO_VER', 'PEDIDOS_GESTIONAR', 'DATOS_CLIENTE_VER'\]\)/);
  const rpc = read('base-datos/supabase/funciones_rpc.sql');
  assert.match(rpc, /'login:' \|\| seguridad\.huella\(p_email\)/);
  assert.match(rpc, /'rastreo:'/);
});
