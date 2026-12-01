/**
 * Vuelve la base SQLite al estado inicial (borra cuentas, pedidos y cambios de inventario).
 * Uso: npm run reiniciar-base   (con el servidor detenido)
 * No afecta a Supabase.
 */
const fs = require('fs');
const { abrirBase, RUTA_POR_DEFECTO } = require('./conexion');

const ruta = process.env.SQLITE_RUTA || RUTA_POR_DEFECTO;
['', '-wal', '-shm'].forEach(sufijo => fs.rmSync(ruta + sufijo, { force: true }));
abrirBase(ruta).close();
console.log(`Base SQLite reiniciada con el catálogo inicial: ${ruta}`);
