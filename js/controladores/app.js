const app = {
  init() {
    Store.init();
    this.updateNavbarUserUI();
    if (Store.data.currentUser) {
      Store.syncOrdersFromServer().then(() => {
        if (['profile', 'tracking', 'checkout'].includes(Store.data.currentView)) this.renderCurrentView();
      });
    }
    this.updateCartBadge();
    this.setupSearchSpotlight();

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && this._dialogStack.length) {
        this.trapDialogFocus(e);
        return;
      }
      if (e.key !== 'Escape') return;

      const topId = this._dialogStack[this._dialogStack.length - 1];
      if (topId) {
        if (topId === 'psa-guide-modal') this.closePSAGuideModal();
        else if (topId === 'delete-confirm-modal') this.cancelRemoveItem();
        else {
          const top = document.getElementById(topId);
          if (!(top && top.dataset && top.dataset.locked)) this.closeDialog(topId);
        }
        return;
      }
      if (this.isCatalogMenuOpen()) {
        this.closeCatalogMenu(true);
        return;
      }
      if (typeof CatalogView !== 'undefined' && CatalogView.mobileFiltersOpen && typeof CatalogoControlador.toggleMobileFilters === 'function') {
        CatalogoControlador.toggleMobileFilters();
        return;
      }
      const spotlight = document.getElementById('search-spotlight-backdrop');
      if (spotlight) spotlight.classList.remove('active');
      const liveSearch = document.getElementById('search-live-dropdown');
      if (liveSearch) liveSearch.classList.add('hidden');
    });

    this.setupSkipLink();

    const psaModal = document.getElementById('psa-guide-modal');
    if (psaModal && typeof psaModal.addEventListener === 'function') {
      psaModal.addEventListener('click', (e) => {
        if (e.target === psaModal) {
          this.closePSAGuideModal();
        }
      });
    }

    const container = document.getElementById('app-view');
    if (container) container.setAttribute('aria-busy', 'true');
    Store.loadCatalogFromServer()
      .then(ok => { if (!ok) this.showOfflineNotice(); })
      .finally(() => {
        if (container) container.removeAttribute('aria-busy');
        this.handleRoute();
        const repriced = Store.data.repricedCartItems || [];
        if (repriced.length) {
          this.showToast(repriced.length === 1
            ? `El precio de "${repriced[0]}" se actualizó en tu bolsa.`
            : `Se actualizó el precio de ${repriced.length} productos de tu bolsa.`, 'info');
          Store.data.repricedCartItems = [];
        }
      });
  },

  refreshIcons() {
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
      lucide.createIcons({ attrs: { 'aria-hidden': 'true', 'stroke-width': 2 } });
    }
  },

  showOfflineNotice() {
    const main = document.getElementById('app-view');
    if (!main || document.getElementById('offline-notice')) return;
    const notice = document.createElement('div');
    notice.id = 'offline-notice';
    notice.setAttribute('role', 'status');
    notice.className = 'bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5';
    notice.innerHTML = `
      <div class="max-w-7xl mx-auto flex items-center gap-2 text-xs sm:text-sm font-medium">
        <i data-lucide="wifi-off" class="w-4 h-4"></i>
        <span>Mostrando el catálogo sin conexión: los precios y el stock pueden no estar actualizados.</span>
      </div>
    `;
    main.parentNode.insertBefore(notice, main);
    this.refreshIcons();
  },

  PAGES: {
    home: 'index.html',
    catalog: 'pages/catalogo.html',
    pdp: 'pages/producto.html',
    cart: 'pages/carrito.html',
    checkout: 'pages/checkout.html',
    confirmation: 'pages/confirmacion.html',
    error: 'pages/pago-rechazado.html',
    auth: 'pages/login.html',
    profile: 'pages/perfil.html',
    tracking: 'pages/seguimiento.html',
    'search-results': 'pages/busqueda.html',
    guide: 'pages/guia.html',
    admin: 'pages/admin.html'
  },

  CATEGORIAS_MENU: [
    { clave: 'all', titulo: 'Todo el catálogo', texto: 'Cartas y sellados disponibles', icono: 'layout-grid', categoria: 'all', params: null },
    { clave: 'cat:psa', titulo: 'Slabs PSA', texto: 'Cartas certificadas en estuche', icono: 'award', categoria: 'psa', params: { cat: 'psa' } },
    { clave: 'cat:raw', titulo: 'Cartas raw', texto: 'Cartas sin graduar, Near Mint', icono: 'layers', categoria: 'raw', params: { cat: 'raw' } },
    { clave: 'cat:sealed', titulo: 'Sellados', texto: 'Sobres y cajas de fábrica', icono: 'package', categoria: 'sealed', params: { cat: 'sealed' } }
  ],

  isCatalogMenuOpen() {
    const menu = typeof document !== 'undefined' && document.getElementById('catalog-menu');
    return !!(menu && menu.classList.contains('is-open'));
  },

  claveCatalogoActual() {
    const filtros = Store.data.catalogFilters;
    if (Store.data.currentView !== 'catalog' || filtros.searchQuery) return '';
    if (filtros.set && filtros.set !== 'all') return 'set';
    if (filtros.category !== 'all') return `cat:${filtros.category}`;
    return filtros.era !== 'all' ? `era:${filtros.era}` : 'all';
  },

  contarCategoria(categoria) {
    if (typeof PRODUCTS === 'undefined') return 0;
    if (typeof CatalogView === 'undefined') return PRODUCTS.length;
    return PRODUCTS.filter(producto => CatalogView.matchesCategory(producto, categoria)).length;
  },

  renderCategoriaMenu(categoria, actual) {
    const total = this.contarCategoria(categoria.categoria);
    const esActual = actual === categoria.clave;
    return `
      <li>
        <a href="${this.url('catalog', categoria.params)}" class="catalog-category catalog-menu-link" ${esActual ? 'aria-current="page"' : ''}>
          <span class="w-10 h-10 rounded-md bg-[#0F172A] text-[#FEF3C7] flex items-center justify-center flex-shrink-0">
            <i data-lucide="${categoria.icono}" class="w-5 h-5"></i>
          </span>
          <span>
            <span class="block text-sm font-semibold">${categoria.titulo}</span>
            <span class="block text-xs text-slate-600">${categoria.texto} · ${total} ${total === 1 ? 'producto' : 'productos'}</span>
          </span>
        </a>
      </li>`;
  },

  renderCatalogMenu() {
    const actual = this.claveCatalogoActual();
    return `
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid gap-8 lg:grid-cols-[19rem_1fr]">
        <div>
          <p class="text-sm font-bold text-[#0F172A] mb-3">Productos</p>
          <ul class="space-y-2">
            ${this.CATEGORIAS_MENU.map(categoria => this.renderCategoriaMenu(categoria, actual)).join('')}
          </ul>
          <div class="mt-4 pt-4 border-t border-slate-200 flex flex-wrap gap-x-5 gap-y-2">
            <a href="${this.url('search-results')}" class="catalog-menu-link text-sm font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1.5 py-1">
              <i data-lucide="database" class="w-4 h-4"></i>Explorar cartas
            </a>
            <a href="${this.url('guide')}" class="catalog-menu-link text-sm font-semibold text-[#1D4ED8] hover:underline inline-flex items-center gap-1.5 py-1">
              <i data-lucide="book-open" class="w-4 h-4"></i>Guía para comprar
            </a>
          </div>
        </div>
        <div>${this.renderExpansionsMenu()}</div>
      </div>
    `;
  },

  renderExpansionsMenu() {
    if (typeof EXPANSIONES === 'undefined') return '';
    const available = p => (typeof CatalogView === 'undefined' || CatalogView.matchesCategory(p, 'all'));
    const current = Store.data.currentView === 'catalog' ? Store.data.catalogFilters.set : null;
    const series = [];
    EXPANSIONES.forEach(exp => {
      const count = PRODUCTS.filter(p => p.expansion === exp.slug && available(p)).length;
      if (!count) return;
      let group = series.find(g => g.name === exp.serie);
      if (!group) series.push(group = { name: exp.serie, items: [] });
      group.items.push({ ...exp, count });
    });
    return `
      <p class="text-sm font-bold text-[#0F172A] mb-3">Compra por expansión</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-6 gap-y-5">
        ${series.map(g => `
          <div>
            <p class="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">${g.name}</p>
            <ul class="space-y-0.5">
              ${g.items.map(e => `
                <li>
                  <a href="${this.url('catalog', { set: e.slug })}" class="expansion-link catalog-menu-link ${current === e.slug ? 'is-active' : ''}" ${current === e.slug ? 'aria-current="page"' : ''}>
                    <span class="font-semibold">${e.nombre}</span>
                    <span class="text-xs text-slate-600">${e.anio} · ${e.count} ${e.count === 1 ? 'producto' : 'productos'}</span>
                  </a>
                </li>`).join('')}
            </ul>
          </div>`).join('')}
      </div>
    `;
  },

  toggleCatalogMenu() {
    if (this.isCatalogMenuOpen()) this.closeCatalogMenu(true);
    else this.openCatalogMenu();
  },

  openCatalogMenu() {
    const menu = document.getElementById('catalog-menu');
    const toggle = document.getElementById('catalog-toggle');
    if (!menu || !toggle) return;
    menu.innerHTML = this.renderCatalogMenu();
    menu.classList.add('is-open');
    menu.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    this.refreshIcons();
    this.enlazarMenuCatalogo(menu);
    const primero = menu.querySelector('.catalog-menu-link');
    if (primero) primero.focus({ preventScroll: true });
  },

  enlazarMenuCatalogo(menu) {
    if (this._catalogMenuBound) return;
    this._catalogMenuBound = true;
    document.addEventListener('click', evento => {
      if (!this.isCatalogMenuOpen()) return;
      const toggle = document.getElementById('catalog-toggle');
      if (menu.contains(evento.target) || (toggle && toggle.contains(evento.target))) return;
      this.closeCatalogMenu(false);
    });
    menu.addEventListener('keydown', evento => this.moverFocoEnMenu(menu, evento));
    menu.addEventListener('focusout', evento => {
      const toggle = document.getElementById('catalog-toggle');
      if (evento.relatedTarget && !menu.contains(evento.relatedTarget) && evento.relatedTarget !== toggle) this.closeCatalogMenu(false);
    });
  },

  moverFocoEnMenu(menu, evento) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(evento.key)) return;
    const enlaces = Array.from(menu.querySelectorAll('.catalog-menu-link'));
    const indice = enlaces.indexOf(document.activeElement);
    const destinos = {
      ArrowDown: Math.min(enlaces.length - 1, indice + 1),
      ArrowUp: Math.max(0, indice - 1),
      Home: 0,
      End: enlaces.length - 1
    };
    const destino = enlaces[destinos[evento.key]];
    if (destino) {
      evento.preventDefault();
      destino.focus();
    }
  },

  closeCatalogMenu(returnFocus) {
    const menu = document.getElementById('catalog-menu');
    const toggle = document.getElementById('catalog-toggle');
    if (menu) {
      menu.classList.remove('is-open');
      menu.setAttribute('aria-hidden', 'true');
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) toggle.focus();
    }
  },

  url(route, params) {
    const qs = params ? new URLSearchParams(params).toString() : '';
    return (this.PAGES[route] || this.PAGES.home) + (qs ? `?${qs}` : '');
  },

  go(route, params) {
    window.location.href = this.url(route, params);
  },

  handleRoute() {
    const route = (document.body && document.body.dataset && document.body.dataset.page) || 'home';
    const params = new URLSearchParams(window.location.search);

    if (route === 'pdp') {
      const prodId = params.get('id');
      const found = prodId && Store.getProduct ? Store.getProduct(prodId) : null;
      if (found) {
        Store.data.currentPdpProduct = found;
        Store.data.pdpSelectedCondition = ['raw', 'psa9'].includes(found.condicionPrincipal) ? found.condicionPrincipal : 'psa10';
        if (typeof CatalogView !== 'undefined' && CatalogView.availableGrades && !CatalogView.isSealedItem(found)) {
          const inStock = CatalogView.availableGrades(found);
          if (inStock.length && !inStock.includes(Store.data.pdpSelectedCondition)) {
            Store.data.pdpSelectedCondition = inStock[inStock.length - 1];
          }
        }
        Store.data.pdpQuantity = 1;
        Store.data.pdpInspectorMode = 'front';
      }
    }

    if (route === 'catalog') {
      const catParam = params.get('cat');
      const eraParam = params.get('era');
      const qParam = (params.get('q') || '').trim();
      const setParam = params.get('set');
      const pageParam = parseInt(params.get('page') || '1', 10);
      Store.data.catalogFilters.category = catParam || 'all';
      Store.data.catalogFilters.era = catParam ? 'all' : (eraParam || 'all');
      Store.data.catalogFilters.set = setParam && typeof EXPANSIONES !== 'undefined' && EXPANSIONES.some(e => e.slug === setParam) ? setParam : 'all';
      Store.data.catalogFilters.page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
      Store.data.catalogFilters.searchQuery = qParam;
      Store.data.searchQuery = qParam;
      const searchInput = document.getElementById('global-search');
      if (searchInput) searchInput.value = qParam;
    }

    if (route === 'search-results') {
      Store.data.searchQuery = params.get('q') || '';
      const searchInput = document.getElementById('global-search');
      if (searchInput) searchInput.value = Store.data.searchQuery;
    }

    if (route === 'tracking' || route === 'confirmation') {
      const orderParam = params.get('order');
      if (orderParam) Store.data.activeTrackingOrderId = orderParam;
      if (route === 'tracking') Store.data.trackingRequestedOrder = orderParam || null;
    }

    if (route === 'profile' && params.get('tab') === 'orders') {
      Store.data.profileActiveTab = 'orders';
    }

    Store.data.volverA = ['checkout', 'admin'].includes(params.get('volver')) ? params.get('volver') : '';
    if (route === 'auth' && ['register', 'recover'].includes(params.get('tab'))) {
      CheckoutView.authTab = params.get('tab');
    }

    Store.data.currentView = route;
    this.renderCurrentView();
  },

  updateCategoryNav() {
    const view = Store.data.currentView;
    const f = Store.data.catalogFilters;
    let key = '';
    if (view === 'catalog' && !f.searchQuery) {
      if (f.set && f.set !== 'all') key = 'set';
      else if (f.category !== 'all') key = `cat:${f.category}`;
      else if (f.era !== 'all') key = `era:${f.era}`;
      else key = 'all';
    }
    document.querySelectorAll('[data-page-link]').forEach(link => {
      const current = link.dataset.pageLink === view;
      const clasesActivas = link.id === 'btn-nav-admin' ? ['ring-2', 'ring-[#FACC15]'] : ['text-white', 'bg-[#1E293B]'];
      clasesActivas.forEach(clase => link.classList.toggle(clase, current));
      if (current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-nav]').forEach(link => {
      const active = link.dataset.nav === key;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  },

  VISTAS: {
    home: {
      pintar: () => HomeView.render(),
      despues: () => app.llamarPrimero(HomeView, 'afterRender')
    },
    catalog: { pintar: () => CatalogView.render() },
    pdp: {
      pintar: () => PDPView.render(),
      despues: () => PDPView.afterRender()
    },
    cart: {
      pintar: () => CartView.render(),
      despues: () => typeof CheckoutControlador !== 'undefined' && CheckoutControlador.revisarBolsaAlAbrir()
    },
    checkout: {
      pintar: () => CheckoutView.renderCheckout(),
      despues: () => app.llamarPrimero(typeof CheckoutView !== 'undefined' && CheckoutView, 'afterCheckoutRender', 'afterRender')
    },
    confirmation: { pintar: () => CheckoutView.renderConfirmation() },
    error: { pintar: () => CheckoutView.renderPaymentError() },
    auth: {
      pintar: () => CheckoutView.renderAuth(),
      despues: () => app.llamarPrimero(typeof CheckoutView !== 'undefined' && CheckoutView, 'afterAuthRender', 'afterRender')
    },
    profile: {
      pintar: () => ProfileView.render(),
      despues: () => app.llamarPrimero(typeof ProfileView !== 'undefined' && ProfileView, 'afterRender')
    },
    tracking: {
      pintar: () => TrackingView.render(),
      despues: () => app.llamarPrimero(typeof TrackingView !== 'undefined' && TrackingView, 'afterRender')
    },
    guide: {
      pintar: () => (typeof GuideView !== 'undefined' ? GuideView.render() : HomeView.render()),
      despues: () => app.llamarPrimero(typeof GuideView !== 'undefined' && GuideView, 'afterRender')
    },
    admin: {
      pintar: () => AdminView.render(),
      despues: () => app.llamarPrimero(typeof AdminView !== 'undefined' && AdminView, 'afterRender')
    },
    'search-results': {
      pintar: () => (typeof SearchResultsView !== 'undefined' && SearchResultsView.render)
        ? SearchResultsView.render(Store.data.searchQuery || '')
        : '<div class="p-8 text-center text-slate-500 font-bold">Cargando motor de búsqueda...</div>',
      despues: () => app.llamarPrimero(typeof SearchResultsView !== 'undefined' && SearchResultsView, 'afterRender')
    }
  },

  llamarPrimero(objeto, ...metodos) {
    if (!objeto) return;
    const metodo = metodos.find(nombre => typeof objeto[nombre] === 'function');
    if (metodo) objeto[metodo]();
  },

  renderCurrentView() {
    const container = document.getElementById('app-view');
    if (!container) return;
    this.updateCategoryNav();

    const view = Store.data.currentView;
    const vistaConocida = Object.prototype.hasOwnProperty.call(this.VISTAS, view) ? this.VISTAS[view] : null;
    const html = (vistaConocida || this.VISTAS.home).pintar();

    const focusKey = this.getFocusKey(container);
    container.innerHTML = html;
    this.refreshIcons();

    const vistaDespues = vistaConocida || (!view ? this.VISTAS.home : null);
    if (vistaDespues && vistaDespues.despues) vistaDespues.despues();
    this.enlazarControlador(view);

    if (focusKey) this.restoreFocus(focusKey);
    else if (!this._firstRenderDone) this.focusHeadingAfterNavigation();
    this._firstRenderDone = true;
  },

  CONTROLADORES: {
    catalog: 'CatalogoControlador', pdp: 'ProductoControlador', checkout: 'CheckoutControlador',
    auth: 'CuentaControlador', profile: 'PerfilControlador', tracking: 'SeguimientoControlador',
    'search-results': 'BusquedaControlador', admin: 'AdminControlador'
  },

  enlazarControlador(view) {
    const nombre = this.CONTROLADORES[view];
    const controlador = nombre && typeof window !== 'undefined' ? window[nombre] : null;
    if (controlador && typeof controlador.enlazar === 'function') controlador.enlazar();
  },

  getFocusKey(container) {
    if (typeof document === 'undefined') return null;
    const el = document.activeElement;
    if (!el || el === container || typeof container.contains !== 'function' || !container.contains(el)) return null;
    if (el.id) return { id: el.id };
    const onclick = el.getAttribute && el.getAttribute('onclick');
    if (onclick) return { onclick };
    return { heading: true };
  },

  restoreFocus(key) {
    let el = null;
    if (key.id) el = document.getElementById(key.id);
    else if (key.onclick) el = this.findByOnclick(key.onclick);
    if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
    else this.focusViewHeading();
  },

  findByOnclick(code) {
    const main = document.getElementById('app-view');
    if (!main || typeof main.querySelectorAll !== 'function') return null;
    return Array.from(main.querySelectorAll('[onclick]')).find(el => el.getAttribute('onclick') === code) || null;
  },

  focusHeadingAfterNavigation() {
    if (typeof document === 'undefined' || !document.referrer || window.location.hash) return;
    try {
      if (new URL(document.referrer).origin !== window.location.origin) return;
    } catch (_) {
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body) return;
    this.focusViewHeading();
  },

  openProductPDP(productId) {
    this.go('pdp', { id: productId });
  },

  openOrderTracking(orderId) {
    this.go('tracking', { order: orderId });
  },

  toggleFavorite(productId) {
    const product = PRODUCTS.find(p => p.id === productId);
    const name = product ? product.nombre : 'La pieza';
    const added = Store.toggleFavorite(productId);
    document.querySelectorAll(`[data-favorite-id="${productId}"]`).forEach(btn => {
      btn.setAttribute('aria-pressed', added ? 'true' : 'false');
      btn.setAttribute('aria-label', `${added ? 'Quitar de favoritos' : 'Añadir a favoritos'}: ${name}`);
    });
    if (!added && Store.data.currentView === 'catalog' && Store.data.catalogFilters.onlyFavorites) {
      CatalogView.refreshGridOnly();
    }
    this.showToast(added ? `"${name}" guardado en favoritos` : `"${name}" quitado de favoritos`, added ? 'success' : 'info');
  },

  addToCart(id, name, condition, price, imageLocal, imageFallback, qty = 1) {
    const units = Math.max(1, parseInt(qty, 10) || 1);
    const existing = Store.data.cart.find(c => c.id === id);
    const { sku, grade } = Store.parseCartItemId(id);
    const stock = Store.getStock(sku, grade);
    if (stock !== null && (existing ? existing.quantity : 0) + units > stock) {
      this.showToast(stock === 0
        ? `"${name}" está agotado en este grado.`
        : `Solo quedan ${stock} unidades de "${name}" en este grado.`, 'error');
      return;
    }
    if (existing) {
      existing.quantity += units;
    } else {
      Store.data.cart.push({
        id,
        name,
        condition,
        price,
        quantity: units,
        imageLocal: imageLocal || 'assets/img/cards/card-back.png',
        imageFallback: imageFallback || 'assets/img/cards/card-back.png'
      });
    }

    Store.saveCart();
    this.updateCartBadge();
    if (Store.data.currentView === 'cart') {
      this.renderCurrentView();
    }
    this.showToast(`+${units} "${name}" añadido a la bolsa`, 'success');
  },

  updateCartQuantity(id, delta) {
    const item = Store.data.cart.find(c => c.id === id);
    if (!item) return;

    if (item.quantity + delta <= 0) {
      this.requestRemoveItem(id);
      return;
    }
    const { sku, grade } = Store.parseCartItemId(id);
    const stock = Store.getStock(sku, grade);
    if (delta > 0 && stock !== null && item.quantity + delta > stock) {
      this.showToast(`Solo hay ${stock} unidades disponibles de "${item.name}".`, 'error');
      return;
    }

    item.quantity += delta;
    Store.saveCart();
    this.updateCartBadge();
    this.renderCurrentView();
  },

  requestRemoveItem(id) {
    const item = Store.data.cart.find(c => c.id === id);
    if (!item) return;

    Store.data.pendingDeleteItemId = id;
    const modal = document.getElementById('delete-confirm-modal');
    const nameEl = document.getElementById('delete-confirm-item-name');
    if (nameEl) {
      nameEl.innerText = `Se retirará "${item.name} (${item.condition})" de tu bolsa.`;
    }
    if (modal) this.openDialog('delete-confirm-modal');
  },

  cancelRemoveItem() {
    Store.data.pendingDeleteItemId = null;
    this.closeDialog('delete-confirm-modal');
  },

  confirmRemoveItem() {
    const id = Store.data.pendingDeleteItemId;
    Store.data.pendingDeleteItemId = null;
    this.closeDialog('delete-confirm-modal');
    if (!id) return;

    const idx = Store.data.cart.findIndex(c => c.id === id);
    if (idx === -1) return;

    const removed = Store.data.cart[idx];
    Store.data.lastDeletedItem = { item: removed, index: idx };
    Store.data.cart.splice(idx, 1);
    Store.saveCart();

    this.updateCartBadge();
    this.renderCurrentView();

    const banner = document.getElementById('undo-banner');
    const text = document.getElementById('undo-text');
    if (banner && text) {
      text.innerText = `Ítem "${removed.name}" eliminado de la bolsa.`;
      banner.classList.remove('hidden');
      this.refreshIcons();
      const undoBtn = document.getElementById('undo-action-btn');
      if (undoBtn && typeof undoBtn.focus === 'function') undoBtn.focus();
    }
  },

  undoLastDeletion() {
    if (!Store.data.lastDeletedItem) return;
    const { item, index } = Store.data.lastDeletedItem;
    Store.data.cart.splice(index, 0, item);
    Store.data.lastDeletedItem = null;
    Store.saveCart();

    const banner = document.getElementById('undo-banner');
    if (banner) banner.classList.add('hidden');

    this.updateCartBadge();
    this.renderCurrentView();
    const restoredBtn = this.findByOnclick(`app.requestRemoveItem('${item.id}')`);
    if (restoredBtn) restoredBtn.focus();
    else this.focusViewHeading();
    this.showToast(`Ítem "${item.name}" restaurado a la bolsa`, 'success');
  },

  updateCartBadge() {
    const badge = document.getElementById('cart-badge');
    if (badge) {
      badge.innerText = Store.getCartCount();
    }
  },

  _dialogStack: [],
  _dialogTriggers: {},

  openDialog(id, initialFocusSelector) {
    const modal = document.getElementById(id);
    if (!modal) return null;
    if (!this._dialogStack.includes(id)) {
      this._dialogTriggers[id] = (typeof document !== 'undefined' && document.activeElement) || null;
      this._dialogStack.push(id);
    }
    modal.classList.add('active');
    if (typeof modal.setAttribute === 'function') modal.setAttribute('aria-hidden', 'false');
    if (document.body && document.body.classList) document.body.classList.add('overflow-hidden');
    this.refreshIcons();

    let target = null;
    if (typeof modal.querySelector === 'function') {
      target = (initialFocusSelector && modal.querySelector(initialFocusSelector)) || modal.querySelector('button');
    }
    if (target && typeof target.focus === 'function') target.focus();
    return modal;
  },

  closeDialog(id, returnFocusTo) {
    const modal = document.getElementById(id);
    if (modal) {
      modal.classList.remove('active');
      if (typeof modal.setAttribute === 'function') modal.setAttribute('aria-hidden', 'true');
    }
    const trigger = this._dialogTriggers[id];
    delete this._dialogTriggers[id];
    this._dialogStack = this._dialogStack.filter(d => d !== id);
    if (!this._dialogStack.length && document.body && document.body.classList) {
      document.body.classList.remove('overflow-hidden');
    }
    const target = returnFocusTo || trigger;
    if (target && typeof target.focus === 'function' && target.isConnected !== false) target.focus();
  },

  getFocusable(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.from(container.querySelectorAll(selector))
      .filter(el => !el.closest || !el.closest('.hidden'));
  },

  trapDialogFocus(e) {
    const modal = document.getElementById(this._dialogStack[this._dialogStack.length - 1]);
    if (!modal) return;
    const items = this.getFocusable(modal);
    const active = document.activeElement;
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const inside = typeof modal.contains === 'function' && modal.contains(active);
    if (e.shiftKey && (active === first || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  },

  openPSAGuideModal() {
    this.openDialog('psa-guide-modal', 'button[aria-label="Cerrar guía PSA"]');
  },

  closePSAGuideModal() {
    this.closeDialog('psa-guide-modal');
  },

  setupSkipLink() {
    if (typeof document.querySelector !== 'function') return;
    const link = document.querySelector('.skip-link');
    if (!link) return;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      this.focusViewHeading(true);
    });
  },

  focusViewHeading(scroll) {
    const main = document.getElementById('app-view');
    if (!main) return;
    const target = (typeof main.querySelector === 'function' && main.querySelector('h1')) || main;
    if (typeof target.focus !== 'function') return;
    if (typeof target.hasAttribute === 'function' && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: !scroll });
    if (scroll && typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'start' });
  },

  handleNavAccountClick() {
    this.go(Store.data.currentUser ? 'profile' : 'auth');
  },

  async loginUser(email, password, redirectHome = true) {
    const emailMsg = Validators.email(email);
    if (emailMsg || !password) {
      this.showFormError(emailMsg || 'Ingresa tu contraseña.');
      this.showToast(emailMsg || 'Ingresa tu contraseña.', 'error');
      return false;
    }

    try {
      const user = await SupabaseAPI.login(email, password);
      this.showFormError('');
      this.startSession(user);
      this.showToast(`¡Hola, ${user.name}! Sesión iniciada.`, 'success');
      if (redirectHome) {
        this.go(this.destinoTrasSesion());
      }
      return true;
    } catch (err) {
      this.showFormError(err.message);
      this.showToast(err.message, 'error');
      return false;
    }
  },

  destinoTrasSesion() {
    return Store.data.volverA || 'profile';
  },

  showFormError(message) {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('[data-form-error]').forEach(el => {
      el.textContent = message || '';
      el.classList.toggle('hidden', !message);
    });
  },

  async startSession(user) {
    Store.data.currentUser = user;
    Store.saveUserSession();
    this.updateNavbarUserUI();
    await Store.syncOrdersFromServer();
    if (['profile', 'checkout', 'tracking'].includes(Store.data.currentView)) {
      this.renderCurrentView();
    }
  },

  logoutUser() {
    Store.data.currentUser = null;
    Store.data.orders = [];
    Store.data.activeTrackingOrderId = null;
    Store.saveUserSession();
    Store.saveOrders();
    this.updateNavbarUserUI();
    this.showToast('Sesión cerrada correctamente.', 'info');
    if (Store.data.currentView === 'profile') {
      this.renderCurrentView();
    } else {
      this.go('home');
    }
  },

  ROLES_DEL_PANEL: ['ADMIN_PRINCIPAL', 'ADMIN', 'VENTAS', 'BODEGA'],

  esAdministrador() {
    const usuario = Store.data.currentUser;
    return !!(usuario && this.ROLES_DEL_PANEL.includes(usuario.rol));
  },

  mostrarBotonAdmin() {
    const boton = typeof document !== 'undefined' && document.getElementById('btn-nav-admin');
    if (!boton || !boton.classList) return;
    const visible = this.esAdministrador();
    boton.classList.toggle('hidden', !visible);
    boton.classList.toggle('flex', visible);
  },

  updateNavbarUserUI() {
    const label = document.getElementById('nav-user-label');
    const btn = document.getElementById('btn-nav-account');
    const user = Store.data.currentUser;
    this.mostrarBotonAdmin();

    if (user) {
      const shortName = user.name.split(' ')[0];
      if (label) label.innerText = shortName;
      if (btn) {
        btn.classList.add('border-[#D97706]', 'bg-[#FEF3C7]/15', 'text-[#FEF3C7]');
      }
    } else {
      if (label) label.innerText = 'Mi Cuenta';
      if (btn) {
        btn.classList.remove('border-[#D97706]', 'bg-[#FEF3C7]/15', 'text-[#FEF3C7]');
      }
    }
  },

  setupSearchSpotlight() {
    const searchInput = document.getElementById('global-search');
    const backdrop = document.getElementById('search-spotlight-backdrop');
    const container = document.getElementById('search-container');
    const dropdown = document.getElementById('search-live-dropdown');

    if (!searchInput || !backdrop) return;

    const openSpotlight = () => {
      backdrop.classList.add('active');
      if (container) container.classList.add('focused');
      this.renderLiveSearchDropdown(searchInput.value);
    };

    const closeSpotlight = () => {
      backdrop.classList.remove('active');
      if (container) container.classList.remove('focused');
      if (dropdown) dropdown.classList.add('hidden');
    };

    searchInput.addEventListener('focus', openSpotlight);
    searchInput.addEventListener('input', (e) => {
      this.renderLiveSearchDropdown(e.target.value);
    });

    const resultButtons = () => (dropdown && !dropdown.classList.contains('hidden'))
      ? this.getFocusable(dropdown)
      : [];

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeSpotlight();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        closeSpotlight();
        this.executeGlobalSearch(searchInput.value);
      } else if (e.key === 'ArrowDown') {
        if (dropdown && dropdown.classList.contains('hidden')) openSpotlight();
        const items = resultButtons();
        if (items.length) {
          e.preventDefault();
          items[0].focus();
        }
      }
    });

    if (dropdown) {
      dropdown.addEventListener('keydown', (e) => {
        const items = resultButtons();
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const next = e.key === 'ArrowDown' ? idx + 1 : idx - 1;
          if (next < 0) searchInput.focus();
          else items[Math.min(next, items.length - 1)].focus();
        } else if (e.key === 'Escape') {
          e.stopPropagation();
          searchInput.focus();
          closeSpotlight();
        }
      });
    }

    if (container) {
      let pointerInside = false;
      container.addEventListener('pointerdown', () => {
        pointerInside = true;
        setTimeout(() => { pointerInside = false; }, 0);
      });
      container.addEventListener('focusout', (e) => {
        if (pointerInside) return;
        if (!e.relatedTarget || !container.contains(e.relatedTarget)) closeSpotlight();
      });
    }

    backdrop.addEventListener('click', () => {
      searchInput.blur();
      closeSpotlight();
    });
  },

  renderLiveSearchDropdown(rawQuery) {
    const dropdown = document.getElementById('search-live-dropdown');
    if (!dropdown) return;

    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const q = (rawQuery || '').toLowerCase().trim();
    const inStock = p => typeof CatalogView === 'undefined' || !CatalogView.matchesCategory || CatalogView.matchesCategory(p, 'all');
    const matches = PRODUCTS.filter(p => inStock(p) && (
      (p.nombre || '').toLowerCase().includes(q) ||
      (p.set || '').toLowerCase().includes(q) ||
      (p.tipo || '').toLowerCase().includes(q)
    )).slice(0, 5);

    const footer = `
      <div class="p-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
        <a href="${this.url('catalog', { q })}" class="font-semibold text-[#1D4ED8] hover:text-[#1E3A8A] inline-flex items-center gap-1 px-1 py-1">
          Ver todos los resultados en la tienda →
        </a>
        <a href="${this.url('search-results', q ? { q } : null)}" class="text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 px-1 py-1">
          <i data-lucide="database" class="w-3.5 h-3.5" aria-hidden="true"></i>
          Buscar en la base de cartas Pokémon (API)
        </a>
      </div>`;

    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="p-4 text-center text-xs text-slate-600">
          No tenemos productos disponibles para "${esc(rawQuery)}".
        </div>
        ${footer}
      `;
      dropdown.classList.remove('hidden');
      this.refreshIcons();
      return;
    }

    dropdown.innerHTML = `
      <div class="px-3 py-2 border-b border-slate-100 text-xs font-semibold text-slate-600 flex justify-between items-center">
        <span>En la tienda</span>
        <span>${matches.length} ${matches.length === 1 ? 'producto' : 'productos'}</span>
      </div>
      <div class="divide-y divide-slate-100">
        ${matches.map(card => {
          const opt = typeof CatalogView !== 'undefined' && CatalogView.getDisplayOption
            ? CatalogView.getDisplayOption(card, 'all')
            : { grade: 'raw', price: card.precios && card.precios.raw };
          const gradeLabel = typeof CatalogView !== 'undefined' && CatalogView.GRADE_LABELS ? CatalogView.GRADE_LABELS[opt.grade] : '';
          return `
          <button type="button" onclick="app.selectSpotlightProduct('${card.id}')" class="w-full text-left p-2.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer rounded-md transition group">
            <span class="flex items-center gap-3">
              <img
                src="${card.imagenLocal}"
                alt=""
                width="36"
                height="48"
                loading="lazy"
                decoding="async"
                class="w-9 h-12 object-contain bg-[#F8FAFC] border border-slate-200 rounded p-0.5"
                onerror="this.onerror=null; this.src='${card.imagenFallbackUrl}'"
              />
              <span class="block">
                <span class="block text-xs font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition">${card.nombre}</span>
                <span class="text-xs text-slate-600">${card.set} · ${card.rareza}</span>
              </span>
            </span>
            <span class="block text-right">
              <span class="text-xs font-bold text-[#0F172A]">$${Number(opt.price || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              <span class="block text-xs text-slate-600">${gradeLabel}</span>
              ${typeof CatalogView !== 'undefined' && CatalogView.pocasUnidades && CatalogView.pocasUnidades(card, opt.grade)
                ? `<span class="pocas-unidades block text-xs font-semibold text-[#B45309]">${CatalogView.textoPocasUnidades(CatalogView.pocasUnidades(card, opt.grade))}</span>`
                : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
      ${footer}
    `;
    dropdown.classList.remove('hidden');
    this.refreshIcons();
  },

  selectSpotlightProduct(cardId) {
    const backdrop = document.getElementById('search-spotlight-backdrop');
    const dropdown = document.getElementById('search-live-dropdown');
    if (backdrop) backdrop.classList.remove('active');
    if (dropdown) dropdown.classList.add('hidden');
    this.openProductPDP(cardId);
  },

  executeGlobalSearch(query) {
    const backdrop = document.getElementById('search-spotlight-backdrop');
    const dropdown = document.getElementById('search-live-dropdown');
    if (backdrop) backdrop.classList.remove('active');
    if (dropdown) dropdown.classList.add('hidden');

    const cleanQ = (query || '').trim();
    Store.data.searchQuery = cleanQ;
    Store.data.catalogFilters.searchQuery = cleanQ;
    this.go('catalog', cleanQ ? { q: cleanQ } : null);
  },

  _activeToastTimeout: null,

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    if (this._activeToastTimeout) {
      clearTimeout(this._activeToastTimeout);
      this._activeToastTimeout = null;
    }
    container.innerHTML = '';

    const toast = document.createElement('div');
    toast.setAttribute('data-type', type);
    toast.className = 'pointer-events-auto bg-[#0F172A] text-white text-xs font-semibold px-4 py-3 rounded-md shadow-md border-l-4 flex items-center gap-2.5 transition-all transform translate-y-2 opacity-0';

    let icon = 'info';
    if (type === 'success') {
      toast.classList.add('border-[#059669]');
      icon = 'check-circle';
    } else if (type === 'error') {
      toast.classList.add('border-[#E11D48]');
      icon = 'alert-circle';
    } else {
      toast.classList.add('border-[#D97706]');
    }

    toast.innerHTML = `
      <i data-lucide="${icon}" class="w-4 h-4 flex-shrink-0"></i>
      <span>${message}</span>
    `;

    container.appendChild(toast);
    this.refreshIcons();

    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
        toast.classList.add('translate-y-0', 'opacity-100');
      });
    } else {
      toast.classList.remove('translate-y-2', 'opacity-0');
      toast.classList.add('translate-y-0', 'opacity-100');
    }

    this._activeToastTimeout = setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => {
        if (toast.parentNode) {
          toast.remove();
        }
        this._activeToastTimeout = null;
      }, 200);
    }, 2500);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  app.init();
});

