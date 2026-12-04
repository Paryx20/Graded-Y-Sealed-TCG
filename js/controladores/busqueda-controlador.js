const BusquedaControlador = {
  enlazar: () => {
    if (SearchResultsView.currentQuery) BusquedaControlador.executeSearch(SearchResultsView.currentQuery);
  },

  mostrar: (estado) => {
    SearchResultsView.estado = estado;
    SearchResultsView.notificar();
  },

  cancelarEspera: () => {
    if (!SearchResultsView._debounceTimer) return;
    clearTimeout(SearchResultsView._debounceTimer);
    SearchResultsView._debounceTimer = null;
  },

  handleInput: (valor) => {
    BusquedaControlador.cancelarEspera();
    const consulta = (valor || '').trim();
    SearchResultsView.textoEscrito = valor || '';
    SearchResultsView.currentQuery = consulta;
    if (!consulta) {
      BusquedaControlador.mostrar('inicial');
      return;
    }
    BusquedaControlador.mostrar('cargando');
    SearchResultsView._debounceTimer = setTimeout(() => {
      SearchResultsView._debounceTimer = null;
      BusquedaControlador.updateUrl(consulta);
      BusquedaControlador.executeSearch(consulta);
    }, 400);
  },

  submitForm: () => {
    const campo = typeof document !== 'undefined' ? document.getElementById('search-view-input') : null;
    const consulta = campo ? campo.value.trim() : SearchResultsView.textoEscrito.trim();
    BusquedaControlador.cancelarEspera();
    SearchResultsView.currentQuery = consulta;
    BusquedaControlador.updateUrl(consulta);
    BusquedaControlador.executeSearch(consulta);
  },

  quickSearch: (consulta) => {
    BusquedaControlador.cancelarEspera();
    SearchResultsView.textoEscrito = consulta;
    SearchResultsView.currentQuery = consulta;
    BusquedaControlador.updateUrl(consulta);
    BusquedaControlador.executeSearch(consulta);
  },

  updateUrl: (consulta) => {
    if (typeof history === 'undefined' || typeof app === 'undefined') return;
    try { history.replaceState(null, '', app.url('search-results', consulta ? { q: consulta } : null)); } catch (e) { }
  },

  buscarEnApi: async (consulta) => {
    const todas = typeof PokemonAPI !== 'undefined' && PokemonAPI.searchCards ? await PokemonAPI.searchCards(consulta) : [];
    const cartas = (todas || []).filter(carta => carta.fuente === 'pokemontcg.io' || carta.fuente === 'tcgdex.net');
    return { cartas, fallo: (todas || []).length > 0 && cartas.length === 0 };
  },

  executeSearch: async (query) => {
    const consulta = (query || '').trim();
    if (!consulta) {
      BusquedaControlador.mostrar('inicial');
      return;
    }

    const numeroBusqueda = ++SearchResultsView._searchId;
    SearchResultsView.isLoading = true;
    BusquedaControlador.mostrar('cargando');

    let resultado = { cartas: [], fallo: false };
    try {
      resultado = await BusquedaControlador.buscarEnApi(consulta);
    } catch (err) {
      resultado = { cartas: [], fallo: true };
    }
    if (numeroBusqueda !== SearchResultsView._searchId) return;

    SearchResultsView.results = resultado.cartas;
    SearchResultsView.consultaMostrada = consulta;
    SearchResultsView.isLoading = false;
    if (resultado.fallo) BusquedaControlador.mostrar('error');
    else BusquedaControlador.mostrar(resultado.cartas.length ? 'resultados' : 'vacio');
  },

  pedirPrecio: (carta) => {
    if (carta.precioMercado || typeof PokemonAPI === 'undefined' || !PokemonAPI.fetchMarketPrice) return;
    SearchResultsView.precioCargando = true;
    PokemonAPI.fetchMarketPrice(carta).then(precio => {
      if (precio) carta.precioMercado = precio;
      SearchResultsView.precioCargando = false;
      SearchResultsView.notificar();
    });
  },

  openCard: (index, trigger) => {
    const carta = SearchResultsView.results[index];
    if (!carta) return;
    SearchResultsView.cartaAbierta = index;
    SearchResultsView.aperturas += 1;
    SearchResultsView._dialogReturnFocus = trigger || null;
    SearchResultsView.precioCargando = false;
    BusquedaControlador.pedirPrecio(carta);
    SearchResultsView.notificar();
  },

  closeCard: () => {
    if (typeof app !== 'undefined') app.closeDialog('explore-card-dialog', SearchResultsView._dialogReturnFocus);
    SearchResultsView._dialogReturnFocus = null;
  }
};

if (typeof window !== 'undefined') {
  window.BusquedaControlador = BusquedaControlador;
}
