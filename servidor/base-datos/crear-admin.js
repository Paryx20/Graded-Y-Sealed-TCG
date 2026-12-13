const { abrirBase, claveDe } = require('./conexion');
const { crearSeguridadModelo } = require('../modelos/seguridad-modelo');
const { crearUsuarioModelo } = require('../modelos/usuario-modelo');

const ROLES = { ADMIN: 'gerente', VENTAS: 'ventas', BODEGA: 'bodega', ADMIN_PRINCIPAL: 'dueño (puede asignar roles)' };
const argumentos = process.argv.slice(2);
const email = argumentos.find(argumento => !argumento.startsWith('--'));
const rolPedido = (argumentos.find(argumento => argumento.startsWith('--rol=')) || '').slice(6).toUpperCase();
const rol = argumentos.includes('--principal') ? 'ADMIN_PRINCIPAL' : (rolPedido || 'ADMIN');

if (!email || !ROLES[rol]) {
  console.error('Uso: npm run crear-admin -- correo@ejemplo.com [--principal | --rol=VENTAS | --rol=BODEGA]');
  process.exit(1);
}

const db = abrirBase();
const ok = crearUsuarioModelo(db, crearSeguridadModelo(db, claveDe(db))).asignarRol(email, rol);
db.close();
console.log(ok
  ? `Listo: ${email} ahora tiene el rol ${ROLES[rol]}. Inicia sesión otra vez y abre pages/admin.html.`
  : `No existe ninguna cuenta con el correo ${email}. Regístrate primero en la tienda.`);
process.exit(ok ? 0 : 1);
