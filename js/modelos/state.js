const Store = {
  data: {
    currentView: 'home',
    currentUser: null,
    users: [],
    cart: [],
    lastDeletedItem: null,
    pendingDeleteItemId: null,
    orders: [],
    activeTrackingOrderId: null,
    deliveryMethod: '',
    volverA: '',
    shippingFee: 0,
    currentPdpProduct: PRODUCTS[0],
    pdpSelectedCondition: 'psa10',
    pdpQuantity: 1,
    pdpInspectorMode: 'front',
    catalogFilters: {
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
    },
    favorites: [],
    profileActiveTab: 'personal',
    apiCardsCache: {}
  },

  init() {
    try {
      const savedUser = localStorage.getItem('gstcg_user');
      if (savedUser) this.data.currentUser = JSON.parse(savedUser);
      if (this.data.currentUser && !this.data.currentUser.token) {
        this.data.currentUser = null;
        localStorage.removeItem('gstcg_user');
        localStorage.removeItem('gstcg_orders');
        localStorage.removeItem('gstcg_last_order');
      }

      const savedUsers = localStorage.getItem('gstcg_users');
      if (savedUsers) this.data.users = JSON.parse(savedUsers);

      const savedDelivery = sessionStorage.getItem('gstcg_delivery');
      if (savedDelivery) this.data.deliveryMethod = savedDelivery;

      const savedPaymentError = sessionStorage.getItem('gstcg_payment_error');
      if (savedPaymentError) this.data.lastPaymentError = JSON.parse(savedPaymentError);

      const savedCart = localStorage.getItem('gstcg_cart');
      if (savedCart) this.data.cart = JSON.parse(savedCart);

      const savedFavorites = localStorage.getItem('gstcg_favorites');
      if (savedFavorites) this.data.favorites = JSON.parse(savedFavorites);

      const savedOrders = localStorage.getItem('gstcg_orders');
      if (savedOrders) {
        this.data.orders = JSON.parse(savedOrders);
      } else {
        const legacyOrder = localStorage.getItem('gstcg_last_order');
        if (legacyOrder) {
          const parsedLegacy = JSON.parse(legacyOrder);
          this.data.orders = [parsedLegacy];
          this.saveOrders();
        }
      }

      const savedApiCards = localStorage.getItem('gstcg_api_cards_cache');
      if (savedApiCards) {
        this.data.apiCardsCache = Object.assign({}, JSON.parse(savedApiCards), this.data.apiCardsCache || {});
      }

      if (this.data.orders.length > 0 && !this.data.activeTrackingOrderId) {
        this.data.activeTrackingOrderId = this.data.orders[0].orderId;
      }

      this.refreshCartImages();
    } catch (e) {}
  },

  refreshCartImages() {
    const cardBack = 'assets/img/cards/card-back.png';
    this.data.cart.forEach(item => {
      const product = this.getProduct(this.parseCartItemId(item.id).sku) || this.getProduct(item.id);
      if (product) {
        const sealed = product.tipo_discriminador === 'PRODUCTO_SELLADO';
        item.imageLocal = (sealed && product.galeria_sellada && product.galeria_sellada.frontal) || product.imagenLocal;
        item.imageFallback = product.imagenFallbackUrl || cardBack;
      } else if (/^img\//.test(item.imageLocal || '')) {
        item.imageLocal = cardBack;
        item.imageFallback = cardBack;
      }
    });
  },

  saveDelivery() {
    try {
      sessionStorage.setItem('gstcg_delivery', this.data.deliveryMethod);
    } catch (e) {}
  },

  savePaymentError() {
    try {
      sessionStorage.setItem('gstcg_payment_error', JSON.stringify(this.data.lastPaymentError));
    } catch (e) {}
  },

  saveCart() {
    try {
      localStorage.setItem('gstcg_cart', JSON.stringify(this.data.cart));
    } catch (e) {}
  },

  saveFavorites() {
    try {
      localStorage.setItem('gstcg_favorites', JSON.stringify(this.data.favorites));
    } catch (e) {}
  },

  isFavorite(productId) {
    return (this.data.favorites || []).includes(productId);
  },

  toggleFavorite(productId) {
    if (!Array.isArray(this.data.favorites)) this.data.favorites = [];
    const idx = this.data.favorites.indexOf(productId);
    if (idx === -1) this.data.favorites.push(productId);
    else this.data.favorites.splice(idx, 1);
    this.saveFavorites();
    return idx === -1;
  },

  saveUserSession() {
    try {
      if (this.data.currentUser) {
        localStorage.setItem('gstcg_user', JSON.stringify(this.data.currentUser));
      } else {
        localStorage.removeItem('gstcg_user');
      }
      localStorage.setItem('gstcg_users', JSON.stringify(this.data.users));
    } catch (e) {}
  },

  saveOrders() {
    try {
      localStorage.setItem('gstcg_orders', JSON.stringify(this.data.orders));
      if (this.data.orders.length > 0) {
        localStorage.setItem('gstcg_last_order', JSON.stringify(this.data.orders[0]));
      }
    } catch (e) {}
  },

  addOrder(orderObj) {
    this.data.orders.unshift(orderObj);
    this.data.activeTrackingOrderId = orderObj.orderId;
    this.saveOrders();
  },

  getOrderById(orderId) {
    const orders = this.data.orders || [];
    if (!orderId) return orders[0] || null;
    return orders.find(o => o.orderId === orderId) || null;
  },

  async syncOrdersFromServer() {
    const user = this.data.currentUser;
    if (!user || !user.token || typeof SupabaseAPI === 'undefined') return;
    try {
      const remote = await SupabaseAPI.listOrders(user.token);
      this.data.orders = remote;
      if (!this.getOrderById(this.data.activeTrackingOrderId)) {
        this.data.activeTrackingOrderId = remote.length ? remote[0].orderId : null;
      }
      this.saveOrders();
    } catch (err) {
      if (err.code === 'SESION_INVALIDA') {
        this.data.currentUser = null;
        this.data.orders = [];
        this.saveUserSession();
        this.saveOrders();
        if (typeof app !== 'undefined') {
          app.updateNavbarUserUI();
          app.showToast('Tu sesión expiró. Vuelve a iniciar sesión.', 'info');
        }
        return;
      }
      console.warn('[Store] No se pudo sincronizar el historial de órdenes:', err.message);
    }
  },

  updateProfile(updatedFields) {
    if (!this.data.currentUser) return null;
    const previousEmail = (this.data.currentUser.email || '').toLowerCase();
    this.data.currentUser = {
      ...this.data.currentUser,
      ...updatedFields
    };
    const idx = this.data.users.findIndex(
      u => (u.email || '').toLowerCase() === previousEmail
    );
    if (idx !== -1) {
      this.data.users[idx] = { ...this.data.currentUser };
    } else {
      this.data.users.push({ ...this.data.currentUser });
    }
    this.saveUserSession();
    return this.data.currentUser;
  },

  async procesarReposicionesPendientes() {
    if (typeof SupabaseAPI.processRestocks !== 'function' || SupabaseAPI.baseActiva() === 'sqlite') return;
    try {
      await SupabaseAPI.processRestocks();
    } catch (err) {
      console.warn('[Store] No se pudieron revisar las reposiciones:', err.message);
    }
  },

  certificadoDesdeSku(sku) {
    const numero = [...String(sku)].reduce((total, letra) => (total * 31 + letra.charCodeAt(0)) % 90000000, 7);
    return String(10000000 + numero);
  },

  expansionParaSet(fila) {
    if (typeof EXPANSIONES === 'undefined' || !fila.nombre_set) return null;
    const existente = EXPANSIONES.find(expansion => expansion.sets.includes(fila.nombre_set));
    if (existente) return existente.slug;
    const nueva = {
      slug: fila.codigo_set || fila.nombre_set.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      nombre: fila.nombre_set,
      anio: fila.anio_lanzamiento || new Date().getFullYear(),
      serie: 'Novedades de la tienda',
      sets: [fila.nombre_set]
    };
    EXPANSIONES.push(nueva);
    return nueva.slug;
  },

  detallesDeSelladoNuevo(fila) {
    const sobres = Number(fila.cantidad_sobres_interior) || 1;
    return {
      gramaje: 'Peso de fábrica',
      cantidad_sobres_interior: sobres,
      es_pesado_verificado: false,
      sellos: 'Sello original de fábrica',
      sello_fabrica: 'sin abrir',
      packs: sobres === 1 ? '1 sobre' : `${sobres} sobres`,
      estado: 'Sellado de fábrica',
      conservacion: 'Guardado en vitrina, lejos del sol'
    };
  },

  productoDesdeServidor(fila) {
    const esSellado = fila.tipo_discriminador === 'PRODUCTO_SELLADO';
    const imagen = fila.imagen_url || 'assets/img/cards/card-back.png';
    const producto = {
      id: fila.sku,
      nombre: fila.nombre,
      set: fila.nombre_set || 'Sin expansión',
      rareza: fila.rareza || (esSellado ? 'Sellado de Fábrica' : 'Común'),
      tipo: fila.tipo_energia || 'Incoloro',
      categoria: fila.slug_categoria,
      tipo_discriminador: fila.tipo_discriminador,
      tipo_item: fila.tipo_discriminador,
      era: fila.era || 'modern',
      condicionPrincipal: esSellado ? 'sealed' : (fila.slug_categoria === 'psa' ? 'psa10' : 'raw'),
      certNumber: this.certificadoDesdeSku(fila.sku),
      imagenLocal: imagen,
      imagenFallbackUrl: 'assets/img/cards/card-back.png',
      precios: { ...(fila.precios || {}) },
      stock: fila.stock || {},
      descripcion: fila.descripcion || fila.nombre,
      tendencia12m: '+0.0%',
      rendimientoAnual: 0,
      historialBase: Array(12).fill(1),
      productoNuevo: true
    };
    const expansion = this.expansionParaSet(fila);
    if (expansion) producto.expansion = expansion;
    if (esSellado) {
      producto.precioUnitario = producto.precios.sealed;
      producto.esSobre = Number(fila.cantidad_sobres_interior) === 1;
      producto.galeria_sellada = { frontal: imagen, perspectiva: imagen, lateral: imagen };
      producto.detalles_sellados = this.detallesDeSelladoNuevo(fila);
    }
    return producto;
  },

  agregarProductosNuevos(filas) {
    const conocidos = new Set(PRODUCTS.map(producto => producto.id));
    filas
      .filter(fila => !conocidos.has(fila.sku))
      .forEach(fila => PRODUCTS.push(this.productoDesdeServidor(fila)));
  },

  async loadCatalogFromServer() {
    if (typeof SupabaseAPI === 'undefined' || !SupabaseAPI.isOnline()) return false;
    try {
      const rows = await Promise.race([
        this.procesarReposicionesPendientes().then(() => SupabaseAPI.loadCatalog()),
        new Promise((_, reject) => setTimeout(() => reject(new Error('tiempo de espera agotado')), 4000))
      ]);
      const bySku = new Map(rows.map(r => [r.sku, r]));
      for (let i = PRODUCTS.length - 1; i >= 0; i--) {
        const product = PRODUCTS[i];
        const row = bySku.get(product.id);
        if (!row) {
          PRODUCTS.splice(i, 1);
          continue;
        }
        product.precios = { ...product.precios, ...row.precios };
        if (row.precios.sealed) product.precioUnitario = row.precios.sealed;
        product.stock = row.stock || {};
        product.enCamino = row.en_camino || {};
        const isCard = product.tipo_discriminador === 'CARTA_INDIVIDUAL';
        if (isCard) {
          if (/^https:\/\//.test(row.imagen_url || '')) product.imagenLocal = row.imagen_url;
        } else if (row.imagen_url && !/^assets\//.test(product.imagenLocal || '')) {
          const imageUrl = row.imagen_url
            .replace(/^(assets\/)?img\/(packs\/)?booster-team-rocket\.png$/, 'img/packs/booster-pack-base-1999-frontal.webp')
            .replace(/^img\//, 'assets/img/');
          product.imagenLocal = imageUrl;
          if (!product.imagenFallbackUrl) product.imagenFallbackUrl = imageUrl;
        }
        if (Array.isArray(row.historial) && row.historial.length) {
          const last = row.historial[row.historial.length - 1];
          product.historialBase = row.historial.map(v => Math.round((v / last) * 1000) / 1000);
        }
        if (row.rendimiento_anual !== null) {
          product.rendimientoAnual = Number(row.rendimiento_anual);
          product.tendencia12m = `+${Number(row.rendimiento_anual).toFixed(1)}%`;
        }
      }
      this.agregarProductosNuevos(rows);
      this.data.catalogSource = SupabaseAPI.baseActiva ? SupabaseAPI.baseActiva() : 'supabase';
      this.data.repricedCartItems = this.repriceCart();
      return true;
    } catch (err) {
      console.warn('[Store] Catálogo local en uso; no se pudo leer Supabase:', err.message);
      this.data.catalogSource = 'local';
      return false;
    }
  },

  repriceCart() {
    const changed = [];
    (this.data.cart || []).forEach(item => {
      const { sku, grade } = this.parseCartItemId(item.id);
      const product = this.getProduct(sku);
      const current = product && product.precios ? Number(product.precios[grade]) : NaN;
      if (Number.isFinite(current) && current > 0 && Math.abs(current - Number(item.price)) > 0.009) {
        item.price = current;
        changed.push(item.name);
      }
    });
    if (changed.length) this.saveCart();
    return changed;
  },

  getStock(productId, grade) {
    const product = this.getProduct(productId);
    if (!product || !product.stock || product.stock[grade] === undefined) return null;
    return product.stock[grade];
  },

  getEnCamino(productId, grade) {
    const product = this.getProduct(productId);
    return Number((product && product.enCamino && product.enCamino[grade]) || 0);
  },

  estadoItemBolsa(item) {
    const { sku, grade } = this.parseCartItemId(item.id);
    const stock = this.getStock(sku, grade);
    if (!this.getProduct(sku) || stock === 0) return 'agotado';
    if (stock !== null && item.quantity > stock) return 'ajustar';
    return 'ok';
  },

  itemsAgotados() {
    return (this.data.cart || []).filter(item => this.estadoItemBolsa(item) === 'agotado');
  },

  itemsParaVerificar() {
    return (this.data.cart || []).map(item => {
      const { sku, grade } = this.parseCartItemId(item.id);
      return { sku, grado: grade };
    });
  },

  aplicarVerificacion(filas) {
    const cambios = { agotados: [], ajustados: [], precios: [] };
    (filas || []).forEach(fila => {
      const product = this.getProduct(fila.sku);
      if (product) {
        product.stock = { ...(product.stock || {}), [fila.grado]: fila.disponible ? Number(fila.stock) : 0 };
        product.enCamino = { ...(product.enCamino || {}), [fila.grado]: Number(fila.en_camino) || 0 };
        if (fila.disponible && Number(fila.precio) > 0) product.precios = { ...(product.precios || {}), [fila.grado]: Number(fila.precio) };
      }
      const item = (this.data.cart || []).find(c => c.id === `${fila.sku}-${fila.grado}`);
      if (!item) return;
      const stock = fila.disponible ? Number(fila.stock) : 0;
      if (stock === 0) {
        cambios.agotados.push(item.name);
        return;
      }
      if (item.quantity > stock) {
        item.quantity = stock;
        cambios.ajustados.push(item.name);
      }
      if (Number(fila.precio) > 0 && Math.abs(Number(fila.precio) - Number(item.price)) > 0.009) {
        item.price = Number(fila.precio);
        cambios.precios.push(item.name);
      }
    });
    if (cambios.ajustados.length || cambios.precios.length) this.saveCart();
    return cambios;
  },

  async verificarBolsa() {
    if (!(this.data.cart || []).length || typeof SupabaseAPI === 'undefined' || !SupabaseAPI.isOnline()) return null;
    const filas = await SupabaseAPI.verificarBolsa(this.itemsParaVerificar());
    return this.aplicarVerificacion(filas);
  },

  parseCartItemId(itemId) {
    const m = String(itemId).match(/^(.*)-(raw|psa8|psa9|psa10|sealed)$/);
    return m ? { sku: m[1], grade: m[2] } : { sku: String(itemId), grade: 'psa10' };
  },

  getCartCount() {
    return this.data.cart.reduce((sum, item) => sum + item.quantity, 0);
  },

  nombreEntrega() {
    const nombres = { courier: 'Envío nacional', quito: 'Local Express (Quito)', local_express: 'Local Express (Quito)', pickup: 'Retiro en tienda' };
    return nombres[this.data.deliveryMethod] || '';
  },

  getCartTotals() {
    const subtotal = this.data.cart.reduce((sum, item) => {
      const price = Number(item.price || item.precio_unitario || 0);
      const qty = parseInt(item.quantity || item.cantidad || 1, 10);
      return sum + (price * qty);
    }, 0);
    const roundedSubtotal = Math.round(subtotal * 100) / 100;

    let shipping = 0;
    if (this.data.cart.length > 0) {
      const method = (this.data.deliveryMethod || '').toLowerCase();
      if (!method) {
        shipping = 0;
      } else if (method === 'pickup' || method === 'retiro') {
        shipping = APP_CONFIG.PICKUP_SHIPPING_FEE;
      } else if (method === 'quito' || method === 'local' || method === 'local_express') {
        shipping = APP_CONFIG.QUITO_SHIPPING_FEE;
      } else {
        shipping = APP_CONFIG.COURIER_SHIPPING_FEE;
      }
    }
    this.data.shippingFee = shipping;

    const tax = Math.round(roundedSubtotal * APP_CONFIG.TAX_RATE * 100) / 100;
    const total = Math.round((roundedSubtotal + shipping + tax) * 100) / 100;
    return { subtotal: roundedSubtotal, shipping, tax, total };
  },

  isValidEcuadorianId(idString) {
    if (!idString || typeof idString !== 'string') return false;
    const trimmed = idString.trim();
    if (!/^\d+$/.test(trimmed)) return false;

    let base10 = '';
    if (trimmed.length === 10) {
      base10 = trimmed;
    } else if (trimmed.length === 13) {
      if (!trimmed.endsWith('001')) return false;
      base10 = trimmed.substring(0, 10);
    } else {
      return false;
    }

    const provincia = parseInt(base10.substring(0, 2), 10);
    if (provincia < 1 || provincia > 24) return false;

    const tercerDigito = parseInt(base10.charAt(2), 10);
    if (tercerDigito >= 6) return false;

    const coeficientes = [2, 1, 2, 1, 2, 1, 2, 1, 2];
    let suma = 0;
    for (let i = 0; i < 9; i++) {
      let valor = parseInt(base10.charAt(i), 10) * coeficientes[i];
      if (valor >= 10) valor -= 9;
      suma += valor;
    }

    const residuo = suma % 10;
    const digitoVerificador = residuo === 0 ? 0 : 10 - residuo;
    const digitoValidar = parseInt(base10.charAt(9), 10);

    return digitoVerificador === digitoValidar;
  },

  registerApiCard(card) {
    if (!card || !card.id) return null;
    if (!this.data.apiCardsCache) {
      this.data.apiCardsCache = {};
    }

    if (this.data.apiCardsCache[card.id]) {
      return this.data.apiCardsCache[card.id];
    }

    const basePrice = Math.max(1, Number(card.precioEstimado) || 25);
    const hash = this._hashString(String(card.id));
    const certCode = String(60000000 + (hash % 39999999));
    const setStr = card.set || 'Colección TCG';

    const product = {
      id: String(card.id),
      nombre: card.nombre || 'Pokémon Card',
      set: setStr,
      rareza: card.rareza || 'Rare',
      tipo: card.tipo || 'Coleccionable',
      categoria: 'psa',
      tipo_discriminador: 'CARTA_INDIVIDUAL',
      tipo_item: 'CARTA_INDIVIDUAL',
      era: (/base|jungle|fossil|rocket|gym|neo|1999|2000/i.test(setStr)) ? 'vintage' : 'modern',
      condicionPrincipal: 'psa10',
      certNumber: certCode,
      imagenLocal: card.imagen || 'assets/img/cards/card-back.png',
      imagenFallbackUrl: card.imagen || 'assets/img/cards/card-back.png',
      precioEstimado: basePrice,
      precios: {
        raw: Math.round(basePrice),
        psa8: Math.round(basePrice * 1.35),
        psa9: Math.round(basePrice * 2.10),
        psa10: Math.round(basePrice * 5.20)
      },
      descripcion: `${card.rareza || 'Coleccionable'} • Expansión ${setStr} • Carta de referencia`,
      tendencia12m: '+16.5%',
      rendimientoAnual: 16.5,
      historialBase: [0.85, 0.86, 0.88, 0.89, 0.91, 0.93, 0.95, 0.96, 0.97, 0.98, 0.99, 1.00]
    };

    this.data.apiCardsCache[card.id] = product;
    try {
      localStorage.setItem('gstcg_api_cards_cache', JSON.stringify(this.data.apiCardsCache));
    } catch (_) {}
    return product;
  },

  getProduct(id) {
    if (!id) return null;
    const local = (typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS)) 
      ? PRODUCTS.find(p => p.id === id) 
      : null;
    if (local) return local;
    if (typeof LEGACY_FIXTURE_PRODUCTS !== 'undefined' && LEGACY_FIXTURE_PRODUCTS && LEGACY_FIXTURE_PRODUCTS[id]) {
      return LEGACY_FIXTURE_PRODUCTS[id];
    }
    if (this.data.apiCardsCache && this.data.apiCardsCache[id]) {
      return this.data.apiCardsCache[id];
    }
    return null;
  },

  _hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }
};

