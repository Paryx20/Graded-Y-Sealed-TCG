/**
 * Controlador de pages/seguimiento.html
 * Seguimiento: buscar un pedido, volver a la lista y cancelar.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (TrackingView, js/vistas/tracking.js) que se vuelva a dibujar.
 */
const SeguimientoControlador = {
  lookup: async () => {
    const codeEl = document.getElementById('track-code');
    const idEl = document.getElementById('track-id');
    const code = (codeEl ? codeEl.value : '').trim().replace(/^#/, '').toUpperCase();
    const idCard = (idEl ? idEl.value : '').trim();

    if (!code) {
      Validators.showError(codeEl, 'Ingresa el número de orden o de guía.');
      codeEl.focus();
      return;
    }
    Validators.showError(codeEl, '');
    if (!Validators.validateAll({ 'track-id': v => Validators.idCard(v) })) return;

    const matchesCode = o => [o.orderId, o.numero_orden, o.trackingNumber]
      .filter(Boolean)
      .some(c => String(c).replace(/^#/, '').toUpperCase() === code);

    const btn = document.getElementById('track-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'Buscando...'; }

    let order = (Store.data.orders || []).find(matchesCode);
    let error = '';
    if (order) {
      if ((order.buyerId || order.usuario_cedula) !== idCard) {
        error = 'La cédula no coincide con la de la compra. Por seguridad no podemos mostrar este pedido.';
        order = null;
      }
    } else {
      try {
        order = await SupabaseAPI.trackOrder(code, idCard);
        if (!order) error = 'No encontramos un pedido con ese número y esa cédula.';
      } catch (err) {
        error = err.message;
      }
    }

    TrackingView.lookupError = error;
    if (order) {
      TrackingView.current = order;
      TrackingView.verifiedId = idCard;
    }
    app.renderCurrentView();
  },

  // Vuelve a la lista de pedidos (o al buscador si no hay sesión)
  backToList: () => {
    TrackingView.clearSimulationTimer();
    TrackingView.current = null;
    TrackingView.verifiedId = null;
    TrackingView.lookupError = '';
    TrackingView.confirmingCancel = false;
    Store.data.trackingRequestedOrder = null;
    history.replaceState(null, '', app.url('tracking'));
    app.renderCurrentView();
  },

  // Se mantiene por compatibilidad con enlaces anteriores
  resetLookup: () => {
    SeguimientoControlador.backToList();
  },

  askCancel: () => {
    TrackingView.confirmingCancel = true;
    TrackingView.refreshDetail();
    const box = document.getElementById('cancel-confirm');
    if (box) box.focus();
  },

  dismissCancel: () => {
    TrackingView.confirmingCancel = false;
    TrackingView.refreshDetail();
    const btn = document.getElementById('cancel-order-btn');
    if (btn) btn.focus();
  },

  confirmCancel: async () => {
    const order = TrackingView.current;
    const user = Store.data.currentUser;
    if (!order || !user) return;
    const btn = document.getElementById('cancel-confirm-yes');
    if (btn) { btn.disabled = true; btn.textContent = 'Cancelando...'; }
    try {
      if (user.token && typeof SupabaseAPI !== 'undefined' && SupabaseAPI.isOnline()) {
        await SupabaseAPI.cancelOrder(user.token, order.orderId);
        if (typeof Store.loadCatalogFromServer === 'function') Store.loadCatalogFromServer();
      }
    } catch (err) {
      app.showToast(err.message, 'error');
      TrackingView.confirmingCancel = false;
      TrackingView.refreshDetail();
      return;
    }
    order.trackingStep = 0;
    order.status = 'Cancelado';
    order.cancelledAt = TrackingView.timeLabel(new Date());
    order.stages = TrackingView.buildStages(order);
    Store.saveOrders();
    TrackingView.confirmingCancel = false;
    TrackingView.clearSimulationTimer();
    app.showToast(`Pedido ${order.orderId} cancelado. ${TrackingView.isCash(order) ? 'No se realizó ningún cobro.' : 'Te devolvemos el pago a tu tarjeta.'}`, 'success');
    TrackingView.refreshDetail();
    const heading = document.getElementById('tracking-detail-title');
    if (heading) heading.focus();
  }
};

if (typeof window !== 'undefined') {
  window.SeguimientoControlador = SeguimientoControlador;
}
