import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { prepararReact } from './test_harness.mjs';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');

const ROOT = process.cwd();
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const CUENTAS = [
  { cedula: '1710034065', nombre: 'Administradora Principal', email: 'principal@prueba.test' },
  { cedula: '0926687856', nombre: 'Administrador Segundo', email: 'segundo@prueba.test' },
  { cedula: '0102030400', nombre: 'Cliente de Prueba', email: 'cliente@prueba.test' }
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
  for (const cuenta of CUENTAS) {
    const registro = await rpc('registrar_usuario', {
      p_cedula: cuenta.cedula, p_nombre: cuenta.nombre, p_email: cuenta.email, p_password: 'secreto123',
      p_telefono: '+593 991234567', p_ciudad: 'Quito', p_direccion: 'Av. Amazonas N24-100'
    });
    tokens[cuenta.email] = registro.data.token_sesion;
  }
  db.prepare("update usuarios set rol = 'ADMIN_PRINCIPAL' where email = 'principal@prueba.test'").run();
  db.prepare("update usuarios set rol = 'ADMIN' where email = 'segundo@prueba.test'").run();
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, rpc, tokens, cerrar };
};

test('Solo el administrador principal ve la lista de usuarios, sin cédula ni token', async () => {
  const s = await iniciar();
  try {
    const lista = await s.rpc('admin_listar_usuarios', { p_token: s.tokens['principal@prueba.test'] });
    assert.deepEqual(lista.data.map(u => u.rol), ['ADMIN_PRINCIPAL', 'ADMIN', 'CLIENTE_REGISTRADO']);
    assert.equal(lista.data[0].es_yo, true);
    assert.ok(lista.data.every(u => !('cedula_ruc' in u) && !('token_sesion' in u) && !('password_hash' in u)));
    const comoAdmin = await s.rpc('admin_listar_usuarios', { p_token: s.tokens['segundo@prueba.test'] });
    assert.equal(comoAdmin.error, 'SOLO_ADMIN_PRINCIPAL');
  } finally { await s.cerrar(); }
});

test('El dueño da y quita roles; cada cambio cierra la sesión de esa cuenta y entra con los permisos nuevos', async () => {
  const s = await iniciar();
  try {
    const principal = s.tokens['principal@prueba.test'];
    const ascenso = await s.rpc('admin_cambiar_rol', { p_token: principal, p_email: 'cliente@prueba.test', p_rol: 'ADMIN' });
    assert.equal(ascenso.data.rol, 'ADMIN');
    assert.equal((await s.rpc('admin_listar_productos', { p_token: s.tokens['cliente@prueba.test'] })).error, 'NO_AUTORIZADO', 'la sesión anterior ya no vale');
    const nuevaSesion = await s.rpc('iniciar_sesion', { p_email: 'cliente@prueba.test', p_password: 'secreto123' });
    assert.ok(nuevaSesion.data.permisos.includes('INVENTARIO_EDITAR'));
    assert.ok(Array.isArray((await s.rpc('admin_listar_productos', { p_token: nuevaSesion.data.token_sesion })).data), 'ya entra al panel');
    await s.rpc('admin_cambiar_rol', { p_token: principal, p_email: 'segundo@prueba.test', p_rol: 'CLIENTE_REGISTRADO' });
    const fila = s.db.prepare("select rol, token_hash from usuarios where email = 'segundo@prueba.test'").get();
    assert.equal(fila.rol, 'CLIENTE_REGISTRADO');
    assert.equal(fila.token_hash, null);
  } finally { await s.cerrar(); }
});

test('Las reglas del cambio de rol devuelven sus códigos de error', async () => {
  const s = await iniciar();
  try {
    const principal = s.tokens['principal@prueba.test'];
    const cambiar = (email, rol, token = principal) => s.rpc('admin_cambiar_rol', { p_token: token, p_email: email, p_rol: rol });
    assert.equal((await cambiar('cliente@prueba.test', 'ADMIN_PRINCIPAL')).error, 'ROL_NO_VALIDO');
    assert.equal((await cambiar('principal@prueba.test', 'ADMIN')).error, 'NO_PUEDES_CAMBIAR_TU_ROL');
    assert.equal((await cambiar('nadie@prueba.test', 'ADMIN')).error, 'USUARIO_NO_EXISTE');
    assert.equal((await cambiar('cliente@prueba.test', 'ADMIN', s.tokens['segundo@prueba.test'])).error, 'SOLO_ADMIN_PRINCIPAL');
    s.db.prepare("update usuarios set rol = 'ADMIN_PRINCIPAL' where email = 'segundo@prueba.test'").run();
    assert.equal((await cambiar('segundo@prueba.test', 'CLIENTE_REGISTRADO')).error, 'USUARIO_PROTEGIDO');
  } finally { await s.cerrar(); }
});

const TABLAS_V30 = `
create table usuarios (
  cedula_ruc text primary key, nombre text not null, email text not null unique, telefono text,
  rol text not null default 'CLIENTE_REGISTRADO' check (rol in ('CLIENTE_REGISTRADO', 'ADMIN', 'ADMIN_PRINCIPAL')),
  password_hash text not null, token_sesion text unique, ultimo_acceso text,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  actualizado_en text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
create table direcciones_envio (
  direccion_id integer primary key autoincrement, usuario_cedula text not null references usuarios (cedula_ruc),
  calle_principal text not null, ciudad text not null, es_predeterminada integer not null default 0,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
create table metodos_pago_tokenizados (
  token_tarjeta text primary key, usuario_cedula text not null references usuarios (cedula_ruc), marca_tarjeta text not null,
  ultimos_4_digitos text not null, titular text not null, mes_expiracion integer not null, anio_expiracion integer not null,
  creado_en text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
create table ordenes_compra (
  numero_orden text primary key, usuario_cedula text not null references usuarios (cedula_ruc),
  fecha_creacion text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), estado text not null default 'En preparación',
  subtotal real not null, impuesto_iva real not null, tarifa_envio real not null, total real not null, metodo_pago text not null,
  token_tarjeta text, metodo_entrega text not null, direccion_envio_id integer, guia_tracking text unique,
  paso_tracking integer not null default 1, intentos_verificacion integer not null default 0, detalle text not null);`;

const crearBaseV30 = ruta => {
  const vieja = abrirBase(ruta);
  vieja.exec('pragma foreign_keys = off');
  vieja.exec('drop table ordenes_compra; drop table metodos_pago_tokenizados; drop table direcciones_envio; drop table usuarios;');
  vieja.exec(TABLAS_V30);
  vieja.prepare("insert into usuarios (cedula_ruc, nombre, email, telefono, password_hash, rol) values ('1710034065', 'Cuenta Anterior', 'anterior@prueba.test', '+593 991234567', ?, 'ADMIN_PRINCIPAL')")
    .run(require('bcryptjs').hashSync('secreto123', 4));
  vieja.prepare("insert into direcciones_envio (usuario_cedula, calle_principal, ciudad, es_predeterminada) values ('1710034065', 'Av. Amazonas N24-100', 'Quito', 1)").run();
  vieja.prepare("insert into metodos_pago_tokenizados values ('tok_1', '1710034065', 'Visa', '4242', 'CUENTA ANTERIOR', 12, 2030, '2026-01-01')").run();
  vieja.prepare(`insert into ordenes_compra (numero_orden, usuario_cedula, subtotal, impuesto_iva, tarifa_envio, total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, paso_tracking, detalle)
                 values ('#PKM-V30', '1710034065', 10, 0, 5, 15, 'TARJETA', 'tok_1', 'courier', 1, 4, ?)`)
    .run(JSON.stringify({ orderId: '#PKM-V30', buyerName: 'Cuenta Anterior', buyerId: '1710034065', shippingAddress: 'Av. Amazonas N24-100, Quito', shippingCity: 'Quito' }));
  vieja.close();
};

test('Una base SQLite v30 pasa a usuario_id y cifra los datos personales sin perder cuentas, direcciones ni pedidos', async () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'gstcg-roles-'));
  const ruta = path.join(carpeta, 'tienda.sqlite');
  try {
    crearBaseV30(ruta);
    const db = abrirBase(ruta);
    assert.ok(fs.existsSync(path.join(carpeta, 'clave-datos.key')), 'la clave vive junto a la base, fuera del repositorio');
    const usuario = db.prepare("select * from usuarios where email = 'anterior@prueba.test'").get();
    assert.match(usuario.usuario_id, /^[0-9a-f-]{36}$/);
    assert.equal(usuario.rol, 'ADMIN_PRINCIPAL');
    assert.ok(!usuario.cedula_cifrada.includes('1710034065') && !usuario.telefono_cifrado.includes('99123'));
    const direccion = db.prepare('select * from direcciones_envio').get();
    assert.ok(direccion.calle_cifrada && !direccion.calle_cifrada.includes('Amazonas'));
    const orden = db.prepare('select * from ordenes_compra').get();
    assert.ok(!orden.detalle.includes('Cuenta Anterior') && orden.datos_comprador_cifrados);
    assert.equal(db.prepare('pragma foreign_key_check').all().length, 0);
    const servidor = crearApp(db).listen(0);
    await new Promise(r => servidor.once('listening', r));
    try {
      const base = `http://127.0.0.1:${servidor.address().port}`;
      const rpc = async (fn, args) => (await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) })).json();
      const sesion = await rpc('iniciar_sesion', { p_email: 'anterior@prueba.test', p_password: 'secreto123' });
      assert.equal(sesion.data.cedula_ruc, '1710034065');
      assert.equal(sesion.data.direccion_principal, 'Av. Amazonas N24-100');
      const pedidos = await rpc('listar_mis_ordenes', { p_token: sesion.data.token_sesion });
      assert.equal(pedidos.data[0].buyerName, 'Cuenta Anterior');
    } finally {
      await new Promise(r => servidor.close(r));
      db.close();
    }
  } finally {
    try { fs.rmSync(carpeta, { recursive: true, force: true, maxRetries: 3 }); } catch (err) { }
  }
});

const cargarPanel = (rol, rpcImpl) => {
  const sandbox = {
    console,
    Store: { data: { currentUser: { rol, token: 'tok' } } },
    SupabaseConfig: { getClient: () => ({ rpc: async (fn, args) => ({ data: await rpcImpl(fn, args), error: null }) }) },
    document: { getElementById: () => null, querySelector: () => null }
  };
  vm.createContext(sandbox);
  const dibujar = prepararReact(sandbox);
  vm.runInContext([
    read('js/modelos/supabase-api.js'),
    read('js/vistas/admin.js'),
    read('js/controladores/admin-controlador.js'),
    read('js/vistas/react/panel-inventario.js'),
    'globalThis.__out = { AdminView, AdminControlador, PanelInventario };'
  ].join('\n;\n'), sandbox);
  return { ...sandbox.__out, dibujar };
};

test('La pestaña Usuarios solo aparece para el administrador principal', () => {
  const admin = cargarPanel('ADMIN', async () => null);
  admin.AdminView.panelVisible = true;
  assert.ok(!admin.dibujar(admin.PanelInventario).includes('id="tab-usuarios"'));
  const principal = cargarPanel('ADMIN_PRINCIPAL', async () => null);
  principal.AdminView.panelVisible = true;
  assert.ok(principal.dibujar(principal.PanelInventario).includes('id="tab-usuarios"'));
});

test('La tabla de usuarios bloquea la propia cuenta y filtra por nombre o correo', async () => {
  const usuarios = [
    { nombre: 'Administradora Principal', email: 'principal@prueba.test', rol: 'ADMIN_PRINCIPAL', pedidos: 0, es_yo: true },
    { nombre: 'Cliente de Prueba', email: 'cliente@prueba.test', rol: 'CLIENTE_REGISTRADO', pedidos: 3, es_yo: false }
  ];
  const { AdminView, AdminControlador, PanelInventario, dibujar } = cargarPanel('ADMIN_PRINCIPAL', async fn => (fn === 'admin_listar_usuarios' ? usuarios : null));
  AdminView.panelVisible = true;
  AdminView.token = 'tok';
  AdminControlador.cambiarPestana('usuarios');
  await new Promise(r => setTimeout(r, 0));
  const pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('No puedes cambiar tu propio rol'));
  assert.ok(pantalla.includes('Guardar rol'));
  assert.ok(pantalla.includes('Rol de Cliente de Prueba'), 'el selector tiene etiqueta');
  AdminControlador.buscarUsuarios('cliente');
  assert.deepEqual([...AdminView.filtrarUsuarios().map(u => u.email)], ['cliente@prueba.test']);
});

test('Las RPC de usuarios en Supabase exigen el rol principal', () => {
  const sql = read('base-datos/supabase/admin_rpc.sql');
  ['admin_listar_usuarios', 'admin_cambiar_rol'].forEach(fn => {
    const cuerpo = sql.slice(sql.indexOf(`function public.${fn}`));
    assert.ok(cuerpo.slice(0, 400).includes("_exigir_permiso(p_token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL')"), `${fn} exige al dueño`);
  });
  assert.match(sql, /p_rol not in \('CLIENTE_REGISTRADO', 'ADMIN', 'BODEGA', 'VENTAS'\)/);
  assert.match(read('js/vistas/admin.js'), /usuario\.rol === 'ADMIN_PRINCIPAL'/);
});
