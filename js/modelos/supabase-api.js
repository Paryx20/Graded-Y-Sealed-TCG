const SupabaseAPI = {
  ERRORS: {
    EMAIL_EXISTE: 'Ya existe una cuenta con ese correo. Inicia sesión.',
    CEDULA_EXISTE: 'Ya existe una cuenta registrada con esa cédula.',
    CREDENCIALES_INVALIDAS: 'Correo o contraseña incorrectos.',
    PASSWORD_CORTA: 'La contraseña debe tener al menos 8 caracteres.',
    SESION_INVALIDA: 'Tu sesión expiró. Vuelve a iniciar sesión.',
    CEDULA_INVALIDA: 'La cédula o RUC no es válida (Módulo 10).',
    PASSWORD_INCORRECTA: 'La contraseña actual no es correcta. No se cambió el correo.',
    EMAIL_INVALIDO: 'El nuevo correo no tiene un formato válido.',
    ORDEN_VACIA: 'Tu bolsa está vacía.',
    SIN_STOCK: pieza => `No hay stock suficiente de "${pieza}". Ajusta la cantidad en tu bolsa.`,
    PRECIO_CAMBIO: pieza => `El precio de "${pieza}" cambió. Revisa tu bolsa antes de pagar.`,
    GRADO_NO_DISPONIBLE: pieza => `El grado elegido de "${pieza}" ya no está disponible.`,
    PRODUCTO_NO_DISPONIBLE: pieza => `"${pieza}" ya no está disponible en la tienda. Quítalo de tu bolsa.`,
    NO_AUTORIZADO: 'Acceso no autorizado.',
    PRECIO_INVALIDO: 'El precio debe ser mayor que 0.',
    STOCK_INVALIDO: 'El stock debe ser un número entero mayor o igual a 0.',
    PASSWORD_ACTUAL_INCORRECTA: 'La contraseña actual no es correcta.',
    PASSWORD_IGUAL: 'La nueva contraseña debe ser distinta de la actual.',
    DATOS_NO_COINCIDEN: 'El correo y la cédula no corresponden a ninguna cuenta.',
    ORDEN_NO_ENCONTRADA: 'No encontramos ese pedido en tu cuenta.',
    ORDEN_NO_CANCELABLE: 'Este pedido ya salió de la tienda y no se puede cancelar.',
    NOMBRE_INVALIDO: 'El nombre del producto debe tener al menos 3 caracteres.',
    SIN_GRADOS: 'Agrega al menos un grado con precio.',
    GRADO_INVALIDO: 'Ese grado no corresponde al tipo de producto.',
    SET_INVALIDO: 'La expansión elegida no es válida.',
    CANTIDAD_INVALIDA: 'La cantidad recibida debe ser un número entero mayor que 0.',
    STOCK_MINIMO_INVALIDO: 'El stock mínimo debe ser un número entero mayor o igual a 0.',
    PRODUCTO_CON_VENTAS: 'Este producto ya tiene ventas registradas: ocúltalo en lugar de eliminarlo.',
    SOLO_ADMIN_PRINCIPAL: 'Solo el administrador principal puede ver y cambiar los roles.',
    ROL_NO_VALIDO: 'Ese rol no se puede asignar desde el panel.',
    NO_PUEDES_CAMBIAR_TU_ROL: 'No puedes cambiar tu propio rol.',
    USUARIO_PROTEGIDO: 'El rol del administrador principal no se puede cambiar.',
    USUARIO_NO_EXISTE: 'No existe ninguna cuenta con ese correo.',
    BOLSA_NO_VALIDA: 'No pudimos revisar tu bolsa. Vuelve a cargar la página.',
    BOLSA_MUY_GRANDE: 'Tu bolsa tiene demasiados productos distintos (máximo 50).',
    SOLO_SUPABASE: 'Esta función usa el Data Warehouse de Supabase: no está disponible con la base SQLite local.',
    CUENTA_BLOQUEADA: 'Demasiados intentos fallidos. Por seguridad espera 15 minutos antes de volver a intentarlo.',
    SIN_PERMISO: 'Tu rol no tiene permiso para esta acción.',
    DIRECCION_INVALIDA: 'La dirección debe tener al menos 8 caracteres.',
    PEDIDO_NO_AVANZA: 'Este pedido ya fue entregado o cancelado.',
    CUENTA_DE_EMPLEADO: 'Las cuentas del personal no se eliminan desde aquí: pide al dueño que cambie tu rol primero.',
    PEDIDOS_EN_CURSO: 'Tienes pedidos en curso. Podrás eliminar tu cuenta cuando se entreguen o los canceles.',
    REPLICA_SOLO_LECTURA: 'La réplica es de solo lectura: los cambios se hacen en el servidor principal.'
  },

  errorDeNegocio(codigo, detalle = '') {
    const texto = this.ERRORS[codigo];
    const err = new Error(typeof texto === 'function' ? texto(detalle) : (texto || codigo || 'Error de base de datos'));
    err.code = codigo;
    return err;
  },

  esRespuestaDeError(data) {
    return !!(data && typeof data === 'object' && !Array.isArray(data) && typeof data.error === 'string' && this.ERRORS[data.error]);
  },

  client() {
    if (typeof LocalAPI !== 'undefined' && LocalAPI.activo()) return LocalAPI.cliente();
    return (typeof SupabaseConfig !== 'undefined') ? SupabaseConfig.getClient() : null;
  },

  baseActiva() {
    return (typeof LocalAPI !== 'undefined' && LocalAPI.activo()) ? 'sqlite' : 'supabase';
  },

  isOnline() {
    return !!this.client();
  },

  async rpc(fn, args) {
    const sb = this.client();
    if (!sb) throw new Error('Sin conexión con la base de datos (Supabase).');
    const { data, error } = await sb.rpc(fn, args);
    if (error) {
      const msg = error.message || '';
      const code = Object.keys(this.ERRORS).find(k => msg.startsWith(k) || msg.includes(k));
      if (!code) {
        const err = new Error(msg || 'Error de base de datos');
        throw err;
      }
      throw this.errorDeNegocio(code, msg.split(':').slice(1).join(':'));
    }
    if (this.esRespuestaDeError(data)) throw this.errorDeNegocio(data.error);
    return data;
  },

  toUser(row) {
    if (!row) return null;
    return {
      name: row.nombre,
      email: row.email,
      idCard: row.cedula_ruc,
      phone: row.telefono || '',
      city: row.ciudad || '',
      address: row.direccion_principal || '',
      token: row.token_sesion,
      rol: row.rol || 'CLIENTE_REGISTRADO',
      permisos: Array.isArray(row.permisos) ? row.permisos : []
    };
  },

  async register({ idCard, name, email, password, phone, city, address }) {
    const row = await this.rpc('registrar_usuario', {
      p_cedula: idCard,
      p_nombre: name,
      p_email: email,
      p_password: password,
      p_telefono: phone || null,
      p_ciudad: city || null,
      p_direccion: address || null
    });
    return this.toUser(row);
  },

  async login(email, password) {
    const row = await this.rpc('iniciar_sesion', { p_email: email, p_password: password });
    return this.toUser(row);
  },

  async updateProfile(token, { name, phone, city, address, email, currentPassword }) {
    const row = await this.rpc('actualizar_perfil', {
      p_token: token,
      p_nombre: name,
      p_telefono: phone,
      p_ciudad: city,
      p_direccion: address,
      p_email: email || null,
      p_password: currentPassword || null
    });
    return this.toUser(row);
  },

  async changePassword(token, currentPassword, newPassword) {
    return this.rpc('cambiar_password', { p_token: token, p_actual: currentPassword, p_nueva: newPassword });
  },

  async resetPassword(email, idCard, newPassword) {
    return this.rpc('restablecer_password', { p_email: email, p_cedula: idCard, p_nueva: newPassword });
  },

  async cancelOrder(token, orderId) {
    return this.rpc('cancelar_orden', { p_token: token, p_codigo: orderId });
  },

  async saveOrder(token, order, items, card) {
    return this.rpc('guardar_orden', { p_token: token, p_orden: order, p_items: items, p_tarjeta: card || null });
  },

  async verificarBolsa(items) {
    return (await this.rpc('verificar_bolsa', { p_items: items })) || [];
  },

  async loadCatalog() {
    const sb = this.client();
    if (!sb) throw new Error('Sin conexión con la base de datos (Supabase).');
    const { data, error } = await sb.from('v_catalogo').select('*');
    if (error) throw new Error(error.message);
    return data || [];
  },

  async listOrders(token) {
    return (await this.rpc('listar_mis_ordenes', { p_token: token })) || [];
  },

  async trackOrder(code, idCard) {
    return this.rpc('rastrear_orden', { p_codigo: code, p_cedula: idCard });
  },

  async updateOrderStatus(order, idCard) {
    return this.rpc('actualizar_estado_orden', {
      p_codigo: order.orderId,
      p_cedula: idCard,
      p_orden: order
    });
  },

  async adminListProducts(token) {
    return (await this.rpc('admin_listar_productos', { p_token: token })) || [];
  },

  async adminUpdatePrice(token, sku, grade, price, minimumStock) {
    return this.rpc('admin_actualizar_precio', {
      p_token: token,
      p_sku: sku,
      p_grado: grade,
      p_precio: price,
      p_stock_minimo: minimumStock
    });
  },

  async adminRegisterIncoming(token, sku, grade, quantity, note) {
    return this.rpc('admin_registrar_ingreso', { p_token: token, p_sku: sku, p_grado: grade, p_cantidad: quantity, p_nota: note || null });
  },

  async adminCreateProduct(token, product) {
    return this.rpc('admin_crear_producto', { p_token: token, p_producto: product });
  },

  async adminEditProduct(token, sku, data) {
    return this.rpc('admin_editar_producto', { p_token: token, p_sku: sku, p_datos: data });
  },

  async adminDeleteProduct(token, sku) {
    return this.rpc('admin_eliminar_producto', { p_token: token, p_sku: sku });
  },

  async adminListSets(token) {
    return (await this.rpc('admin_listar_sets', { p_token: token })) || [];
  },

  async adminListMovements(token, sku) {
    return (await this.rpc('admin_listar_movimientos', { p_token: token, p_sku: sku || null })) || [];
  },

  async adminListRestocks(token) {
    return (await this.rpc('admin_listar_reposiciones', { p_token: token })) || [];
  },

  async processRestocks() {
    return this.rpc('procesar_reposiciones', {});
  },

  async adminSetActive(token, sku, active) {
    return this.rpc('admin_cambiar_activo', { p_token: token, p_sku: sku, p_activo: active });
  },

  async adminReporteDw(token) {
    return this.rpc('admin_reporte_dw', { p_token: token });
  },

  async adminEstadoBd(token) {
    return this.rpc('admin_estado_bd', { p_token: token });
  },

  async adminActualizarDw(token) {
    return this.rpc('admin_actualizar_dw', { p_token: token });
  },

  async adminMedirParalelismo(token) {
    return (await this.rpc('admin_medir_paralelismo', { p_token: token })) || [];
  },

  async adminListarUsuarios(token) {
    return (await this.rpc('admin_listar_usuarios', { p_token: token })) || [];
  },

  async adminCambiarRol(token, email, rol) {
    return this.rpc('admin_cambiar_rol', { p_token: token, p_email: email, p_rol: rol });
  },

  async adminListarPedidos(token) {
    return (await this.rpc('admin_listar_pedidos', { p_token: token })) || [];
  },

  async adminVerEntrega(token, numero) {
    return this.rpc('admin_ver_entrega', { p_token: token, p_numero: numero });
  },

  async adminAvanzarPedido(token, numero) {
    return this.rpc('admin_avanzar_pedido', { p_token: token, p_numero: numero });
  },

  async adminCancelarPedido(token, numero) {
    return this.rpc('admin_cancelar_pedido', { p_token: token, p_numero: numero });
  },

  async adminListarAuditoria(token) {
    return (await this.rpc('admin_listar_auditoria', { p_token: token })) || [];
  },

  async exportarMisDatos(token) {
    return this.rpc('exportar_mis_datos', { p_token: token });
  },

  async eliminarMiCuenta(token, password) {
    return this.rpc('eliminar_mi_cuenta', { p_token: token, p_password: password });
  }
};

if (typeof window !== 'undefined') {
  window.SupabaseAPI = SupabaseAPI;
}
