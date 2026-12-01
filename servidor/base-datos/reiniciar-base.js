const fs = require('fs');
const { abrirBase, RUTA_POR_DEFECTO } = require('./conexion');

const ruta = process.env.SQLITE_RUTA || RUTA_POR_DEFECTO;
['', '-wal', '-shm'].forEach(sufijo => fs.rmSync(ruta + sufijo, { force: true }));
abrirBase(ruta).close();
console.log(`Base SQLite reiniciada con el catálogo inicial: ${ruta}`);
