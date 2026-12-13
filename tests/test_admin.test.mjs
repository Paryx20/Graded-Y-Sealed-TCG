import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { prepararReact } from './test_harness.mjs';

const ROOT = process.cwd();
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function element(id) {
  return {
    id, textContent: '', innerHTML: '', value: '', className: '', disabled: false,
    classList: { _s: new Set(), toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    focus() {}
  };
}

const PRODUCTS = [
  { sku: 'pikachu-1', nombre: 'Pikachu', categoria: 'raw', tipo: 'CARTA_INDIVIDUAL', set: 'Base', imagen: '', activo: true,
    grados: [{ grado: 'raw', precio: 10, stock: 5 }, { grado: 'psa8', precio: 16, stock: 1 }, { grado: 'psa9', precio: 24, stock: 2 }, { grado: 'psa10', precio: 45, stock: 2 }] },
  { sku: 'box-151', nombre: 'Booster Box 151', categoria: 'sealed', tipo: 'PRODUCTO_SELLADO', set: '151', imagen: '', activo: false,
    grados: [{ grado: 'sealed', precio: 300, stock: 3 }] }
];

function load(rpcImpl) {
  const calls = [];
  const elements = new Map();
  const sandbox = {
    console,
    Store: { data: { currentUser: { rol: 'ADMIN_PRINCIPAL', token: 'tok' } } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, v); }, removeItem(k) { this._m.delete(k); } },
    SupabaseConfig: {
      getClient: () => ({
        rpc: async (fn, args) => {
          calls.push({ fn, args });
          try { return { data: await rpcImpl(fn, args), error: null }; }
          catch (e) { return { data: null, error: { message: e.message } }; }
        }
      })
    },
    document: {
      getElementById: id => { if (!elements.has(id)) elements.set(id, element(id)); return elements.get(id); },
      querySelector: () => null
    }
  };
  vm.createContext(sandbox);
  const dibujar = prepararReact(sandbox);
  vm.runInContext(read('js/modelos/supabase-api.js') + '\n;\n' + (read('js/vistas/admin.js') + '\n' + read('js/controladores/admin-controlador.js') + '\n;[AdminControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(AdminView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));') +
    '\n' + read('js/vistas/react/panel-inventario.js') +
    '\nglobalThis.__out = { SupabaseAPI, AdminView, PanelInventario };', sandbox);
  return { ...sandbox.__out, calls, elements, sandbox, dibujar };
}

test('Los métodos de admin llaman a las RPC correctas con el token', async () => {
  const { SupabaseAPI, calls } = load(async () => ({}));
  await SupabaseAPI.adminListProducts('tok');
  await SupabaseAPI.adminUpdatePrice('tok', 'pikachu-1', 'raw', 12.5, 2);
  await SupabaseAPI.adminSetActive('tok', 'pikachu-1', false);
  await SupabaseAPI.adminRegisterIncoming('tok', 'pikachu-1', 'raw', 3, 'Factura 12');
  assert.deepEqual(calls.map(c => c.fn), ['admin_listar_productos', 'admin_actualizar_precio', 'admin_cambiar_activo', 'admin_registrar_ingreso']);
  assert.deepEqual({ ...calls[1].args }, { p_token: 'tok', p_sku: 'pikachu-1', p_grado: 'raw', p_precio: 12.5, p_stock_minimo: 2 });
  assert.deepEqual({ ...calls[2].args }, { p_token: 'tok', p_sku: 'pikachu-1', p_activo: false });
  assert.deepEqual({ ...calls[3].args }, { p_token: 'tok', p_sku: 'pikachu-1', p_grado: 'raw', p_cantidad: 3, p_nota: 'Factura 12' });
});

test('NO_AUTORIZADO del servidor se traduce y el panel vuelve al formulario', async () => {
  const { AdminView, PanelInventario, sandbox, dibujar } = load(async (fn) => {
    if (fn === 'iniciar_sesion') return { nombre: 'Cliente', email: 'c@x.ec', cedula_ruc: '1', token_sesion: 'tok-cliente' };
    throw new Error('NO_AUTORIZADO');
  });
  const ok = await AdminView.login('c@x.ec', 'secreto123');
  assert.equal(ok, false);
  assert.equal(AdminView.errorAcceso, 'Acceso no autorizado.');
  assert.equal(AdminView.token, null);
  assert.equal(sandbox.sessionStorage.getItem('gstcg_admin'), null, 'el token se descarta');
  assert.equal(AdminView.panelVisible, false, 'el panel queda oculto');
  const pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('Acceso no autorizado.') && pantalla.includes('id="admin-login-form"'), 'vuelve el formulario con el aviso');
  assert.ok(!pantalla.includes('id="admin-panel"'));
});

test('Un administrador ve el inventario completo, incluidos los ocultos', async () => {
  const { AdminView, PanelInventario, dibujar } = load(async (fn) => {
    if (fn === 'iniciar_sesion') return { nombre: 'Admin', email: 'a@x.ec', cedula_ruc: '2', token_sesion: 'tok-admin' };
    if (fn === 'admin_listar_productos') return PRODUCTS;
    return null;
  });
  assert.equal(await AdminView.login('a@x.ec', 'secreto123'), true);
  assert.ok(dibujar(PanelInventario).includes('Productos a la venta'), 'abre en el resumen');
  AdminView.pestana = 'productos';
  const rows = dibujar(PanelInventario);
  assert.ok(rows.includes('data-sku="pikachu-1"') && rows.includes('data-sku="box-151"'));
  assert.ok(rows.includes('Oculto'), 'muestra el estado oculto');
  assert.match(rows, /id="admin-summary"[^>]*>2 de 2 productos · 1 ocultos/);
});

test('Validación de precio y stock antes de enviar', () => {
  const { AdminView } = load(async () => null);
  assert.equal(AdminView.validateGrade('10.5', '3'), null);
  assert.match(AdminView.validateGrade('0', '3'), /precio/);
  assert.match(AdminView.validateGrade('', '3'), /precio/);
  assert.match(AdminView.validateGrade('5', '-1'), /stock/);
  assert.match(AdminView.validateGrade('5', '1.5'), /stock/);
});

test('Recalcular PSA desde Raw usa los multiplicadores de la tienda', () => {
  const { AdminView } = load(async () => null);
  assert.deepEqual({ ...AdminView.psaFromRaw(10) }, { psa8: 16, psa9: 24, psa10: 45 });
  assert.equal(AdminView.psaFromRaw('abc'), null);
});

test('Filtros del panel: búsqueda, categoría y stock bajo', () => {
  const { AdminView } = load(async () => null);
  AdminView.products = PRODUCTS;
  assert.equal(AdminView.filterProducts(PRODUCTS, { search: 'box', category: 'all', lowStock: false }).length, 1);
  assert.equal(AdminView.filterProducts(PRODUCTS, { search: '', category: 'sealed', lowStock: false })[0].sku, 'box-151');
  assert.deepEqual(AdminView.filterProducts(PRODUCTS, { search: '', category: 'all', lowStock: true }).map(p => p.sku), ['pikachu-1']);
});

test('El botón del panel solo se muestra a usuarios con rol ADMIN y la página no se indexa', () => {
  const html = read('pages/admin.html');
  assert.match(html, /<meta name="robots" content="noindex,nofollow/);
  assert.match(html, /data-page="admin"/);
  const pages = ['index.html', ...fs.readdirSync(path.join(ROOT, 'pages')).filter(f => f.endsWith('.html')).map(f => `pages/${f}`)];
  for (const page of pages) assert.match(read(page), /id="btn-nav-admin"[^>]*class="hidden /, `${page} trae el botón oculto`);
  const appJs = read('js/controladores/app.js');
  assert.match(appJs, /ROLES_DEL_PANEL: \['ADMIN_PRINCIPAL', 'ADMIN', 'VENTAS', 'BODEGA'\]/);
  assert.match(appJs, /esAdministrador\(\) \{[\s\S]{0,160}ROLES_DEL_PANEL\.includes\(usuario\.rol\)/);
  assert.match(appJs, /mostrarBotonAdmin/);
});

test('Las funciones SQL de admin exigen el rol en el servidor', () => {
  const sql = read('base-datos/supabase/admin_rpc.sql');
  for (const fn of ['admin_listar_productos', 'admin_actualizar_precio', 'admin_cambiar_activo', 'admin_crear_producto', 'admin_eliminar_producto']) {
    const body = sql.slice(sql.indexOf(`function public.${fn}`));
    assert.match(body.slice(0, 600), /_exigir_permiso\(p_token, 'INVENTARIO_(VER|EDITAR)'\)/, `${fn} valida el permiso`);
  }
  const seguridad = read('base-datos/supabase/seguridad.sql');
  assert.match(seguridad, /function public\._exigir_permiso/);
  assert.match(seguridad, /revoke all on function public\._exigir_permiso/);
  assert.ok(!/_exigir_admin\(/.test(sql), 'ya no queda el chequeo antiguo de un solo rol');
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(sql.replace(/'<correo>'/, '')), 'no hay correos reales en el SQL');
});
