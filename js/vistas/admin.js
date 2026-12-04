const AdminView = {
  STORAGE_KEY: 'gstcg_admin',
  PSA_MULTIPLIERS: { psa8: 1.6, psa9: 2.4, psa10: 4.5 },
  GRADE_LABELS: { raw: 'Raw', psa8: 'PSA 8', psa9: 'PSA 9', psa10: 'PSA 10', sealed: 'Sellado' },
  LOW_STOCK: 1,

  token: null,
  products: [],
  filters: { search: '', category: 'all', lowStock: false },
  panelVisible: false,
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

  isLowStock(product) {
    return (product.grados || []).some(grado => Number(grado.stock) <= this.LOW_STOCK);
  },

  filterProducts(products = this.products, filters = this.filters) {
    const texto = (filters.search || '').toLowerCase().trim();
    return products.filter(producto => {
      if (filters.category !== 'all' && producto.categoria !== filters.category) return false;
      if (filters.lowStock && !this.isLowStock(producto)) return false;
      if (texto && !`${producto.nombre} ${producto.sku}`.toLowerCase().includes(texto)) return false;
      return true;
    });
  },

  inputId(sku, grade, field) {
    return `adm-${sku}-${grade}-${field}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  },

  resumen() {
    const visibles = this.filterProducts().length;
    const ocultos = this.products.filter(producto => !producto.activo).length;
    return `${visibles} de ${this.products.length} productos · ${ocultos} ocultos`;
  },

  setStatus(texto, tipo = 'info') {
    this.mensaje = { texto, tipo };
    this.notificar();
  },

  saveToken(token) {
    this.token = token;
    try {
      if (token) sessionStorage.setItem(this.STORAGE_KEY, token);
      else sessionStorage.removeItem(this.STORAGE_KEY);
    } catch (e) { }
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
