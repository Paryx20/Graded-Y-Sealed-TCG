const CheckoutControlador = {
  formatCardNumber: (inputEl) => {
    const digits = inputEl.value.replace(/\D/g, '').slice(0, 19);
    inputEl.value = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    const brandEl = document.getElementById('card-brand');
    if (brandEl) brandEl.textContent = Validators.cardBrand(digits);
  },

  formatExpiry: (inputEl) => {
    let d = inputEl.value.replace(/\D/g, '').slice(0, 4);
    if (d.length === 1 && d > '1') d = '0' + d;
    inputEl.value = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  },

  mensajeDeCambios: cambios => {
    if (!cambios) return '';
    if (cambios.agotados.length) {
      return cambios.agotados.length === 1
        ? `"${cambios.agotados[0]}" se acaba de agotar. Quítalo de tu bolsa para continuar.`
        : `${cambios.agotados.length} productos de tu bolsa se acaban de agotar. Quítalos para continuar.`;
    }
    if (cambios.ajustados.length) {
      return `Ajustamos la cantidad de "${cambios.ajustados[0]}" al stock que queda.`;
    }
    if (cambios.precios.length) {
      return `El precio de "${cambios.precios[0]}" cambió. Revisa el total antes de pagar.`;
    }
    return '';
  },

  revisarBolsa: async ({ avisar = true } = {}) => {
    let cambios = null;
    try {
      cambios = await Store.verificarBolsa();
    } catch (err) {
      return { ok: true, cambios: null };
    }
    const hayCambios = !!cambios && (cambios.agotados.length + cambios.ajustados.length + cambios.precios.length) > 0;
    if (hayCambios) {
      app.updateCartBadge();
      if (avisar) app.showToast(CheckoutControlador.mensajeDeCambios(cambios), cambios.agotados.length ? 'error' : 'info');
    }
    return { ok: !hayCambios && Store.itemsAgotados().length === 0, hayCambios, cambios };
  },

  revisarBolsaAlAbrir: async () => {
    const revision = await CheckoutControlador.revisarBolsa();
    if (revision.hayCambios) app.renderCurrentView();
  },

  irAPagar: async () => {
    const agotados = Store.itemsAgotados();
    if (agotados.length) {
      app.showToast(`"${agotados[0].name}" está agotado. Quítalo de tu bolsa para continuar.`, 'error');
      return;
    }
    const revision = await CheckoutControlador.revisarBolsa();
    if (revision.hayCambios) {
      app.renderCurrentView();
      return;
    }
    if (Store.data.currentUser) {
      app.go('checkout');
      return;
    }
    app.showToast('Para pagar necesitas una cuenta: así puedes seguir tu pedido y recibir tu factura.', 'info');
    app.go('auth', { volver: 'checkout' });
  },

  guardarBorrador: () => {
    const leer = id => {
      const campo = document.getElementById(id);
      return campo && !campo.readOnly ? campo.value : undefined;
    };
    const valores = {
      name: leer('guest-name'),
      idCard: leer('guest-id'),
      email: leer('guest-email'),
      phone: leer('guest-phone'),
      address: leer('guest-address'),
      city: leer('guest-city'),
      holder: leer('card-holder')
    };
    Object.entries(valores).forEach(([campo, valor]) => {
      if (valor !== undefined) CheckoutView.borrador[campo] = valor;
    });
    const guardarPerfil = document.getElementById('checkout-save-profile');
    if (guardarPerfil) CheckoutView.borrador.guardarPerfil = guardarPerfil.checked;
  },

  alternarDatosCuenta: (usar) => {
    CheckoutControlador.guardarBorrador();
    CheckoutView.usarDatosCuenta = usar;
    if (usar) {
      const { name, idCard, email, phone, ...resto } = CheckoutView.borrador;
      CheckoutView.borrador = resto;
    }
    app.renderCurrentView();
    if (!usar) document.getElementById('guest-name')?.focus();
  },

  setDelivery: (method) => {
    CheckoutControlador.guardarBorrador();
    Store.data.deliveryMethod = method;
    Store.saveDelivery();
    if (method === 'pickup' || method === 'retiro') {
      Store.data.shippingFee = APP_CONFIG.PICKUP_SHIPPING_FEE;
      app.showToast('Entrega: Retiro en tienda (gratis). Puedes pagar en efectivo.', 'info');
    } else if (method === 'quito' || method === 'local' || method === 'local_express') {
      Store.data.shippingFee = APP_CONFIG.QUITO_SHIPPING_FEE;
      app.showToast('Entrega: Local Express Quito ($3.00).', 'info');
    } else {
      Store.data.deliveryMethod = 'courier';
      Store.data.shippingFee = APP_CONFIG.COURIER_SHIPPING_FEE;
      app.showToast('Entrega: Envío nacional ($5.00).', 'info');
    }
    app.renderCurrentView();
  },

  switchToCashPickup: () => {
    Store.data.deliveryMethod = 'pickup';
    Store.saveDelivery();
    app.go('checkout', { pago: 'efectivo' });
  },

  cancelPayment: () => {
    CheckoutControlador._paymentCancelled = true;
    const text = document.getElementById('payment-modal-text');
    if (text) text.innerText = 'Cancelando el pago...';
  },

  leerCampo: (id) => (document.getElementById(id)?.value || '').trim(),

  productoSinStock: () => Store.data.cart.find(item => {
    const { sku, grade } = Store.parseCartItemId(item.id);
    const stock = Store.getStock(sku, grade);
    return stock !== null && item.quantity > stock;
  }),

  leerFacturacion: () => {
    const campo = CheckoutControlador.leerCampo;
    return {
      name: campo('guest-name').replace(/\s+/g, ' '),
      email: campo('guest-email'),
      idCard: campo('guest-id'),
      address: campo('guest-address'),
      city: campo('guest-city'),
      phone: `+593 ${Validators.normalizePhone(campo('guest-phone'))}`
    };
  },

  metodoDePago: () => {
    const opcion = document.querySelector('input[name="payment-method"]:checked');
    return opcion ? opcion.value : 'card';
  },

  leerTarjeta: () => {
    const campo = CheckoutControlador.leerCampo;
    const digits = campo('card-number').replace(/\D/g, '');
    const [month, year] = campo('card-exp').split('/').map(numero => parseInt(numero, 10));
    return {
      brand: Validators.cardBrand(digits),
      last4: digits.slice(-4),
      digits,
      holder: campo('card-holder'),
      month,
      year: year < 100 ? 2000 + year : year
    };
  },

  avisarTarjetaInvalida: () => {
    const mensaje = Validators.cardExpiry(CheckoutControlador.leerCampo('card-exp'));
    app.showToast(mensaje === 'La tarjeta está caducada.' ? 'Tarjeta caducada: la transacción no se realizó.' : 'Revisa los datos de la tarjeta.', 'error');
  },

  quiereGuardarPerfil: () => !!document.getElementById('checkout-save-profile')?.checked,

  guardarEnPerfil: async (datos) => {
    const usuario = Store.data.currentUser;
    if (!usuario || !usuario.token || !CheckoutControlador.quiereGuardarPerfil()) return;
    const cambios = {
      name: datos.name || usuario.name,
      phone: datos.phone,
      city: datos.city || usuario.city,
      address: datos.address || usuario.address
    };
    try {
      const actualizado = await SupabaseAPI.updateProfile(usuario.token, cambios);
      Store.data.currentUser = { ...usuario, ...actualizado };
      Store.saveUserSession();
      app.showToast('Guardamos los cambios en tu perfil.', 'success');
    } catch (err) {
      app.showToast(`No se pudo actualizar tu perfil: ${err.message}`, 'error');
    }
  },

  textoEntrega: () => {
    const metodo = Store.data.deliveryMethod;
    if (metodo === 'pickup') return 'Retiro en tienda ($0.00)';
    if (metodo === 'quito' || metodo === 'local_express') return 'Local Express (Quito) ($3.00)';
    return 'Envío nacional ($5.00)';
  },

  datosDeEnvio: () => {
    const esRetiro = Store.data.deliveryMethod === 'pickup';
    const aleatorio = () => Math.floor(100000 + Math.random() * 900000);
    return {
      esRetiro,
      trackingCode: esRetiro ? `RET-UIO-${aleatorio()}` : `GUI-EC-${aleatorio()}-PSA`,
      courierName: esRetiro ? 'Retiro en tienda (Quito)' : 'Servientrega',
      estimatedDelivery: esRetiro ? 'Listo para retiro en tienda' : '2 a 3 días hábiles (Entrega Garantizada)'
    };
  },

  crearOrden: (datos, cardInfo, methodLabel) => {
    const orderId = `#PKM-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    const { subtotal, shipping, tax, total } = Store.getCartTotals();
    const ahora = new Date();
    const fecha = ahora.toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const envio = CheckoutControlador.datosDeEnvio();
    return {
      numero_orden: orderId,
      orderId,
      trackingNumber: envio.trackingCode,
      courierName: envio.courierName,
      estimatedDelivery: envio.estimatedDelivery,
      usuario_cedula: datos.idCard,
      buyerName: datos.name,
      buyerId: datos.idCard,
      buyerEmail: datos.email,
      buyerPhone: datos.phone,
      shippingAddress: envio.esRetiro ? 'Tienda Graded & Sealed, Quito' : `${datos.address}, ${datos.city}`,
      shippingStreet: datos.address,
      shippingCity: datos.city,
      fecha_creacion: ahora.toISOString(),
      date: fecha,
      subtotal,
      tax,
      shipping,
      total,
      paymentMethod: cardInfo ? `${methodLabel} (${cardInfo.brand} •••• ${cardInfo.last4})` : methodLabel,
      metodo_entrega: Store.data.deliveryMethod,
      deliveryMethod: CheckoutControlador.textoEntrega(),
      status: 'En preparación',
      trackingStep: 1,
      stepDates: { 1: fecha },
      items: [...Store.data.cart]
    };
  },

  productosParaServidor: () => Store.data.cart.map(item => {
    const { sku, grade } = Store.parseCartItemId(item.id);
    const imagen = [item.imageLocal, item.imageFallback].find(url => /^https?:/.test(url || '')) || item.imageLocal;
    return { sku, grado: grade, cantidad: item.quantity, precio: item.price, nombre: item.name, imagen };
  }),

  datosTarjetaParaServidor: (cardInfo) => cardInfo && {
    marca: cardInfo.brand,
    ultimos4: cardInfo.last4,
    titular: cardInfo.holder,
    mes: cardInfo.month,
    anio: cardInfo.year
  },

  finalizeOrder: async (datos, cardInfo, methodLabel) => {
    const orden = CheckoutControlador.crearOrden(datos, cardInfo, methodLabel);
    try {
      await SupabaseAPI.saveOrder(Store.data.currentUser.token, orden, CheckoutControlador.productosParaServidor(), CheckoutControlador.datosTarjetaParaServidor(cardInfo));
    } catch (err) {
      await Store.loadCatalogFromServer();
      app.showToast(`${err.message} No se realizó ningún cargo.`, 'error');
      return;
    }
    Store.addOrder(orden);
    Store.data.cart = [];
    Store.saveCart();
    app.updateCartBadge();
    app.showToast(`¡Orden ${orden.orderId} confirmada con éxito!`, 'success');
    app.go('confirmation', { order: orden.orderId });
  },

  mostrarError: (error, cardInfo) => {
    Store.data.lastPaymentError = { ...error, brand: cardInfo.brand, cardLast4: cardInfo.last4 };
    Store.savePaymentError();
    app.go('error');
  },

  abrirDialogoDePago: () => {
    const modal = document.getElementById('payment-modal');
    const texto = document.getElementById('payment-modal-text');
    const barra = document.getElementById('payment-progress-bar');
    const botonCancelar = document.getElementById('payment-cancel-btn');
    CheckoutControlador._paymentCancelled = false;
    if (botonCancelar) botonCancelar.disabled = false;
    if (modal) {
      modal.dataset.locked = '1';
      app.openDialog('payment-modal', '.modal-content');
    }
    return {
      avance: (porcentaje, mensaje) => {
        if (barra) barra.style.width = porcentaje;
        if (texto) texto.innerText = mensaje;
      },
      bloquearCancelar: () => { if (botonCancelar) botonCancelar.disabled = true; },
      cerrar: () => {
        if (!modal) return;
        delete modal.dataset.locked;
        app.closeDialog('payment-modal');
      }
    };
  },

  consultarBanco: async (cardInfo) => {
    const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));
    const dialogo = CheckoutControlador.abrirDialogoDePago();
    const fueCancelado = () => {
      if (!CheckoutControlador._paymentCancelled) return false;
      dialogo.cerrar();
      return true;
    };

    dialogo.avance('25%', 'Conectando con la pasarela bancaria...');
    await esperar(900);
    if (fueCancelado()) return { cancelado: true };
    dialogo.avance('60%', `Consultando al banco emisor (${cardInfo.brand} •••• ${cardInfo.last4})...`);
    await esperar(1100);
    if (fueCancelado()) return { cancelado: true };

    const respuesta = Validators.bankAuthorize(cardInfo.digits);
    if (respuesta.approved) {
      dialogo.bloquearCancelar();
      dialogo.avance('100%', 'Pago autorizado. Registrando tu orden...');
      await esperar(400);
    }
    dialogo.cerrar();
    return respuesta;
  },

  validarAntesDePagar: () => {
    if (Store.data.cart.length === 0) {
      app.showToast('Tu bolsa de compras está vacía.', 'error');
      app.go('catalog');
      return false;
    }
    if (!Store.data.currentUser) {
      app.go('auth', { volver: 'checkout' });
      return false;
    }
    if (!CheckoutView.metodoElegido()) {
      app.showToast('Elige cómo quieres recibir tu pedido: envío o retiro en tienda.', 'error');
      document.querySelector('input[name="delivery-method"]')?.focus();
      return false;
    }
    const sinStock = Store.itemsAgotados()[0];
    if (sinStock) {
      app.showToast(`"${sinStock.name}" está agotado. Quítalo de tu bolsa para continuar.`, 'error');
      return false;
    }
    const agotado = CheckoutControlador.productoSinStock();
    if (agotado) {
      app.showToast(`No hay stock suficiente de "${agotado.name}". Ajusta la cantidad en tu bolsa.`, 'error');
      return false;
    }
    if (!Validators.validateAll(CheckoutView.billingRules())) {
      app.showToast('Revisa los datos de facturación marcados en rojo.', 'error');
      return false;
    }
    return true;
  },

  processPayment: async () => {
    if (!CheckoutControlador.validarAntesDePagar()) return;
    const revision = await CheckoutControlador.revisarBolsa();
    if (revision.hayCambios) {
      CheckoutControlador.guardarBorrador();
      app.renderCurrentView();
      return;
    }

    const datos = CheckoutControlador.leerFacturacion();

    const pagaConTarjeta = CheckoutControlador.metodoDePago() === 'card';
    if (pagaConTarjeta && !Validators.validateAll(CheckoutView.CARD_RULES)) {
      CheckoutControlador.avisarTarjetaInvalida();
      return;
    }
    const cardInfo = pagaConTarjeta ? CheckoutControlador.leerTarjeta() : null;

    await CheckoutControlador.guardarEnPerfil(datos);

    if (!pagaConTarjeta) {
      await CheckoutControlador.finalizeOrder(datos, null, 'Efectivo en Tienda');
      return;
    }

    const banco = await CheckoutControlador.consultarBanco(cardInfo);
    if (banco.cancelado) {
      CheckoutControlador.mostrarError({
        code: 'CANCELADO',
        cancelled: true,
        title: 'Pago cancelado',
        message: 'Cancelaste el pago antes de que el banco lo confirmara.'
      }, cardInfo);
      return;
    }
    if (!banco.approved) {
      CheckoutControlador.mostrarError({ code: banco.code, title: banco.title, message: banco.message }, cardInfo);
      return;
    }
    await CheckoutControlador.finalizeOrder(datos, cardInfo, 'Tarjeta de crédito o débito');
  }
};

if (typeof window !== 'undefined') {
  window.CheckoutControlador = CheckoutControlador;
}
