const AdminControlador = {
  loadProducts: async () => {
    AdminView.products = await SupabaseAPI.adminListProducts(AdminView.token);
    AdminView.showPanel(true);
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
      AdminView.saveToken(usuario && usuario.token);
      await AdminControlador.loadProducts();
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
  },

  cambiarFiltro: (campo, valor) => {
    AdminView.filters = { ...AdminView.filters, [campo]: valor };
    AdminView.notificar();
  },

  buscarErrorDeGrados: (producto, editados) => {
    for (const grado of editados) {
      const error = AdminView.validateGrade(grado.precio, grado.stock);
      if (error) {
        const nombreGrado = AdminView.GRADE_LABELS[grado.grado] || grado.grado;
        const campo = error.startsWith('El precio') ? 'precio' : 'stock';
        return { grado: grado.grado, campo, texto: `${producto.nombre} (${nombreGrado}): ${error}` };
      }
    }
    return null;
  },

  gradosCambiados: (producto, editados) => editados.filter(grado => {
    const anterior = (producto.grados || []).find(original => original.grado === grado.grado) || {};
    return Number(anterior.precio) !== Number(grado.precio) || Number(anterior.stock) !== Number(grado.stock);
  }),

  saveRow: async (sku, editados) => {
    const producto = AdminView.products.find(item => item.sku === sku);
    if (!producto) return null;
    const error = AdminControlador.buscarErrorDeGrados(producto, editados);
    if (error) {
      AdminView.setStatus(error.texto, 'error');
      return error;
    }
    const cambiados = AdminControlador.gradosCambiados(producto, editados);
    if (!cambiados.length) {
      AdminView.setStatus(`${producto.nombre}: no hay cambios que guardar.`);
      return null;
    }
    try {
      for (const grado of cambiados) {
        const guardado = await SupabaseAPI.adminUpdateGrade(AdminView.token, sku, grado.grado, Number(grado.precio), Number(grado.stock));
        const destino = producto.grados.find(original => original.grado === grado.grado);
        if (destino) {
          destino.precio = guardado && guardado.precio != null ? Number(guardado.precio) : Number(grado.precio);
          destino.stock = guardado && guardado.stock != null ? Number(guardado.stock) : Number(grado.stock);
        }
      }
      AdminView.setStatus(`${producto.nombre}: cambios guardados.`);
    } catch (err) {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudieron guardar los cambios.', 'error');
    }
    return null;
  },

  toggleActive: async (sku) => {
    const producto = AdminView.products.find(item => item.sku === sku);
    if (!producto) return;
    try {
      await SupabaseAPI.adminSetActive(AdminView.token, sku, !producto.activo);
      producto.activo = !producto.activo;
      AdminView.setStatus(`${producto.nombre}: ${producto.activo ? 'visible en la tienda' : 'oculto en la tienda'}.`);
    } catch (err) {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudo cambiar la visibilidad.', 'error');
    }
  },

  recalcRow: (precioRaw) => {
    const precios = AdminView.psaFromRaw(precioRaw);
    if (!precios) {
      AdminView.setStatus('Escribe primero un precio Raw válido.', 'error');
      return null;
    }
    AdminView.setStatus('Precios PSA recalculados. Pulsa "Guardar cambios" para aplicarlos.');
    return precios;
  },

  init: () => {
    let tokenGuardado = null;
    try { tokenGuardado = sessionStorage.getItem(AdminView.STORAGE_KEY); } catch (e) { tokenGuardado = null; }
    if (!tokenGuardado) return;
    AdminView.token = tokenGuardado;
    AdminControlador.loadProducts().catch(err => {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudo cargar el inventario.', 'error');
    });
  }
};

if (typeof window !== 'undefined') {
  window.AdminControlador = AdminControlador;
}
