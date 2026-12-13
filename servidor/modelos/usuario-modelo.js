const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { enmascararCedula, enmascararEmail } = require('./seguridad-modelo');

const fallo = codigo => { throw new Error(codigo); };
const ahora = () => new Date().toISOString();
const texto = v => (v === null || v === undefined ? '' : String(v).trim());
const EMAIL_VALIDO = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
const ROLES_ASIGNABLES = ['CLIENTE_REGISTRADO', 'ADMIN', 'BODEGA', 'VENTAS'];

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

const crearUsuarioModelo = (db, seguridad) => {
  const usuarioJson = (usuarioId, token) => {
    const fila = db.prepare(`
      select u.*, d.ciudad, d.calle_cifrada
        from usuarios u
        left join direcciones_envio d on d.usuario_id = u.usuario_id and d.es_predeterminada = 1
       where u.usuario_id = ?`).get(usuarioId);
    if (!fila) return null;
    return {
      cedula_ruc: seguridad.descifrar(fila.cedula_cifrada),
      nombre: fila.nombre,
      email: fila.email,
      telefono: seguridad.descifrar(fila.telefono_cifrado),
      ciudad: fila.ciudad ?? null,
      direccion_principal: seguridad.descifrar(fila.calle_cifrada),
      token_sesion: token ?? null,
      creado_en: fila.creado_en,
      rol: fila.rol,
      permisos: seguridad.permisosDe(fila.rol),
      sesion_expira_en: fila.sesion_expira_en
    };
  };

  const porEmail = email => db.prepare('select * from usuarios where lower(email) = lower(?) and eliminado_en is null').get(texto(email));

  const sesion = token => {
    if (!token) return undefined;
    const u = db.prepare('select * from usuarios where token_hash = ? and eliminado_en is null').get(seguridad.hashToken(token));
    return u && u.sesion_expira_en && Date.parse(u.sesion_expira_en) > Date.now() ? u : undefined;
  };

  const abrirSesion = usuarioId => {
    const u = db.prepare('select rol from usuarios where usuario_id = ?').get(usuarioId);
    const token = crypto.randomUUID();
    const expira = new Date(Date.now() + seguridad.datosDeRol(u.rol).horas_sesion * 3600000).toISOString();
    db.prepare('update usuarios set token_hash = ?, sesion_expira_en = ?, ultimo_acceso = ? where usuario_id = ?')
      .run(seguridad.hashToken(token), expira, ahora(), usuarioId);
    return token;
  };

  const usuarioDeSesion = token => {
    const u = sesion(token);
    if (!u) fallo('SESION_INVALIDA');
    return u;
  };

  const idDeSesion = token => usuarioDeSesion(token).usuario_id;

  const idPorCedula = cedula => {
    const u = db.prepare('select usuario_id from usuarios where cedula_hash = ? and eliminado_en is null').get(seguridad.huella(cedula));
    return u ? u.usuario_id : null;
  };

  const guardarDireccion = (usuarioId, calle, ciudad) => {
    if (!texto(calle)) return null;
    if (texto(calle).length < 8) fallo('DIRECCION_INVALIDA');
    const actual = db.prepare('select direccion_id, ciudad from direcciones_envio where usuario_id = ? and es_predeterminada = 1').get(usuarioId);
    if (actual) {
      db.prepare('update direcciones_envio set calle_cifrada = ?, ciudad = ? where direccion_id = ?')
        .run(seguridad.cifrar(texto(calle)), texto(ciudad) || actual.ciudad, actual.direccion_id);
      return actual.direccion_id;
    }
    const r = db.prepare('insert into direcciones_envio (usuario_id, calle_cifrada, ciudad, es_predeterminada) values (?, ?, ?, 1)')
      .run(usuarioId, seguridad.cifrar(texto(calle)), texto(ciudad) || 'Quito');
    return Number(r.lastInsertRowid);
  };

  const registrar = ({ cedula, nombre, email, password, telefono, ciudad, direccion }) => {
    const ced = texto(cedula);
    if (!cedulaValida(ced)) fallo('CEDULA_INVALIDA');
    if (String(password || '').length < 8) fallo('PASSWORD_CORTA');
    if (!EMAIL_VALIDO.test(texto(email))) fallo('EMAIL_INVALIDO');
    if (porEmail(email)) fallo('EMAIL_EXISTE');
    if (db.prepare('select 1 from usuarios where cedula_hash = ?').get(seguridad.huella(ced))) fallo('CEDULA_EXISTE');
    const usuarioId = crypto.randomUUID();
    db.prepare(`insert into usuarios (usuario_id, cedula_hash, cedula_cifrada, nombre, email, telefono_cifrado, password_hash)
                values (?, ?, ?, ?, ?, ?, ?)`)
      .run(usuarioId, seguridad.huella(ced), seguridad.cifrar(ced), texto(nombre), texto(email).toLowerCase(),
        seguridad.cifrar(texto(telefono) || null), bcrypt.hashSync(String(password), 10));
    guardarDireccion(usuarioId, direccion, ciudad);
    return usuarioJson(usuarioId, abrirSesion(usuarioId));
  };

  const iniciarSesion = (email, password) => {
    const claveDeIntento = `login:${seguridad.huella(email)}`;
    seguridad.revisarBloqueo(claveDeIntento);
    const u = porEmail(email);
    if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) {
      if (seguridad.registrarFallo(claveDeIntento)) {
        seguridad.auditar(u || null, 'LOGIN_BLOQUEADO', u ? u.usuario_id : 'cuenta inexistente', { minutos: 15 });
        fallo('CUENTA_BLOQUEADA');
      }
      fallo('CREDENCIALES_INVALIDAS');
    }
    seguridad.limpiarIntentos(claveDeIntento);
    return usuarioJson(u.usuario_id, abrirSesion(u.usuario_id));
  };

  const actualizarPerfil = (token, { nombre, telefono, ciudad, direccion, email, password }) => {
    const u = usuarioDeSesion(token);
    let nuevoEmail = texto(email).toLowerCase();
    if (nuevoEmail && nuevoEmail !== u.email.toLowerCase()) {
      if (!password || !bcrypt.compareSync(String(password), u.password_hash)) fallo('PASSWORD_INCORRECTA');
      if (!EMAIL_VALIDO.test(nuevoEmail)) fallo('EMAIL_INVALIDO');
      if (db.prepare('select 1 from usuarios where lower(email) = ? and usuario_id <> ?').get(nuevoEmail, u.usuario_id)) fallo('EMAIL_EXISTE');
    } else {
      nuevoEmail = u.email.toLowerCase();
    }
    db.prepare('update usuarios set nombre = ?, telefono_cifrado = ?, email = ?, actualizado_en = ? where usuario_id = ?')
      .run(texto(nombre), seguridad.cifrar(texto(telefono) || null), nuevoEmail, ahora(), u.usuario_id);
    guardarDireccion(u.usuario_id, direccion, ciudad);
    return usuarioJson(u.usuario_id, token);
  };

  const cambiarPassword = (token, actual, nueva) => {
    const u = usuarioDeSesion(token);
    if (!actual || !bcrypt.compareSync(String(actual), u.password_hash)) fallo('PASSWORD_ACTUAL_INCORRECTA');
    if (String(nueva || '').length < 8) fallo('PASSWORD_CORTA');
    if (bcrypt.compareSync(String(nueva), u.password_hash)) fallo('PASSWORD_IGUAL');
    db.prepare('update usuarios set password_hash = ?, actualizado_en = ? where usuario_id = ?')
      .run(bcrypt.hashSync(String(nueva), 10), ahora(), u.usuario_id);
    return true;
  };

  const restablecerPassword = (email, cedula, nueva) => {
    const claveDeIntento = `recuperar:${seguridad.huella(email)}`;
    seguridad.revisarBloqueo(claveDeIntento);
    const u = db.prepare('select * from usuarios where lower(email) = lower(?) and cedula_hash = ? and eliminado_en is null')
      .get(texto(email), seguridad.huella(cedula));
    if (!u) {
      if (seguridad.registrarFallo(claveDeIntento)) fallo('CUENTA_BLOQUEADA');
      fallo('DATOS_NO_COINCIDEN');
    }
    if (String(nueva || '').length < 8) fallo('PASSWORD_CORTA');
    db.prepare('update usuarios set password_hash = ?, token_hash = null, sesion_expira_en = null, actualizado_en = ? where usuario_id = ?')
      .run(bcrypt.hashSync(String(nueva), 10), ahora(), u.usuario_id);
    seguridad.limpiarIntentos(claveDeIntento);
    seguridad.auditar(u, 'PASSWORD_RESTABLECIDA', u.usuario_id);
    return true;
  };

  const exigirPermiso = (token, permiso, error = 'SIN_PERMISO') => {
    const u = sesion(token);
    if (!u || !seguridad.datosDeRol(u.rol).es_empleado) fallo(error === 'SIN_PERMISO' ? 'NO_AUTORIZADO' : error);
    if (!seguridad.tienePermiso(u.rol, permiso)) fallo(error);
    return u;
  };

  const listarUsuarios = token => {
    const yo = exigirPermiso(token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
    return db.prepare(`
      select u.usuario_id, u.nombre, u.email, u.cedula_cifrada, u.rol, r.nombre as rol_nombre, r.orden, u.creado_en, u.ultimo_acceso,
             (select count(*) from ordenes_compra o where o.usuario_id = u.usuario_id) as pedidos
        from usuarios u join roles r on r.codigo = u.rol
       where u.eliminado_en is null`).all()
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map(({ usuario_id, cedula_cifrada, orden, ...fila }) => ({
        ...fila, cedula: enmascararCedula(seguridad.descifrar(cedula_cifrada)), es_yo: usuario_id === yo.usuario_id
      }));
  };

  const cambiarRol = (token, email, rol) => {
    const yo = exigirPermiso(token, 'USUARIOS_ADMINISTRAR', 'SOLO_ADMIN_PRINCIPAL');
    if (!ROLES_ASIGNABLES.includes(rol)) fallo('ROL_NO_VALIDO');
    const u = porEmail(email);
    if (!u) fallo('USUARIO_NO_EXISTE');
    if (u.usuario_id === yo.usuario_id) fallo('NO_PUEDES_CAMBIAR_TU_ROL');
    if (u.rol === 'ADMIN_PRINCIPAL') fallo('USUARIO_PROTEGIDO');
    const cambia = u.rol !== rol;
    db.prepare('update usuarios set rol = ?, token_hash = ?, sesion_expira_en = ?, actualizado_en = ? where usuario_id = ?')
      .run(rol, cambia ? null : u.token_hash, cambia ? null : u.sesion_expira_en, ahora(), u.usuario_id);
    seguridad.auditar(yo, 'ROL_CAMBIADO', u.usuario_id, { cuenta: enmascararEmail(u.email), antes: u.rol, despues: rol });
    return { nombre: u.nombre, email: u.email, rol, rol_anterior: u.rol };
  };

  const asignarRol = (email, rol = 'ADMIN') => {
    const r = db.prepare('update usuarios set rol = ?, token_hash = null, sesion_expira_en = null where lower(email) = lower(?)').run(rol, texto(email));
    return r.changes > 0;
  };

  const descifrarOrden = o => ({ ...JSON.parse(o.detalle || '{}'), ...JSON.parse(seguridad.descifrar(o.datos_comprador_cifrados) || '{}') });

  const exportarMisDatos = token => {
    const u = usuarioDeSesion(token);
    seguridad.auditar(u, 'DATOS_EXPORTADOS', u.usuario_id);
    const { token_sesion, permisos, sesion_expira_en, ...perfil } = usuarioJson(u.usuario_id, null);
    return {
      generado_en: ahora(),
      responsable: 'Graded & Sealed TCG (proyecto académico de la PUCE)',
      ley: 'Ley Orgánica de Protección de Datos Personales del Ecuador (derecho de acceso y portabilidad)',
      perfil,
      direcciones: db.prepare('select calle_cifrada, ciudad, es_predeterminada, creado_en from direcciones_envio where usuario_id = ? order by creado_en').all(u.usuario_id)
        .map(d => ({ direccion: seguridad.descifrar(d.calle_cifrada), ciudad: d.ciudad, predeterminada: !!d.es_predeterminada, creada_en: d.creado_en })),
      tarjetas: db.prepare('select * from metodos_pago_tokenizados where usuario_id = ? order by creado_en').all(u.usuario_id)
        .map(t => ({ marca: t.marca_tarjeta, terminacion: t.ultimos_4_digitos, titular: seguridad.descifrar(t.titular_cifrado), vence: `${String(t.mes_expiracion).padStart(2, '0')}/${t.anio_expiracion}` })),
      pedidos: db.prepare('select * from ordenes_compra where usuario_id = ? order by fecha_creacion desc').all(u.usuario_id)
        .map(o => ({
          numero: o.numero_orden, fecha: o.fecha_creacion, estado: o.estado, total: o.total, entrega: o.metodo_entrega,
          productos: db.prepare('select sku, grado, cantidad, precio_unitario as precio from items_orden where numero_orden = ?').all(o.numero_orden).map(i => ({ ...i }))
        })),
      accesos_a_tus_datos: db.prepare(`
          select a.ocurrido_en as fecha, a.accion, case when a.actor_id = ? then 'Tú' else coalesce(r.nombre, 'Tú') end as por
            from auditoria a left join roles r on r.codigo = a.actor_rol
           where a.objetivo = ? or json_extract(a.detalle, '$.cliente') = ?
           order by a.auditoria_id desc`).all(u.usuario_id, u.usuario_id, u.usuario_id).map(f => ({ ...f }))
    };
  };

  const eliminarMiCuenta = (token, password) => {
    const u = usuarioDeSesion(token);
    if (!password || !bcrypt.compareSync(String(password), u.password_hash)) fallo('PASSWORD_ACTUAL_INCORRECTA');
    if (u.rol !== 'CLIENTE_REGISTRADO') fallo('CUENTA_DE_EMPLEADO');
    if (db.prepare('select 1 from ordenes_compra where usuario_id = ? and paso_tracking in (1, 2, 3)').get(u.usuario_id)) fallo('PEDIDOS_EN_CURSO');
    db.prepare('update ordenes_compra set datos_comprador_cifrados = null, token_tarjeta = null where usuario_id = ?').run(u.usuario_id);
    db.prepare('delete from metodos_pago_tokenizados where usuario_id = ?').run(u.usuario_id);
    db.prepare('update direcciones_envio set calle_cifrada = ?, es_predeterminada = 0 where usuario_id = ?')
      .run(seguridad.cifrar('Dirección eliminada por el cliente'), u.usuario_id);
    db.prepare(`update usuarios
                   set nombre = 'Cliente eliminado', email = ?, cedula_hash = ?, cedula_cifrada = null, telefono_cifrado = null,
                       password_hash = ?, token_hash = null, sesion_expira_en = null, eliminado_en = ?, actualizado_en = ?
                 where usuario_id = ?`)
      .run(`eliminado-${u.usuario_id}@anonimo.invalid`, seguridad.huella(`eliminado:${u.usuario_id}`),
        bcrypt.hashSync(crypto.randomUUID(), 10), ahora(), ahora(), u.usuario_id);
    const pedidos = db.prepare('select count(*) n from ordenes_compra where usuario_id = ?').get(u.usuario_id).n;
    seguridad.auditar(u, 'CUENTA_ELIMINADA', u.usuario_id, { pedidos_conservados: pedidos });
    return { eliminada: true };
  };

  return {
    idDeSesion, idPorCedula, guardarDireccion, registrar, iniciarSesion, actualizarPerfil,
    cambiarPassword, restablecerPassword, exigirPermiso, listarUsuarios, cambiarRol, asignarRol,
    descifrarOrden, exportarMisDatos, eliminarMiCuenta
  };
};

module.exports = { crearUsuarioModelo, cedulaValida };
