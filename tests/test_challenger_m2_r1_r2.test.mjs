import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function createMockElement(id = '', tag = 'div') {
  return {
    id,
    tagName: tag.toUpperCase(),
    classList: {
      _classes: new Set(),
      add(...cls) { cls.forEach(c => this._classes.add(c)); },
      remove(...cls) { cls.forEach(c => this._classes.delete(c)); },
      contains(c) { return this._classes.has(c); },
      toggle(c) { if (this._classes.has(c)) this._classes.delete(c); else this._classes.add(c); }
    },
    style: {},
    attributes: {},
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] !== undefined ? this.attributes[k] : null; },
    removeAttribute(k) { delete this.attributes[k]; },
    innerHTML: '',
    innerText: '',
    value: '',
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    querySelector(sel) {
      if (sel.startsWith('#')) {
        const targetId = sel.slice(1);
        if (this.id === targetId) return this;
        for (const ch of this.children) {
          if (ch.id === targetId) return ch;
          const found = ch.querySelector ? ch.querySelector(sel) : null;
          if (found) return found;
        }
      }
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {}
  };
}

function createTestRuntime() {
  const elements = new Map();

  const getOrCreate = (id) => {
    if (!elements.has(id)) {
      elements.set(id, createMockElement(id));
    }
    return elements.get(id);
  };

  const documentMock = {
    getElementById: (id) => getOrCreate(id),
    querySelector: (sel) => {
      if (sel.startsWith('#')) return getOrCreate(sel.slice(1));
      return null;
    },
    querySelectorAll: () => [],
    createElement: (tag) => createMockElement('', tag),
    addEventListener: () => {},
    removeEventListener: () => {},
    body: createMockElement('body', 'body')
  };

  const storage = new Map();
  const localStorageMock = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear()
  };

  const sandbox = {
    console,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (id) => clearInterval(id),
    atob: (str) => Buffer.from(str, 'base64').toString('binary'),
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    Buffer: Buffer,
    URLSearchParams: URLSearchParams,
    document: documentMock,
    window: null,
    globalThis: null,
    localStorage: localStorageMock,
    location: { hash: '#home' },
    scrollTo: () => {},
    lucide: { createIcons: () => {} },
    Event: class { constructor(type) { this.type = type; } }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const context = vm.createContext(sandbox);

  const dataCode = fs.readFileSync(path.join(ROOT_DIR, 'js/modelos/data.js'), 'utf8');
  vm.runInContext(dataCode + '\n; globalThis.APP_CONFIG = APP_CONFIG; globalThis.PRODUCTS = PRODUCTS; globalThis.POKEMON_CARDS_CATALOG_10 = POKEMON_CARDS_CATALOG_10; globalThis.LEGACY_FIXTURE_PRODUCTS = LEGACY_FIXTURE_PRODUCTS;', context);

  const stateCode = fs.readFileSync(path.join(ROOT_DIR, 'js/modelos/state.js'), 'utf8');
  vm.runInContext(stateCode + '\n; globalThis.Store = Store;', context);

  const homeCode = fs.readFileSync(path.join(ROOT_DIR, 'js/vistas/home.js'), 'utf8');
  vm.runInContext(homeCode + '\n; globalThis.HomeView = HomeView;', context);

  const trackingCode = (fs.readFileSync(path.join(ROOT_DIR, 'js/vistas/tracking.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/seguimiento-controlador.js'), 'utf8') + '\n;[SeguimientoControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(TrackingView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  vm.runInContext(trackingCode + '\n; globalThis.TrackingView = TrackingView;', context);

  const checkoutCode = (fs.readFileSync(path.join(ROOT_DIR, 'js/vistas/checkout.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/checkout-controlador.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/cuenta-controlador.js'), 'utf8') + '\n;[CheckoutControlador, CuentaControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(CheckoutView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  vm.runInContext(checkoutCode + '\n; globalThis.CheckoutView = CheckoutView;', context);

  const catalogCode = (fs.readFileSync(path.join(ROOT_DIR, 'js/vistas/catalog.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/catalogo-controlador.js'), 'utf8') + '\n;[CatalogoControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(CatalogView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  vm.runInContext(catalogCode + '\n; globalThis.CatalogView = CatalogView;', context);

  const pdpCode = (fs.readFileSync(path.join(ROOT_DIR, 'js/vistas/pdp.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/producto-controlador.js'), 'utf8') + '\n;[ProductoControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(PDPView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  vm.runInContext(pdpCode + '\n; globalThis.PDPView = PDPView;', context);

  const appCode = fs.readFileSync(path.join(ROOT_DIR, 'js/controladores/app.js'), 'utf8');
  vm.runInContext(appCode + '\n; globalThis.app = app;', context);

  return { context, sandbox, elements };
}

function createMockGoogleJwt(payloadObject) {
  const header = { alg: 'RS256', typ: 'JWT', kid: 'mock-google-key' };
  const encodeB64Url = (obj) => {
    const json = JSON.stringify(obj);
    const b64 = Buffer.from(json, 'utf8').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return `${encodeB64Url(header)}.${encodeB64Url(payloadObject)}.mock_signature_bytes`;
}

test('R1 Adversarial [1.1]: Accelerated ~2s simulation timer advances Stage 2 to completed and activates Stage 3', async () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  const testOrder = {
    orderId: '#ADV-R1-001',
    numero_orden: '#ADV-R1-001',
    metodo_entrega: 'courier',
    currentStageIndex: 1,
    stages: [
      { title: '1. Orden Recibida', status: 'completed', date: '02 Nov, 08:30' },
      { title: '2. Autenticación PSA', status: 'active', date: '02 Nov, 09:15' },
      { title: '3. Despacho Blindado', status: 'pending', date: '03 Nov, 10:00 (Est.)' },
      { title: '4. En Reparto', status: 'pending', date: '04 Nov, 14:00 (Est.)' }
    ]
  };

  Store.data.orders = [testOrder];
  Store.data.activeTrackingOrderId = testOrder.orderId;

  TrackingView.afterRender();

  assert.ok(TrackingView._simulationTimer !== null, 'TrackingView must register an active _simulationTimer');
  assert.equal(testOrder.stages[1].status, 'active', 'Stage 2 must initially be active');
  assert.equal(testOrder.stages[2].status, 'pending', 'Stage 3 must initially be pending');

  await new Promise(r => setTimeout(r, 2150));

  assert.equal(testOrder.stages[1].status, 'completed', 'Stage 2 must transition to completed after ~2s');
  assert.equal(testOrder.stages[2].status, 'active', 'Stage 3 must transition to active after ~2s');
  assert.equal(testOrder.currentStageIndex, 2, 'currentStageIndex must advance to 2');
  assert.equal(testOrder.status, 'En Camino / Despacho Blindado', 'Status string must reflect active courier transit');

  TrackingView.clearSimulationTimer();
});

test('R1 Adversarial [1.2]: DOM updating renders checkmark ✓ for completed Stage 2 and active package icon for Stage 3', async () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  const order = {
    orderId: '#ADV-R1-DOM',
    numero_orden: '#ADV-R1-DOM',
    metodo_entrega: 'pickup',
    stages: [
      { title: '1. Orden Recibida', status: 'completed' },
      { title: '2. En Preparación', status: 'completed' },
      { title: '3. Listo para Retiro en Bóveda', status: 'active' },
      { title: '4. Retirado en Bóveda', status: 'pending' }
    ]
  };

  const html = TrackingView.renderTimelineStages(order.stages);

  const checkMatches = (html.match(/data-lucide="check"/g) || []).length;
  assert.equal(checkMatches, 2, 'Completed stages 1 and 2 must both display checkmark icon');

  assert.ok(html.includes('data-lucide="package"'), 'Active Stage 3 must display package icon');
  assert.ok(html.includes('animate-pulse'), 'Active Stage 3 must have animate-pulse styling');
});

test('R1 Adversarial [1.3]: Timer cancellation on route change prevents memory leaks and zombie updates', async () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store, app } = sandbox;

  const order = {
    orderId: '#ADV-R1-LEAK-CHECK',
    numero_orden: '#ADV-R1-LEAK-CHECK',
    metodo_entrega: 'courier',
    currentStageIndex: 1,
    stages: [
      { title: '1. Recibida', status: 'completed' },
      { title: '2. Preparando', status: 'active' },
      { title: '3. Despacho', status: 'pending' },
      { title: '4. Entrega', status: 'pending' }
    ]
  };

  Store.data.orders = [order];
  Store.data.activeTrackingOrderId = order.orderId;

  TrackingView.afterRender();
  assert.ok(TrackingView._simulationTimer !== null, 'Timer must be active initially');

  await new Promise(r => setTimeout(r, 100));
  sandbox.location.hash = '#catalog';
  app.handleRoute();

  assert.equal(TrackingView._simulationTimer, null, 'Router handleRoute must immediately clear _simulationTimer');

  await new Promise(r => setTimeout(r, 2200));

  assert.equal(order.stages[1].status, 'active', 'Stage 2 must not be modified after route cancellation');
  assert.equal(order.stages[2].status, 'pending', 'Stage 3 must remain pending');
});

test('R1 Adversarial [1.4]: Idempotent and boundary timer handling (double-init, already completed, missing stages)', () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  assert.doesNotThrow(() => {
    for (let i = 0; i < 25; i++) {
      TrackingView.clearSimulationTimer();
    }
  }, 'Consecutive clearSimulationTimer calls must be idempotent and safe');

  const completedOrder = {
    orderId: '#ADV-COMPLETED',
    stages: [
      { title: '1', status: 'completed' },
      { title: '2', status: 'completed' },
      { title: '3', status: 'active' }
    ]
  };
  Store.data.orders = [completedOrder];
  Store.data.activeTrackingOrderId = completedOrder.orderId;

  TrackingView.initSimulationTimer();
  assert.equal(TrackingView._simulationTimer, null, 'Must NOT set timer if Stage 2 is already completed');

  const brokenOrder = { orderId: '#ADV-BROKEN', stages: [] };
  Store.data.orders = [brokenOrder];
  Store.data.activeTrackingOrderId = brokenOrder.orderId;

  assert.doesNotThrow(() => {
    TrackingView.initSimulationTimer();
  }, 'initSimulationTimer must handle empty stages array gracefully');
  assert.equal(TrackingView._simulationTimer, null);

  const normalOrder = {
    orderId: '#ADV-RAPID',
    stages: [
      { title: '1', status: 'completed' },
      { title: '2', status: 'active' },
      { title: '3', status: 'pending' }
    ]
  };
  Store.data.orders = [normalOrder];
  Store.data.activeTrackingOrderId = normalOrder.orderId;

  for (let i = 0; i < 5; i++) {
    TrackingView.afterRender();
  }
  assert.ok(TrackingView._simulationTimer !== null);
  TrackingView.clearSimulationTimer();
  assert.equal(TrackingView._simulationTimer, null);
});

test('R1 Adversarial [2.1]: Pickup orders NEVER display truck icon or transit road animations', () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  const pickupOrder = {
    orderId: '#GS-PICKUP-STRICT',
    numero_orden: '#GS-PICKUP-STRICT',
    metodo_entrega: 'pickup',
    buyerName: 'Carlos Mendoza',
    buyerEmail: 'carlos@bovedatcg.ec',
    subtotal: 50.00,
    shipping: 0.00,
    tax: 7.50,
    total: 57.50,
    stages: TrackingView.getDefaultStages({ metodo_entrega: 'pickup' })
  };

  Store.data.orders = [pickupOrder];
  Store.data.activeTrackingOrderId = pickupOrder.orderId;

  const html = TrackingView.render();
  const transitSection = TrackingView.renderPickupCard(pickupOrder);

  assert.ok(!transitSection.includes('data-lucide="truck"'), 'renderPickupCard MUST NOT contain data-lucide="truck"');
  assert.ok(!transitSection.includes('Transporte Blindado'), 'renderPickupCard MUST NOT contain Transporte Blindado');
  assert.ok(!transitSection.includes('animate-ping'), 'renderPickupCard MUST NOT contain route animation (animate-ping)');
  assert.ok(!transitSection.includes('En Ruta de Entrega'), 'renderPickupCard MUST NOT contain road route graphics');

  assert.ok(html.includes('data-lucide="shield-check"'), 'Header badge must render shield-check for pickup');
  assert.ok(html.includes('Código de Retiro: RET-'), 'Must display collection code rather than shipping guide');
});

test('R1 Adversarial [2.2]: Pickup orders DO display complete Bóveda Quito collection card with address, schedule and Cédula', () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView } = sandbox;

  const pickupOrder = {
    orderId: '#GS-BOVEDA-VERIFY',
    buyerName: 'Valeria Cisneros',
    metodo_entrega: 'pickup'
  };

  const cardHtml = TrackingView.renderPickupCard(pickupOrder);

  assert.ok(cardHtml.includes('Retiro Seguro en Bóveda Central Quito'), 'Must include vault security badge');
  assert.ok(cardHtml.includes('Listo para retiro presencial en Bóveda'), 'Must include readiness title');

  assert.ok(cardHtml.includes('Av. República del Salvador N34-183 y Moscú'), 'Must display exact street address');
  assert.ok(cardHtml.includes('Edificio Bóveda Central, Piso 2, Quito'), 'Must display building and floor');

  assert.ok(cardHtml.includes('Lunes a Sábado: 09:00 - 18:00'), 'Must display exact operating schedule (09:00 - 18:00)');

  assert.ok(cardHtml.includes('Cédula de Identidad original'), 'Must explicitly require original Cédula');
  assert.ok(cardHtml.includes('Valeria Cisneros'), 'Must reference registered buyer name in custody clause');
});

test('R1 Adversarial [2.3]: Home courier orders DO display specialized armored transport in active transit', () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  const courierOrder = {
    orderId: '#GS-COURIER-VERIFY',
    metodo_entrega: 'courier',
    courierName: 'Servientrega Blindado • Bóveda G&S',
    trackingNumber: 'GUI-EC-948102-PSA',
    buyerName: 'Andrés Morales',
    stages: TrackingView.getDefaultStages({ metodo_entrega: 'courier' })
  };

  Store.data.orders = [courierOrder];
  Store.data.activeTrackingOrderId = courierOrder.orderId;

  const html = TrackingView.render();
  const cardHtml = TrackingView.renderArmoredTransitCard(courierOrder);

  assert.ok(cardHtml.includes('data-lucide="truck"'), 'Armored transit card must render truck icon');
  assert.ok(cardHtml.includes('animate-pulse'), 'Truck icon must have pulse animation');
  assert.ok(cardHtml.includes('Transporte Blindado Especializado en Tránsito'), 'Must render armored courier header');

  assert.ok(cardHtml.includes('animate-ping'), 'Must render animated transit beacon (animate-ping)');
  assert.ok(cardHtml.includes('En Ruta de Entrega'), 'Must show en route status');
  assert.ok(cardHtml.includes('GPS Activo • Valija Nivel IV'), 'Must display active GPS and Level IV security tag');

  assert.ok(html.includes('Guía: GUI-EC-948102-PSA'), 'Header must display tracking guide code');
});

test('R1 Adversarial [2.4]: Delivery mode detection resilience (pickup vs quito vs courier, casing, and deliveryMethod fallback)', () => {
  const { sandbox } = createTestRuntime();
  const { TrackingView, Store } = sandbox;

  const orderA = { orderId: '#A', metodo_entrega: 'pickup' };
  Store.data.orders = [orderA];
  Store.data.activeTrackingOrderId = '#A';
  assert.ok(!TrackingView.render().includes('Transporte Blindado Especializado'));

  const orderB = { orderId: '#B', deliveryMethod: 'Retiro en Tienda / Bóveda Central' };
  Store.data.orders = [orderB];
  Store.data.activeTrackingOrderId = '#B';
  const htmlB = TrackingView.render();
  assert.ok(htmlB.includes('Listo para retiro presencial en Bóveda'));
  assert.ok(!htmlB.includes('Transporte Blindado Especializado'));

  const orderC = { orderId: '#C', metodo_entrega: 'quito', deliveryMethod: 'Local Express (Quito)' };
  Store.data.orders = [orderC];
  Store.data.activeTrackingOrderId = '#C';
  const htmlC = TrackingView.render();
  assert.ok(htmlC.includes('Transporte Blindado Especializado en Tránsito'), 'Local Express Quito is home delivery and must show transport');
});

test('R2 Adversarial [3.1]: Universal Google Sign-In containers present in #auth Login, Register, and Checkout', () => {
  const { sandbox } = createTestRuntime();
  const { CheckoutView, Store } = sandbox;

  const loginHtml = CheckoutView.renderAuth('login');
  assert.ok(loginHtml.includes('id="google-signin-container-auth-login"'), 'Must contain container in #auth login tab');

  const registerHtml = CheckoutView.renderAuth('register');
  assert.ok(registerHtml.includes('id="google-signin-container-auth-register"'), 'Must contain container in #auth register tab');

  Store.data.currentUser = null;
  const checkoutGuestHtml = CheckoutView.renderCheckout();
  assert.ok(checkoutGuestHtml.includes('id="google-signin-container-checkout"'), 'Must contain container in Checkout guest sidebar');

  Store.data.currentUser = { id: 'usr-1', name: 'Ana Coleccionista', email: 'ana@tcg.ec' };
  const checkoutAuthHtml = CheckoutView.renderCheckout();
  assert.ok(!checkoutAuthHtml.includes('id="google-signin-container-checkout"'), 'Authenticated checkout must not show Google login container');
  assert.ok(checkoutAuthHtml.includes('Sesión Activa'), 'Authenticated checkout must show active session title');
  assert.ok(checkoutAuthHtml.includes('Ana Coleccionista'), 'Authenticated checkout must display user name');
});

test('R2 Adversarial [3.2]: Dual-mode GIS initialization mounts Material Design fallback button when Client ID is unconfigured', () => {
  const { sandbox } = createTestRuntime();
  const { app } = sandbox;

  sandbox.APP_CONFIG = { GOOGLE_CLIENT_ID: 'YOUR_GOOGLE_CLIENT_ID_HERE.apps.googleusercontent.com' };

  const container = sandbox.document.getElementById('test-google-mount');
  app.initGoogleSignIn('test-google-mount');

  assert.ok(container.innerHTML.includes('id="btn-google-fallback"'), 'Must render fallback button');
  assert.ok(container.innerHTML.includes('Continuar con Google'), 'Fallback button must have standard Google text');
  assert.ok(container.innerHTML.includes('app.handleSimulatedGoogleLogin()'), 'Fallback button must bind to simulated login handler');
  
  assert.ok(container.innerHTML.includes('#4285F4'), 'Must render Google Blue SVG path');
  assert.ok(container.innerHTML.includes('#34A853'), 'Must render Google Green SVG path');
  assert.ok(container.innerHTML.includes('#FBBC05'), 'Must render Google Yellow SVG path');
  assert.ok(container.innerHTML.includes('#EA4335'), 'Must render Google Red SVG path');
});

test('R2 Adversarial [3.3]: Dual-mode GIS initialization mounts official GIS button when Client ID is configured', () => {
  const { context, sandbox } = createTestRuntime();
  const { app } = sandbox;

  vm.runInContext("APP_CONFIG.GOOGLE_CLIENT_ID = '987654321-prodclient.apps.googleusercontent.com';", context);

  let initializedWith = null;
  let renderedInto = null;

  sandbox.window.google = {
    accounts: {
      id: {
        initialize: (cfg) => { initializedWith = cfg; },
        renderButton: (el, opts) => { renderedInto = { el, opts }; }
      }
    }
  };

  const container = sandbox.document.getElementById('test-google-gis');
  app.initGoogleSignIn('test-google-gis');

  assert.ok(initializedWith !== null, 'google.accounts.id.initialize must be called');
  assert.equal(initializedWith.client_id, '987654321-prodclient.apps.googleusercontent.com');
  assert.ok(renderedInto !== null, 'google.accounts.id.renderButton must be called');
  assert.equal(renderedInto.opts.type, 'standard');
  assert.equal(renderedInto.opts.theme, 'filled_black');
});

test('R2 Adversarial [3.4]: Resilience against nonexistent container ID and GIS SDK errors', () => {
  const { context, sandbox } = createTestRuntime();
  const { app } = sandbox;

  const originalGetById = sandbox.document.getElementById;
  sandbox.document.getElementById = (id) => (id === 'missing-container' ? null : originalGetById(id));

  assert.doesNotThrow(() => {
    app.initGoogleSignIn('missing-container');
  }, 'Nonexistent container must exit safely without error');

  vm.runInContext("APP_CONFIG.GOOGLE_CLIENT_ID = '987654321-prodclient.apps.googleusercontent.com';", context);
  sandbox.window.google = {
    accounts: {
      id: {
        initialize: () => { throw new Error('Simulated GIS SDK Network Failure'); },
        renderButton: () => {}
      }
    }
  };

  const errContainer = originalGetById('test-gis-error');
  app.initGoogleSignIn('test-gis-error');

  assert.ok(errContainer.innerHTML.includes('id="btn-google-fallback"'), 'GIS error must trigger graceful fallback button mounting');
});

test('R2 Adversarial [4.1]: Fuzzing decodeJwtResponse with null, empty, non-string, and malformed inputs', () => {
  const { sandbox } = createTestRuntime();
  const { app } = sandbox;

  assert.equal(app.decodeJwtResponse(null), null);
  assert.equal(app.decodeJwtResponse(undefined), null);
  assert.equal(app.decodeJwtResponse(''), null);
  assert.equal(app.decodeJwtResponse(12345), null);
  assert.equal(app.decodeJwtResponse({}), null);
  assert.equal(app.decodeJwtResponse(true), null);

  assert.equal(app.decodeJwtResponse('notajwttoken'), null);
  assert.equal(app.decodeJwtResponse('headeronly'), null);
  assert.equal(app.decodeJwtResponse('.'), null);
  assert.equal(app.decodeJwtResponse('header.'), null);

  assert.equal(app.decodeJwtResponse('header.!!!invalid-base64!!!.sig'), null);
  assert.equal(app.decodeJwtResponse('header.@@@###$$$.sig'), null);

  const notJsonB64 = Buffer.from('hello plain text not json').toString('base64');
  assert.equal(app.decodeJwtResponse(`header.${notJsonB64}.sig`), null);
});

test('R2 Adversarial [4.2]: decodeJwtResponse accurately parses Base64Url replacements (- and _) and multi-part tokens', () => {
  const { sandbox } = createTestRuntime();
  const { app } = sandbox;

  const testPayload = {
    sub: '109283746591029384756',
    name: 'Roberto Gómez-Bolaños',
    email: 'roberto_gomez@bovedatcg.ec',
    picture: 'https://lh3.googleusercontent.com/a/ACg8ocK_xyz-123=s96-c',
    email_verified: true
  };

  const jwt = createMockGoogleJwt(testPayload);
  const decoded = app.decodeJwtResponse(jwt);

  assert.ok(decoded !== null, 'JWT with Base64Url characters must decode successfully');
  assert.equal(decoded.sub, testPayload.sub);
  assert.equal(decoded.name, 'Roberto Gómez-Bolaños');
  assert.equal(decoded.email, 'roberto_gomez@bovedatcg.ec');
  assert.equal(decoded.picture, testPayload.picture);
});

test('R2 Adversarial [4.3]: decodeJwtResponse handles exotic UTF-8 accents, Asian scripts, and emojis without URIError', () => {
  const { sandbox } = createTestRuntime();
  const { app } = sandbox;

  const complexPayload = {
    sub: 'google-complex-user',
    name: 'José María Peña & サトシ • 🛡️⚡ Pokémon Master',
    email: 'jose.peña@bovedatcg.ec',
    picture: 'https://images.unsplash.com/avatar-emoji-👑.jpg'
  };

  const jwt = createMockGoogleJwt(complexPayload);
  const decoded = app.decodeJwtResponse(jwt);

  assert.ok(decoded !== null, 'UTF-8 multi-byte payload must decode cleanly');
  assert.equal(decoded.name, 'José María Peña & サトシ • 🛡️⚡ Pokémon Master');
  assert.equal(decoded.email, 'jose.peña@bovedatcg.ec');
  assert.equal(decoded.picture, 'https://images.unsplash.com/avatar-emoji-👑.jpg');
});

test('R2 Adversarial [4.4]: decodeJwtResponse resistance to SQL/XSS injections and large payload stress', () => {
  const { sandbox } = createTestRuntime();
  const { app } = sandbox;

  const injectionPayload = {
    sub: "google-inject' OR 1=1 --",
    name: "<script>alert('xss')</script>",
    email: 'hacker@safe.ec',
    role: "admin' --"
  };

  const jwt = createMockGoogleJwt(injectionPayload);
  const decoded = app.decodeJwtResponse(jwt);

  assert.ok(decoded !== null);
  assert.equal(decoded.name, "<script>alert('xss')</script>");
  assert.equal(decoded.sub, "google-inject' OR 1=1 --");

  const largeArray = Array.from({ length: 500 }, (_, i) => ({ id: i, label: `Card Collection Item #${i} with metadata padding` }));
  const largePayload = { sub: 'large-user', email: 'large@tcg.ec', cards: largeArray };
  const largeJwt = createMockGoogleJwt(largePayload);

  const start = performance.now();
  const largeDecoded = app.decodeJwtResponse(largeJwt);
  const elapsed = performance.now() - start;

  assert.ok(largeDecoded !== null);
  assert.equal(largeDecoded.cards.length, 500);
  assert.ok(elapsed < 100, `Large payload decoding should take < 100ms, took ${elapsed.toFixed(2)}ms`);
});

test('R2 Adversarial [5.1]: Simulated Google login updates Store.data.currentUser with pristine empty ID card and updates navbar', () => {
  const { sandbox } = createTestRuntime();
  const { app, Store } = sandbox;

  Store.data.currentUser = null;
  assert.equal(Store.data.currentUser, null);

  app.handleSimulatedGoogleLogin();

  const user = Store.data.currentUser;
  assert.ok(user !== null, 'currentUser must be set');
  assert.equal(user.authProvider, 'google');
  assert.equal(user.name, 'Patrick Mora');
  assert.equal(user.email, 'patrickmora2006@gmail.com');
  
  assert.equal(user.idCard, '', 'Google login must leave idCard empty for user input');
  assert.equal(user.phone, '');
  assert.equal(user.city, '');
  assert.equal(user.address, '');

  const navLabel = sandbox.document.getElementById('nav-user-label');
  assert.equal(navLabel.innerText, 'Patrick', 'Navbar must display user first name');

  const navBtn = sandbox.document.getElementById('btn-nav-account');
  assert.ok(navBtn.classList.contains('border-[#D97706]'), 'Navbar button must receive active amber highlight');
});

test('R2 Adversarial [5.2]: Real Google credential response login establishes session and redirects from #auth to #profile', () => {
  const { sandbox } = createTestRuntime();
  const { app, Store } = sandbox;

  Store.data.currentUser = null;
  Store.data.currentView = 'auth';

  const payload = {
    sub: 'google-oauth2-998877665544',
    name: 'Carolina Dávila',
    email: 'carolina.davila@gmail.com',
    picture: 'https://lh3.googleusercontent.com/avatar-carolina.png'
  };

  const fakeJwt = createMockGoogleJwt(payload);
  app.handleGoogleCredentialResponse({ credential: fakeJwt });

  const user = Store.data.currentUser;
  assert.ok(user !== null);
  assert.equal(user.id, 'google-oauth2-998877665544');
  assert.equal(user.name, 'Carolina Dávila');
  assert.equal(user.email, 'carolina.davila@gmail.com');
  assert.equal(user.avatar, 'https://lh3.googleusercontent.com/avatar-carolina.png');
  assert.equal(user.authProvider, 'google');

  assert.equal(sandbox.location.hash, '#profile', 'Logging in from #auth must redirect to #profile');
});

test('R2 Adversarial [5.3]: Malformed credential response handles error gracefully without altering session', () => {
  const { sandbox } = createTestRuntime();
  const { app, Store } = sandbox;

  Store.data.currentUser = null;

  app.handleGoogleCredentialResponse(null);
  assert.equal(Store.data.currentUser, null, 'Session must remain null');

  app.handleGoogleCredentialResponse({});
  assert.equal(Store.data.currentUser, null);

  app.handleGoogleCredentialResponse({ credential: 'totally.invalid.token' });
  assert.equal(Store.data.currentUser, null);

  const noEmailJwt = createMockGoogleJwt({ sub: 'no-email-user', name: 'No Email' });
  app.handleGoogleCredentialResponse({ credential: noEmailJwt });
  assert.equal(Store.data.currentUser, null);
});

test('R2 Adversarial [5.4]: Complete logout protocol resets session, navbar, and invokes GIS disableAutoSelect safely', () => {
  const { sandbox } = createTestRuntime();
  const { app, Store } = sandbox;

  let disabledAutoSelectCalled = false;
  sandbox.window.google = {
    accounts: {
      id: {
        disableAutoSelect: () => { disabledAutoSelectCalled = true; }
      }
    }
  };

  app.handleSimulatedGoogleLogin();
  assert.ok(Store.data.currentUser !== null);

  const navLabel = sandbox.document.getElementById('nav-user-label');
  const navBtn = sandbox.document.getElementById('btn-nav-account');
  assert.equal(navLabel.innerText, 'Patrick');
  assert.ok(navBtn.classList.contains('border-[#D97706]'));

  app.logoutUser();

  assert.equal(Store.data.currentUser, null, 'Store.data.currentUser must be null');

  assert.equal(navLabel.innerText, 'Mi Cuenta', 'Navbar label must revert to Mi Cuenta');
  assert.ok(!navBtn.classList.contains('border-[#D97706]'), 'Navbar active highlight must be removed');

  assert.equal(disabledAutoSelectCalled, true, 'google.accounts.id.disableAutoSelect must be invoked');

  assert.equal(sandbox.location.hash, '#home', 'Logout outside of profile view must route to #home');
});
