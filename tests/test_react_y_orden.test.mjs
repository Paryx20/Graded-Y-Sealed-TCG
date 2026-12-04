import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const requerir = createRequire(import.meta.url);
const idsDe = categoria => Array.from(cargarCatalogo(categoria).CatalogView.getFilteredProducts(), carta => String(carta.id));

function cargarCatalogo(categoria) {
  const sandbox = {
    console,
    URLSearchParams,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: { location: { href: '' } }
  };
  vm.createContext(sandbox);
  vm.runInContext(['js/modelos/data.js', 'js/modelos/state.js', 'js/vistas/catalog.js'].map(read).join('\n;\n') +
    '\nglobalThis.__out = { Store, CatalogView };', sandbox);
  const { Store, CatalogView } = sandbox.__out;
  Store.data.catalogFilters.category = categoria;
  Store.data.catalogFilters.sortBy = 'featured';
  return { Store, CatalogView };
}

test('Los .js de React son la compilación exacta de sus .jsx', () => {
  const { transformSync } = requerir('esbuild');
  for (const nombre of ['base-react', 'panel-inventario', 'explorar-cartas']) {
    const fuente = read(`js/vistas/react/${nombre}.jsx`);
    const { code } = transformSync(fuente, {
      loader: 'jsx', jsxFactory: 'React.createElement', jsxFragment: 'React.Fragment', jsxSideEffects: true, charset: 'utf8'
    });
    assert.equal(read(`js/vistas/react/${nombre}.js`).replace(/\r\n/g, '\n'), code, `${nombre}.js está al día (npm run compilar-react)`);
    assert.ok(!/<\/?[A-Za-z][^>]*>/.test(code.replace(/"[^"]*"|`[^`]*`|'[^']*'/g, '')), `${nombre}.js ya no tiene JSX`);
  }
});

test('Slabs PSA y Cartas raw muestran las cartas en órdenes distintos y sin repetir entre páginas', () => {
  const slabs = idsDe('psa');
  const raw = idsDe('raw');
  const todo = idsDe('all');
  assert.ok(slabs.length >= 12 && raw.length >= 12);
  assert.notDeepEqual(slabs.slice(0, 12), raw.slice(0, 12), 'la primera página no es la misma');
  assert.equal(new Set(slabs).size, slabs.length, 'ninguna carta se repite');
  assert.deepEqual(idsDe('psa'), slabs, 'el orden es siempre el mismo');
  assert.deepEqual([...slabs].sort(), todo.filter(id => slabs.includes(id)).sort(), 'son las mismas cartas, solo cambia el orden');
});

test('Explorar cartas ordena las cartas de TCGdex de la expansión más nueva a la más antigua', () => {
  const sandbox = { console };
  vm.createContext(sandbox);
  vm.runInContext(read('js/modelos/pokemon-api.js') + '\nglobalThis.__api = new PokemonAPI();', sandbox);
  const api = sandbox.__api;
  const posiciones = new Map([['base1', 0], ['sv03.5', 1], ['A1', 2], ['sv08', 3]]);
  const nombres = new Map([['base1', 'Base'], ['sv03.5', '151'], ['sv08', 'Surging Sparks']]);
  const cartas = [{ id: 'base1-58' }, { id: 'sv08-57' }, { id: 'A1-94' }, { id: 'sv03.5-25' }, { id: 'sv08-238' }];
  const ordenadas = api.ordenarPorExpansion(cartas, posiciones, nombres, 1);
  assert.deepEqual([...ordenadas.map(carta => carta.id)], ['sv08-57', 'sv03.5-25', 'base1-58'], 'sin TCG Pocket y una por expansión');
  assert.equal(ordenadas[0].set.name, 'Surging Sparks');
  assert.equal(api.idDeSet('sv03.5-25'), 'sv03.5');
  assert.ok(api.consultaPrincipal('pikachu', { id: 'sv08', nombre: 'Surging Sparks' }).includes('orderBy=-set.releaseDate'));
  assert.ok(decodeURIComponent(api.consultaPrincipal('pikachu', { id: 'sv08', nombre: 'Surging Sparks' })).includes('set.name:"Surging Sparks"'));
});
