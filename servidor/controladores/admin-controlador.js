const crearAdminControlador = ({ usuarios, productos, stock, reportes }) => {
  const comoAdmin = accion => a => {
    usuarios.exigirAdmin(a.p_token);
    return accion(a);
  };

  return {
    admin_listar_productos: comoAdmin(() => productos.listarInventario()),
    admin_listar_sets: comoAdmin(() => productos.listarSets()),
    admin_crear_producto: comoAdmin(a => productos.crearProducto(a.p_producto || {})),
    admin_editar_producto: comoAdmin(a => productos.editarProducto(a.p_sku, a.p_datos || {})),
    admin_actualizar_precio: comoAdmin(a => productos.actualizarPrecio(a.p_sku, a.p_grado, a.p_precio, a.p_stock_minimo)),
    admin_registrar_ingreso: comoAdmin(a => productos.registrarIngreso(a.p_sku, a.p_grado, a.p_cantidad, a.p_nota)),
    admin_eliminar_producto: comoAdmin(a => productos.eliminarProducto(a.p_sku)),
    admin_cambiar_activo: comoAdmin(a => productos.cambiarActivo(a.p_sku, a.p_activo)),
    admin_listar_movimientos: comoAdmin(a => stock.listarMovimientos(a.p_sku)),
    admin_listar_reposiciones: comoAdmin(() => stock.listarReposiciones()),
    admin_reporte_dw: comoAdmin(() => reportes.reporteDw()),
    admin_estado_bd: comoAdmin(() => reportes.estadoBd()),
    admin_actualizar_dw: comoAdmin(() => reportes.soloEnSupabase()),
    admin_medir_paralelismo: comoAdmin(() => reportes.soloEnSupabase()),
    admin_listar_usuarios: a => usuarios.listarUsuarios(a.p_token),
    admin_cambiar_rol: a => usuarios.cambiarRol(a.p_token, a.p_email, a.p_rol)
  };
};

module.exports = { crearAdminControlador };
