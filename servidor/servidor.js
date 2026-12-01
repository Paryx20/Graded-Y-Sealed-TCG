/**
 * Punto de entrada del servidor: npm start
 * Abre (o crea) la base SQLite y levanta la tienda en http://localhost:3000
 */
const { abrirBase, RUTA_POR_DEFECTO } = require('./base-datos/conexion');
const { crearApp } = require('./app');

const PUERTO = Number(process.env.PORT) || 3000;
const ruta = process.env.SQLITE_RUTA || RUTA_POR_DEFECTO;

const db = abrirBase(ruta);
const servidor = crearApp(db).listen(PUERTO, () => {
  console.log('Graded & Sealed TCG');
  console.log(`  Tienda:        http://localhost:${PUERTO}`);
  console.log(`  Base de datos: SQLite (${ruta})`);
  console.log('  Para detener el servidor: Ctrl + C');
});

servidor.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`El puerto ${PUERTO} ya está en uso. Cierra el otro servidor o usa otro puerto: set PORT=3001 && npm start`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

const cerrar = () => {
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
