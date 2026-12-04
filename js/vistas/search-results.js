const SearchResultsView = {
  currentQuery: '',
  textoEscrito: '',
  consultaMostrada: '',
  estado: 'inicial',
  isLoading: false,
  results: [],
  expansion: '',
  expansiones: [],
  cartaAbierta: null,
  aperturas: 0,
  precioCargando: false,
  _debounceTimer: null,
  _searchId: 0,
  _dialogReturnFocus: null,
  _raiz: null,

  version: 0,
  oyentes: new Set(),

  IMAGEN_RESPALDO: 'assets/img/cards/card-back.png',
  BUSQUEDAS_SUGERIDAS: ['Charizard', 'Umbreon', 'Lugia', 'Pikachu', 'Mewtwo'],
  SOURCE_LABELS: {
    'pokemontcg.io': 'Pokémon TCG API',
    'tcgdex.net': 'TCGdex'
  },

  suscribir(avisar) {
    this.oyentes.add(avisar);
    return () => this.oyentes.delete(avisar);
  },

  notificar() {
    this.version += 1;
    this.oyentes.forEach(avisar => avisar());
  },

  render(initialQuery = '') {
    this.currentQuery = (initialQuery || '').trim();
    this.textoEscrito = this.currentQuery;
    this.estado = this.currentQuery ? 'cargando' : 'inicial';
    if (typeof document !== 'undefined') {
      document.title = this.currentQuery
        ? `Explorar cartas: ${this.currentQuery} | Graded & Sealed TCG`
        : 'Explorar cartas | Graded & Sealed TCG';
    }
    return '<div id="raiz-busqueda"></div>';
  },

  afterRender() {
    if (this._raiz) this._raiz.unmount();
    this._raiz = typeof montar === 'function' && typeof ExplorarCartas === 'function'
      ? montar(ExplorarCartas, 'raiz-busqueda')
      : null;
  },

  expansionElegida() {
    return this.expansiones.find(expansion => expansion.id === this.expansion) || null;
  },

  cartaSeleccionada() {
    return this.cartaAbierta === null ? null : this.results[this.cartaAbierta] || null;
  },

  findStoreMatch(card) {
    if (typeof PRODUCTS === 'undefined' || !card) return null;
    const normalizar = texto => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const nombre = normalizar(card.nombre);
    if (!nombre) return null;
    const numeroApi = this.cardNumber(card).replace(/^0+/, '');
    const enStock = producto => typeof CatalogView === 'undefined' || !CatalogView.matchesCategory || CatalogView.matchesCategory(producto, 'all');
    const esSellado = producto => typeof CatalogView !== 'undefined' && CatalogView.isSealedItem && CatalogView.isSealedItem(producto);
    return PRODUCTS.find(producto => {
      if (esSellado(producto) || !enStock(producto)) return false;
      const nombreTienda = normalizar(producto.nombre);
      if (nombreTienda !== nombre && !nombreTienda.startsWith(nombre + ' ')) return false;
      const numeroTienda = ((producto.nombre || '').match(/#\s*0*(\d+)/) || [])[1];
      if (numeroTienda && numeroApi) return numeroTienda === numeroApi;
      return this.hasRealSet(card) && Boolean(producto.set) && normalizar(producto.set).includes(normalizar(card.set).split(' ')[0]);
    }) || null;
  },

  hasRealSet(card) {
    return Boolean(card && card.set && !/^(TCG Set|Expansion)$/i.test(card.set));
  },

  setLabel(card) {
    if (this.hasRealSet(card)) return card.set;
    const partes = String(card.id || '').match(/^(.+)-[A-Za-z0-9]+$/);
    return partes ? `Set ${partes[1].toUpperCase()}` : 'Set desconocido';
  },

  cardNumber(card) {
    const partes = String(card.id || '').match(/-([A-Za-z0-9]+)$/);
    return partes ? partes[1] : '';
  },

  largeImage(card) {
    const imagen = card.imagen || '';
    if (/images\.pokemontcg\.io\/.+\/\w+\.png$/.test(imagen) && !/_hires\.png$/.test(imagen)) return imagen.replace(/\.png$/, '_hires.png');
    return imagen;
  },

  fuentes(cartas) {
    return [...new Set(cartas.map(carta => this.SOURCE_LABELS[carta.fuente] || carta.fuente))].join(' y ');
  },

  consultaSegura(consulta) {
    return String(consulta || '').replace(/on\w+\s*=/gi, '');
  },

  formatMarket(precio) {
    if (!precio || !(Number(precio.valor) > 0)) return '';
    const simbolo = precio.moneda === 'EUR' ? '€' : '$';
    return `${simbolo}${Number(precio.valor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
};

if (typeof window !== 'undefined') {
  window.SearchResultsView = SearchResultsView;
}
