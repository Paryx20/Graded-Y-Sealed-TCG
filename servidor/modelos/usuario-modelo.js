const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const fallo = codigo => { throw new Error(codigo); };
const ahora = () => new Date().toISOString();
const texto = v => (v === null || v === undefined ? '' : String(v).trim());
const EMAIL_VALIDO = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
const SESION_ADMIN_MS = 8 * 60 * 60 * 1000;
const ROLES_DE_ADMIN = ['ADMIN', 'ADMIN_PRINCIPAL'];
const ROLES_ASIGNABLES = ['CLIENTE_REGISTRADO', 'ADMIN'];
const ORDEN_DE_ROLES = ['ADMIN_PRINCIPAL', 'ADMIN', 'CLIENTE_REGISTRADO'];

const cedulaValida = valor => {
  const p = texto(valor);
  if (!/^\d{10}(\d{3})?$/.test(p)) return false;
  if (p.length === 13 && p.slice(-3) !== '001') return false;
  const base = p.slice(0, 10);
  const provincia = Number(base.slice(0, 2));
  if (provincia < 1 || provincia > 24 || Number(base[2]) >= 6) return false;
  const suma = [...base.slice(0, 9)].reduce((acc, d, i) => {
    const v = Number(d) * (i % 2 === 0 ? 2 : 1);
    return acc + (v >= 10 ? v - 9 : v);
  }, 0);
  return (10 - (suma % 10)) % 10 === Number(base[9]);
};

const crearUsuarioModelo = db => {
  const usuarioJson = cedula => {
    const fila = db.prepare(`
      select u.cedula_ruc, u.nombre, u.email, u.telefono, d.ciudad, d.calle_principal as direccion_principal,
             u.token_sesion, u.creado_en, u.rol
        from usuarios u
        left join direcciones_envio d on d.usuario_cedula = u.cedula_ruc and d.es_predeterminada = 1
       where u.cedula_ruc = ?`).get(cedula);
    return fila ? { ...fila } : null;
  };

  const porEmail = email => db.prepare('select * from usuarios where lower(email) = lower(?)').get(texto(email));
  const porToken = token => (token ? db.prepare('select * from usuarios where token_sesion = ?').get(String(token)) : undefined);

  const cedulaDeSesion = token => {
    const u = porToken(token);
    if (!u) fallo('SESION_INVALIDA');
    return u.cedula_ruc;
  };

  const guardarDireccion = (cedula, calle, ciudad) => {
    if (!texto(calle)) return null;
    const actual = db.prepare('select direccion_id, ciudad from direcciones_envio where usuario_cedula = ? and es_predeterminada = 1').get(cedula);
    if (actual) {
      db.prepare('update direcciones_envio set calle_principal = ?, ciudad = ? where direccion_id = ?')
        .run(texto(calle), texto(ciudad) || actual.ciudad, actual.direccion_id);
      return actual.direccion_id;
    }
    const r = db.prepare('insert into direcciones_envio (usuario_cedula, calle_principal, ciudad, es_predeterminada) values (?, ?, ?, 1)')
      .run(cedula, texto(calle), texto(ciudad) || 'Quito');
    return Number(r.lastInsertRowid);
  };

  const registrar = ({ cedula, nombre, email, password, telefono, ciudad, direccion }) => {
    const ced = texto(cedula);
    if (!cedulaValida(ced)) fallo('CEDULA_INVALIDA');
    if (String(password || '').length < 8) fallo('PASSWORD_CORTA');
    if (!EMAIL_VALIDO.test(texto(email))) fallo('EMAIL_INVALIDO');
    if (porEmail(email)) fallo('EMAIL_EXISTE');
    if (db.prepare('select 1 from usuarios where cedula_ruc = ?').get(ced)) fallo('CEDULA_EXISTE');
    db.prepare(`insert into usuarios (cedula_ruc, nombre, email, telefono, password_hash, token_sesion, ultimo_acceso)
                values (?, ?, ?, ?, ?, ?, ?)`)
      .run(ced, texto(nombre), texto(email).toLowerCase(), texto(telefono) || null,
        bcrypt.hashSync(String(password), 10), crypto.randomUUID(), ahora());
    guardarDireccion(ced, direccion, ciudad);
    return usuarioJson(ced);
  };

  const iniciarSesion = (email, password) => {
    const u = porEmail(email);
    if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) fallo('CREDENCIALES_INVALIDAS');
    db.prepare('update usuarios set token_sesion = ?, ultimo_acceso = ? where cedula_ruc = ?')
      .run(crypto.randomUUID(), ahora(), u.cedula_ruc);
    return usuarioJson(u.cedula_ruc);
  };

  const actualizarPerfil = (token, { nombre, telefono, ciudad, direccion, email, password }) => {
    const u = porToken(token);
    if (!u) fallo('SESION_INVALIDA');
    let nuevoEmail = texto(email).toLowerCase();
    if (nuevoEmail && nuevoEmail !== u.email.toLowerCase()) {
      if (!password || !bcrypt.compareSync(String(password), u.password_hash)) fallo('PASSWORD_INCORRECTA');
      if (!EMAIL_VALIDO.test(nuevoEmail)) fallo('EMAIL_INVALIDO');
      if (db.prepare('select 1 from usuarios where lower(email) = ? and cedula_ruc <> ?').get(nuevoEmail, u.cedula_ruc)) fallo('EMAIL_EXISTE');
    } else {
      nuevoEmail = u.email.toLowerCase();
    }
    db.prepare('update usuarios set nombre = ?, telefono = ?, email = ?, actualizado_en = ? where cedula_ruc = ?')
      .run(texto(nombre), texto(telefono) || null, nuevoEmail, ahora(), u.cedula_ruc);
    guardarDireccion(u.cedula_ruc, direccion, ciudad);
    return usuarioJson(u.cedula_ruc);
  };

  const cambiarPassword = (token, actual, nueva) => {
    const u = porToken(token);
    if (!u) fallo('SESION_INVALIDA');
    if (!actual || !bcrypt.compareSync(String(actual), u.password_hash)) fallo('PASSWORD_ACTUAL_INCORRECTA');
    if (String(nueva || '').length < 8) fallo('PASSWORD_CORTA');
    if (bcrypt.compareSync(String(nueva), u.password_hash)) fallo('PASSWORD_IGUAL');
    db.prepare('update usuarios set password_hash = ?, actualizado_en = ? where cedula_ruc = ?')
      .run(bcrypt.hashSync(String(nueva), 10), ahora(), u.cedula_ruc);
    return true;
  };

  const restablecerPassword = (email, cedula, nueva) => {
    const u = db.prepare('select * from usuarios where lower(email) = lower(?) and cedula_ruc = ?').get(texto(email), texto(cedula));
    if (!u) fallo('DATOS_NO_COINCIDEN');
    if (String(nueva || '').length < 8) fallo('PASSWORD_CORTA');
    db.prepare('update usuarios set password_hash = ?, token_sesion = ?, actualizado_en = ? where cedula_ruc = ?')
      .run(bcrypt.hashSync(String(nueva), 10), crypto.randomUUID(), ahora(), u.cedula_ruc);
    return true;
  };

  const sesionDeAdmin = (token, roles) => {
    const u = porToken(token);
    const vigente = u && u.ultimo_acceso && Date.now() - Date.parse(u.ultimo_acceso) < SESION_ADMIN_MS;
    return u && vigente && roles.includes(u.rol) ? u : null;
  };

  const exigirAdmin = token => {
    const u = sesionDeAdmin(token, ROLES_DE_ADMIN);
    if (!u) fallo('NO_AUTORIZADO');
    return u.cedula_ruc;
  };

  const exigirAdminPrincipal = token => {
    const u = sesionDeAdmin(token, ['ADMIN_PRINCIPAL']);
    if (!u) fallo('SOLO_ADMIN_PRINCIPAL');
    return u.cedula_ruc;
  };

  const listarUsuarios = token => {
    const yo = exigirAdminPrincipal(token);
    return db.prepare(`
      select u.cedula_ruc, u.nombre, u.email, u.rol, u.creado_en, u.ultimo_acceso,
             (select count(*) from ordenes_compra o where o.usuario_cedula = u.cedula_ruc) as pedidos
        from usuarios u`).all()
      .map(({ cedula_ruc, ...fila }) => ({ ...fila, es_yo: cedula_ruc === yo }))
      .sort((a, b) => ORDEN_DE_ROLES.indexOf(a.rol) - ORDEN_DE_ROLES.indexOf(b.rol) || a.nombre.localeCompare(b.nombre));
  };

  const cambiarRol = (token, email, rol) => {
    const yo = exigirAdminPrincipal(token);
    if (!ROLES_ASIGNABLES.includes(rol)) fallo('ROL_NO_VALIDO');
    const u = porEmail(email);
    if (!u) fallo('USUARIO_NO_EXISTE');
    if (u.cedula_ruc === yo) fallo('NO_PUEDES_CAMBIAR_TU_ROL');
    if (u.rol === 'ADMIN_PRINCIPAL') fallo('USUARIO_PROTEGIDO');
    const pierdeElPanel = u.rol === 'ADMIN' && rol === 'CLIENTE_REGISTRADO';
    db.prepare('update usuarios set rol = ?, token_sesion = ?, actualizado_en = ? where cedula_ruc = ?')
      .run(rol, pierdeElPanel ? null : u.token_sesion, ahora(), u.cedula_ruc);
    return { nombre: u.nombre, email: u.email, rol, rol_anterior: u.rol };
  };

  const asignarAdmin = (email, rol = 'ADMIN') => {
    const r = db.prepare('update usuarios set rol = ? where lower(email) = lower(?)').run(rol, texto(email));
    return r.changes > 0;
  };

  return {
    cedulaDeSesion, guardarDireccion, registrar, iniciarSesion, actualizarPerfil,
    cambiarPassword, restablecerPassword, exigirAdmin, exigirAdminPrincipal,
    listarUsuarios, cambiarRol, asignarAdmin
  };
};

module.exports = { crearUsuarioModelo, cedulaValida };
