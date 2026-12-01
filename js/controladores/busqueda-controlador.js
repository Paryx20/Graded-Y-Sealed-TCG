/**
 * Controlador de pages/busqueda.html
 * Explorar cartas: escribir, buscar en la API y abrir/cerrar el detalle.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (SearchResultsView, js/vistas/search-results.js) que se vuelva a dibujar.
 */
const BusquedaControlador = {
  // Lo llama app.renderCurrentView() después de dibujar la vista
  enlazar: () => {
    const input = document.getElementById('search-view-input');
    if (input && SearchResultsView.currentQuery) BusquedaControlador.executeSearch(SearchResultsView.currentQuery);
    const dialog = document.getElementById('explore-card-dialog');
    if (dialog && typeof dialog.addEventListener === 'function') {
      dialog.addEventListener('click', (e) => { if (e.target === dialog) BusquedaControlador.closeCard(); });
    }
  },

  // Espera 400 ms desde la última tecla antes de consultar la API
  handleInput: (val) => {
    if (SearchResultsView._debounceTimer) {
      clearTimeout(SearchResultsView._debounceTimer);
      SearchResultsView._debounceTimer = null;
    }
    const q = (val || '').trim();
    SearchResultsView.currentQuery = q;
    const container = document.getElementById('search-results-container');
    if (!q) {
      if (container) container.innerHTML = SearchResultsView.renderInitialPrompt();
      app.refreshIcons();
      return;
    }
    if (container && !SearchResultsView.isLoading) container.innerHTML = SearchResultsView.renderLoadingSkeleton();
    SearchResultsView._debounceTimer = setTimeout(() => {
      SearchResultsView._debounceTimer = null;
      BusquedaControlador.updateUrl(q);
      BusquedaControlador.executeSearch(q);
    }, 400);
  },

  submitForm: () => {
    const input = document.getElementById('search-view-input');
    const q = input ? input.value.trim() : SearchResultsView.currentQuery;
    if (SearchResultsView._debounceTimer) { clearTimeout(SearchResultsView._debounceTimer); SearchResultsView._debounceTimer = null; }
    SearchResultsView.currentQuery = q;
    BusquedaControlador.updateUrl(q);
    BusquedaControlador.executeSearch(q);
  },

  quickSearch: (q) => {
    const input = document.getElementById('search-view-input');
    if (input) input.value = q;
    SearchResultsView.currentQuery = q;
    BusquedaControlador.updateUrl(q);
    BusquedaControlador.executeSearch(q);
  },

  updateUrl: (q) => {
    if (typeof history === 'undefined' || typeof app === 'undefined') return;
    try { history.replaceState(null, '', app.url('search-results', q ? { q } : null)); } catch (e) { /* sin historial */ }
  },

  executeSearch: async (query) => {
    const q = (query || '').trim();
    const container = document.getElementById('search-results-container');
    if (!container) return;

    if (!q) {
      container.innerHTML = SearchResultsView.renderInitialPrompt();
      app.refreshIcons();
      return;
    }

    const searchId = ++SearchResultsView._searchId;
    SearchResultsView.isLoading = true;
    container.innerHTML = SearchResultsView.renderLoadingSkeleton();
    app.refreshIcons();

    let items = [];
    let failed = false;
    try {
      const all = (typeof PokemonAPI !== 'undefined' && PokemonAPI.searchCards) ? await PokemonAPI.searchCards(q) : [];
      // El respaldo local de PokemonAPI no se mezcla aquí: si las dos APIs fallan es un error de conexión
      items = (all || []).filter(c => c.fuente === 'pokemontcg.io' || c.fuente === 'tcgdex.net');
      failed = (all || []).length > 0 && items.length === 0;
    } catch (err) {
      failed = true;
    }
    if (searchId !== SearchResultsView._searchId) return; // llegó una búsqueda más reciente

    SearchResultsView.results = items;
    SearchResultsView.isLoading = false;
    container.innerHTML = failed
      ? SearchResultsView.renderErrorState(q)
      : items.length ? SearchResultsView.renderResultsGrid(items, q) : SearchResultsView.renderZeroState(q);
    app.refreshIcons();
  },

  openCard: (index, trigger) => {
    const card = SearchResultsView.results[index];
    const dialog = document.getElementById('explore-card-dialog');
    const body = document.getElementById('explore-card-dialog-body');
    if (!card || !dialog || !body) return;
    const match = SearchResultsView.findStoreMatch(card);
    const number = SearchResultsView.cardNumber(card);
    body.innerHTML = `
      <div class="flex items-start justify-between gap-3 p-4 border-b border-slate-200">
        <h2 id="explore-card-title" class="text-lg font-semibold text-[#0F172A]">${SearchResultsView._escapeHtml(card.nombre)}</h2>
        <button type="button" onclick="BusquedaControlador.closeCard()" class="icon-btn" aria-label="Cerrar">
          <i data-lucide="x" class="w-5 h-5" aria-hidden="true"></i>
        </button>
      </div>
      <div class="p-4 grid sm:grid-cols-2 gap-5">
        <img src="${SearchResultsView._escapeHtml(SearchResultsView.largeImage(card))}" alt="Carta ${SearchResultsView._escapeHtml(card.nombre)} de ${SearchResultsView._escapeHtml(SearchResultsView.setLabel(card))}"
          width="300" height="418" class="w-full max-w-[300px] mx-auto h-auto rounded-md"
          onerror="this.onerror=null; this.src='${SearchResultsView._escapeHtml(card.imagen)}'" />
        <div class="text-sm">
          <dl class="divide-y divide-slate-100">
            <div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Set</dt><dd class="font-medium text-right">${SearchResultsView._escapeHtml(SearchResultsView.setLabel(card))}</dd></div>
            ${number ? `<div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Número</dt><dd class="font-medium">#${SearchResultsView._escapeHtml(number)}</dd></div>` : ''}
            <div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Rareza</dt><dd class="font-medium text-right">${SearchResultsView._escapeHtml(card.rareza)}</dd></div>
            ${card.tipo ? `<div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Tipo</dt><dd class="font-medium">${SearchResultsView._escapeHtml(card.tipo)}</dd></div>` : ''}
            <div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Precio de mercado</dt><dd id="explore-card-price" class="font-bold text-[#0F172A] text-right">${card.precioMercado ? `${SearchResultsView.formatMarket(card.precioMercado)}<span class="block text-xs font-normal text-slate-600">Referencia de ${SearchResultsView._escapeHtml(card.precioMercado.fuente)}${card.precioMercado.fecha ? ` · ${SearchResultsView._escapeHtml(card.precioMercado.fecha)}` : ''}</span>` : '<span class="font-normal text-slate-600">No disponible</span>'}</dd></div>
            <div class="py-2 flex justify-between gap-3"><dt class="text-slate-600">Fuente</dt><dd class="font-medium">${SearchResultsView._escapeHtml(SearchResultsView.SOURCE_LABELS[card.fuente] || card.fuente)}</dd></div>
          </dl>
          ${match
            ? `<a href="${app.url('pdp', { id: match.id })}" class="mt-5 w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold rounded-md">
                 <i data-lucide="store" class="w-4 h-4" aria-hidden="true"></i> Ver en la tienda
               </a>`
            : `<p class="mt-5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3">Esta carta no está en nuestro inventario.</p>`}
        </div>
      </div>
    `;
    SearchResultsView._dialogReturnFocus = trigger || null;
    // El botón que abrió el diálogo recibe el foco al cerrarlo (también con Esc)
    if (trigger && trigger.focus) trigger.focus();
    app.openDialog('explore-card-dialog');
    // Si la API del listado no trajo precio, se consulta el detalle de la carta
    if (!card.precioMercado && typeof PokemonAPI !== 'undefined' && PokemonAPI.fetchMarketPrice) {
      const cell = document.getElementById('explore-card-price');
      if (cell) cell.innerHTML = '<span class="font-normal text-slate-600">Consultando…</span>';
      PokemonAPI.fetchMarketPrice(card).then(price => {
        const target = document.getElementById('explore-card-price');
        if (!target) return;
        if (price) card.precioMercado = price;
        target.innerHTML = price
          ? `${SearchResultsView.formatMarket(price)}<span class="block text-xs font-normal text-slate-600">Referencia de ${SearchResultsView._escapeHtml(price.fuente)}${price.fecha ? ` · ${SearchResultsView._escapeHtml(price.fecha)}` : ''}</span>`
          : '<span class="font-normal text-slate-600">No disponible</span>';
      });
    }
  },

  closeCard: () => {
    const dialog = document.getElementById('explore-card-dialog');
    if (!dialog) return;
    app.closeDialog('explore-card-dialog', SearchResultsView._dialogReturnFocus);
    SearchResultsView._dialogReturnFocus = null;
  }
};

if (typeof window !== 'undefined') {
  window.BusquedaControlador = BusquedaControlador;
}
