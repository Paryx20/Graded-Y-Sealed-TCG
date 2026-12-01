/**
 * Controlador de pages/producto.html
 * Ficha de producto: elegir estado/grado, cantidad, añadir a la bolsa y volver.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (PDPView, js/vistas/pdp.js) que se vuelva a dibujar.
 */
const ProductoControlador = {
  // "Volver": regresa a la página anterior de la tienda; si se llegó desde fuera, al catálogo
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

  selectCondition: (condKey) => {
    const target = Store.data.currentPdpProduct || PRODUCTS[0];
    if (target && Store.getStock(target.id, condKey) === 0 && Store.data.pdpSelectedCondition !== condKey) {
      if (typeof app !== 'undefined' && app.showToast) app.showToast('Este grado está agotado.', 'info');
      return;
    }
    // Pasar entre Raw (sin gradear) y un grado PSA cambia el inspector: sin slab ni certificado en Raw
    const crossesRaw = (Store.data.pdpSelectedCondition === 'raw') !== (condKey === 'raw');
    Store.data.pdpSelectedCondition = condKey;
    const product = Store.data.currentPdpProduct || PRODUCTS[0];
    const prices = PDPView.getConditionPrices(product);
    const price = prices[condKey] || prices.psa10 || 1000;

    // 1. Update displayed price in DOM
    const priceEl = document.getElementById('pdp-price');
    if (priceEl) {
      priceEl.innerText = `$${Number(price).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD`;
    }

    // 2. Update certification badge in 3D scene (without touching 3D object/transform)
    const certBadge = document.getElementById('pdp-cert-badge');
    if (certBadge) {
      certBadge.innerText = PDPView.getCertBadgeText(product, condKey);
    }

    const stockBadge = document.getElementById('pdp-stock-badge');
    if (stockBadge) stockBadge.outerHTML = PDPView.renderStockBadge(product, condKey);
    Store.data.pdpQuantity = 1;
    const qtyEl = document.getElementById('pdp-quantity-value');
    if (qtyEl) qtyEl.innerText = '1';

    // El botón de compra refleja el stock del grado elegido
    const addBtn = document.getElementById('pdp-add-to-cart');
    if (addBtn) {
      const soldOut = Store.getStock(product.id, condKey) === 0;
      addBtn.disabled = soldOut;
      const label = addBtn.querySelector('span');
      if (label) label.textContent = soldOut ? 'Agotado' : 'Añadir a la bolsa';
    }

    // 3. Update condition radiogroup button styles
    const radiogroup = document.querySelector('[role="radiogroup"][aria-label="Condición de la carta"]');
    if (radiogroup) {
      const buttons = radiogroup.querySelectorAll('button');
      const keys = ['raw', 'psa8', 'psa9', 'psa10'];
      buttons.forEach((btn, idx) => {
        const key = keys[idx];
        const isActive = key === condKey;
        const soldOut = Store.getStock(product.id, key) === 0;
        if (isActive) {
          btn.className = 'p-3 rounded-md text-left transition bg-[#0F172A] text-white shadow-sm border-2 border-[#0F172A]';
        } else if (soldOut) {
          btn.className = 'p-3 rounded-md text-left transition bg-slate-50 border border-dashed border-slate-300 text-slate-500 cursor-not-allowed';
        } else {
          btn.className = 'p-3 rounded-md text-left transition bg-white border border-slate-200 hover:border-slate-400 text-[#0F172A]';
        }
        if (typeof btn.setAttribute === 'function') {
          if (soldOut && !isActive) btn.setAttribute('aria-disabled', 'true');
          else if (typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-disabled');
        }
        const headerDiv = btn.querySelector('div:first-child');
        if (headerDiv) {
          headerDiv.className = `text-xs font-bold flex items-center justify-between ${isActive ? 'text-white' : 'text-[#0F172A]'}`;
          
          // Requirement R1: Remove all check icons (both initial <i> and Lucide-rendered <svg>)
          const existingIcons = headerDiv.querySelectorAll ? headerDiv.querySelectorAll('i, svg, [data-lucide="check"]') : [];
          if (existingIcons.length > 0) {
            existingIcons.forEach(icon => {
              if (typeof icon.remove === 'function') icon.remove();
            });
          }
          // Direct fallback removals for single-query mocks
          const iIcon = headerDiv.querySelector ? headerDiv.querySelector('i') : null;
          if (iIcon && typeof iIcon.remove === 'function') iIcon.remove();
          const svgIcon = headerDiv.querySelector ? headerDiv.querySelector('svg') : null;
          if (svgIcon && typeof svgIcon.remove === 'function') svgIcon.remove();

          // Array-based children cleanup for test mock environments
          if (Array.isArray(headerDiv.children)) {
            headerDiv.children = headerDiv.children.filter(c => c && c.tagName !== 'I' && c.tagName !== 'SVG');
          }

          // If active, insert exactly one check icon and initialize with Lucide
          if (isActive) {
            headerDiv.insertAdjacentHTML('beforeend', '<i data-lucide="check" class="w-3.5 h-3.5 text-[#047857]"></i>');
            app.refreshIcons();
          }
        }
        const priceDiv = btn.querySelector('div:last-child');
        if (priceDiv) {
          priceDiv.className = `text-sm font-bold mt-0.5 ${isActive ? 'text-[#FEF3C7]' : 'text-slate-600'}`;
        }
      });
    }

    // 4. Update market chart & trend badge (if chart is rendered)
    if (document.getElementById('pdp-interactive-chart') && typeof PDPView.drawChart === 'function') {
      PDPView.drawChart();
    }

    // Cabecera, insignia y modos del inspector dependen de si la carta está gradeada
    if (crossesRaw) PDPView.applyGradedState(product, condKey);

    // 5. User feedback toast
    if (typeof app !== 'undefined' && app.showToast) {
      app.showToast(`Grado seleccionado: ${(condKey || 'RAW').toUpperCase()} ($${Number(price).toLocaleString('en-US', { minimumFractionDigits: 2 })})`, 'info');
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
