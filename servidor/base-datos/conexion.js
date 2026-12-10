const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { generarSeed } = require('./semilla');

const ROOT = path.resolve(__dirname, '..', '..');
const RUTA_POR_DEFECTO = path.join(ROOT, 'base-datos', 'sqlite', 'tienda.sqlite');
const ESQUEMA = path.join(ROOT, 'base-datos', 'sqlite', 'schema.sql');
const STOCK_Y_CATALOGO = path.join(ROOT, 'base-datos', 'sqlite', 'stock-y-catalogo.sql');
const COLUMNAS_DE_STOCK = [
  ['stock_minimo', 'integer not null default 2 check (stock_minimo >= 0)'],
  ['cantidad_reposicion', 'integer not null default 5 check (cantidad_reposicion > 0)']
];

const crearTablas = db => {
  db.exec(fs.readFileSync(ESQUEMA, 'utf8'));
  db.exec(fs.readFileSync(STOCK_Y_CATALOGO, 'utf8'));
  db.exec(generarSeed().sql);
};

const definicionDeUsuarios = () => {
  const esquema = fs.readFileSync(ESQUEMA, 'utf8');
  const inicio = esquema.indexOf('create table usuarios');
  return esquema.slice(inicio, esquema.indexOf(');', inicio) + 2);
};

const permitirAdminPrincipal = db => {
  const tabla = db.prepare("select sql from sqlite_master where type = 'table' and name = 'usuarios'").get();
  if (!tabla || tabla.sql.includes('ADMIN_PRINCIPAL')) return;
  db.exec('pragma foreign_keys = off');
  try {
    enTransaccion(db, () => {
      db.exec(definicionDeUsuarios().replace('create table usuarios', 'create table usuarios_con_roles'));
      db.exec('insert into usuarios_con_roles select cedula_ruc, nombre, email, telefono, rol, password_hash, token_sesion, ultimo_acceso, creado_en, actualizado_en from usuarios');
      db.exec('drop table usuarios');
      db.exec('alter table usuarios_con_roles rename to usuarios');
    });
  } finally {
    db.exec('pragma foreign_keys = on');
  }
};

const actualizarBase = db => {
  permitirAdminPrincipal(db);
  const columnas = db.prepare('pragma table_info(certificaciones_psa)').all().map(columna => columna.name);
  const faltantes = COLUMNAS_DE_STOCK.filter(([nombre]) => !columnas.includes(nombre));
  faltantes.forEach(([nombre, definicion]) => db.exec(`alter table certificaciones_psa add column ${nombre} ${definicion}`));
  if (faltantes.some(([nombre]) => nombre === 'stock_minimo')) {
    db.exec("update certificaciones_psa set stock_minimo = case when grado like 'psa%' then 0 when grado = 'sealed' then 1 else 2 end");
  }
  db.exec(fs.readFileSync(STOCK_Y_CATALOGO, 'utf8'));
};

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

const abrirBase = (ruta = process.env.SQLITE_RUTA || RUTA_POR_DEFECTO) => {
  const esNueva = ruta === ':memory:' || !fs.existsSync(ruta);
  if (ruta !== ':memory:') fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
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
    actualizarBase(db);
  }
  return db;
};

module.exports = { abrirBase, enTransaccion, RUTA_POR_DEFECTO };
