const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { generarSeed } = require('./semilla');

const ROOT = path.resolve(__dirname, '..', '..');
const RUTA_POR_DEFECTO = path.join(ROOT, 'base-datos', 'sqlite', 'tienda.sqlite');
const ESQUEMA = path.join(ROOT, 'base-datos', 'sqlite', 'schema.sql');
const STOCK_Y_CATALOGO = path.join(ROOT, 'base-datos', 'sqlite', 'stock-y-catalogo.sql');
const SEGURIDAD = path.join(ROOT, 'base-datos', 'sqlite', 'seguridad.sql');
const NOMBRE_DE_LA_CLAVE = 'clave-datos.key';
const TABLAS_CON_DATOS_PERSONALES = ['ordenes_compra', 'metodos_pago_tokenizados', 'direcciones_envio', 'usuarios'];
const COLUMNAS_DE_STOCK = [
  ['stock_minimo', 'integer not null default 2 check (stock_minimo >= 0)'],
  ['cantidad_reposicion', 'integer not null default 5 check (cantidad_reposicion > 0)']
];
const clavesPorBase = new WeakMap();

const enTransaccion = (db, fn) => {
  db.exec('begin');
  try {
    const resultado = fn();
    db.exec('commit');
    return resultado;
  } catch (err) {
    db.exec('rollback');
    throw err;
  }
};

const leerOCrearClave = ruta => {
  if (ruta === ':memory:') return crypto.randomBytes(32);
  const archivo = path.join(path.dirname(ruta), NOMBRE_DE_LA_CLAVE);
  if (!fs.existsSync(archivo)) fs.writeFileSync(archivo, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(archivo, 'utf8').trim(), 'hex');
};

const claveDe = db => clavesPorBase.get(db);

const crearTablas = db => {
  db.exec(fs.readFileSync(ESQUEMA, 'utf8'));
  db.exec(fs.readFileSync(STOCK_Y_CATALOGO, 'utf8'));
  db.exec(fs.readFileSync(SEGURIDAD, 'utf8'));
  db.exec(generarSeed().sql);
};

const definicionDeTabla = tabla => {
  const esquema = fs.readFileSync(ESQUEMA, 'utf8');
  const inicio = esquema.indexOf(`create table ${tabla} (`);
  const tablaSql = esquema.slice(inicio, esquema.indexOf('\n);', inicio) + 3);
  const indices = esquema.split('\n').filter(linea => new RegExp(`^create (unique )?index \\w+ on ${tabla} `).test(linea));
  return [tablaSql, ...indices].join('\n');
};

const columnasDe = (db, tabla) => db.prepare(`pragma table_info(${tabla})`).all().map(columna => columna.name);

const usuarioMigrado = (u, cifrado) => ({
  usuario_id: crypto.randomUUID(),
  cedula_hash: cifrado.huella(u.cedula_ruc),
  cedula_cifrada: cifrado.cifrar(u.cedula_ruc),
  nombre: u.nombre,
  email: u.email,
  telefono_cifrado: cifrado.cifrar(u.telefono),
  rol: u.rol,
  password_hash: u.password_hash,
  token_hash: u.token_sesion ? crypto.createHash('sha256').update(String(u.token_sesion)).digest('hex') : null,
  sesion_expira_en: u.token_sesion && u.ultimo_acceso ? new Date(Date.parse(u.ultimo_acceso) + 8 * 3600000).toISOString() : null,
  ultimo_acceso: u.ultimo_acceso,
  creado_en: u.creado_en,
  actualizado_en: u.actualizado_en
});

const insertarFila = (db, tabla, fila) => {
  const columnas = Object.keys(fila);
  db.prepare(`insert into ${tabla} (${columnas.join(', ')}) values (${columnas.map(() => '?').join(', ')})`)
    .run(...columnas.map(columna => fila[columna] ?? null));
};

const copiarDatosPersonales = (db, viejos, cifrado) => {
  const { sinDatosDelComprador, datosDelComprador } = require('../modelos/seguridad-modelo');
  const idPorCedula = new Map();
  viejos.usuarios.forEach(u => {
    const nuevo = usuarioMigrado(u, cifrado);
    idPorCedula.set(u.cedula_ruc, nuevo.usuario_id);
    insertarFila(db, 'usuarios', nuevo);
  });
  viejos.direcciones_envio.forEach(({ usuario_cedula, calle_principal, ...d }) => insertarFila(db, 'direcciones_envio',
    { ...d, usuario_id: idPorCedula.get(usuario_cedula), calle_cifrada: cifrado.cifrar(calle_principal) }));
  viejos.metodos_pago_tokenizados.forEach(({ usuario_cedula, titular, ...t }) => insertarFila(db, 'metodos_pago_tokenizados',
    { ...t, usuario_id: idPorCedula.get(usuario_cedula), titular_cifrado: cifrado.cifrar(titular) }));
  viejos.ordenes_compra.forEach(({ usuario_cedula, detalle, ...o }) => {
    const orden = JSON.parse(detalle || '{}');
    insertarFila(db, 'ordenes_compra', {
      ...o,
      usuario_id: idPorCedula.get(usuario_cedula),
      datos_comprador_cifrados: cifrado.cifrar(JSON.stringify(datosDelComprador(orden))),
      detalle: JSON.stringify(sinDatosDelComprador(orden))
    });
  });
};

const cifrarDatosPersonales = (db, clave) => {
  if (columnasDe(db, 'usuarios').includes('usuario_id')) return;
  const { crearCifrado } = require('../modelos/seguridad-modelo');
  const viejos = Object.fromEntries(TABLAS_CON_DATOS_PERSONALES.map(tabla => [tabla, db.prepare(`select * from ${tabla}`).all()]));
  db.exec('pragma foreign_keys = off');
  try {
    enTransaccion(db, () => {
      TABLAS_CON_DATOS_PERSONALES.forEach(tabla => db.exec(`drop table ${tabla}`));
      [...TABLAS_CON_DATOS_PERSONALES].reverse().forEach(tabla => db.exec(definicionDeTabla(tabla)));
      copiarDatosPersonales(db, viejos, crearCifrado(clave));
      if (db.prepare('pragma foreign_key_check').all().length) throw new Error('MIGRACION_V31_INCONSISTENTE');
    });
  } finally {
    db.exec('pragma foreign_keys = on');
  }
};

const actualizarBase = (db, clave) => {
  db.exec(fs.readFileSync(SEGURIDAD, 'utf8'));
  cifrarDatosPersonales(db, clave);
  const columnas = columnasDe(db, 'certificaciones_psa');
  const faltantes = COLUMNAS_DE_STOCK.filter(([nombre]) => !columnas.includes(nombre));
  faltantes.forEach(([nombre, definicion]) => db.exec(`alter table certificaciones_psa add column ${nombre} ${definicion}`));
  if (faltantes.some(([nombre]) => nombre === 'stock_minimo')) {
    db.exec("update certificaciones_psa set stock_minimo = case when grado like 'psa%' then 0 when grado = 'sealed' then 1 else 2 end");
  }
  db.exec(fs.readFileSync(STOCK_Y_CATALOGO, 'utf8'));
};

const abrirBase = (ruta = process.env.SQLITE_RUTA || RUTA_POR_DEFECTO) => {
  const esNueva = ruta === ':memory:' || !fs.existsSync(ruta);
  if (ruta !== ':memory:') fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const clave = leerOCrearClave(ruta);
  const db = new DatabaseSync(ruta);
  clavesPorBase.set(db, clave);
  db.exec('pragma foreign_keys = on; pragma journal_mode = wal;');
  if (esNueva) {
    try {
      enTransaccion(db, () => crearTablas(db));
    } catch (err) {
      db.close();
      if (ruta !== ':memory:') fs.rmSync(ruta, { force: true });
      throw err;
    }
  } else {
    actualizarBase(db, clave);
  }
  return db;
};

module.exports = { abrirBase, enTransaccion, claveDe, RUTA_POR_DEFECTO };
