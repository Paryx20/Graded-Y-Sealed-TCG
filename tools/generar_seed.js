/**
 * Genera base-datos/supabase/seed_catalogo.sql a partir del catálogo de js/modelos/data.js, para que
 * la base de datos y la web tengan exactamente los mismos productos.
 *
 * Uso (desde la raíz del proyecto):  node tools/generar_seed.js
 *
 * Para añadir productos nuevos a una base que ya tiene datos (sin pisar el inventario):
 *   node tools/generar_seed.js --solo id1,id2 --salida base-datos/supabase/seed-nuevos.sql
 * genera solo esos productos con "on conflict do nothing".
 *
 * La lógica está en servidor/base-datos/semilla.js (también la usa el servidor para la base SQLite).
 */
const fs = require('fs');
const path = require('path');
const { generarSeed } = require('../servidor/base-datos/semilla');

const ROOT = path.resolve(__dirname, '..');

// Uso por línea de comandos
if (require.main === module) {
  const argValue = flag => { const i = process.argv.indexOf(flag); return i > -1 ? process.argv[i + 1] : null; };
  const solo = (argValue('--solo') || '').split(',').map(x => x.trim()).filter(Boolean);
  const outFile = argValue('--salida') || 'base-datos/supabase/seed_catalogo.sql';
  const { sql, resumen } = generarSeed({ solo });
  fs.writeFileSync(path.resolve(ROOT, outFile), sql);
  console.log(`${outFile}: ${resumen}`);
}
