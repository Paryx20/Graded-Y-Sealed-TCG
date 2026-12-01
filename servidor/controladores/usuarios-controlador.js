/**
 * Controlador de cuentas: traduce los parámetros de las RPC (p_…) a llamadas del modelo.
 * Los nombres de las acciones son los mismos que las funciones RPC de Supabase.
 */
const crearUsuariosControlador = ({ usuarios }) => ({
  registrar_usuario: a => usuarios.registrar({
    cedula: a.p_cedula,
    nombre: a.p_nombre,
    email: a.p_email,
    password: a.p_password,
    telefono: a.p_telefono,
    ciudad: a.p_ciudad,
    direccion: a.p_direccion
  }),
  iniciar_sesion: a => usuarios.iniciarSesion(a.p_email, a.p_password),
  actualizar_perfil: a => usuarios.actualizarPerfil(a.p_token, {
    nombre: a.p_nombre,
    telefono: a.p_telefono,
    ciudad: a.p_ciudad,
    direccion: a.p_direccion,
    email: a.p_email,
    password: a.p_password
  }),
  cambiar_password: a => usuarios.cambiarPassword(a.p_token, a.p_actual, a.p_nueva),
  restablecer_password: a => usuarios.restablecerPassword(a.p_email, a.p_cedula, a.p_nueva)
});

module.exports = { crearUsuariosControlador };
