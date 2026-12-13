import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { controladorDeVista } from './test_harness.mjs';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');
const seguridad = require('../servidor/modelos/seguridad-modelo.js');

const CEDULA = '1710034065';
const TELEFONO = '+593 987654321';
const CALLE = 'Av. Shyris N35-17 y Portugal';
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
  const registro = await rpc('registrar_usuario', {
    p_cedula: CEDULA, p_nombre: 'Maria Fernanda Paredes', p_email: 'maria@prueba.test', p_password: 'secreto123',
    p_telefono: TELEFONO, p_ciudad: 'Quito', p_direccion: CALLE
  });
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, rpc, token: registro.data.token_sesion, cerrar };
};

const comprar = (s, numero) => {
  const precio = s.db.prepare("select precio from certificaciones_psa where producto_sku = ? and grado = 'raw'").get(PIKACHU).precio;
  return s.rpc('guardar_orden', {
    p_token: s.token,
    p_orden: {
      orderId: numero, trackingNumber: `TRK-${numero}`, tax: 0, shipping: 5, total: precio + 5, metodo_entrega: 'courier',
      shippingStreet: CALLE, shippingCity: 'Quito', shippingAddress: `${CALLE}, Quito`,
      buyerName: 'Maria Fernanda Paredes', buyerId: CEDULA, buyerEmail: 'maria@prueba.test', buyerPhone: TELEFONO
    },
    p_items: [{ sku: PIKACHU, grado: 'raw', cantidad: 1, precio, nombre: 'Pikachu' }],
    p_tarjeta: { marca: 'Visa', ultimos4: '4242', titular: 'Maria Fernanda Paredes', mes: 12, anio: 2030 }
  });
};

const textoDeLasTablas = db => ['usuarios', 'direcciones_envio', 'metodos_pago_tokenizados', 'ordenes_compra']
  .map(tabla => JSON.stringify(db.prepare(`select * from ${tabla}`).all())).join('\n');

test('La base no guarda en claro la cédula, el teléfono, la dirección ni el titular de la tarjeta', async () => {
  const s = await iniciar();
  try {
    await comprar(s, '#GS-700');
    const crudo = textoDeLasTablas(s.db);
    [CEDULA, '987654321', 'Shyris', 'MARIA FERNANDA'].forEach(dato => assert.ok(!crudo.includes(dato), `${dato} no aparece en claro`));
    const perfil = (await s.rpc('iniciar_sesion', { p_email: 'maria@prueba.test', p_password: 'secreto123' })).data;
    assert.deepEqual([perfil.cedula_ruc, perfil.telefono, perfil.direccion_principal], [CEDULA, TELEFONO, CALLE]);
    const pedido = (await s.rpc('listar_mis_ordenes', { p_token: perfil.token_sesion })).data[0];
    assert.equal(pedido.buyerName, 'Maria Fernanda Paredes', 'el cliente ve su pedido completo');
  } finally { await s.cerrar(); }
});

test('El cifrado AES-256-GCM detecta cambios y la huella sirve para buscar sin descifrar', () => {
  const cifrado = seguridad.crearCifrado(Buffer.alloc(32, 7));
  const uno = cifrado.cifrar(CEDULA);
  assert.notEqual(uno, cifrado.cifrar(CEDULA), 'cada cifrado usa un IV nuevo');
  assert.equal(cifrado.descifrar(uno), CEDULA);
  const alterado = Buffer.from(uno, 'base64');
  alterado[alterado.length - 1] ^= 1;
  assert.throws(() => cifrado.descifrar(alterado.toString('base64')));
  assert.equal(cifrado.huella(' Maria@Prueba.test '), cifrado.huella('maria@prueba.test'));
  assert.equal(seguridad.enmascararCedula(CEDULA), '17******65');
  assert.equal(seguridad.enmascararEmail('maria@prueba.test'), 'ma***@prueba.test');
  assert.equal(seguridad.enmascararNombre('Maria Fernanda Paredes'), 'Maria F.');
});

test('Rastrear un pedido con una cédula equivocada 5 veces bloquea ese pedido', async () => {
  const s = await iniciar();
  try {
    await comprar(s, '#GS-701');
    assert.equal((await s.rpc('rastrear_orden', { p_codigo: 'GS-701', p_cedula: CEDULA })).data.orderId, '#GS-701');
    for (let i = 0; i < 4; i += 1) assert.equal((await s.rpc('rastrear_orden', { p_codigo: 'GS-701', p_cedula: '0926687856' })).data, null);
    assert.equal((await s.rpc('rastrear_orden', { p_codigo: 'GS-701', p_cedula: '0926687856' })).error, 'CUENTA_BLOQUEADA');
    assert.equal((await s.rpc('rastrear_orden', { p_codigo: 'GS-701', p_cedula: CEDULA })).error, 'CUENTA_BLOQUEADA');
  } finally { await s.cerrar(); }
});

test('Exportar mis datos entrega el perfil, los pedidos y quién consultó los datos', async () => {
  const s = await iniciar();
  try {
    await comprar(s, '#GS-702');
    const vendedor = await s.rpc('registrar_usuario', {
      p_cedula: '0926687856', p_nombre: 'Vendedor de Turno', p_email: 'ventas@prueba.test', p_password: 'secreto123',
      p_telefono: '', p_ciudad: 'Quito', p_direccion: ''
    });
    s.db.prepare("update usuarios set rol = 'VENTAS' where email = 'ventas@prueba.test'").run();
    await s.rpc('admin_ver_entrega', { p_token: vendedor.data.token_sesion, p_numero: '#GS-702' });
    const datos = (await s.rpc('exportar_mis_datos', { p_token: s.token })).data;
    assert.equal(datos.perfil.cedula_ruc, CEDULA);
    assert.ok(!('token_sesion' in datos.perfil));
    assert.equal(datos.direcciones[0].direccion, CALLE);
    assert.equal(datos.tarjetas[0].terminacion, '4242');
    assert.equal(datos.pedidos[0].numero, '#GS-702');
    assert.deepEqual(datos.accesos_a_tus_datos.map(a => [a.accion, a.por]), [['DATOS_EXPORTADOS', 'Tú'], ['DATOS_CLIENTE_VISTOS', 'Ventas']]);
  } finally { await s.cerrar(); }
});

test('Eliminar mi cuenta anonimiza los datos y conserva los pedidos sin el comprador', async () => {
  const s = await iniciar();
  try {
    await comprar(s, '#GS-703');
    assert.equal((await s.rpc('eliminar_mi_cuenta', { p_token: s.token, p_password: 'mala' })).error, 'PASSWORD_ACTUAL_INCORRECTA');
    assert.equal((await s.rpc('eliminar_mi_cuenta', { p_token: s.token, p_password: 'secreto123' })).error, 'PEDIDOS_EN_CURSO');
    s.db.prepare("update ordenes_compra set paso_tracking = 4, estado = 'Entregado'").run();
    assert.equal((await s.rpc('eliminar_mi_cuenta', { p_token: s.token, p_password: 'secreto123' })).data.eliminada, true);
    const usuario = s.db.prepare('select * from usuarios').get();
    assert.equal(usuario.nombre, 'Cliente eliminado');
    assert.match(usuario.email, /^eliminado-.+@anonimo\.invalid$/);
    assert.equal(usuario.cedula_cifrada, null);
    assert.equal(s.db.prepare('select count(*) n from metodos_pago_tokenizados').get().n, 0);
    const orden = s.db.prepare('select * from ordenes_compra').get();
    assert.equal(orden.datos_comprador_cifrados, null);
    assert.equal(orden.total > 0, true, 'el pedido se conserva para la contabilidad');
    assert.equal((await s.rpc('iniciar_sesion', { p_email: 'maria@prueba.test', p_password: 'secreto123' })).error, 'CREDENCIALES_INVALIDAS');
    assert.ok(s.db.prepare("select 1 from auditoria where accion = 'CUENTA_ELIMINADA'").get());
  } finally { await s.cerrar(); }
});

test('Una cuenta del personal no se elimina desde el perfil', async () => {
  const s = await iniciar();
  try {
    s.db.prepare("update usuarios set rol = 'BODEGA'").run();
    assert.equal((await s.rpc('eliminar_mi_cuenta', { p_token: s.token, p_password: 'secreto123' })).error, 'CUENTA_DE_EMPLEADO');
  } finally { await s.cerrar(); }
});

const perfilCon = rol => {
  const sandbox = {
    console,
    Store: { data: { currentUser: { name: 'Maria Fernanda', email: 'maria@prueba.test', phone: '', token: 't', rol }, orders: [] } },
    app: { esAdministrador: () => rol !== 'CLIENTE_REGISTRADO' }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('js/vistas/profile.js', 'utf8') + controladorDeVista('js/vistas/profile.js') + '\nglobalThis.__vista = ProfileView;', sandbox);
  return sandbox.__vista.render();
};

test('El perfil ofrece descargar los datos y solo el cliente ve el botón para eliminar la cuenta', () => {
  const cliente = perfilCon('CLIENTE_REGISTRADO');
  assert.ok(cliente.includes('id="mis-datos"') && cliente.includes('id="mis-datos-exportar"') && cliente.includes('id="mis-datos-exportar-json"'));
  assert.ok(cliente.includes('id="eliminar-cuenta-submit"') && cliente.includes('for="eliminar-password"'));
  const bodega = perfilCon('BODEGA');
  assert.ok(bodega.includes('id="mis-datos-exportar"') && !bodega.includes('id="eliminar-cuenta-submit"'));
  assert.ok(bodega.includes('(Bodega)'));
});

const vistaPerfil = () => {
  const sandbox = { console, Store: { data: {}, getProduct: sku => (sku === PIKACHU ? { nombre: 'Pikachu' } : null) }, app: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('js/vistas/profile.js', 'utf8') + '\nglobalThis.__vista = ProfileView;', sandbox);
  return sandbox.__vista;
};

class PdfSimulado {
  constructor() { this.textos = []; this.paginas = 1; this.actual = 1; }
  setFont() { return this; }
  setFontSize() { return this; }
  setTextColor() { return this; }
  setDrawColor() { return this; }
  setFillColor() { return this; }
  setProperties() { return this; }
  rect() { return this; }
  line() { return this; }
  text(texto) { this.textos.push([].concat(texto).join(' ')); return this; }
  splitTextToSize(texto) { return String(texto).split('\n'); }
  addPage() { this.paginas += 1; this.actual = this.paginas; return this; }
  setPage(pagina) { this.actual = pagina; return this; }
  getNumberOfPages() { return this.paginas; }
}

test('El PDF de Mis datos muestra la cuenta, los pedidos con nombre de producto y quién consultó los datos', () => {
  const datos = {
    generado_en: '2026-12-13T15:00:00Z', responsable: 'Graded & Sealed TCG', ley: 'LOPDP',
    perfil: { nombre: 'Maria Fernanda Paredes', email: 'maria@prueba.test', cedula_ruc: CEDULA, telefono: TELEFONO, ciudad: 'Quito', direccion_principal: CALLE, rol: 'CLIENTE_REGISTRADO' },
    direcciones: [{ direccion: CALLE, ciudad: 'Quito', predeterminada: true }],
    tarjetas: [],
    pedidos: Array.from({ length: 30 }, (_, i) => ({ numero: `ORD-${i}`, estado: 'Entregado', total: 12.5, entrega: 'pickup', productos: [{ sku: PIKACHU, grado: 'psa10', cantidad: 2 }] })),
    accesos_a_tus_datos: [{ fecha: '2026-12-13T15:00:00Z', accion: 'DATOS_CLIENTE_VISTOS', por: 'Ventas' }]
  };
  const doc = vistaPerfil().documentoMisDatos(PdfSimulado, datos);
  const texto = doc.textos.join('\n');
  assert.ok(texto.includes('Mis datos personales') && texto.includes(CEDULA) && texto.includes(CALLE));
  assert.ok(texto.includes('2 × Pikachu (PSA 10)') && texto.includes('Retiro en tienda') && texto.includes('$12.50'));
  assert.ok(texto.includes('No tienes tarjetas guardadas.'));
  assert.ok(texto.includes('Consultó tus datos de entrega de un pedido'));
  assert.ok(doc.paginas > 1 && texto.includes(`Página ${doc.paginas} de ${doc.paginas}`));
});

test('Las RPC de datos personales en Supabase cifran con la clave del Vault', () => {
  const sql = fs.readFileSync('base-datos/supabase/datos-personales.sql', 'utf8');
  assert.match(sql, /function public\.admin_ver_entrega/);
  assert.match(sql, /'DATOS_CLIENTE_VISTOS'/);
  assert.match(sql, /function public\.exportar_mis_datos/);
  assert.match(sql, /'eliminado-' \|\| usuario_id::text \|\| '@anonimo\.invalid'/);
  const esquema = fs.readFileSync('base-datos/supabase/schema.sql', 'utf8');
  assert.match(esquema, /cedula_hash\s+text not null unique/);
  assert.match(esquema, /datos_comprador_cifrados\s+bytea/);
  assert.ok(!/telefono\s+varchar/.test(esquema), 'el teléfono ya no se guarda en claro');
});
