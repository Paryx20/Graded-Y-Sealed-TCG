const fs = require('fs');
const path = require('path');
const { generarSeed } = require('../servidor/base-datos/semilla');

const ROOT = path.resolve(__dirname, '..');

if (require.main === module) {
  const argValue = flag => { const i = process.argv.indexOf(flag); return i > -1 ? process.argv[i + 1] : null; };
  const solo = (argValue('--solo') || '').split(',').map(x => x.trim()).filter(Boolean);
  const outFile = argValue('--salida') || 'base-datos/supabase/seed_catalogo.sql';
  const { sql, resumen } = generarSeed({ solo });
  fs.writeFileSync(path.resolve(ROOT, outFile), sql);
  console.log(`${outFile}: ${resumen}`);
}
