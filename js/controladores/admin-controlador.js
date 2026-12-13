const AdminControlador = {
  tokenDeLaTienda: () => {
    const usuario = typeof Store !== 'undefined' && Store.data ? Store.data.currentUser : null;
    return usuario && usuario.token ? usuario.token : null;
  },

  conManejoDeErrores: async (accion, textoDeError) => {
    try {
      return await accion();
    } catch (err) {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || textoDeError, 'error');
      return null;
    }
  },

  loadProducts: async () => {
    AdminView.products = await SupabaseAPI.adminListProducts(AdminView.token);
    AdminView.showPanel(true);
  },

  cargarDatosSecundarios: async () => {
    const [sets, reposiciones] = await Promise.all([
      SupabaseAPI.adminListSets(AdminView.token).catch(() => []),
      AdminView.puede('STOCK_INGRESAR') ? SupabaseAPI.adminListRestocks(AdminView.token).catch(() => []) : []
    ]);
    AdminView.sets = sets;
    AdminView.reposiciones = reposiciones;
    AdminView.notificar();
  },

  cargarTodo: async () => {
    AdminView.cargando = true;
    AdminView.notificar();
    await AdminControlador.conManejoDeErrores(async () => {
      await AdminControlador.loadProducts();
      await AdminControlador.cargarDatosSecundarios();
    }, 'No se pudo cargar el inventario.');
    AdminView.cargando = false;
    AdminView.notificar();
  },

  login: async (email, password) => {
    AdminView.errorAcceso = '';
    if (!email || !password) {
      AdminView.errorAcceso = 'Escribe tu correo y tu contraseña.';
      AdminView.notificar();
      return false;
    }
    try {
      const usuario = await SupabaseAPI.login(email, password);
      if (typeof app !== 'undefined' && typeof app.startSession === 'function') await app.startSession(usuario);
      AdminView.saveToken(usuario && usuario.token);
      AdminView.pestana = AdminView.pestanaInicial();
      await AdminControlador.loadProducts();
      AdminControlador.cargarDatosSecundarios();
      return true;
    } catch (err) {
      if (!AdminView.handleAuthError(err)) {
        AdminView.errorAcceso = err.message || 'No se pudo iniciar sesión.';
        AdminView.notificar();
      }
      return false;
    }
  },

  logout: () => {
    AdminView.saveToken(null);
    AdminView.products = [];
    AdminView.mensaje = { texto: '', tipo: 'info' };
    AdminView.showPanel(false);
    if (typeof app !== 'undefined' && typeof app.logoutUser === 'function') app.logoutUser();
  },

  cambiarPestana: pestana => {
    AdminView.pestana = pestana;
    AdminView.mensaje = { texto: '', tipo: 'info' };
    AdminView.notificar();
    if (pestana === 'movimientos') AdminControlador.cargarMovimientos();
    if (pestana === 'reposiciones') AdminControlador.cargarReposiciones();
    if (pestana === 'reportes') AdminControlador.cargarReportes();
    if (pestana === 'usuarios') AdminControlador.cargarUsuarios();
    if (pestana === 'pedidos') AdminControlador.cargarPedidos();
    if (pestana === 'auditoria') AdminControlador.cargarAuditoria();
  },

  cargarPedidos: async () => {
    await AdminControlador.conManejoDeErrores(async () => {
      AdminView.pedidos = await SupabaseAPI.adminListarPedidos(AdminView.token);
      AdminView.notificar();
    }, 'No se pudieron cargar los pedidos.');
  },

  filtrarPedidos: filtro => {
    AdminView.filtroPedidos = filtro;
    AdminView.notificar();
  },

  verEntrega: async numero => {
    const datos = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminVerEntrega(AdminView.token, numero), 'No se pudieron abrir los datos de entrega.');
    if (!datos) return;
    AdminView.entrega = datos;
    AdminView.dialogo = { tipo: 'entrega', numero };
    AdminView.notificar();
  },

  avanzarPedido: async numero => {
    const avance = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminAvanzarPedido(AdminView.token, numero), 'No se pudo avanzar el pedido.');
    if (!avance) return;
    await AdminControlador.cargarPedidos();
    AdminView.setStatus(`${avance.numero}: ${avance.estado}.`);
  },

  cancelarPedido: async numero => {
    const cancelado = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminCancelarPedido(AdminView.token, numero), 'No se pudo cancelar el pedido.');
    AdminView.dialogo = null;
    if (!cancelado) {
      AdminView.notificar();
      return false;
    }
    await AdminControlador.cargarPedidos();
    await AdminControlador.conManejoDeErrores(() => AdminControlador.loadProducts(), 'No se pudo actualizar el inventario.');
    AdminView.setStatus(`${cancelado.numero}: cancelado y stock devuelto.`);
    return true;
  },

  cargarAuditoria: async () => {
    await AdminControlador.conManejoDeErrores(async () => {
      AdminView.auditoria = await SupabaseAPI.adminListarAuditoria(AdminView.token);
      AdminView.notificar();
    }, 'No se pudo cargar el registro de auditoría.');
  },

  cargarReportes: async () => {
    AdminView.cargandoReportes = true;
    AdminView.notificar();
    const [reportes, estado] = await Promise.all([
      AdminControlador.conManejoDeErrores(() => SupabaseAPI.adminReporteDw(AdminView.token), 'No se pudieron cargar los reportes.'),
      AdminControlador.conManejoDeErrores(() => SupabaseAPI.adminEstadoBd(AdminView.token), 'No se pudo leer el estado de la base de datos.')
    ]);
    if (reportes) AdminView.reportes = reportes;
    if (estado) AdminView.estadoBd = estado;
    AdminView.cargandoReportes = false;
    AdminView.notificar();
  },

  mensajeDeCarga: carga => {
    const datos = `${carga.ventas_reales} ventas reales y ${carga.movimientos} movimientos nuevos`;
    return carga.olap === 'EN_COLA'
      ? `Datos cargados: ${datos}. Los reportes se recalculan en segundo plano en menos de un minuto.`
      : `Data Warehouse actualizado: ${datos}.`;
  },

  actualizarDw: async () => {
    const carga = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminActualizarDw(AdminView.token), 'No se pudo actualizar el Data Warehouse.');
    if (!carga) return;
    await AdminControlador.cargarReportes();
    AdminView.setStatus(AdminControlador.mensajeDeCarga(carga));
  },

  medirParalelismo: async () => {
    AdminView.midiendo = true;
    AdminView.notificar();
    const pruebas = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminMedirParalelismo(AdminView.token), 'No se pudo medir el paralelismo.');
    AdminView.midiendo = false;
    if (!pruebas) {
      AdminView.notificar();
      return;
    }
    await AdminControlador.cargarReportes();
    AdminView.setStatus('Medición terminada: cada consulta se ejecutó sin workers y con 2 workers en paralelo.');
  },

  cargarUsuarios: async () => {
    await AdminControlador.conManejoDeErrores(async () => {
      AdminView.usuarios = await SupabaseAPI.adminListarUsuarios(AdminView.token);
      AdminView.notificar();
    }, 'No se pudo cargar la lista de usuarios.');
  },

  buscarUsuarios: texto => {
    AdminView.busquedaUsuarios = texto;
    AdminView.notificar();
  },

  cambiarRol: async (email, rol) => {
    const cambiado = await AdminControlador.conManejoDeErrores(
      () => SupabaseAPI.adminCambiarRol(AdminView.token, email, rol), 'No se pudo cambiar el rol.');
    if (!cambiado) return false;
    await AdminControlador.cargarUsuarios();
    AdminView.setStatus(`${cambiado.nombre} ahora es ${AdminView.ROL_LABELS[cambiado.rol] || cambiado.rol}.`);
    return true;
  },

  cambiarFiltro: (campo, valor) => {
    AdminView.filters = { ...AdminView.filters, [campo]: valor };
    AdminView.pagina = 1;
    AdminView.notificar();
  },

  cambiarPagina: pagina => {
    AdminView.pagina = Math.min(Math.max(1, pagina), AdminView.totalPaginas());
    AdminView.notificar();
  },

  verProductosConFiltro: estado => {
    AdminView.filters = { ...AdminView.filters, estado, search: '', category: 'all' };
    AdminView.pagina = 1;
    AdminControlador.cambiarPestana('productos');
  },

  cargarMovimientos: async (sku = AdminView.filtroMovimientos) => {
    AdminView.filtroMovimientos = sku || '';
    await AdminControlador.conManejoDeErrores(async () => {
      AdminView.movimientos = await SupabaseAPI.adminListMovements(AdminView.token, AdminView.filtroMovimientos);
      AdminView.notificar();
    }, 'No se pudo cargar el historial de stock.');
  },

  cargarReposiciones: async () => {
    await AdminControlador.conManejoDeErrores(async () => {
      AdminView.reposiciones = await SupabaseAPI.adminListRestocks(AdminView.token);
      AdminView.notificar();
    }, 'No se pudieron cargar las reposiciones.');
  },

  reposicionLlego: async () => {
    await AdminControlador.cargarReposiciones();
    await AdminControlador.conManejoDeErrores(() => AdminControlador.loadProducts(), 'No se pudo actualizar el inventario.');
    AdminView.setStatus('Llegó una reposición: el stock se actualizó solo.');
  },

  abrirDialogo: (tipo, sku, numero) => {
    AdminView.dialogo = { tipo, sku, numero };
    AdminView.notificar();
  },

  cerrarDialogo: () => {
    AdminView.dialogo = null;
    AdminView.entrega = null;
    AdminView.notificar();
  },

  buscarErrorDePrecios: (producto, editados) => {
    for (const grado of editados) {
      const error = AdminView.validateGrade(grado.precio, grado.stock_minimo);
      if (error) {
        const nombreGrado = AdminView.GRADE_LABELS[grado.grado] || grado.grado;
        const campo = error.startsWith('El precio') ? 'precio' : 'minimo';
        const texto = campo === 'precio' ? error : 'El stock mínimo debe ser un número entero mayor o igual a 0.';
        return { grado: grado.grado, campo, texto: `${producto.nombre} (${nombreGrado}): ${texto}` };
      }
    }
    return null;
  },

  gradosCambiados: (producto, editados) => editados.filter(grado => {
    const anterior = (producto.grados || []).find(original => original.grado === grado.grado) || {};
    return Number(anterior.precio) !== Number(grado.precio) || AdminView.minimoDe(anterior) !== Number(grado.stock_minimo);
  }),

  guardarPrecios: async (producto, editados) => {
    const cambiados = AdminControlador.gradosCambiados(producto, editados);
    for (const grado of cambiados) {
      await SupabaseAPI.adminUpdatePrice(AdminView.token, producto.sku, grado.grado, Number(grado.precio), Number(grado.stock_minimo));
    }
    return cambiados.length;
  },

  datosEditados: (producto, datos) => {
    const campos = ['nombre', 'descripcion', 'imagen', 'numero', 'rareza', 'energia'];
    return Object.fromEntries(campos
      .filter(campo => datos[campo] !== undefined && String(datos[campo] ?? '').trim() !== String(producto[campo] ?? '').trim())
      .map(campo => [campo, String(datos[campo] ?? '').trim()]));
  },

  guardarEdicion: async (sku, datos, editados) => {
    const producto = AdminView.producto(sku);
    if (!producto) return null;
    if (!datos.nombre || datos.nombre.trim().length < 3) return { campo: 'nombre', texto: 'El nombre debe tener al menos 3 caracteres.' };
    const error = AdminControlador.buscarErrorDePrecios(producto, editados);
    if (error) return error;
    const resultado = await AdminControlador.conManejoDeErrores(async () => {
      const cambiosDeDatos = AdminControlador.datosEditados(producto, datos);
      if (Object.keys(cambiosDeDatos).length) await SupabaseAPI.adminEditProduct(AdminView.token, sku, cambiosDeDatos);
      const preciosCambiados = await AdminControlador.guardarPrecios(producto, editados);
      await AdminControlador.loadProducts();
      AdminView.dialogo = null;
      const huboCambios = Object.keys(cambiosDeDatos).length || preciosCambiados;
      AdminView.setStatus(huboCambios ? `${datos.nombre}: cambios guardados.` : `${producto.nombre}: no había cambios que guardar.`);
      return true;
    }, 'No se pudieron guardar los cambios.');
    return resultado ? null : { campo: 'general', texto: AdminView.mensaje.texto };
  },

  registrarIngreso: async (sku, grado, cantidad, nota) => {
    const unidades = Number(cantidad);
    if (!Number.isInteger(unidades) || unidades <= 0) return 'La cantidad recibida debe ser un número entero mayor que 0.';
    const producto = AdminView.producto(sku);
    const resultado = await AdminControlador.conManejoDeErrores(async () => {
      const guardado = await SupabaseAPI.adminRegisterIncoming(AdminView.token, sku, grado, unidades, nota);
      await AdminControlador.loadProducts();
      AdminView.dialogo = null;
      const nombreGrado = AdminView.GRADE_LABELS[grado] || grado;
      AdminView.setStatus(`${producto ? producto.nombre : sku} (${nombreGrado}): +${unidades} unidades. Stock actual: ${guardado ? guardado.stock : ''}.`);
      return true;
    }, 'No se pudo registrar el ingreso.');
    return resultado ? null : AdminView.mensaje.texto;
  },

  eliminarProducto: async sku => {
    const producto = AdminView.producto(sku);
    const resultado = await AdminControlador.conManejoDeErrores(async () => {
      await SupabaseAPI.adminDeleteProduct(AdminView.token, sku);
      await AdminControlador.loadProducts();
      AdminView.dialogo = null;
      AdminView.setStatus(`${producto ? producto.nombre : sku}: eliminado del inventario.`);
      return true;
    }, 'No se pudo eliminar el producto.');
    if (!resultado) {
      AdminView.dialogo = null;
      AdminView.notificar();
    }
    return !!resultado;
  },

  toggleActive: async (sku) => {
    const producto = AdminView.producto(sku);
    if (!producto) return;
    await AdminControlador.conManejoDeErrores(async () => {
      await SupabaseAPI.adminSetActive(AdminView.token, sku, !producto.activo);
      producto.activo = !producto.activo;
      AdminView.setStatus(`${producto.nombre}: ${producto.activo ? 'visible en la tienda' : 'oculto en la tienda'}.`);
    }, 'No se pudo cambiar la visibilidad.');
  },

  validarNuevoProducto: datos => {
    if (!datos.nombre || datos.nombre.trim().length < 3) return { campo: 'nuevo-nombre', texto: 'Escribe el nombre del producto (mínimo 3 caracteres).' };
    if (datos.setElegido === 'nuevo' && !String(datos.set_nuevo || '').trim()) return { campo: 'nuevo-set-nombre', texto: 'Escribe el nombre de la nueva expansión.' };
    if (!datos.grados.length) return { campo: 'nuevo-grados', texto: 'Marca al menos un grado que haya llegado.' };
    for (const grado of datos.grados) {
      const error = AdminView.validateGrade(grado.precio, grado.stock);
      if (error) return { campo: `nuevo-${grado.grado}-${error.startsWith('El precio') ? 'precio' : 'stock'}`, texto: `${AdminView.GRADE_LABELS[grado.grado]}: ${error}` };
    }
    return null;
  },

  crearProducto: async datos => {
    const error = AdminControlador.validarNuevoProducto(datos);
    if (error) return error;
    const { setElegido, ...producto } = datos;
    const creado = await AdminControlador.conManejoDeErrores(async () => {
      const respuesta = await SupabaseAPI.adminCreateProduct(AdminView.token, producto);
      await AdminControlador.loadProducts();
      AdminControlador.cargarDatosSecundarios();
      AdminView.filters = { search: respuesta.sku, category: 'all', lowStock: false, estado: 'all' };
      AdminView.pestana = 'productos';
      AdminView.setStatus(`${respuesta.nombre} se creó y ya está a la venta en la tienda.`);
      return respuesta;
    }, 'No se pudo crear el producto.');
    return creado ? null : { campo: 'general', texto: AdminView.mensaje.texto };
  },

  datosDesdeApi: carta => ({
    nombre: carta.nombre,
    numero: String(carta.id || '').split('-').pop(),
    rareza: carta.rareza,
    imagen: carta.imagen,
    set: carta.set
  }),

  completarDesdeApi: async nombre => {
    const texto = String(nombre || '').trim();
    if (texto.length < 3 || typeof PokemonAPI === 'undefined') return null;
    try {
      const cartas = await PokemonAPI.instance.searchCards(texto);
      const carta = (cartas || []).find(item => item.fuente !== 'local' && item.imagen && !item.imagen.includes('card-back'));
      return carta ? AdminControlador.datosDesdeApi(carta) : null;
    } catch (err) {
      return null;
    }
  },

  enlazar: () => {
    const token = AdminControlador.tokenDeLaTienda();
    if (!token) return;
    AdminView.saveToken(token);
    AdminView.pestana = AdminView.pestanaInicial();
    AdminControlador.cargarTodo();
  }
};

if (typeof window !== 'undefined') {
  window.AdminControlador = AdminControlador;
}
