const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { generarSeed } = require('./semilla');

const ROOT = path.resolve(__dirname, '..', '..');
const RUTA_POR_DEFECTO = path.join(ROOT, 'base-datos', 'sqlite', 'tienda.sqlite');
const ESQUEMA = path.join(ROOT, 'base-datos', 'sqlite', 'schema.sql');

const crearTablas = db => {
  db.exec(fs.readFileSync(ESQUEMA, 'utf8'));
  db.exec(generarSeed().sql);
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
  }
  return db;
};

module.exports = { abrirBase, enTransaccion, RUTA_POR_DEFECTO };
