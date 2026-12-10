const { abrirBase } = require('./conexion');
const { crearUsuarioModelo } = require('../modelos/usuario-modelo');

const email = process.argv[2];
const esPrincipal = process.argv.includes('--principal');
if (!email || email.startsWith('--')) {
  console.error('Indica el correo de la cuenta: npm run crear-admin -- correo@ejemplo.com [--principal]');
  process.exit(1);
}

const rol = esPrincipal ? 'ADMIN_PRINCIPAL' : 'ADMIN';
const db = abrirBase();
const ok = crearUsuarioModelo(db).asignarAdmin(email, rol);
db.close();
console.log(ok
  ? `Listo: ${email} ahora es ${esPrincipal ? 'administrador principal (puede asignar roles)' : 'administrador'}. Inicia sesión en pages/admin.html.`
  : `No existe ninguna cuenta con el correo ${email}. Regístrate primero en la tienda.`);
process.exit(ok ? 0 : 1);
