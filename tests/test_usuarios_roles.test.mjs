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

test('El principal da y quita el rol ADMIN; al quitarlo se cierra la sesión de esa cuenta', async () => {
  const s = await iniciar();
  try {
    const principal = s.tokens['principal@prueba.test'];
    const ascenso = await s.rpc('admin_cambiar_rol', { p_token: principal, p_email: 'cliente@prueba.test', p_rol: 'ADMIN' });
    assert.equal(ascenso.data.rol, 'ADMIN');
    assert.ok(Array.isArray((await s.rpc('admin_listar_productos', { p_token: s.tokens['cliente@prueba.test'] })).data), 'ya entra al panel');
    await s.rpc('admin_cambiar_rol', { p_token: principal, p_email: 'segundo@prueba.test', p_rol: 'CLIENTE_REGISTRADO' });
    const fila = s.db.prepare("select rol, token_sesion from usuarios where email = 'segundo@prueba.test'").get();
    assert.equal(fila.rol, 'CLIENTE_REGISTRADO');
    assert.equal(fila.token_sesion, null);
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

test('Una base SQLite anterior acepta el rol ADMIN_PRINCIPAL sin perder cuentas ni direcciones', () => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'gstcg-roles-'));
  const ruta = path.join(carpeta, 'tienda.sqlite');
  try {
    const vieja = abrirBase(ruta);
    const definicion = vieja.prepare("select sql from sqlite_master where name = 'usuarios'").get().sql;
    vieja.exec('pragma foreign_keys = off');
    vieja.exec(definicion.replace(", 'ADMIN_PRINCIPAL'", '').replace(/create table usuarios/i, 'create table usuarios_v28'));
    vieja.exec('drop table usuarios; alter table usuarios_v28 rename to usuarios;');
    vieja.prepare("insert into usuarios (cedula_ruc, nombre, email, password_hash) values ('1710034065', 'Cuenta Anterior', 'anterior@prueba.test', 'x')").run();
    vieja.prepare("insert into direcciones_envio (usuario_cedula, calle_principal, ciudad) values ('1710034065', 'Av. Amazonas N24-100', 'Quito')").run();
    vieja.close();
    const db = abrirBase(ruta);
    assert.match(db.prepare("select sql from sqlite_master where name = 'usuarios'").get().sql, /ADMIN_PRINCIPAL/);
    db.prepare("update usuarios set rol = 'ADMIN_PRINCIPAL' where email = 'anterior@prueba.test'").run();
    assert.equal(db.prepare('select count(*) n from direcciones_envio').get().n, 1);
    assert.equal(db.prepare('pragma foreign_key_check').all().length, 0);
    db.close();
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
    assert.ok(cuerpo.slice(0, 300).includes('_exigir_admin_principal(p_token)'), `${fn} exige al principal`);
  });
  assert.match(sql, /'ADMIN_PRINCIPAL'\)\);/);
  assert.match(read('js/controladores/app.js'), /usuario\.rol === 'ADMIN_PRINCIPAL'/);
});
