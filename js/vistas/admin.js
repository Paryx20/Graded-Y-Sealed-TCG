const AdminView = {
  PSA_MULTIPLIERS: { psa8: 1.6, psa9: 2.4, psa10: 4.5 },
  GRADE_LABELS: { raw: 'Raw', psa8: 'PSA 8', psa9: 'PSA 9', psa10: 'PSA 10', sealed: 'Sellado' },
  CATEGORY_LABELS: { psa: 'Slab PSA', raw: 'Carta raw', sealed: 'Sellado' },
  MOVEMENT_LABELS: { VENTA: 'Venta', CANCELACION: 'Devolución por cancelación', INGRESO: 'Ingreso de mercadería', REPOSICION: 'Reposición automática' },
  ENERGIAS: ['Incoloro', 'Fuego', 'Agua', 'Planta', 'Eléctrico', 'Psíquico', 'Lucha', 'Oscuridad', 'Metal', 'Dragón', 'Hada'],
  RAREZAS: ['Común', 'Poco común', 'Rara', 'Holo Rare', 'Double Rare', 'Ultra Rare', 'Illustration Rare', 'Special Illustration Rare', 'Secret Rare', 'Promo'],
  PESTANAS: [
    { id: 'resumen', titulo: 'Resumen', icono: 'LayoutDashboard' },
    { id: 'productos', titulo: 'Productos', icono: 'Package' },
    { id: 'nuevo', titulo: 'Nuevo producto', icono: 'PackagePlus' },
    { id: 'movimientos', titulo: 'Movimientos de stock', icono: 'ArrowLeftRight' },
    { id: 'reposiciones', titulo: 'Reposiciones', icono: 'Truck' }
  ],
  LOW_STOCK: 1,
  PAGE_SIZE: 20,

  token: null,
  products: [],
  sets: [],
  movimientos: [],
  reposiciones: [],
  filtroMovimientos: '',
  filters: { search: '', category: 'all', lowStock: false, estado: 'all' },
  pagina: 1,
  pestana: 'resumen',
  dialogo: null,
  panelVisible: false,
  cargando: false,
  errorAcceso: '',
  mensaje: { texto: '', tipo: 'info' },

  version: 0,
  oyentes: new Set(),

  suscribir(avisar) {
    this.oyentes.add(avisar);
    return () => this.oyentes.delete(avisar);
  },

  notificar() {
    this.version += 1;
    this.oyentes.forEach(avisar => avisar());
  },

  render() {
    return '<div id="raiz-admin" class="flex-1 flex flex-col"></div>';
  },

  afterRender() {
    if (typeof montar === 'function' && typeof PanelInventario !== 'undefined') montar(PanelInventario, 'raiz-admin');
  },

  validateGrade(price, stock) {
    const precio = Number(price);
    if (price === '' || price === null || !Number.isFinite(precio) || precio <= 0) return 'El precio debe ser mayor que 0.';
    const unidades = Number(stock);
    if (stock === '' || stock === null || !Number.isInteger(unidades) || unidades < 0) return 'El stock debe ser un número entero mayor o igual a 0.';
    return null;
  },

  psaFromRaw(raw) {
    const precioRaw = Number(raw);
    if (!Number.isFinite(precioRaw) || precioRaw <= 0) return null;
    const precios = {};
    Object.entries(this.PSA_MULTIPLIERS).forEach(([grado, multiplicador]) => {
      precios[grado] = Math.round(precioRaw * multiplicador * 100) / 100;
    });
    return precios;
  },

  minimoDe(grado) {
    return grado.stock_minimo !== undefined && grado.stock_minimo !== null ? Number(grado.stock_minimo) : this.LOW_STOCK;
  },

  gradoBajo(grado) {
    return Number(grado.stock) <= this.minimoDe(grado);
  },

  isLowStock(product) {
    return (product.grados || []).some(grado => this.gradoBajo(grado));
  },

  estaAgotado(product) {
    const grados = product.grados || [];
    return grados.length > 0 && grados.every(grado => Number(grado.stock) <= 0);
  },

  tieneReposicion(product) {
    return (product.grados || []).some(grado => Number(grado.en_camino) > 0);
  },

  cumpleEstado(producto, estado) {
    const reglas = {
      all: () => true,
      activos: () => producto.activo,
      ocultos: () => !producto.activo,
      bajo: () => this.isLowStock(producto),
      agotado: () => this.estaAgotado(producto),
      camino: () => this.tieneReposicion(producto)
    };
    return (reglas[estado] || reglas.all)();
  },

  filterProducts(products = this.products, filters = this.filters) {
    const texto = (filters.search || '').toLowerCase().trim();
    return products.filter(producto => {
      if (filters.category !== 'all' && producto.categoria !== filters.category) return false;
      if (filters.lowStock && !this.isLowStock(producto)) return false;
      if (!this.cumpleEstado(producto, filters.estado || 'all')) return false;
      if (texto && !`${producto.nombre} ${producto.sku} ${producto.set || ''}`.toLowerCase().includes(texto)) return false;
      return true;
    });
  },

  totalPaginas(lista = this.filterProducts()) {
    return Math.max(1, Math.ceil(lista.length / this.PAGE_SIZE));
  },

  paginaActual(lista = this.filterProducts()) {
    const pagina = Math.min(Math.max(1, this.pagina), this.totalPaginas(lista));
    return lista.slice((pagina - 1) * this.PAGE_SIZE, pagina * this.PAGE_SIZE);
  },

  inputId(sku, grade, field) {
    return `adm-${sku}-${grade}-${field}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  },

  resumen() {
    const visibles = this.filterProducts().length;
    const ocultos = this.products.filter(producto => !producto.activo).length;
    return `${visibles} de ${this.products.length} productos · ${ocultos} ocultos`;
  },

  metricas() {
    const activos = this.products.filter(producto => producto.activo);
    const grados = activos.flatMap(producto => producto.grados || []);
    const unidades = grados.reduce((total, grado) => total + Number(grado.stock || 0), 0);
    const valor = grados.reduce((total, grado) => total + Number(grado.stock || 0) * Number(grado.precio || 0), 0);
    return {
      activos: activos.length,
      ocultos: this.products.length - activos.length,
      unidades,
      valor: Math.round(valor * 100) / 100,
      stockBajo: activos.filter(producto => this.isLowStock(producto)).length,
      agotados: activos.filter(producto => this.estaAgotado(producto)).length,
      enCamino: this.products.filter(producto => this.tieneReposicion(producto)).length
    };
  },

  productosConAlerta() {
    return this.products
      .filter(producto => producto.activo && this.isLowStock(producto))
      .slice(0, 8);
  },

  producto(sku) {
    return this.products.find(item => item.sku === sku) || null;
  },

  formatoPrecio(valor) {
    return `$${Number(valor || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  },

  formatoFecha(valor) {
    if (!valor) return '';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    return fecha.toLocaleString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  },

  cuentaRegresiva(fechaLlegada, ahora = Date.now()) {
    const segundos = Math.max(0, Math.round((Date.parse(fechaLlegada) - ahora) / 1000));
    const minutos = Math.floor(segundos / 60);
    return `${minutos}:${String(segundos % 60).padStart(2, '0')}`;
  },

  setStatus(texto, tipo = 'info') {
    this.mensaje = { texto, tipo };
    this.notificar();
  },

  saveToken(token) {
    this.token = token;
  },

  showPanel(visible) {
    this.panelVisible = visible;
    this.notificar();
  },

  handleAuthError(err) {
    if (!err || (err.code !== 'NO_AUTORIZADO' && err.code !== 'SESION_INVALIDA')) return false;
    this.saveToken(null);
    this.products = [];
    this.errorAcceso = 'Acceso no autorizado.';
    this.showPanel(false);
    return true;
  }
};

if (typeof window !== 'undefined') {
  window.AdminView = AdminView;
}
