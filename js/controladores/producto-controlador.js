const ProductoControlador = {
  goBack: () => {
    const product = Store.data.currentPdpProduct;
    let sameOrigin = false;
    try {
      sameOrigin = !!document.referrer && new URL(document.referrer).origin === window.location.origin;
    } catch (e) { sameOrigin = false; }
    if (sameOrigin && window.history && window.history.length > 1) {
      window.history.back();
      return;
    }
    const isSealed = product && (product.categoria === 'sealed' || product.tipo_discriminador === 'PRODUCTO_SELLADO');
    app.go('catalog', isSealed ? { cat: 'sealed' } : null);
  },

  GRADOS_CARTA: ['raw', 'psa8', 'psa9', 'psa10'],

  formatoPrecio: (precio) => `$${Number(precio).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,

  claseBotonGrado: (activo, agotado) => {
    if (activo) return 'p-3 rounded-md text-left transition bg-[#0F172A] text-white shadow-sm border-2 border-[#0F172A]';
    if (agotado) return 'p-3 rounded-md text-left transition bg-slate-50 border border-dashed border-slate-300 text-slate-500 cursor-not-allowed';
    return 'p-3 rounded-md text-left transition bg-white border border-slate-200 hover:border-slate-400 text-[#0F172A]';
  },

  quitarMarcaDeGrado: (cabecera) => {
    const iconos = cabecera.querySelectorAll ? cabecera.querySelectorAll('i, svg, [data-lucide="check"]') : [];
    iconos.forEach(icono => { if (typeof icono.remove === 'function') icono.remove(); });
    ['i', 'svg'].forEach(selector => {
      const icono = cabecera.querySelector ? cabecera.querySelector(selector) : null;
      if (icono && typeof icono.remove === 'function') icono.remove();
    });
    if (Array.isArray(cabecera.children)) {
      cabecera.children = cabecera.children.filter(hijo => hijo && hijo.tagName !== 'I' && hijo.tagName !== 'SVG');
    }
  },

  pintarBotonGrado: (boton, activo, agotado) => {
    boton.className = ProductoControlador.claseBotonGrado(activo, agotado);
    if (typeof boton.setAttribute === 'function') {
      if (agotado && !activo) boton.setAttribute('aria-disabled', 'true');
      else if (typeof boton.removeAttribute === 'function') boton.removeAttribute('aria-disabled');
    }
    const cabecera = boton.querySelector('div:first-child');
    if (cabecera) {
      cabecera.className = `text-xs font-bold flex items-center justify-between ${activo ? 'text-white' : 'text-[#0F172A]'}`;
      ProductoControlador.quitarMarcaDeGrado(cabecera);
      if (activo) {
        cabecera.insertAdjacentHTML('beforeend', '<i data-lucide="check" class="w-3.5 h-3.5 text-[#047857]"></i>');
        app.refreshIcons();
      }
    }
    const precio = boton.querySelector('.grado-precio') || boton.querySelector('div:last-child');
    if (precio) precio.className = `grado-precio text-sm font-bold mt-0.5 ${activo ? 'text-[#FEF3C7]' : 'text-slate-600'}`;
    const aviso = boton.querySelector('.grado-aviso');
    if (aviso && aviso !== precio) aviso.className = `grado-aviso text-xs font-semibold mt-0.5 ${activo ? 'text-[#FEF3C7]' : 'text-[#B45309]'}`;
  },

  pintarComparador: (producto, grado) => {
    const comparador = document.getElementById('pdp-comparador-grados');
    if (!comparador) return;
    const estabaDentro = typeof document.activeElement !== 'undefined' && document.activeElement && comparador.contains(document.activeElement);
    comparador.outerHTML = PDPView.renderComparadorGrados(producto, grado);
    if (estabaDentro) document.getElementById('pdp-comparador-titulo')?.focus();
  },

  pintarSelectorDeGrado: (producto, gradoElegido) => {
    const grupo = document.querySelector('[role="radiogroup"][aria-label="Condición de la carta"]');
    if (!grupo) return;
    grupo.querySelectorAll('button').forEach((boton, indice) => {
      const grado = ProductoControlador.GRADOS_CARTA[indice];
      ProductoControlador.pintarBotonGrado(boton, grado === gradoElegido, Store.getStock(producto.id, grado) === 0);
    });
  },

  pintarResumenDeGrado: (producto, grado, precio) => {
    const textoPrecio = document.getElementById('pdp-price');
    if (textoPrecio) textoPrecio.innerText = `${ProductoControlador.formatoPrecio(precio)} USD`;

    const certificado = document.getElementById('pdp-cert-badge');
    if (certificado) certificado.innerText = PDPView.getCertBadgeText(producto, grado);

    const stock = document.getElementById('pdp-stock-badge');
    if (stock) stock.outerHTML = PDPView.renderStockBadge(producto, grado);

    const cantidad = document.getElementById('pdp-quantity-value');
    if (cantidad) cantidad.innerText = '1';

    const botonAgregar = document.getElementById('pdp-add-to-cart');
    if (botonAgregar) {
      const agotado = Store.getStock(producto.id, grado) === 0;
      botonAgregar.disabled = agotado;
      const etiqueta = botonAgregar.querySelector('span');
      if (etiqueta) etiqueta.textContent = agotado ? 'Agotado' : 'Añadir a la bolsa';
    }
  },

  selectCondition: (condKey) => {
    const producto = Store.data.currentPdpProduct || PRODUCTS[0];
    if (producto && Store.getStock(producto.id, condKey) === 0 && Store.data.pdpSelectedCondition !== condKey) {
      if (typeof app !== 'undefined' && app.showToast) app.showToast('Este grado está agotado.', 'info');
      return;
    }
    const cruzaRaw = (Store.data.pdpSelectedCondition === 'raw') !== (condKey === 'raw');
    Store.data.pdpSelectedCondition = condKey;
    Store.data.pdpQuantity = 1;
    const precios = PDPView.getConditionPrices(producto);
    const precio = precios[condKey] || precios.psa10 || 1000;

    ProductoControlador.pintarResumenDeGrado(producto, condKey, precio);
    ProductoControlador.pintarSelectorDeGrado(producto, condKey);
    ProductoControlador.pintarComparador(producto, condKey);
    if (document.getElementById('pdp-interactive-chart') && typeof PDPView.drawChart === 'function') PDPView.drawChart();
    if (cruzaRaw) PDPView.applyGradedState(producto, condKey);

    if (typeof app !== 'undefined' && app.showToast) {
      app.showToast(`Grado seleccionado: ${(condKey || 'RAW').toUpperCase()} (${ProductoControlador.formatoPrecio(precio)})`, 'info');
    }
  },

  updateQuantity: (delta) => {
    const rawDelta = typeof delta === 'number' ? delta : parseInt(delta, 10);
    if (isNaN(rawDelta)) return;

    const current = parseInt(Store.data.pdpQuantity, 10) || 1;
    const product = Store.data.currentPdpProduct || PRODUCTS[0];
    const isSealed = product.tipo_discriminador === 'PRODUCTO_SELLADO' || product.categoria === 'sealed';
    const stock = Store.getStock(product.id, isSealed ? 'sealed' : (Store.data.pdpSelectedCondition || 'psa10'));
    const max = stock === null ? 10 : Math.max(1, Math.min(10, stock));
    if (rawDelta > 0 && current >= max && stock !== null) {
      app.showToast(`Solo hay ${stock} unidades disponibles en este grado.`, 'info');
    }
    const next = Math.max(1, Math.min(max, current + rawDelta));

    Store.data.pdpQuantity = next;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('pdp-quantity-value');
      if (el) el.innerText = String(next);
    }
    return next;
  },

  addToCart: () => {
    const product = Store.data.currentPdpProduct || PRODUCTS[0];
    const isSealed = product.tipo_discriminador === 'PRODUCTO_SELLADO' || product.categoria === 'sealed' || product.tipo_item === 'PRODUCTO_SELLADO';
    const condition = isSealed ? 'sealed' : (Store.data.pdpSelectedCondition || 'psa10');
    const qty = Store.data.pdpQuantity || 1;

    let price;
    let label;
    let image = product.imagenLocal || 'assets/img/cards/card-back.png';

    if (isSealed) {
      price = product.precioUnitario || (product.precios && product.precios.sealed) || (product.precios && product.precios.raw) || 3500;
      label = 'Sellado de Fábrica (Caja Intacta)';
      if (product.galeria_sellada && product.galeria_sellada.frontal) {
        image = product.galeria_sellada.frontal;
      }
    } else {
      const prices = PDPView.getConditionPrices(product);
      price = prices[condition] || prices.psa10 || 1000;
      label = PDPView.getConditionFullTitle(condition);
    }

    app.addToCart(
      `${product.id}-${condition}`,
      product.nombre,
      label,
      price,
      image,
      product.imagenFallbackUrl || 'assets/img/cards/card-back.png',
      qty
    );

    Store.data.pdpQuantity = 1;
    if (typeof document !== 'undefined') {
      const el = document.getElementById('pdp-quantity-value');
      if (el) el.innerText = '1';
    }
  }
};

if (typeof window !== 'undefined') {
  window.ProductoControlador = ProductoControlador;
}
