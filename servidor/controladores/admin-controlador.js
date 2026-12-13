const sinDescripcion = datos => Object.fromEntries(Object.entries(datos || {}).filter(([clave]) => clave !== 'descripcion'));

const crearAdminControlador = ({ usuarios, productos, stock, reportes, ordenes, seguridad }) => {
  const conPermiso = (permiso, accion, error) => a => accion(a, usuarios.exigirPermiso(a.p_token, permiso, error));

  const crearProducto = (a, actor) => {
    const creado = productos.crearProducto(a.p_producto || {});
    seguridad.auditar(actor, 'PRODUCTO_CREADO', creado.sku, { nombre: creado.nombre });
    return creado;
  };

  const editarProducto = (a, actor) => {
    const editado = productos.editarProducto(a.p_sku, a.p_datos || {});
    seguridad.auditar(actor, 'PRODUCTO_EDITADO', a.p_sku, sinDescripcion(a.p_datos));
    return editado;
  };

  const actualizarPrecio = (a, actor) => {
    const antes = productos.precioDe(a.p_sku, a.p_grado);
    const nuevo = productos.actualizarPrecio(a.p_sku, a.p_grado, a.p_precio, a.p_stock_minimo);
    seguridad.auditar(actor, 'PRECIO_CAMBIADO', `${a.p_sku} ${a.p_grado}`, { antes, despues: nuevo.precio, stock_minimo: nuevo.stock_minimo });
    return nuevo;
  };

  const registrarIngreso = (a, actor) => {
    const ingreso = productos.registrarIngreso(a.p_sku, a.p_grado, a.p_cantidad, a.p_nota);
    seguridad.auditar(actor, 'INGRESO_STOCK', `${a.p_sku} ${a.p_grado}`, { cantidad: Number(a.p_cantidad), stock: ingreso.stock });
    return ingreso;
  };

  const eliminarProducto = (a, actor) => {
    const eliminado = productos.eliminarProducto(a.p_sku);
    seguridad.auditar(actor, 'PRODUCTO_ELIMINADO', a.p_sku);
    return eliminado;
  };

  const cambiarActivo = (a, actor) => {
    const activo = productos.cambiarActivo(a.p_sku, a.p_activo);
    seguridad.auditar(actor, a.p_activo ? 'PRODUCTO_VISIBLE' : 'PRODUCTO_OCULTO', a.p_sku);
    return activo;
  };

  return {
    admin_listar_productos: conPermiso('INVENTARIO_VER', () => productos.listarInventario()),
    admin_listar_sets: conPermiso('INVENTARIO_VER', () => productos.listarSets()),
    admin_listar_movimientos: conPermiso('INVENTARIO_VER', a => stock.listarMovimientos(a.p_sku)),
    admin_crear_producto: conPermiso('INVENTARIO_EDITAR', crearProducto),
    admin_editar_producto: conPermiso('INVENTARIO_EDITAR', editarProducto),
    admin_actualizar_precio: conPermiso('INVENTARIO_EDITAR', actualizarPrecio),
    admin_eliminar_producto: conPermiso('INVENTARIO_EDITAR', eliminarProducto),
    admin_cambiar_activo: conPermiso('INVENTARIO_EDITAR', cambiarActivo),
    admin_registrar_ingreso: conPermiso('STOCK_INGRESAR', registrarIngreso),
    admin_listar_reposiciones: conPermiso('STOCK_INGRESAR', () => stock.listarReposiciones()),
    admin_listar_pedidos: conPermiso('PEDIDOS_GESTIONAR', (a, actor) => ordenes.listarParaElPanel(actor)),
    admin_avanzar_pedido: conPermiso('PEDIDOS_GESTIONAR', (a, actor) => ordenes.avanzarDesdeElPanel(actor, a.p_numero)),
    admin_cancelar_pedido: conPermiso('PEDIDOS_GESTIONAR', (a, actor) => ordenes.cancelarDesdeElPanel(actor, a.p_numero)),
    admin_ver_entrega: conPermiso('DATOS_CLIENTE_VER', (a, actor) => ordenes.verEntrega(actor, a.p_numero)),
    admin_reporte_dw: conPermiso('REPORTES_VER', () => reportes.reporteDw()),
    admin_estado_bd: conPermiso('REPORTES_VER', () => reportes.estadoBd()),
    admin_actualizar_dw: conPermiso('REPORTES_VER', () => reportes.soloEnSupabase()),
    admin_medir_paralelismo: conPermiso('REPORTES_VER', () => reportes.soloEnSupabase()),
    admin_listar_usuarios: a => usuarios.listarUsuarios(a.p_token),
    admin_cambiar_rol: a => usuarios.cambiarRol(a.p_token, a.p_email, a.p_rol),
    admin_listar_auditoria: conPermiso('AUDITORIA_VER', () => seguridad.listarAuditoria(), 'SOLO_ADMIN_PRINCIPAL')
  };
};

module.exports = { crearAdminControlador };
