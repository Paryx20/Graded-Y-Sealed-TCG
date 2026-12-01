/**
 * Modelo del catálogo e inventario (SQLite). Replica la vista v_catalogo y las funciones
 * admin_listar_productos, admin_actualizar_grado y admin_cambiar_activo.
 */
const ORDEN_GRADOS = ['raw', 'psa8', 'psa9', 'psa10', 'sealed'];
const fallo = codigo => { throw new Error(codigo); };
const redondear = n => Math.round(Number(n) * 100) / 100;
const json = (valor, porDefecto) => (valor ? JSON.parse(valor) : porDefecto);

const crearProductoModelo = db => {
  // Misma forma que la vista v_catalogo de Supabase (precios, stock e historial como objetos)
  const catalogo = () => db.prepare('select * from v_catalogo').all().map(fila => ({
    ...fila,
    precios: json(fila.precios, {}),
    stock: json(fila.stock, {}),
    historial: json(fila.historial, [])
  }));

  const listarInventario = () => db.prepare(`
      select p.sku, p.nombre, p.slug_categoria as categoria, p.tipo_discriminador as tipo,
             s.nombre_set as "set", p.imagen_url as imagen, p.activo
        from productos p
        left join sets_expansiones s on s.codigo_set = p.codigo_set
       where p.origen = 'BOVEDA'
       order by p.nombre`).all().map(p => ({
    ...p,
    activo: p.activo === 1,
    grados: db.prepare('select grado, precio, stock_disponible as stock from certificaciones_psa where producto_sku = ?')
      .all(p.sku)
      .map(g => ({ ...g }))
      .sort((a, b) => ORDEN_GRADOS.indexOf(a.grado) - ORDEN_GRADOS.indexOf(b.grado))
  }));

  // Cambia precio y stock de un grado y registra el precio en el historial del mes actual
  const actualizarGrado = (sku, grado, precio, stock) => {
    if (precio === null || precio === undefined || !(Number(precio) > 0)) fallo('PRECIO_INVALIDO');
    if (stock === null || stock === undefined || !Number.isInteger(Number(stock)) || Number(stock) < 0) fallo('STOCK_INVALIDO');
    const nuevoPrecio = redondear(precio);
    const r = db.prepare('update certificaciones_psa set precio = ?, stock_disponible = ? where producto_sku = ? and grado = ?')
      .run(nuevoPrecio, Number(stock), sku, grado);
    if (!r.changes) fallo(`GRADO_NO_DISPONIBLE:${sku}`);
    const mes = new Date().toISOString().slice(0, 8) + '01';
    db.prepare(`insert into historial_precios (producto_sku, grado, mes, precio_usd) values (?, ?, ?, ?)
                on conflict (producto_sku, grado, mes) do update set precio_usd = excluded.precio_usd`)
      .run(sku, grado, mes, nuevoPrecio);
    return { sku, grado, precio: nuevoPrecio, stock: Number(stock) };
  };

  const cambiarActivo = (sku, activo) => {
    const producto = db.prepare("select activo from productos where sku = ? and origen = 'BOVEDA'").get(sku);
    if (!producto) fallo(`PRODUCTO_NO_DISPONIBLE:${sku}`);
    const nuevo = activo === null || activo === undefined ? producto.activo === 1 : !!activo;
    db.prepare('update productos set activo = ? where sku = ?').run(nuevo ? 1 : 0, sku);
    return activo;
  };

  return { catalogo, listarInventario, actualizarGrado, cambiarActivo };
};

module.exports = { crearProductoModelo };
