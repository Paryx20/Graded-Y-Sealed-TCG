/**
 * Controlador de compras y seguimiento.
 */
const crearOrdenesControlador = ({ ordenes }) => ({
  guardar_orden: a => ordenes.guardar(a.p_token, a.p_orden || {}, a.p_items, a.p_tarjeta || null),
  listar_mis_ordenes: a => ordenes.listarMias(a.p_token),
  rastrear_orden: a => ordenes.rastrear(a.p_codigo, a.p_cedula),
  actualizar_estado_orden: a => ordenes.actualizarEstado(a.p_codigo, a.p_cedula, a.p_orden || {}),
  cancelar_orden: a => ordenes.cancelar(a.p_token, a.p_codigo)
});

module.exports = { crearOrdenesControlador };
