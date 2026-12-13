const crypto = require('crypto');
const { enTransaccion } = require('../base-datos/conexion');
const { datosDelComprador, sinDatosDelComprador, enmascararNombre, enmascararCedula } = require('./seguridad-modelo');

const fallo = codigo => { throw new Error(codigo); };
const CANCELABLE_MS = 2 * 60 * 1000;

const fechaEcuador = () => {
  const d = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const dos = n => String(n).padStart(2, '0');
  return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
};

const ESTADOS_DEL_PANEL = {
  2: retiro => (retiro ? 'Listo para retiro' : 'En camino'),
  3: retiro => (retiro ? 'Listo para retiro' : 'En reparto'),
  4: retiro => (retiro ? 'Retirado en tienda' : 'Entregado')
};

const crearOrdenModelo = (db, usuarios, stock, seguridad) => {
  const ordenJson = fila => ({
    ...usuarios.descifrarOrden(fila),
    trackingStep: fila.paso_tracking,
    status: fila.estado,
    fecha_creacion: fila.fecha_creacion
  });

  const guardarTarjeta = (usuarioId, t) => db.prepare(`
      insert into metodos_pago_tokenizados
        (token_tarjeta, usuario_id, marca_tarjeta, ultimos_4_digitos, titular_cifrado, mes_expiracion, anio_expiracion)
      values (?, ?, ?, ?, ?, ?, ?)
      on conflict (usuario_id, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
        do update set titular_cifrado = excluded.titular_cifrado
      returning token_tarjeta`)
    .get('tok_' + crypto.randomUUID().replace(/-/g, ''), usuarioId, t.marca, String(t.ultimos4),
      seguridad.cifrar(String(t.titular || '').toUpperCase()), Number(t.mes), Number(t.anio)).token_tarjeta;

  const guardar = (token, orden, items, tarjeta) => enTransaccion(db, () => {
    const usuarioId = usuarios.idDeSesion(token);
    if (!Array.isArray(items) || !items.length) fallo('ORDEN_VACIA');
    stock.procesarReposiciones();
    const entrega = orden.metodo_entrega || 'courier';
    const numero = orden.orderId;
    const direccion = entrega !== 'pickup' ? usuarios.guardarDireccion(usuarioId, orden.shippingStreet, orden.shippingCity) : null;
    const tokenTarjeta = tarjeta ? guardarTarjeta(usuarioId, tarjeta) : null;

    db.prepare(`insert into ordenes_compra (numero_orden, usuario_id, estado, subtotal, impuesto_iva, tarifa_envio,
                  total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, guia_tracking, datos_comprador_cifrados, detalle)
                values (?, ?, 'En preparación', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(numero, usuarioId, Number(orden.tax), Number(orden.shipping), Number(orden.total),
        tarjeta ? 'TARJETA' : 'EFECTIVO', tokenTarjeta, entrega, direccion, orden.trackingNumber || null,
        seguridad.cifrar(JSON.stringify(datosDelComprador(orden))), JSON.stringify(sinDatosDelComprador(orden)));

    let subtotal = 0;
    items.forEach(item => {
      const cantidad = Number(item.cantidad);
      const activo = db.prepare("select 1 from productos where sku = ? and activo = 1 and origen = 'BOVEDA'").get(item.sku);
      if (!activo) fallo(`PRODUCTO_NO_DISPONIBLE:${item.nombre}`);
      const grado = db.prepare('select precio, stock_disponible from certificaciones_psa where producto_sku = ? and grado = ?').get(item.sku, item.grado);
      if (!grado) fallo(`GRADO_NO_DISPONIBLE:${item.nombre}`);
      if (grado.stock_disponible < cantidad) fallo(`SIN_STOCK:${item.nombre}`);
      if (Math.abs(grado.precio - Number(item.precio)) > 0.009) fallo(`PRECIO_CAMBIO:${item.nombre}`);
      stock.moverStock(item.sku, item.grado, 'VENTA', -cantidad, numero);
      db.prepare('insert into items_orden (numero_orden, sku, grado, cantidad, precio_unitario) values (?, ?, ?, ?, ?)')
        .run(numero, item.sku, item.grado, cantidad, grado.precio);
      subtotal += grado.precio * cantidad;
    });

    subtotal = Math.round(subtotal * 100) / 100;
    db.prepare('update ordenes_compra set subtotal = ? where numero_orden = ?').run(subtotal, numero);
    db.prepare('insert into eventos_tracking (numero_orden, paso, descripcion) values (?, 1, ?)')
      .run(numero, tarjeta ? 'Pedido recibido y pago con tarjeta aprobado' : 'Pedido recibido: pago pendiente en efectivo al retirar');
    return { numero_orden: numero, subtotal };
  });

  const listarMias = token => {
    const usuarioId = usuarios.idDeSesion(token);
    return db.prepare('select * from ordenes_compra where usuario_id = ? order by fecha_creacion desc').all(usuarioId).map(ordenJson);
  };

  const rastrear = (codigo, cedula) => {
    const c = String(codigo || '').trim();
    const claveDeIntento = `rastreo:${c.toUpperCase()}`;
    seguridad.revisarBloqueo(claveDeIntento);
    const fila = db.prepare(`
        select * from ordenes_compra
         where upper(numero_orden) in (upper(?), upper('#' || ?)) or upper(guia_tracking) = upper(?)
         limit 1`).get(c, c, c);
    if (!fila) return null;
    if (fila.usuario_id !== usuarios.idPorCedula(cedula)) {
      if (seguridad.registrarFallo(claveDeIntento)) fallo('CUENTA_BLOQUEADA');
      return null;
    }
    seguridad.limpiarIntentos(claveDeIntento);
    return ordenJson(fila);
  };

  const DESCRIPCION_PASO = {
    2: retiro => (retiro ? 'Listo para retiro en tienda' : 'En camino'),
    3: retiro => (retiro ? 'Listo para retiro en tienda' : 'En reparto'),
    4: retiro => (retiro ? 'Retirado en tienda' : 'Entregado')
  };

  const registrarPaso = (o, paso, estado) => {
    const detalle = { ...JSON.parse(o.detalle), trackingStep: paso, status: estado };
    db.prepare('update ordenes_compra set paso_tracking = ?, estado = ?, detalle = ? where numero_orden = ?')
      .run(paso, estado, JSON.stringify(detalle), o.numero_orden);
    const describir = DESCRIPCION_PASO[paso];
    db.prepare('insert into eventos_tracking (numero_orden, paso, descripcion) values (?, ?, ?)')
      .run(o.numero_orden, paso, describir ? describir(o.metodo_entrega === 'pickup') : (estado || 'Cambio de estado'));
  };

  const actualizarEstado = (codigo, cedula, orden) => {
    const o = db.prepare('select * from ordenes_compra where numero_orden = ? and usuario_id = ?').get(codigo, usuarios.idPorCedula(cedula));
    if (!o) return false;
    const paso = Number(orden && orden.trackingStep !== undefined && orden.trackingStep !== null ? orden.trackingStep : 1);
    if (o.paso_tracking === 0 || ![1, 2, 3, 4].includes(paso) || paso <= o.paso_tracking) return false;
    registrarPaso(o, paso, (orden && orden.status) || o.estado);
    return true;
  };

  const devolverStock = (o, motivo) => {
    db.prepare('select sku, grado, cantidad from items_orden where numero_orden = ?').all(o.numero_orden).forEach(i => {
      stock.moverStock(i.sku, i.grado, 'CANCELACION', i.cantidad, o.numero_orden, motivo);
    });
    const detalle = { ...JSON.parse(o.detalle), trackingStep: 0, status: 'Cancelado', cancelledAt: fechaEcuador() };
    db.prepare("update ordenes_compra set paso_tracking = 0, estado = 'Cancelado', detalle = ? where numero_orden = ?")
      .run(JSON.stringify(detalle), o.numero_orden);
    db.prepare('insert into eventos_tracking (numero_orden, paso, descripcion) values (?, 0, ?)')
      .run(o.numero_orden, `${motivo}; stock devuelto`);
  };

  const cancelar = (token, codigo) => enTransaccion(db, () => {
    const usuarioId = usuarios.idDeSesion(token);
    const o = db.prepare('select * from ordenes_compra where numero_orden = ? and usuario_id = ?').get(codigo, usuarioId);
    if (!o) fallo('ORDEN_NO_ENCONTRADA');
    if (o.paso_tracking !== 1 || Date.now() - Date.parse(o.fecha_creacion) > CANCELABLE_MS) fallo('ORDEN_NO_CANCELABLE');
    devolverStock(o, 'Pedido cancelado por el cliente');
    return { numero_orden: o.numero_orden, estado: 'Cancelado' };
  });

  const productosDe = numero => db.prepare(`
      select i.sku, p.nombre, i.grado, i.cantidad from items_orden i join productos p on p.sku = i.sku where i.numero_orden = ?`)
    .all(numero).map(fila => ({ ...fila }));

  const listarParaElPanel = actor => db.prepare(`
      select o.*, u.nombre, u.eliminado_en from ordenes_compra o join usuarios u on u.usuario_id = o.usuario_id
       order by o.fecha_creacion desc limit 100`).all()
    .map(o => {
      const productos = productosDe(o.numero_orden);
      return {
        numero: o.numero_orden,
        fecha: o.fecha_creacion,
        estado: o.estado,
        paso: o.paso_tracking,
        total: o.total,
        metodo_pago: o.metodo_pago,
        metodo_entrega: o.metodo_entrega,
        ciudad: o.metodo_entrega === 'pickup' ? 'Retiro en tienda' : (JSON.parse(o.detalle).shippingCity || 'Sin ciudad'),
        cliente: o.eliminado_en ? 'Cliente eliminado' : enmascararNombre(o.nombre),
        unidades: productos.reduce((suma, item) => suma + item.cantidad, 0),
        productos,
        puede_ver_datos: seguridad.tienePermiso(actor.rol, 'DATOS_CLIENTE_VER') && !!o.datos_comprador_cifrados
      };
    });

  const pedidoDelPanel = numero => {
    const o = db.prepare('select * from ordenes_compra where numero_orden = ?').get(numero);
    if (!o) fallo('ORDEN_NO_ENCONTRADA');
    return o;
  };

  const verEntrega = (actor, numero) => {
    const o = pedidoDelPanel(numero);
    const datos = JSON.parse(seguridad.descifrar(o.datos_comprador_cifrados) || '{}');
    seguridad.auditar(actor, 'DATOS_CLIENTE_VISTOS', o.numero_orden, { cliente: o.usuario_id, motivo: 'Preparar la entrega del pedido' });
    return {
      numero: o.numero_orden,
      metodo_entrega: o.metodo_entrega,
      nombre: datos.buyerName,
      telefono: datos.buyerPhone,
      email: datos.buyerEmail,
      direccion: o.metodo_entrega === 'pickup' ? 'Retiro en tienda' : datos.shippingAddress,
      cedula: enmascararCedula(datos.buyerId)
    };
  };

  const avanzarDesdeElPanel = (actor, numero) => enTransaccion(db, () => {
    const o = pedidoDelPanel(numero);
    if (![1, 2, 3].includes(o.paso_tracking)) fallo('PEDIDO_NO_AVANZA');
    const paso = o.paso_tracking + 1;
    const estado = ESTADOS_DEL_PANEL[paso](o.metodo_entrega === 'pickup');
    registrarPaso(o, paso, estado);
    seguridad.auditar(actor, 'PEDIDO_AVANZADO', o.numero_orden, { paso, estado });
    return { numero: o.numero_orden, paso, estado };
  });

  const cancelarDesdeElPanel = (actor, numero) => enTransaccion(db, () => {
    const o = pedidoDelPanel(numero);
    if (![1, 2].includes(o.paso_tracking)) fallo('ORDEN_NO_CANCELABLE');
    devolverStock(o, 'Pedido cancelado por la tienda');
    seguridad.auditar(actor, 'PEDIDO_CANCELADO', o.numero_orden);
    return { numero: o.numero_orden, estado: 'Cancelado' };
  });

  return {
    guardar, listarMias, rastrear, actualizarEstado, cancelar,
    listarParaElPanel, verEntrega, avanzarDesdeElPanel, cancelarDesdeElPanel
  };
};

module.exports = { crearOrdenModelo };
