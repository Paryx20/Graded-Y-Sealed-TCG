/**
 * Controlador de pages/catalogo.html
 * Catálogo: filtros, orden, paginación y "añadir rápido".
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (CatalogView, js/vistas/catalog.js) que se vuelva a dibujar.
 */
const CatalogoControlador = {
  goToPage: (n) => {
    Store.data.catalogFilters.page = n;
    if (typeof history !== 'undefined' && history.replaceState) {
      history.replaceState(null, '', app.url('catalog', CatalogView.currentParams({ page: Store.data.catalogFilters.page })));
    }
    CatalogView.refreshGridOnly();
    const heading = document.getElementById('catalog-results-heading');
    if (heading) {
      heading.scrollIntoView({ block: 'start', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      heading.focus({ preventScroll: true });
    }
  },

  quickAdd: (productId) => {
    const card = PRODUCTS.find(p => p.id === productId);
    if (!card) return;
    const { grade, price } = CatalogView.getQuickAddOption(card);
    const label = grade === 'sealed'
      ? 'Sellado de Fábrica (Caja Intacta)'
      : (typeof PDPView !== 'undefined' && PDPView.getConditionFullTitle ? PDPView.getConditionFullTitle(grade) : CatalogView.GRADE_LABELS[grade]);
    const image = (grade === 'sealed' && card.galeria_sellada && card.galeria_sellada.frontal) || card.imagenLocal;
    app.addToCart(`${card.id}-${grade}`, card.nombre, label, price, image, card.imagenFallbackUrl, 1);
  },

  updateFilter: (key, value) => {
    Store.data.catalogFilters[key] = value;
    Store.data.catalogFilters.page = 1;
    if (typeof history !== 'undefined' && history.replaceState && ['category', 'set', 'era'].includes(key)) {
      history.replaceState(null, '', app.url('catalog', CatalogView.currentParams()));
    }
    CatalogView.refreshGridOnly();
  },

  updatePriceRange: () => {
    const minEl = document.getElementById('cat-min-price');
    const maxEl = document.getElementById('cat-max-price');
    Store.data.catalogFilters.minPrice = minEl ? minEl.value : '';
    Store.data.catalogFilters.maxPrice = maxEl ? maxEl.value : '';
    Store.data.catalogFilters.page = 1;
    CatalogView.refreshGridOnly();
  },

  resetFilters: () => {
    Store.data.catalogFilters = {
      category: 'all',
      era: 'all',
      edition: 'all',
      type: 'all',
      minPrice: '',
      maxPrice: '',
      sortBy: 'featured',
      searchQuery: '',
      onlyFavorites: false,
      set: 'all',
      page: 1
    };
    const searchInput = document.getElementById('global-search');
    if (searchInput) searchInput.value = '';
    history.replaceState(null, '', app.url('catalog'));
    app.renderCurrentView();
    app.showToast('Filtros del catálogo restablecidos.', 'info');
  },

  toggleMobileFilters: () => {
    CatalogView.mobileFiltersOpen = !CatalogView.mobileFiltersOpen;
    const sidebar = document.getElementById('catalog-sidebar-filters');
    if (sidebar) {
      sidebar.classList.toggle('hidden', !CatalogView.mobileFiltersOpen);
      sidebar.classList.toggle('block', CatalogView.mobileFiltersOpen);
    }
    const toggle = document.querySelector('[aria-controls="catalog-sidebar-filters"]');
    if (toggle) toggle.setAttribute('aria-expanded', CatalogView.mobileFiltersOpen ? 'true' : 'false');

    // Al abrir, el foco entra al panel; al cerrar (también con Esc) vuelve al botón "Filtros"
    if (CatalogView.mobileFiltersOpen) {
      const first = sidebar && app.getFocusable(sidebar)[0];
      if (first) first.focus();
    } else if (toggle && typeof toggle.focus === 'function') {
      toggle.focus();
    }
  }
};

if (typeof window !== 'undefined') {
  window.CatalogoControlador = CatalogoControlador;
}
