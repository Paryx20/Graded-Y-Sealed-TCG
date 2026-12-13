const crypto = require('crypto');

const fallo = codigo => { throw new Error(codigo); };
const ahora = () => new Date().toISOString();
const MINUTOS_DE_BLOQUEO = 15;
const MAXIMO_DE_FALLOS = 5;
const CLAVES_DEL_COMPRADOR = ['buyerName', 'buyerId', 'buyerEmail', 'buyerPhone', 'shippingAddress', 'shippingStreet', 'usuario_cedula'];

const crearCifrado = clave => {
  const cifrar = valor => {
    if (valor === null || valor === undefined || String(valor) === '') return null;
    const iv = crypto.randomBytes(12);
    const cifrador = crypto.createCipheriv('aes-256-gcm', clave, iv);
    const datos = Buffer.concat([cifrador.update(String(valor), 'utf8'), cifrador.final()]);
    return Buffer.concat([iv, cifrador.getAuthTag(), datos]).toString('base64');
  };

  const descifrar = valor => {
    if (!valor) return null;
    const bytes = Buffer.from(String(valor), 'base64');
    const descifrador = crypto.createDecipheriv('aes-256-gcm', clave, bytes.subarray(0, 12));
    descifrador.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([descifrador.update(bytes.subarray(28)), descifrador.final()]).toString('utf8');
  };

  const huella = valor => crypto.createHmac('sha256', clave).update(String(valor ?? '').trim().toLowerCase()).digest('hex');

  return { cifrar, descifrar, huella };
};

const hashToken = token => crypto.createHash('sha256').update(String(token)).digest('hex');

const enmascararEmail = email => {
  if (!email || !String(email).includes('@')) return email;
  const [usuario, dominio] = String(email).split('@');
  return `${usuario.slice(0, 2)}***@${dominio}`;
};

const enmascararCedula = cedula => {
  if (!cedula || String(cedula).length < 5) return cedula;
  const texto = String(cedula);
  return `${texto.slice(0, 2)}${'*'.repeat(texto.length - 4)}${texto.slice(-2)}`;
};

const enmascararNombre = nombre => {
  if (!nombre) return nombre;
  const [primero, segundo] = String(nombre).trim().split(/\s+/);
  return segundo ? `${primero} ${segundo[0]}.` : primero;
};

const datosDelComprador = orden => Object.fromEntries(CLAVES_DEL_COMPRADOR.filter(k => orden[k] !== undefined).map(k => [k, orden[k]]));
const sinDatosDelComprador = orden => Object.fromEntries(Object.entries(orden).filter(([k]) => !CLAVES_DEL_COMPRADOR.includes(k)));

const crearSeguridadModelo = (db, clave) => {
  const cifrado = crearCifrado(clave);

  const permisosDe = rol => db.prepare('select permiso from rol_permisos where rol = ? order by permiso').all(rol || '').map(f => f.permiso);
  const tienePermiso = (rol, permiso) => !!db.prepare('select 1 from rol_permisos where rol = ? and permiso = ?').get(rol || '', permiso);
  const datosDeRol = rol => db.prepare('select * from roles where codigo = ?').get(rol || '') || { es_empleado: 0, horas_sesion: 8, nombre: rol };

  const revisarBloqueo = claveDeIntento => {
    const fila = db.prepare('select bloqueado_hasta from intentos where clave = ?').get(claveDeIntento);
    if (fila && fila.bloqueado_hasta && Date.parse(fila.bloqueado_hasta) > Date.now()) fallo('CUENTA_BLOQUEADA');
  };

  const registrarFallo = claveDeIntento => {
    const fila = db.prepare('select fallos, ultimo_fallo from intentos where clave = ?').get(claveDeIntento);
    const reciente = fila && fila.ultimo_fallo && Date.now() - Date.parse(fila.ultimo_fallo) < MINUTOS_DE_BLOQUEO * 60000;
    const fallos = reciente ? fila.fallos + 1 : 1;
    if (fallos >= MAXIMO_DE_FALLOS) {
      const hasta = new Date(Date.now() + MINUTOS_DE_BLOQUEO * 60000).toISOString();
      db.prepare('insert into intentos (clave, fallos, ultimo_fallo, bloqueado_hasta) values (?, 0, ?, ?) on conflict (clave) do update set fallos = 0, ultimo_fallo = excluded.ultimo_fallo, bloqueado_hasta = excluded.bloqueado_hasta')
        .run(claveDeIntento, ahora(), hasta);
      return true;
    }
    db.prepare('insert into intentos (clave, fallos, ultimo_fallo) values (?, ?, ?) on conflict (clave) do update set fallos = excluded.fallos, ultimo_fallo = excluded.ultimo_fallo')
      .run(claveDeIntento, fallos, ahora());
    return false;
  };

  const limpiarIntentos = claveDeIntento => db.prepare('delete from intentos where clave = ?').run(claveDeIntento);

  const auditar = (actor, accion, objetivo, detalle = {}) => db.prepare(
    'insert into auditoria (actor_id, actor_rol, accion, objetivo, detalle) values (?, ?, ?, ?, ?)')
    .run(actor ? actor.usuario_id : null, actor ? actor.rol : null, accion, objetivo ?? null, JSON.stringify(detalle || {}));

  const objetivoLegible = objetivo => {
    if (!/^[0-9a-f-]{36}$/.test(String(objetivo || ''))) return objetivo;
    const u = db.prepare('select nombre from usuarios where usuario_id = ?').get(objetivo);
    return u ? enmascararNombre(u.nombre) : 'Cuenta';
  };

  const listarAuditoria = () => db.prepare(`
      select a.auditoria_id as id, a.ocurrido_en as fecha, a.accion, coalesce(u.nombre, 'Sistema') as actor,
             coalesce(r.nombre, a.actor_rol) as rol, a.objetivo, a.detalle
        from auditoria a
        left join usuarios u on u.usuario_id = a.actor_id
        left join roles r on r.codigo = a.actor_rol
       order by a.auditoria_id desc
       limit 200`).all()
    .map(fila => ({ ...fila, objetivo: objetivoLegible(fila.objetivo), detalle: JSON.parse(fila.detalle || '{}') }));

  return {
    ...cifrado, hashToken, permisosDe, tienePermiso, datosDeRol,
    revisarBloqueo, registrarFallo, limpiarIntentos, auditar, listarAuditoria
  };
};

module.exports = {
  crearSeguridadModelo, crearCifrado, hashToken, enmascararEmail, enmascararCedula, enmascararNombre,
  datosDelComprador, sinDatosDelComprador
};
