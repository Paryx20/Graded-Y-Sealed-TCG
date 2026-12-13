const AdminView = {
  PSA_MULTIPLIERS: { psa8: 1.6, psa9: 2.4, psa10: 4.5 },
  GRADE_LABELS: { raw: 'Raw', psa8: 'PSA 8', psa9: 'PSA 9', psa10: 'PSA 10', sealed: 'Sellado' },
  CATEGORY_LABELS: { psa: 'Slab PSA', raw: 'Carta raw', sealed: 'Sellado' },
  MOVEMENT_LABELS: { VENTA: 'Venta', CANCELACION: 'Devolución por cancelación', INGRESO: 'Ingreso de mercadería', REPOSICION: 'Reposición automática' },
  ENERGIAS: ['Incoloro', 'Fuego', 'Agua', 'Planta', 'Eléctrico', 'Psíquico', 'Lucha', 'Oscuridad', 'Metal', 'Dragón', 'Hada'],
  RAREZAS: ['Común', 'Poco común', 'Rara', 'Holo Rare', 'Double Rare', 'Ultra Rare', 'Illustration Rare', 'Special Illustration Rare', 'Secret Rare', 'Promo'],
  PESTANAS: [
    { id: 'resumen', grupo: 'Inventario', titulo: 'Resumen', icono: 'LayoutDashboard', permiso: 'INVENTARIO_VER' },
    { id: 'productos', grupo: 'Inventario', titulo: 'Productos', icono: 'Package', permiso: 'INVENTARIO_VER' },
    { id: 'nuevo', grupo: 'Inventario', titulo: 'Nuevo producto', icono: 'PackagePlus', permiso: 'INVENTARIO_EDITAR' },
    { id: 'movimientos', grupo: 'Inventario', titulo: 'Movimientos', icono: 'ArrowLeftRight', permiso: 'INVENTARIO_VER' },
    { id: 'reposiciones', grupo: 'Inventario', titulo: 'Reposiciones', icono: 'Truck', permiso: 'STOCK_INGRESAR' },
    { id: 'pedidos', grupo: 'Ventas', titulo: 'Pedidos', icono: 'ShoppingBag', permiso: 'PEDIDOS_GESTIONAR' },
    { id: 'reportes', grupo: 'Análisis', titulo: 'Reportes', icono: 'TrendingUp', permiso: 'REPORTES_VER' },
    { id: 'usuarios', grupo: 'Administración', titulo: 'Usuarios', icono: 'Users', permiso: 'USUARIOS_ADMINISTRAR' },
    { id: 'auditoria', grupo: 'Administración', titulo: 'Auditoría', icono: 'ShieldCheck', permiso: 'AUDITORIA_VER' }
  ],
  PERMISOS_POR_ROL: {
    ADMIN_PRINCIPAL: ['INVENTARIO_VER', 'INVENTARIO_EDITAR', 'STOCK_INGRESAR', 'PEDIDOS_GESTIONAR', 'DATOS_CLIENTE_VER', 'REPORTES_VER', 'USUARIOS_ADMINISTRAR', 'AUDITORIA_VER'],
    ADMIN: ['INVENTARIO_VER', 'INVENTARIO_EDITAR', 'STOCK_INGRESAR', 'PEDIDOS_GESTIONAR', 'REPORTES_VER'],
    VENTAS: ['INVENTARIO_VER', 'PEDIDOS_GESTIONAR', 'DATOS_CLIENTE_VER'],
    BODEGA: ['INVENTARIO_VER', 'STOCK_INGRESAR'],
    CLIENTE_REGISTRADO: []
  },
  ROLES_DE_EMPLEADO: ['ADMIN_PRINCIPAL', 'ADMIN', 'VENTAS', 'BODEGA'],
  ROLES_ASIGNABLES: ['CLIENTE_REGISTRADO', 'VENTAS', 'BODEGA', 'ADMIN'],
  ROL_LABELS: { ADMIN_PRINCIPAL: 'Dueño', ADMIN: 'Gerente', VENTAS: 'Ventas', BODEGA: 'Bodega', CLIENTE_REGISTRADO: 'Cliente' },
  ROL_DESCRIPCIONES: {
    ADMIN_PRINCIPAL: 'Todo el panel, los usuarios, los roles y el registro de auditoría.',
    ADMIN: 'Inventario, precios, pedidos y reportes. Ve los datos del cliente enmascarados.',
    VENTAS: 'Pedidos y datos de entrega de cada pedido (cada consulta queda registrada).',
    BODEGA: 'Inventario de solo lectura, ingresos de mercadería y reposiciones.',
    CLIENTE_REGISTRADO: 'Compra en la tienda; no entra al panel.'
  },
  ACCION_LABELS: {
    ROL_CAMBIADO: 'Cambio de rol',
    DATOS_CLIENTE_VISTOS: 'Datos de entrega consultados',
    PRECIO_CAMBIADO: 'Cambio de precio',
    PRODUCTO_CREADO: 'Producto creado',
    PRODUCTO_EDITADO: 'Producto editado',
    PRODUCTO_ELIMINADO: 'Producto eliminado',
    PRODUCTO_OCULTO: 'Producto ocultado',
    PRODUCTO_VISIBLE: 'Producto visible',
    INGRESO_STOCK: 'Ingreso de mercadería',
    PEDIDO_AVANZADO: 'Pedido avanzado',
    PEDIDO_CANCELADO: 'Pedido cancelado por la tienda',
    LOGIN_BLOQUEADO: 'Cuenta bloqueada por intentos fallidos',
    PASSWORD_RESTABLECIDA: 'Contraseña restablecida',
    DATOS_EXPORTADOS: 'El cliente descargó sus datos',
    CUENTA_ELIMINADA: 'El cliente eliminó su cuenta',
    ETL_EJECUTADO: 'ETL del Data Warehouse'
  },
  PASO_LABELS: { '-1': 'Pago rechazado', 0: 'Cancelado', 1: 'En preparación', 2: 'En camino', 3: 'En reparto', 4: 'Entregado' },
  CATEGORIA_REPORTE: { psa: 'Slabs PSA', raw: 'Cartas raw', sealed: 'Sellados', Total: 'Total' },
  ENTREGA_LABELS: { pickup: 'Retiro en tienda', quito: 'Envío en Quito', courier: 'Courier nacional', Todas: 'Todas' },
  LOW_STOCK: 1,
  PAGE_SIZE: 20,

  token: null,
  products: [],
  sets: [],
  movimientos: [],
  reposiciones: [],
  filtroMovimientos: '',
  reportes: null,
  estadoBd: null,
  cargandoReportes: false,
  midiendo: false,
  usuarios: [],
  busquedaUsuarios: '',
  pedidos: [],
  filtroPedidos: 'activos',
  entrega: null,
  auditoria: [],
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

  usuarioActual() {
    return typeof Store !== 'undefined' && Store.data ? Store.data.currentUser : null;
  },

  esAdminPrincipal() {
    const usuario = this.usuarioActual();
    return !!(usuario && usuario.rol === 'ADMIN_PRINCIPAL');
  },

  permisos(usuario = this.usuarioActual()) {
    if (!usuario) return [];
    if (Array.isArray(usuario.permisos) && usuario.permisos.length) return usuario.permisos;
    return this.PERMISOS_POR_ROL[usuario.rol] || [];
  },

  puede(permiso, usuario = this.usuarioActual()) {
    return this.permisos(usuario).includes(permiso);
  },

  pestanasVisibles() {
    return this.PESTANAS.filter(pestana => this.puede(pestana.permiso));
  },

  gruposDePestanas() {
    return this.pestanasVisibles().reduce((grupos, pestana) => {
      const grupo = grupos.find(g => g.titulo === pestana.grupo);
      if (grupo) grupo.pestanas.push(pestana);
      else grupos.push({ titulo: pestana.grupo, pestanas: [pestana] });
      return grupos;
    }, []);
  },

  pestanaInicial() {
    const visibles = this.pestanasVisibles();
    return visibles.length ? visibles[0].id : 'resumen';
  },

  pedidoActivo(pedido) {
    return [1, 2, 3].includes(Number(pedido.paso));
  },

  filtrarPedidos(pedidos = this.pedidos, filtro = this.filtroPedidos) {
    if (filtro === 'activos') return pedidos.filter(pedido => this.pedidoActivo(pedido));
    if (filtro === 'cerrados') return pedidos.filter(pedido => !this.pedidoActivo(pedido));
    return pedidos;
  },

  siguientePaso(pedido) {
    const paso = Number(pedido.paso);
    if (![1, 2, 3].includes(paso)) return null;
    const retiro = pedido.metodo_entrega === 'pickup';
    const textos = { 2: retiro ? 'Marcar listo para retiro' : 'Marcar enviado', 3: retiro ? 'Confirmar listo para retiro' : 'Marcar en reparto', 4: retiro ? 'Marcar retirado' : 'Marcar entregado' };
    return textos[paso + 1];
  },

  sePuedeCancelar(pedido) {
    return [1, 2].includes(Number(pedido.paso));
  },

  detalleDeAuditoria(registro) {
    const detalle = registro.detalle || {};
    if (registro.accion === 'ROL_CAMBIADO') return `${this.ROL_LABELS[detalle.antes] || detalle.antes} → ${this.ROL_LABELS[detalle.despues] || detalle.despues}`;
    if (registro.accion === 'PRECIO_CAMBIADO') return `${this.formatoPrecio(detalle.antes)} → ${this.formatoPrecio(detalle.despues)}`;
    if (registro.accion === 'INGRESO_STOCK') return `+${detalle.cantidad} unidades (stock ${detalle.stock})`;
    if (registro.accion === 'PEDIDO_AVANZADO') return detalle.estado || '';
    if (registro.accion === 'DATOS_CLIENTE_VISTOS') return detalle.motivo || '';
    if (registro.accion === 'LOGIN_BLOQUEADO') return `Bloqueada ${detalle.minutos || 15} minutos`;
    return '';
  },

  nombreMes(fecha) {
    const [anio, mes] = String(fecha || '').split('-');
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return mes ? `${meses[Number(mes) - 1]} ${anio}` : '';
  },

  barrasDeVentas(ventas = (this.reportes && this.reportes.ventas_mes) || []) {
    const maximo = Math.max(0, ...ventas.map(venta => Number(venta.ingresos) || 0));
    return ventas.map(venta => ({
      ...venta,
      etiqueta: this.nombreMes(venta.mes),
      porcentaje: maximo ? Math.max(2, Math.round((Number(venta.ingresos) / maximo) * 100)) : 0
    }));
  },

  aceleracion(pruebas = (this.estadoBd && this.estadoBd.paralelismo && this.estadoBd.paralelismo.pruebas) || []) {
    const porConsulta = {};
    pruebas.forEach(prueba => {
      porConsulta[prueba.consulta] = porConsulta[prueba.consulta] || { consulta: prueba.consulta };
      porConsulta[prueba.consulta][Number(prueba.workers_pedidos) === 0 ? 'serial' : 'paralelo'] = prueba;
    });
    return Object.values(porConsulta).map(fila => ({
      ...fila,
      veces: fila.serial && fila.paralelo && Number(fila.paralelo.milisegundos) > 0
        ? Math.round((Number(fila.serial.milisegundos) / Number(fila.paralelo.milisegundos)) * 10) / 10
        : null
    }));
  },

  formatoNumero(valor) {
    return Number(valor || 0).toLocaleString('en-US');
  },

  filtrarUsuarios(usuarios = this.usuarios, texto = this.busquedaUsuarios) {
    const buscado = String(texto || '').toLowerCase().trim();
    if (!buscado) return usuarios;
    return usuarios.filter(usuario => `${usuario.nombre} ${usuario.email}`.toLowerCase().includes(buscado));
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
