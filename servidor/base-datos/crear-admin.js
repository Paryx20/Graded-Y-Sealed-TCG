/**
 * Da el rol ADMIN (panel de inventario, pages/admin.html) a una cuenta ya registrada en la base SQLite.
 * Uso: npm run crear-admin -- correo@ejemplo.com
 * (En Supabase el rol se asigna desde el SQL Editor; ver base-datos/supabase/admin_rpc.sql.)
 */
const { abrirBase } = require('./conexion');
const { crearUsuarioModelo } = require('../modelos/usuario-modelo');

const email = process.argv[2];
if (!email) {
  console.error('Indica el correo de la cuenta: npm run crear-admin -- correo@ejemplo.com');
  process.exit(1);
}

const db = abrirBase();
const ok = crearUsuarioModelo(db).asignarAdmin(email);
db.close();
console.log(ok
  ? `Listo: ${email} ahora es administrador. Inicia sesión en pages/admin.html.`
  : `No existe ninguna cuenta con el correo ${email}. Regístrate primero en la tienda.`);
process.exit(ok ? 0 : 1);
