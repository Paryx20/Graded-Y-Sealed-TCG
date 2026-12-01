/**
 * Controlador de pages/checkout.html
 * Checkout: forma de entrega, formato de la tarjeta, pago y cancelación del pago.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (CheckoutView, js/vistas/checkout.js) que se vuelva a dibujar.
 */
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

  setDelivery: (method) => {
    Store.data.deliveryMethod = method;
    Store.saveDelivery();
    if (method === 'pickup' || method === 'retiro') {
      Store.data.shippingFee = APP_CONFIG.PICKUP_SHIPPING_FEE;
      app.showToast('Entrega: Retiro en tienda ($0.00). Efectivo habilitado.', 'info');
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

  // Botón "Cancelar pago" del diálogo de procesamiento
  cancelPayment: () => {
    CheckoutControlador._paymentCancelled = true;
    const text = document.getElementById('payment-modal-text');
    if (text) text.innerText = 'Cancelando el pago...';
  },

  processPayment: async () => {
    if (Store.data.cart.length === 0) {
      app.showToast('Tu bolsa de compras está vacía.', 'error');
      app.go('catalog');
      return;
    }

    const soldOut = Store.data.cart.find(c => {
      const { sku, grade } = Store.parseCartItemId(c.id);
      const stock = Store.getStock(sku, grade);
      return stock !== null && c.quantity > stock;
    });
    if (soldOut) {
      app.showToast(`No hay stock suficiente de "${soldOut.name}". Ajusta la cantidad en tu bolsa.`, 'error');
      return;
    }

    const currentUser = Store.data.currentUser;
    if (!Validators.validateAll(CheckoutView.billingRules(!currentUser))) {
      app.showToast('Revisa los datos de facturación marcados en rojo.', 'error');
      return;
    }

    const val = id => (document.getElementById(id)?.value || '').trim();
    const name = val('guest-name').replace(/\s+/g, ' ');
    const email = val('guest-email');
    const idCard = val('guest-id');
    const address = val('guest-address');
    const city = val('guest-city');
    const password = document.getElementById('checkout-password')?.value || '';
    const formattedPhone = `+593 ${Validators.normalizePhone(val('guest-phone'))}`;

    if (currentUser && currentUser.idCard && currentUser.idCard !== idCard) {
      app.showToast('La cédula debe coincidir con la registrada en tu cuenta.', 'error');
      document.getElementById('guest-id')?.focus();
      return;
    }

    const paymentMethodEl = document.querySelector('input[name="payment-method"]:checked');
    const paymentMethod = paymentMethodEl ? paymentMethodEl.value : 'card';

    // Verificación de tarjeta: formato, marca, Luhn, caducidad, CVV y respuesta del banco
    let cardInfo = null;
    if (paymentMethod === 'card') {
      if (!Validators.validateAll(CheckoutView.CARD_RULES)) {
        const expMsg = Validators.cardExpiry(val('card-exp'));
        app.showToast(expMsg === 'La tarjeta está caducada.' ? 'Tarjeta caducada: la transacción no se realizó.' : 'Revisa los datos de la tarjeta.', 'error');
        return;
      }
      const digits = val('card-number').replace(/\D/g, '');
      const [month, year] = val('card-exp').split('/').map(n => parseInt(n, 10));
      cardInfo = {
        brand: Validators.cardBrand(digits),
        last4: digits.slice(-4),
        digits,
        holder: val('card-holder'),
        month,
        year: year < 100 ? 2000 + year : year
      };
    }

    // Cuenta obligatoria: si no hay sesión se crea en Supabase antes de cobrar
    if (!currentUser) {
      try {
        const user = await SupabaseAPI.register({ idCard, name, email, password, phone: formattedPhone, city, address });
        await app.startSession(user);
        app.showToast(`Cuenta creada para ${user.name}.`, 'success');
      } catch (err) {
        app.showToast(err.message, 'error');
        return;
      }
    } else if (currentUser.token) {
      try {
        const updated = await SupabaseAPI.updateProfile(currentUser.token, { name, phone: formattedPhone, city, address });
        Store.data.currentUser = { ...currentUser, ...updated };
        Store.saveUserSession();
      } catch (err) {
        console.warn('[CheckoutView] No se pudo actualizar el perfil:', err.message);
      }
    }

    const finalizeOrder = async (methodLabel) => {
      const randomNum = Math.floor(10000 + Math.random() * 90000);
      const orderId = `#PKM-2026-${randomNum}`;
      const { subtotal, shipping, tax, total } = Store.getCartTotals();
      const now = new Date();
      const formattedDate = now.toLocaleDateString('es-EC', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      let deliveryLabel = 'Envío nacional ($5.00)';
      if (Store.data.deliveryMethod === 'pickup') {
        deliveryLabel = 'Retiro en Local Central ($0.00)';
      } else if (Store.data.deliveryMethod === 'quito' || Store.data.deliveryMethod === 'local_express') {
        deliveryLabel = 'Local Express Quito ($3.00)';
      }

      const isPickupOrder = Store.data.deliveryMethod === 'pickup';
      const trackingCode = isPickupOrder
        ? `RET-UIO-${Math.floor(100000 + Math.random() * 900000)}`
        : `GUI-EC-${Math.floor(100000 + Math.random() * 900000)}-PSA`;
      const courierName = isPickupOrder
        ? 'Retiro en tienda (Quito)'
        : 'Servientrega';
      const estimatedDelivery = isPickupOrder
        ? 'Listo para retiro en tienda'
        : '2 a 3 días hábiles (Entrega Garantizada)';

      const orderRecord = {
        numero_orden: orderId,
        orderId,
        trackingNumber: trackingCode,
        courierName,
        estimatedDelivery,
        usuario_cedula: idCard,
        buyerName: name,
        buyerId: idCard,
        buyerEmail: email,
        buyerPhone: formattedPhone,
        shippingAddress: isPickupOrder ? 'Tienda Graded & Sealed, Quito' : `${address}, ${city}`,
        shippingStreet: address,
        shippingCity: city,
        fecha_creacion: now.toISOString(),
        date: formattedDate,
        subtotal,
        tax,
        shipping,
        total,
        paymentMethod: cardInfo ? `${methodLabel} (${cardInfo.brand} •••• ${cardInfo.last4})` : methodLabel,
        metodo_entrega: Store.data.deliveryMethod,
        deliveryMethod: deliveryLabel,
        status: 'En preparación',
        trackingStep: 1,
        stepDates: { 1: formattedDate },
        items: [...Store.data.cart]
      };

      // Supabase registra la orden, descuenta el stock y valida precios en una sola transacción
      const sessionUser = Store.data.currentUser;
      const items = Store.data.cart.map(c => {
        const { sku, grade } = Store.parseCartItemId(c.id);
        return { sku, grado: grade, cantidad: c.quantity, precio: c.price, nombre: c.name, imagen: [c.imageLocal, c.imageFallback].find(u => /^https?:/.test(u || '')) || c.imageLocal };
      });
      try {
        await SupabaseAPI.saveOrder(sessionUser.token, orderRecord, items, cardInfo && {
          marca: cardInfo.brand,
          ultimos4: cardInfo.last4,
          titular: cardInfo.holder,
          mes: cardInfo.month,
          anio: cardInfo.year
        });
      } catch (err) {
        await Store.loadCatalogFromServer();
        app.showToast(`${err.message} No se realizó ningún cargo.`, 'error');
        return;
      }

      Store.addOrder(orderRecord);
      Store.data.cart = [];
      Store.saveCart();
      app.updateCartBadge();

      app.showToast(`¡Orden ${orderId} confirmada con éxito!`, 'success');
      app.go('confirmation', { order: orderId });
    };

    if (paymentMethod === 'cash') {
      await finalizeOrder('Efectivo en Tienda');
      return;
    }

    const modal = document.getElementById('payment-modal');
    const modalText = document.getElementById('payment-modal-text');
    const progressBar = document.getElementById('payment-progress-bar');
    const step = (pct, text) => {
      if (progressBar) progressBar.style.width = pct;
      if (modalText) modalText.innerText = text;
    };
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

    CheckoutControlador._paymentCancelled = false;
    const cancelBtn = document.getElementById('payment-cancel-btn');
    if (cancelBtn) cancelBtn.disabled = false;
    if (modal) {
      modal.dataset.locked = '1';
      app.openDialog('payment-modal', '.modal-content');
    }
    const closeModal = () => {
      if (modal) {
        delete modal.dataset.locked;
        app.closeDialog('payment-modal');
      }
    };
    // Si el cliente pulsa "Cancelar pago" durante el proceso, no se cobra ni se crea la orden
    const cancelled = () => {
      if (!CheckoutControlador._paymentCancelled) return false;
      closeModal();
      Store.data.lastPaymentError = {
        code: 'CANCELADO',
        cancelled: true,
        title: 'Pago cancelado',
        message: 'Cancelaste el pago antes de que el banco lo confirmara.',
        brand: cardInfo.brand,
        cardLast4: cardInfo.last4
      };
      Store.savePaymentError();
      app.go('error');
      return true;
    };
    step('25%', 'Conectando con la pasarela bancaria...');
    await wait(900);
    if (cancelled()) return;
    step('60%', `Consultando al banco emisor (${cardInfo.brand} •••• ${cardInfo.last4})...`);
    await wait(1100);
    if (cancelled()) return;

    const bank = Validators.bankAuthorize(cardInfo.digits);
    if (bank.approved) {
      if (cancelBtn) cancelBtn.disabled = true;
      step('100%', 'Pago autorizado. Registrando tu orden...');
      await wait(400);
    }
    closeModal();

    if (!bank.approved) {
      Store.data.lastPaymentError = {
        code: bank.code,
        title: bank.title,
        message: bank.message,
        brand: cardInfo.brand,
        cardLast4: cardInfo.last4
      };
      Store.savePaymentError();
      app.go('error');
      return;
    }

    await finalizeOrder('Tarjeta de crédito o débito');
  }
};

if (typeof window !== 'undefined') {
  window.CheckoutControlador = CheckoutControlador;
}
