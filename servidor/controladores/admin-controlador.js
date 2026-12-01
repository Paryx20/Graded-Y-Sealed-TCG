/**
 * Controlador del panel de inventario: cada acción exige rol ADMIN antes de tocar el modelo.
 */
const crearAdminControlador = ({ usuarios, productos }) => {
  const comoAdmin = accion => a => {
    usuarios.exigirAdmin(a.p_token);
    return accion(a);
  };

  return {
    admin_listar_productos: comoAdmin(() => productos.listarInventario()),
    admin_actualizar_grado: comoAdmin(a => productos.actualizarGrado(a.p_sku, a.p_grado, a.p_precio, a.p_stock)),
    admin_cambiar_activo: comoAdmin(a => productos.cambiarActivo(a.p_sku, a.p_activo))
  };
};

module.exports = { crearAdminControlador };
