const crypto = require('crypto');
const { enTransaccion } = require('../base-datos/conexion');
const { stockMinimoPorGrado } = require('../base-datos/semilla');

const ORDEN_GRADOS = ['raw', 'psa8', 'psa9', 'psa10', 'sealed'];
const GRADOS_DE_CARTA = ['raw', 'psa8', 'psa9', 'psa10'];
const MULTIPLICADORES_PSA = { psa8: 1.6, psa9: 2.4, psa10: 4.5 };
const fallo = codigo => { throw new Error(codigo); };
const redondear = n => Math.round(Number(n) * 100) / 100;
const json = (valor, porDefecto) => (valor ? JSON.parse(valor) : porDefecto);
const texto = valor => (valor === null || valor === undefined ? '' : String(valor).trim());
const numeroOpcional = valor => (texto(valor) === '' ? null : Number(valor));
const mesActual = () => new Date().toISOString().slice(0, 8) + '01';

const slug = valor => texto(valor).toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  .slice(0, 50);

const precioPsaDesdeRaw = (grado, raw) => redondear(raw * MULTIPLICADORES_PSA[grado]);
const certificadoNuevo = () => 'GS' + crypto.randomBytes(5).toString('hex').toUpperCase();

const crearProductoModelo = (db, stock) => {
  const enCaminoPorGrado = sku => Object.fromEntries(db.prepare(`
      select grado, sum(cantidad) as total from reposiciones
       where producto_sku = ? and estado = 'EN_CAMINO' group by grado`).all(sku)
    .map(fila => [fila.grado, fila.total]));

  const catalogo = () => {
    stock.procesarReposiciones();
    return db.prepare('select * from v_catalogo').all().map(fila => ({
      ...fila,
      precios: json(fila.precios, {}),
      stock: json(fila.stock, {}),
      historial: json(fila.historial, []),
      en_camino: enCaminoPorGrado(fila.sku)
    }));
  };

  const estadoDeItem = item => {
    const sku = texto(item && item.sku);
    const grado = texto(item && item.grado);
    const fila = db.prepare(`
        select c.stock_disponible, c.precio from certificaciones_psa c
          join productos p on p.sku = c.producto_sku and p.activo = 1 and p.origen = 'BOVEDA'
         where c.producto_sku = ? and c.grado = ?`).get(sku, grado);
    return {
      sku,
      grado,
      disponible: !!fila,
      stock: fila ? fila.stock_disponible : 0,
      precio: fila ? fila.precio : null,
      en_camino: stock.enCamino(sku, grado)
    };
  };

  const verificarBolsa = items => {
    const lista = items === undefined || items === null ? [] : items;
    if (!Array.isArray(lista)) fallo('BOLSA_NO_VALIDA');
    if (lista.length > 50) fallo('BOLSA_MUY_GRANDE');
    stock.procesarReposiciones();
    return lista.map(estadoDeItem);
  };

  const gradosDe = sku => db.prepare(`
      select grado, precio, stock_disponible as stock, stock_minimo, cantidad_reposicion
        from certificaciones_psa where producto_sku = ?`).all(sku)
    .map(grado => ({ ...grado, en_camino: stock.enCamino(sku, grado.grado) }))
    .sort((a, b) => ORDEN_GRADOS.indexOf(a.grado) - ORDEN_GRADOS.indexOf(b.grado));

  const listarInventario = () => {
    stock.procesarReposiciones();
    return db.prepare(`
        select p.sku, p.nombre, p.slug_categoria as categoria, p.tipo_discriminador as tipo,
               s.nombre_set as "set", p.codigo_set, p.imagen_url as imagen, p.descripcion,
               dc.numero_carta as numero, dc.rareza, dc.tipo_energia as energia, p.activo,
               (select coalesce(sum(i.cantidad), 0) from items_orden i where i.sku = p.sku) as vendidos
          from productos p
          left join sets_expansiones s on s.codigo_set = p.codigo_set
          left join detalles_cartas dc on dc.producto_sku = p.sku
         where p.origen = 'BOVEDA'
         order by p.nombre`).all().map(producto => ({
      ...producto,
      activo: producto.activo === 1,
      grados: gradosDe(producto.sku)
    }));
  };

  const listarSets = () => db.prepare(`
      select codigo_set as codigo, nombre_set as nombre, era, anio_lanzamiento as anio
        from sets_expansiones order by anio_lanzamiento desc, nombre_set`).all().map(set => ({ ...set }));

  const setParaProducto = datos => {
    const codigo = texto(datos.codigo_set);
    const nuevo = texto(datos.set_nuevo);
    if (codigo) {
      if (!db.prepare('select 1 from sets_expansiones where codigo_set = ?').get(codigo)) fallo('SET_INVALIDO');
      return codigo;
    }
    if (!nuevo) return null;
    const anio = numeroOpcional(datos.anio) ?? new Date().getFullYear();
    if (!Number.isInteger(anio) || anio < 1996 || anio > 2100) fallo('SET_INVALIDO');
    db.prepare(`insert into sets_expansiones (codigo_set, nombre_set, era, anio_lanzamiento) values (?, ?, ?, ?)
                on conflict do nothing`).run(slug(nuevo), nuevo, anio < 2010 ? 'vintage' : 'modern', anio);
    return db.prepare('select codigo_set from sets_expansiones where codigo_set = ? or lower(nombre_set) = lower(?) limit 1')
      .get(slug(nuevo), nuevo).codigo_set;
  };

  const skuLibre = nombre => {
    const base = slug(nombre);
    let sku = base;
    for (let n = 2; db.prepare('select 1 from productos where sku = ?').get(sku); n += 1) sku = `${base.slice(0, 45)}-${n}`;
    return sku;
  };

  const crearGrado = (sku, datos, esSellado, precioRaw) => {
    const grado = texto(datos.grado);
    const permitido = esSellado ? grado === 'sealed' : GRADOS_DE_CARTA.includes(grado);
    if (!permitido) fallo('GRADO_INVALIDO');
    let precio = numeroOpcional(datos.precio);
    if (precio === null && grado.startsWith('psa') && precioRaw > 0) precio = precioPsaDesdeRaw(grado, precioRaw);
    if (!(precio > 0)) fallo('PRECIO_INVALIDO');
    const unidades = numeroOpcional(datos.stock) ?? 0;
    if (!Number.isInteger(unidades) || unidades < 0) fallo('STOCK_INVALIDO');
    const minimo = numeroOpcional(datos.stock_minimo) ?? stockMinimoPorGrado(grado);
    if (!Number.isInteger(minimo) || minimo < 0) fallo('STOCK_MINIMO_INVALIDO');

    db.prepare(`insert into certificaciones_psa (producto_sku, grado, numero_certificacion, precio, stock_disponible, stock_minimo)
                values (?, ?, ?, ?, 0, ?)`).run(sku, grado, grado.startsWith('psa') ? certificadoNuevo() : null, redondear(precio), minimo);
    db.prepare('insert into historial_precios (producto_sku, grado, mes, precio_usd) values (?, ?, ?, ?)')
      .run(sku, grado, mesActual(), redondear(precio));
    if (unidades > 0) stock.moverStock(sku, grado, 'INGRESO', unidades, null, 'Ingreso inicial del producto');
  };

  const crearProducto = datos => enTransaccion(db, () => {
    const nombre = texto(datos.nombre);
    const esSellado = datos.tipo === 'PRODUCTO_SELLADO';
    const grados = Array.isArray(datos.grados) ? datos.grados : [];
    if (nombre.length < 3) fallo('NOMBRE_INVALIDO');
    if (!grados.length) fallo('SIN_GRADOS');

    const codigoSet = setParaProducto(datos);
    const sku = skuLibre(nombre);
    const categoria = esSellado ? 'sealed' : (datos.categoria === 'psa' ? 'psa' : 'raw');
    db.prepare(`insert into productos (sku, nombre, tipo_discriminador, slug_categoria, codigo_set, descripcion, imagen_url)
                values (?, ?, ?, ?, ?, ?, ?)`)
      .run(sku, nombre, esSellado ? 'PRODUCTO_SELLADO' : 'CARTA_INDIVIDUAL', categoria, codigoSet,
        texto(datos.descripcion) || null, texto(datos.imagen) || null);

    if (esSellado) {
      db.prepare('insert into detalles_sellados (producto_sku, cantidad_sobres_interior) values (?, ?)')
        .run(sku, Math.max(numeroOpcional(datos.sobres) || 1, 1));
    } else {
      db.prepare('insert into detalles_cartas (producto_sku, numero_carta, rareza, tipo_energia) values (?, ?, ?, ?)')
        .run(sku, texto(datos.numero) || null, texto(datos.rareza) || 'Común', texto(datos.energia) || 'Incoloro');
    }

    const raw = grados.find(grado => grado.grado === 'raw');
    const precioRaw = raw ? numeroOpcional(raw.precio) : null;
    grados.forEach(grado => crearGrado(sku, grado, esSellado, precioRaw));
    return { sku, nombre };
  });

  const editarProducto = (sku, datos) => enTransaccion(db, () => {
    const nombre = texto(datos.nombre);
    if (nombre && nombre.length < 3) fallo('NOMBRE_INVALIDO');
    const codigoSet = setParaProducto(datos);
    const actual = db.prepare("select * from productos where sku = ? and origen = 'BOVEDA'").get(sku);
    if (!actual) fallo(`PRODUCTO_NO_DISPONIBLE:${sku}`);

    const descripcion = Object.hasOwn(datos, 'descripcion') ? (texto(datos.descripcion) || null) : actual.descripcion;
    db.prepare('update productos set nombre = ?, descripcion = ?, imagen_url = ?, codigo_set = ? where sku = ?')
      .run(nombre || actual.nombre, descripcion, texto(datos.imagen) || actual.imagen_url, codigoSet || actual.codigo_set, sku);

    const detalle = db.prepare('select * from detalles_cartas where producto_sku = ?').get(sku);
    if (detalle) {
      const numero = Object.hasOwn(datos, 'numero') ? (texto(datos.numero) || null) : detalle.numero_carta;
      db.prepare('update detalles_cartas set numero_carta = ?, rareza = ?, tipo_energia = ? where producto_sku = ?')
        .run(numero, texto(datos.rareza) || detalle.rareza, texto(datos.energia) || detalle.tipo_energia, sku);
    }
    return { sku };
  });

  const actualizarPrecio = (sku, grado, precio, stockMinimo) => {
    if (precio === null || precio === undefined || !(Number(precio) > 0)) fallo('PRECIO_INVALIDO');
    if (stockMinimo === null || stockMinimo === undefined || !Number.isInteger(Number(stockMinimo)) || Number(stockMinimo) < 0) fallo('STOCK_MINIMO_INVALIDO');
    const nuevoPrecio = redondear(precio);
    const r = db.prepare('update certificaciones_psa set precio = ?, stock_minimo = ? where producto_sku = ? and grado = ?')
      .run(nuevoPrecio, Number(stockMinimo), sku, grado);
    if (!r.changes) fallo(`GRADO_NO_DISPONIBLE:${sku}`);
    db.prepare(`insert into historial_precios (producto_sku, grado, mes, precio_usd) values (?, ?, ?, ?)
                on conflict (producto_sku, grado, mes) do update set precio_usd = excluded.precio_usd`)
      .run(sku, grado, mesActual(), nuevoPrecio);
    stock.revisarReposicion(sku, grado);
    return { sku, grado, precio: nuevoPrecio, stock_minimo: Number(stockMinimo) };
  };

  const registrarIngreso = (sku, grado, cantidad, nota) => enTransaccion(db, () => {
    if (!Number.isInteger(Number(cantidad)) || Number(cantidad) <= 0) fallo('CANTIDAD_INVALIDA');
    const nuevoStock = stock.moverStock(sku, grado, 'INGRESO', Number(cantidad), null, texto(nota) || 'Ingreso de mercadería');
    return { sku, grado, stock: nuevoStock };
  });

  const eliminarProducto = sku => {
    if (db.prepare('select 1 from items_orden where sku = ?').get(sku)) fallo('PRODUCTO_CON_VENTAS');
    const r = db.prepare("delete from productos where sku = ? and origen = 'BOVEDA'").run(sku);
    if (!r.changes) fallo(`PRODUCTO_NO_DISPONIBLE:${sku}`);
    return true;
  };

  const cambiarActivo = (sku, activo) => {
    const producto = db.prepare("select activo from productos where sku = ? and origen = 'BOVEDA'").get(sku);
    if (!producto) fallo(`PRODUCTO_NO_DISPONIBLE:${sku}`);
    const nuevo = activo === null || activo === undefined ? producto.activo === 1 : !!activo;
    db.prepare('update productos set activo = ? where sku = ?').run(nuevo ? 1 : 0, sku);
    return activo;
  };

  const precioDe = (sku, grado) => {
    const fila = db.prepare('select precio from certificaciones_psa where producto_sku = ? and grado = ?').get(sku, grado);
    return fila ? fila.precio : null;
  };

  return {
    catalogo, verificarBolsa, listarInventario, listarSets, crearProducto, editarProducto, precioDe,
    actualizarPrecio, registrarIngreso, eliminarProducto, cambiarActivo
  };
};

module.exports = { crearProductoModelo, slug, precioPsaDesdeRaw };
