/**
 * Modelo de órdenes y seguimiento (SQLite). Replica guardar_orden, listar_mis_ordenes,
 * rastrear_orden, actualizar_estado_orden y cancelar_orden (versión v24).
 * Toda la compra se hace en una transacción: si un producto falla, no se crea la orden.
 */
const crypto = require('crypto');
const { enTransaccion } = require('../base-datos/conexion');

const fallo = codigo => { throw new Error(codigo); };
const CANCELABLE_MS = 2 * 60 * 1000;

// Fecha en Ecuador (UTC-5, sin horario de verano) con formato DD/MM/YYYY HH:MI
const fechaEcuador = () => {
  const d = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const dos = n => String(n).padStart(2, '0');
  return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
};

// Detalle de la orden para la interfaz, con el estado de tracking de las columnas
const ordenJson = fila => ({
  ...JSON.parse(fila.detalle),
  trackingStep: fila.paso_tracking,
  status: fila.estado,
  fecha_creacion: fila.fecha_creacion
});

const crearOrdenModelo = (db, usuarios) => {
  const guardarTarjeta = (cedula, t) => db.prepare(`
      insert into metodos_pago_tokenizados
        (token_tarjeta, usuario_cedula, marca_tarjeta, ultimos_4_digitos, titular, mes_expiracion, anio_expiracion)
      values (?, ?, ?, ?, ?, ?, ?)
      on conflict (usuario_cedula, marca_tarjeta, ultimos_4_digitos, mes_expiracion, anio_expiracion)
        do update set titular = excluded.titular
      returning token_tarjeta`)
    .get('tok_' + crypto.randomUUID().replace(/-/g, ''), cedula, t.marca, String(t.ultimos4),
      String(t.titular || '').toUpperCase(), Number(t.mes), Number(t.anio)).token_tarjeta;

  const guardar = (token, orden, items, tarjeta) => enTransaccion(db, () => {
    const cedula = usuarios.cedulaDeSesion(token);
    if (!Array.isArray(items) || !items.length) fallo('ORDEN_VACIA');
    const entrega = orden.metodo_entrega || 'courier';
    const numero = orden.orderId;
    const direccion = entrega !== 'pickup' ? usuarios.guardarDireccion(cedula, orden.shippingStreet, orden.shippingCity) : null;
    const tokenTarjeta = tarjeta ? guardarTarjeta(cedula, tarjeta) : null;

    db.prepare(`insert into ordenes_compra (numero_orden, usuario_cedula, estado, subtotal, impuesto_iva, tarifa_envio,
                  total, metodo_pago, token_tarjeta, metodo_entrega, direccion_envio_id, guia_tracking, detalle)
                values (?, ?, 'En preparación', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(numero, cedula, Number(orden.tax), Number(orden.shipping), Number(orden.total),
        tarjeta ? 'TARJETA' : 'EFECTIVO', tokenTarjeta, entrega, direccion, orden.trackingNumber || null, JSON.stringify(orden));

    let subtotal = 0;
    items.forEach(item => {
      const cantidad = Number(item.cantidad);
      // Solo se venden productos del inventario que estén activos
      const activo = db.prepare("select 1 from productos where sku = ? and activo = 1 and origen = 'BOVEDA'").get(item.sku);
      if (!activo) fallo(`PRODUCTO_NO_DISPONIBLE:${item.nombre}`);
      const grado = db.prepare('select precio, stock_disponible from certificaciones_psa where producto_sku = ? and grado = ?').get(item.sku, item.grado);
      if (!grado) fallo(`GRADO_NO_DISPONIBLE:${item.nombre}`);
      if (grado.stock_disponible < cantidad) fallo(`SIN_STOCK:${item.nombre}`);
      // El precio lo define la base de datos, no el navegador
      if (Math.abs(grado.precio - Number(item.precio)) > 0.009) fallo(`PRECIO_CAMBIO:${item.nombre}`);
      db.prepare('update certificaciones_psa set stock_disponible = stock_disponible - ? where producto_sku = ? and grado = ?')
        .run(cantidad, item.sku, item.grado);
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
    const cedula = usuarios.cedulaDeSesion(token);
    return db.prepare('select * from ordenes_compra where usuario_cedula = ? order by fecha_creacion desc').all(cedula).map(ordenJson);
  };

  // Tracking público: solo si la cédula coincide con el titular
  const rastrear = (codigo, cedula) => {
    const c = String(codigo || '').trim();
    const fila = db.prepare(`
        select * from ordenes_compra
         where (upper(numero_orden) in (upper(?), upper('#' || ?)) or upper(guia_tracking) = upper(?))
           and usuario_cedula = ?
         limit 1`).get(c, c, c, String(cedula || '').trim());
    return fila ? ordenJson(fila) : null;
  };

  const DESCRIPCION_PASO = {
    2: retiro => (retiro ? 'Listo para retiro en tienda' : 'En camino'),
    3: retiro => (retiro ? 'Listo para retiro en tienda' : 'En reparto'),
    4: retiro => (retiro ? 'Retirado en tienda' : 'Entregado')
  };

  // Avance simulado del seguimiento: nunca retrocede ni toca un pedido cancelado
  const actualizarEstado = (codigo, cedula, orden) => {
    const o = db.prepare('select * from ordenes_compra where numero_orden = ? and usuario_cedula = ?').get(codigo, String(cedula || '').trim());
    if (!o) return false;
    const paso = Number(orden && orden.trackingStep !== undefined && orden.trackingStep !== null ? orden.trackingStep : 1);
    if (o.paso_tracking === 0 || ![1, 2, 3, 4].includes(paso) || paso <= o.paso_tracking) return false;
    const estado = (orden && orden.status) || o.estado;
    const detalle = { ...JSON.parse(o.detalle), trackingStep: paso, status: estado };
    db.prepare('update ordenes_compra set paso_tracking = ?, estado = ?, detalle = ? where numero_orden = ?')
      .run(paso, estado, JSON.stringify(detalle), o.numero_orden);
    const describir = DESCRIPCION_PASO[paso];
    db.prepare('insert into eventos_tracking (numero_orden, paso, descripcion) values (?, ?, ?)')
      .run(o.numero_orden, paso, describir ? describir(o.metodo_entrega === 'pickup') : (orden.status || 'Cambio de estado'));
    return true;
  };

  // Cancela un pedido propio en preparación (2 primeros minutos) y devuelve el stock
  const cancelar = (token, codigo) => enTransaccion(db, () => {
    const cedula = usuarios.cedulaDeSesion(token);
    const o = db.prepare('select * from ordenes_compra where numero_orden = ? and usuario_cedula = ?').get(codigo, cedula);
    if (!o) fallo('ORDEN_NO_ENCONTRADA');
    if (o.paso_tracking !== 1 || Date.now() - Date.parse(o.fecha_creacion) > CANCELABLE_MS) fallo('ORDEN_NO_CANCELABLE');

    db.prepare('select sku, grado, cantidad from items_orden where numero_orden = ?').all(o.numero_orden).forEach(i => {
      db.prepare('update certificaciones_psa set stock_disponible = stock_disponible + ? where producto_sku = ? and grado = ?')
        .run(i.cantidad, i.sku, i.grado);
    });
    const detalle = { ...JSON.parse(o.detalle), trackingStep: 0, status: 'Cancelado', cancelledAt: fechaEcuador() };
    db.prepare("update ordenes_compra set paso_tracking = 0, estado = 'Cancelado', detalle = ? where numero_orden = ?")
      .run(JSON.stringify(detalle), o.numero_orden);
    db.prepare("insert into eventos_tracking (numero_orden, paso, descripcion) values (?, 0, 'Pedido cancelado por el cliente; stock devuelto')")
      .run(o.numero_orden);
    return { numero_orden: o.numero_orden, estado: 'Cancelado' };
  });

  return { guardar, listarMias, rastrear, actualizarEstado, cancelar };
};

module.exports = { crearOrdenModelo };
