import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { prepararReact } from './test_harness.mjs';

const require = createRequire(import.meta.url);
const { abrirBase } = require('../servidor/base-datos/conexion.js');
const { crearApp } = require('../servidor/app.js');
const { ciudadDeOrden, ubicacionDe } = require('../servidor/modelos/reporte-modelo.js');

const ROOT = process.cwd();
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const REPORTE = {
  kpis: { ingresos: 1500.5, unidades: 12, ordenes: 4, ticket_promedio: 375.13, desde: '2026-01-01', hasta: '2026-12-01' },
  ventas_mes: [
    { mes: '2026-11-01', ingresos: 500, unidades: 4, acumulado_anual: 500 },
    { mes: '2026-12-01', ingresos: 1000.5, unidades: 8, acumulado_anual: 1500.5 }
  ],
  categorias: [
    { anio: 2026, categoria: 'psa', ingresos: 1000, unidades: 2, es_total: false },
    { anio: 2026, categoria: 'Total', ingresos: 1500.5, unidades: 12, es_total: true }
  ],
  top_productos: [{ puesto: 1, sku: 'charizard-base', nombre: 'Charizard Base Set', categoria: 'psa', unidades: 2, ingresos: 1000 }],
  regiones: [
    { region: 'Sierra', provincia: null, ingresos: 1200, participacion: 80, es_total_region: true },
    { region: 'Sierra', provincia: 'Pichincha', ingresos: 1200, participacion: 80, es_total_region: false }
  ],
  entrega_cube: [
    { region: 'Sierra', entrega: 'pickup', ingresos: 1200 },
    { region: 'Todas', entrega: 'Todas', ingresos: 1500.5 }
  ]
};

const ESTADO = {
  motor: '17.6',
  ultima_carga: { estado: 'OK', terminada_en: '2026-12-09T20:00:00Z' },
  cargas_programadas: [{ nombre: 'cargar_dw_cada_hora', horario: '5 * * * *', activa: true }],
  fragmentos: [
    { tabla: 'dw.fact_ventas_2026', nivel: 1, tipo: 'PARTICIONADA', rango: "FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')", filas: null },
    { tabla: 'dw.fact_ventas_historico', nivel: 1, tipo: 'REMOTO (réplica)', rango: "FOR VALUES FROM ('2024-01-01') TO ('2026-01-01')", filas: 120000 }
  ],
  replicacion: {
    extraccion: { conectada: true, cada: '1 minuto', total: 10, ultimas: [{ id: 10, estado: 'OK', filas: 3, milisegundos: 9025, hace_segundos: 19 }] },
    publicacion: { nombre: 'pub_tienda', tablas: 12 },
    suscriptores: [{ nombre: 'sub_tienda', estado: 'streaming', retraso_aplicacion: null }],
    slots: []
  },
  paralelismo: {
    workers_maximos: 2,
    pruebas: [
      { consulta: 'Ingresos por categoría y región', workers_pedidos: 0, workers_usados: 0, milisegundos: 280 },
      { consulta: 'Ingresos por categoría y región', workers_pedidos: 2, workers_usados: 2, milisegundos: 140 }
    ]
  }
};

const cargarPanel = rpcImpl => {
  const llamadas = [];
  const sandbox = {
    console,
    Store: { data: { currentUser: { rol: 'ADMIN_PRINCIPAL', token: 'tok' } } },
    sessionStorage: { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, v); }, removeItem(k) { this._m.delete(k); } },
    SupabaseConfig: {
      getClient: () => ({
        rpc: async (fn, args) => {
          llamadas.push({ fn, args });
          try { return { data: await rpcImpl(fn, args), error: null }; }
          catch (e) { return { data: null, error: { message: e.message } }; }
        }
      })
    },
    document: { getElementById: () => null, querySelector: () => null }
  };
  vm.createContext(sandbox);
  const dibujar = prepararReact(sandbox);
  vm.runInContext([
    read('js/modelos/supabase-api.js'),
    read('js/vistas/admin.js'),
    read('js/controladores/admin-controlador.js'),
    read('js/vistas/react/panel-inventario.js'),
    'globalThis.__out = { SupabaseAPI, AdminView, AdminControlador, PanelInventario };'
  ].join('\n;\n'), sandbox);
  return { ...sandbox.__out, llamadas, sandbox, dibujar };
};

const iniciarServidor = async () => {
  const db = abrirBase(':memory:');
  const servidor = crearApp(db).listen(0);
  await new Promise(r => servidor.once('listening', r));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const rpc = async (fn, args) => {
    const r = await fetch(`${base}/api/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.json();
  };
  const cerrar = () => new Promise(r => servidor.close(() => { db.close(); r(); }));
  return { db, rpc, cerrar };
};

test('La pestaña Reportes pide el reporte y el estado de la base con el token', async () => {
  const { AdminView, AdminControlador, llamadas } = cargarPanel(async fn => (fn === 'admin_reporte_dw' ? REPORTE : ESTADO));
  AdminView.token = 'tok-admin';
  AdminControlador.cambiarPestana('reportes');
  await new Promise(r => setTimeout(r, 0));
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(llamadas.map(l => l.fn).sort(), ['admin_estado_bd', 'admin_reporte_dw']);
  assert.ok(llamadas.every(l => l.args.p_token === 'tok-admin'));
  assert.equal(AdminView.reportes.kpis.ordenes, 4);
  assert.equal(AdminView.estadoBd.motor, '17.6');
});

test('El panel dibuja los KPI, el ROLLUP, el CUBE, la distribución y el paralelismo', () => {
  const { AdminView, PanelInventario, dibujar } = cargarPanel(async () => null);
  AdminView.panelVisible = true;
  AdminView.pestana = 'reportes';
  AdminView.reportes = REPORTE;
  AdminView.estadoBd = ESTADO;
  const pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('Reportes del Data Warehouse'));
  assert.ok(pantalla.includes('$1,500.50'), 'ingresos con formato de moneda');
  assert.ok(pantalla.includes('id="reporte-ventas-mes"') && pantalla.includes('Dic 2026'));
  assert.ok(pantalla.includes('id="reporte-categorias-tabla"') && pantalla.includes('Slabs PSA'));
  assert.ok(pantalla.includes('Charizard Base Set'));
  assert.ok(pantalla.includes('Pichincha') && pantalla.includes('80%'));
  assert.ok(pantalla.includes('id="reporte-cube-tabla"') && pantalla.includes('Retiro en tienda'));
  assert.ok(pantalla.includes('REMOTO (réplica)') && pantalla.includes('120,000 filas'));
  assert.ok(pantalla.includes('pub_tienda (12 tablas)') && pantalla.includes('sub_tienda: streaming'));
  assert.ok(pantalla.includes('Cada 1 minuto') && pantalla.includes('Última: OK'));
  assert.ok(pantalla.includes('3 filas cambiadas') && pantalla.includes('9,025 ms'));
  assert.ok(pantalla.includes('2×'), 'muestra cuántas veces más rápida fue la consulta en paralelo');
  assert.ok(pantalla.includes('cargar_dw_cada_hora'));
});

test('La replicación avisa cuando no hay conexión con la réplica', () => {
  const { AdminView, PanelInventario, dibujar } = cargarPanel(async () => null);
  AdminView.panelVisible = true;
  AdminView.pestana = 'reportes';
  AdminView.reportes = REPORTE;
  AdminView.estadoBd = { ...ESTADO, replicacion: { extraccion: { conectada: false }, suscriptores: [], slots: [] } };
  const pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('Sin conexión con la réplica'));
  assert.ok(!pantalla.includes('Última:'));
});

test('Las barras se escalan contra el mes con más ingresos', () => {
  const { AdminView } = cargarPanel(async () => null);
  const barras = AdminView.barrasDeVentas(REPORTE.ventas_mes);
  assert.equal(barras[1].porcentaje, 100);
  assert.equal(barras[0].porcentaje, 50);
  assert.equal(barras[0].etiqueta, 'Nov 2026');
  assert.deepEqual([...AdminView.aceleracion(ESTADO.paralelismo.pruebas).map(f => f.veces)], [2]);
});

test('SQLite calcula los mismos reportes desde los pedidos y bloquea lo exclusivo de Supabase', async () => {
  const s = await iniciarServidor();
  try {
    const registro = await s.rpc('registrar_usuario', {
      p_cedula: '1710034065', p_nombre: 'Administrador de Prueba', p_email: 'admin@prueba.test', p_password: 'secreto123',
      p_telefono: '+593 991234567', p_ciudad: 'Quito', p_direccion: 'Av. Amazonas N24-100'
    });
    const token = registro.data.token_sesion;
    s.db.prepare("update usuarios set rol = 'ADMIN'").run();
    const precio = s.db.prepare("select precio from certificaciones_psa where producto_sku = 'pikachu-crown-zenith' and grado = 'raw'").get().precio;
    await s.rpc('guardar_orden', {
      p_token: token,
      p_orden: { orderId: '#GS-77', trackingNumber: 'TRK-77', tax: 0, shipping: 0, total: precio * 2, metodo_entrega: 'pickup' },
      p_items: [{ sku: 'pikachu-crown-zenith', grado: 'raw', cantidad: 2, precio, nombre: 'Pikachu' }],
      p_tarjeta: null
    });
    const reporte = (await s.rpc('admin_reporte_dw', { p_token: token })).data;
    assert.equal(reporte.kpis.ordenes, 1);
    assert.equal(reporte.kpis.unidades, 2);
    assert.equal(reporte.top_productos[0].sku, 'pikachu-crown-zenith');
    assert.equal(reporte.regiones[0].region, 'Sierra');
    assert.ok(reporte.categorias.some(fila => fila.es_total && fila.anio === null));
    assert.ok(reporte.entrega_cube.some(celda => celda.region === 'Todas' && celda.entrega === 'Todas'));
    const estado = (await s.rpc('admin_estado_bd', { p_token: token })).data;
    assert.equal(estado.solo_supabase, true);
    assert.equal((await s.rpc('admin_actualizar_dw', { p_token: token })).error, 'SOLO_SUPABASE');
    assert.equal((await s.rpc('admin_reporte_dw', { p_token: 'otro' })).error, 'NO_AUTORIZADO');
  } finally { await s.cerrar(); }
});

test('La ciudad del pedido se ubica en su provincia y región', () => {
  assert.equal(ciudadDeOrden('{"shippingCity":"guayaquil"}', 'courier'), 'Guayaquil');
  assert.equal(ciudadDeOrden('{}', 'pickup'), 'Quito');
  assert.deepEqual(ubicacionDe('Puerto Ayora'), { ciudad: 'Puerto Ayora', provincia: 'Galápagos', region: 'Insular' });
});

test('El SQL del Data Warehouse define el modelo estrella, las particiones y la publicación', () => {
  const esquema = read('base-datos/supabase/dw-esquema.sql');
  assert.match(esquema, /create table if not exists dw\.fact_ventas \([\s\S]*\) partition by range \(fecha\)/);
  assert.match(esquema, /partition of dw\.fact_ventas_2026 for values in \('Sierra'\)/);
  const olap = read('base-datos/supabase/dw-olap.sql');
  assert.match(olap, /group by rollup/);
  assert.match(olap, /group by cube/);
  const publicacion = read('base-datos/supabase/replicacion-principal.sql');
  assert.ok(!/public\.usuarios/.test(publicacion), 'los usuarios no salen a la réplica');
  assert.ok(!/usuario_cedula/.test(publicacion), 'la cédula del comprador no se publica');
  const rpc = read('base-datos/supabase/admin_rpc.sql');
  ['admin_reporte_dw', 'admin_estado_bd', 'admin_actualizar_dw', 'admin_medir_paralelismo'].forEach(fn => {
    const cuerpo = rpc.slice(rpc.indexOf(`function public.${fn}`));
    assert.ok(cuerpo.slice(0, 400).includes("_exigir_permiso(p_token, 'REPORTES_VER')"), `${fn} exige el permiso de reportes`);
  });
});

test('Si una consulta falla, el panel no se queda cargando y ofrece reintentar', async () => {
  const { AdminView, AdminControlador, PanelInventario, dibujar } = cargarPanel(async fn => {
    if (fn === 'admin_estado_bd') throw new Error('canceling statement due to statement timeout');
    return REPORTE;
  });
  AdminView.token = 'tok-admin';
  AdminView.panelVisible = true;
  AdminView.pestana = 'reportes';
  await AdminControlador.cargarReportes();
  assert.equal(AdminView.cargandoReportes, false);
  assert.equal(AdminView.reportes.kpis.ordenes, 4, 'los reportes llegan aunque el estado falle');
  AdminView.reportes = null;
  const pantalla = dibujar(PanelInventario);
  assert.ok(!pantalla.includes('Cargando los reportes'));
  assert.ok(pantalla.includes('id="btn-reintentar-reportes"'));
});

test('El ETL del panel carga los datos al instante y deja las vistas OLAP en cola', () => {
  const { AdminControlador } = cargarPanel(async () => null);
  const enCola = AdminControlador.mensajeDeCarga({ ventas_reales: 16, movimientos: 2, olap: 'EN_COLA' });
  assert.ok(enCola.includes('16 ventas reales') && enCola.includes('menos de un minuto'));
  assert.ok(AdminControlador.mensajeDeCarga({ ventas_reales: 1, movimientos: 0, olap: 'OK' }).startsWith('Data Warehouse actualizado'));
  const rpc = read('base-datos/supabase/admin_rpc.sql');
  const estado = rpc.slice(rpc.indexOf('function public.admin_estado_bd'), rpc.indexOf('drop function if exists public.admin_actualizar_grado'));
  assert.ok(!estado.includes('_filas_remotas()') && !estado.includes('_sincronizaciones_remotas()'), 'el panel no espera a la réplica');
  assert.ok(rpc.includes('return dw.cargar_datos_dw();'));
  const etl = read('base-datos/supabase/dw-etl.sql');
  assert.match(etl, /cron\.schedule\('atender_olap_cada_minuto'/);
  assert.match(etl, /cron\.schedule\('estado_remoto_cada_minuto'/);
  assert.match(etl, /refresh materialized view concurrently/, 'las vistas se pueden leer mientras se recalculan');
  const olap = read('base-datos/supabase/dw-olap.sql');
  ['mv_ventas_mes_categoria', 'mv_top_productos', 'mv_ventas_region'].forEach(vista => {
    assert.match(olap, new RegExp(`create unique index if not exists ${vista}_idx on dw\\.${vista}`), `${vista} tiene índice único`);
  });
});

test('Reportes muestra la replicación incremental, la última verificación y el mapa de distribución', () => {
  const { AdminView, PanelInventario, dibujar } = cargarPanel(async () => null);
  AdminView.panelVisible = true;
  AdminView.pestana = 'reportes';
  AdminView.reportes = REPORTE;
  AdminView.estadoBd = {
    ...ESTADO,
    distribucion: [
      { datos: 'usuarios, direcciones_envio', nodo: 'Principal (Oregón)', tipo: 'SOLO_PRINCIPAL', criterio: 'Datos personales cifrados', motivo: 'No salen del principal.' },
      { datos: 'dw.fact_ventas_2024, dw.fact_ventas_2025', nodo: 'Réplica (São Paulo)', tipo: 'FRAGMENTO_HORIZONTAL', criterio: 'Años cerrados', motivo: 'Datos fríos.' }
    ],
    replicacion: {
      ...ESTADO.replicacion,
      cambios: { ultimo_cambio: 42, confirmado: 40, pendientes: 2, cambios_24h: 17, confirmado_hace_segundos: 12 },
      extraccion: {
        ...ESTADO.replicacion.extraccion,
        verificaciones: [{ id: 3, tablas: 12, diferencias: 1, reparadas: ['certificaciones_psa'], hace_segundos: 30 }]
      }
    }
  };
  const pantalla = dibujar(PanelInventario);
  assert.ok(pantalla.includes('id="estado-replicacion-cambios"') && pantalla.includes('2 cambios por aplicar'));
  assert.ok(pantalla.includes('confirmado hasta #40'));
  assert.ok(pantalla.includes('11 de 12 tablas idénticas') && pantalla.includes('reparadas: certificaciones_psa'));
  assert.ok(pantalla.includes('id="estado-distribucion-tabla"') && pantalla.includes('Solo principal') && pantalla.includes('Fragmento horizontal'));
});

test('La replicación por cambios no copia datos personales y la réplica es de solo lectura', () => {
  const cambios = read('base-datos/supabase/replicacion-cambios.sql');
  const columnas = [...cambios.matchAll(/\('(\w+)', '\{[^}]*\}', '\{([^}]*)\}', \d+\)/g)].map(m => [m[1], m[2].split(',')]);
  assert.equal(columnas.length, 12, 'se replican 12 tablas');
  const personales = ['usuario_id', 'cedula', 'email', 'telefono', 'detalle', 'datos_comprador_cifrados', 'token_tarjeta', 'direccion_envio_id'];
  columnas.forEach(([tabla, lista]) => personales.forEach(c => assert.ok(!lista.includes(c), `${tabla} no replica ${c}`)));
  assert.match(cambios, /create trigger capturar_cambios after insert or update or delete/);
  assert.match(cambios, /replicacion\.cliente_ref\(/, 'el comprador viaja como seudónimo');
  assert.match(cambios, /create role replicador nologin/);
  const aplicar = read('base-datos/supabase/replicacion-aplicar.sql');
  assert.match(aplicar, /raise exception 'REPLICA_SOLO_LECTURA'/);
  assert.match(aplicar, /order by c\.seq/, 'los cambios se aplican en orden');
  assert.match(aplicar, /update origen\.confirmaciones set seq = v_punto/, 'la réplica confirma hasta dónde llegó');
  assert.match(aplicar, /perform replica\.resincronizar\(v_tabla\)/, 'la verificación repara las tablas distintas');
  assert.match(aplicar, /cron\.schedule\('verificar_replica_cada_10_minutos'/);
});

test('La distribución guarda un fragmento remoto por cada año cerrado', () => {
  const distribucion = read('base-datos/supabase/distribucion.sql');
  assert.match(distribucion, /function dw\.archivar_anio\(p_anio integer\)/);
  assert.match(distribucion, /raise exception 'ANIO_NO_CERRADO'/);
  assert.match(distribucion, /ARCHIVO_INCOMPLETO/, 'no se borra nada si la copia remota no cuadra');
  assert.match(distribucion, /select dw\._crear_fragmento_remoto\(2024\);\s*select dw\._crear_fragmento_remoto\(2025\);/);
  assert.match(read('base-datos/supabase/distribucion-replica.sql'), /create role distribuidor nologin/);
  assert.match(read('base-datos/supabase/dw-esquema.sql'), /create table if not exists dw\.mapa_distribucion/);
});
