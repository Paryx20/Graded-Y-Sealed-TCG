import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function createSearchIntegrationEnvironment() {
  const rootDir = process.cwd();
  const dataCode = fs.readFileSync(path.join(rootDir, 'js/modelos/data.js'), 'utf8');
  const stateCode = fs.readFileSync(path.join(rootDir, 'js/modelos/state.js'), 'utf8');
  const apiCode = fs.readFileSync(path.join(rootDir, 'js/modelos/pokemon-api.js'), 'utf8');
  const searchCode = (fs.readFileSync(path.join(rootDir, 'js/vistas/search-results.js'), 'utf8') + '\n' + fs.readFileSync(path.join(rootDir, 'js/controladores/busqueda-controlador.js'), 'utf8') + '\n;[BusquedaControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(SearchResultsView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  const pdpCode = (fs.readFileSync(path.join(rootDir, 'js/vistas/pdp.js'), 'utf8') + '\n' + fs.readFileSync(path.join(rootDir, 'js/controladores/producto-controlador.js'), 'utf8') + '\n;[ProductoControlador].forEach(c => Object.keys(c).forEach(k => Object.defineProperty(PDPView, k, { get: () => c[k], set: v => { c[k] = v; }, configurable: true, enumerable: true })));');
  const appCode = fs.readFileSync(path.join(rootDir, 'js/controladores/app.js'), 'utf8');

  const elements = new Map();
  const cartHistory = [];
  const toastHistory = [];

  class MockElement {
    constructor(id = '', tag = 'div') {
      this.id = id;
      this.tagName = tag.toUpperCase();
      this.classList = {
        add: () => {},
        remove: () => {},
        contains: () => false
      };
      this.style = {};
      this.innerText = '';
      this._innerHTML = '';
      if (id) elements.set(id, this);
    }
    get innerHTML() { return this._innerHTML; }
    set innerHTML(v) { this._innerHTML = v; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    addEventListener() {}
    removeEventListener() {}
    setAttribute(k, v) { this[k] = v; }
    getAttribute(k) { return this[k] || null; }
    removeAttribute(k) { delete this[k]; }
    appendChild(child) { return child; }
    remove() {}
  }

  new MockElement('app-view');
  new MockElement('search-results-container');
  new MockElement('cart-count-badge');
  new MockElement('cart-count-badge-mobile');
  new MockElement('toast-container');

  const sandbox = {
    console,
    Math,
    Date,
    parseInt,
    parseFloat,
    Array,
    Object,
    String,
    Number,
    Boolean,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    document: {
      getElementById: (id) => elements.get(id) || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag) => new MockElement('', tag),
      body: new MockElement('body'),
      addEventListener: () => {},
      removeEventListener: () => {}
    },
    location: { hash: '' },
    window: {
      location: { hash: '' },
      scrollTo: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    },
    history: {
      replaceState: () => {},
      pushState: () => {}
    },
    localStorage: {
      _store: {},
      getItem(k) { return this._store[k] || null; },
      setItem(k, v) { this._store[k] = String(v); },
      removeItem(k) { delete this._store[k]; }
    }
  };

  sandbox.globalThis = sandbox;
  sandbox.window.document = sandbox.document;
  sandbox.window.localStorage = sandbox.localStorage;

  vm.createContext(sandbox);
  vm.runInContext(dataCode + '\n;this.PRODUCTS = PRODUCTS; this.APP_CONFIG = APP_CONFIG;', sandbox);
  vm.runInContext(stateCode + '\n;this.Store = Store;', sandbox);
  vm.runInContext(apiCode + '\n;this.PokemonAPI = PokemonAPI;', sandbox);
  vm.runInContext(searchCode + '\n;this.SearchResultsView = SearchResultsView;', sandbox);
  vm.runInContext(pdpCode + '\n;this.PDPView = PDPView;', sandbox);
  vm.runInContext(appCode + '\n;this.app = app;', sandbox);

  return {
    sandbox,
    Store: sandbox.Store,
    PokemonAPI: sandbox.PokemonAPI,
    SearchResultsView: sandbox.SearchResultsView,
    PDPView: sandbox.PDPView,
    app: sandbox.app,
    elements
  };
}

test('R3 API Search [Test 3.1]: TCGdex image normalizer formats /high.webp and replaces broken fallbacks', () => {
  const { PokemonAPI } = createSearchIntegrationEnvironment();
  const api = new PokemonAPI();

  const rawCards = [
    {
      id: 'swsh7-215',
      name: 'Umbreon VMAX',
      image: 'https://assets.tcgdex.net/en/swsh/swsh7/215',
      rarity: 'Secret Rare'
    },
    {
      id: 'base1-4',
      name: 'Charizard',
      image: 'https://images.pokemontcg.io/base1/4.png',
      rarity: 'Rare Holo'
    },
    {
      id: 'promo-no-img',
      name: 'Card Without Artwork',
      image: undefined,
      rarity: 'Promo'
    }
  ];

  const normalized = api._normalizeSecondaryResults(rawCards);

  assert.equal(normalized[0].id, 'swsh7-215');
  assert.equal(normalized[1].id, 'base1-4');
  assert.equal(normalized[2].id, 'promo-no-img');

  assert.equal(normalized[0].imagen, 'https://assets.tcgdex.net/en/swsh/swsh7/215/high.webp');

  assert.equal(normalized[1].imagen, 'https://images.pokemontcg.io/base1/4.png');

  assert.equal(normalized[2].imagen, 'assets/img/cards/card-back.png');
  assert.ok(!JSON.stringify(normalized).includes('charizard-base.png'), 'Must never reference nonexistent charizard-base.png');
});

test('R3 API Search [Test 3.2]: Multi-variable pricing algorithm eliminates static $15.00 placeholder', () => {
  const { PokemonAPI } = createSearchIntegrationEnvironment();
  const api = new PokemonAPI();

  const testCards = [
    { id: 'c1', name: 'Pikachu', set: { name: 'Crown Zenith' }, rarity: 'Common' },
    { id: 'c2', name: 'Caterpie', set: { name: 'Base Set' }, rarity: 'Common' },
    { id: 'c3', name: 'Charizard Holo', set: { name: 'Base Set' }, rarity: 'Rare Holo' },
    { id: 'c4', name: 'Umbreon VMAX Alt Art', set: { name: 'Evolving Skies' }, rarity: 'Secret Rare' },
    { id: 'c5', name: 'Lugia 1st Edition', set: { name: 'Neo Genesis' }, rarity: 'Rare Holo' },
    { id: 'c6', name: 'Rattata', set: { name: 'Paldea Evolved' }, rarity: 'Common' },
    { id: 'c7', name: 'Gengar EX', set: { name: 'Phantom Forces' }, rarity: 'Ultra Rare' },
    { id: 'c8', name: 'Mew Secret', set: { name: 'Fusion Strike' }, rarity: 'Hyper Rare' }
  ];

  const prices = testCards.map(c => api.calculateRealisticPrice(c));

  prices.forEach((p, idx) => {
    assert.notEqual(p, 15.00, `Card ${testCards[idx].name} must not have placeholder price 15.00`);
    assert.ok(typeof p === 'number' && p > 0, `Price must be positive number: ${p}`);
  });

  const pCharizard = api.calculateRealisticPrice(testCards[2]);
  const pCommonModern = api.calculateRealisticPrice(testCards[5]);
  const pUmbreonSecret = api.calculateRealisticPrice(testCards[3]);

  assert.ok(pCharizard > 200, `Vintage Charizard Holo must reflect high collectible value (> $200), got: $${pCharizard}`);
  assert.ok(pUmbreonSecret > 100, `Umbreon Secret Rare must reflect premium valuation (> $100), got: $${pUmbreonSecret}`);
  assert.ok(pCommonModern < 10, `Modern Common must reflect low value (< $10), got: $${pCommonModern}`);
});

test('R3 API Search [Test 3.3]: Direct API market fields (cardmarket, tcgplayer) take precedence when available', () => {
  const { PokemonAPI } = createSearchIntegrationEnvironment();
  const api = new PokemonAPI();

  const cardWithCardmarket = {
    id: 'cm-1',
    name: 'Special Art Pikachu',
    cardmarket: { prices: { averageSellPrice: 64.50 } }
  };

  const cardWithTcgplayer = {
    id: 'tcg-1',
    name: 'Rayquaza VMAX',
    tcgplayer: { prices: { holofoil: { market: 182.75 } } }
  };

  assert.equal(api.calculateRealisticPrice(cardWithCardmarket), 64.50);
  assert.equal(api.calculateRealisticPrice(cardWithTcgplayer), 182.75);
});

test('R3 API Search [Test 3.4]: Store.registerApiCard normalizes external cards and creates full product schema', () => {
  const { Store } = createSearchIntegrationEnvironment();

  const apiCard = {
    id: 'tcgdex-gengar-alt',
    nombre: 'Gengar VMAX Alt Art',
    set: 'Fusion Strike',
    rareza: 'Special Illustration Rare',
    imagen: 'https://assets.tcgdex.net/en/swsh/swsh8/271/high.webp',
    precioEstimado: 120.00,
    fuente: 'tcgdex.net'
  };

  const product = Store.registerApiCard(apiCard);

  assert.ok(product, 'Must return normalized product');
  assert.equal(product.id, 'tcgdex-gengar-alt');
  assert.equal(product.nombre, 'Gengar VMAX Alt Art');
  assert.equal(product.categoria, 'psa');
  assert.equal(product.tipo_discriminador, 'CARTA_INDIVIDUAL');
  assert.ok(product.certNumber && product.certNumber.length >= 8, 'Must generate certNumber');

  assert.equal(product.precios.raw, 120);
  assert.equal(product.precios.psa8, Math.round(120 * 1.35));
  assert.equal(product.precios.psa9, Math.round(120 * 2.10));
  assert.equal(product.precios.psa10, Math.round(120 * 5.20));

  assert.equal(Store.data.apiCardsCache['tcgdex-gengar-alt'], product);
  assert.equal(Store.getProduct('tcgdex-gengar-alt'), product);
});
