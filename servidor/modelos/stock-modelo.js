const fallo = codigo => { throw new Error(codigo); };
const MINUTOS_REPOSICION = 3;
const ahora = () => new Date().toISOString();
const dentroDeMinutos = minutos => new Date(Date.now() + minutos * 60 * 1000).toISOString();

const crearStockModelo = db => {
  const revisarReposicion = (sku, grado) => {
    const fila = db.prepare(`
        select c.stock_disponible, c.stock_minimo, c.cantidad_reposicion
          from certificaciones_psa c
          join productos p on p.sku = c.producto_sku and p.activo = 1
         where c.producto_sku = ? and c.grado = ?`).get(sku, grado);
    if (!fila || fila.stock_disponible > fila.stock_minimo) return null;
    const enCamino = db.prepare("select 1 from reposiciones where producto_sku = ? and grado = ? and estado = 'EN_CAMINO'").get(sku, grado);
    if (enCamino) return null;
    db.prepare('insert into reposiciones (producto_sku, grado, cantidad, fecha_llegada) values (?, ?, ?, ?)')
      .run(sku, grado, fila.cantidad_reposicion, dentroDeMinutos(MINUTOS_REPOSICION));
    return fila.cantidad_reposicion;
  };

  const moverStock = (sku, grado, tipo, cantidad, referencia = null, nota = null) => {
    const actual = db.prepare('select stock_disponible from certificaciones_psa where producto_sku = ? and grado = ?').get(sku, grado);
    if (!actual) fallo(`GRADO_NO_DISPONIBLE:${sku}`);
    const stock = actual.stock_disponible + Number(cantidad);
    if (stock < 0) fallo(`SIN_STOCK:${sku}`);
    db.prepare('update certificaciones_psa set stock_disponible = ? where producto_sku = ? and grado = ?').run(stock, sku, grado);
    db.prepare(`insert into movimientos_stock (producto_sku, grado, tipo, cantidad, stock_resultante, referencia, nota)
                values (?, ?, ?, ?, ?, ?, ?)`).run(sku, grado, tipo, Number(cantidad), stock, referencia, nota);
    revisarReposicion(sku, grado);
    return stock;
  };

  const procesarReposiciones = () => {
    const vencidas = db.prepare("select * from reposiciones where estado = 'EN_CAMINO' and fecha_llegada <= ? order by fecha_llegada").all(ahora());
    vencidas.forEach(reposicion => {
      db.prepare("update reposiciones set estado = 'RECIBIDA', recibida_en = ? where reposicion_id = ?").run(ahora(), reposicion.reposicion_id);
      moverStock(reposicion.producto_sku, reposicion.grado, 'REPOSICION', reposicion.cantidad,
        `REP-${reposicion.reposicion_id}`, 'Llegó el pedido de reposición del proveedor');
    });
    return vencidas.length;
  };

  const listarMovimientos = sku => db.prepare(`
      select m.movimiento_id as id, m.producto_sku as sku, p.nombre, m.grado, m.tipo, m.cantidad,
             m.stock_resultante as stock, m.referencia, m.nota, m.creado_en as fecha
        from movimientos_stock m
        join productos p on p.sku = m.producto_sku
       where ? is null or m.producto_sku = ?
       order by m.creado_en desc, m.movimiento_id desc
       limit 150`).all(sku || null, sku || null).map(fila => ({ ...fila }));

  const listarReposiciones = () => {
    procesarReposiciones();
    const semanaPasada = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    return db.prepare(`
        select r.reposicion_id as id, r.producto_sku as sku, p.nombre, r.grado, r.cantidad, r.estado,
               r.fecha_pedido, r.fecha_llegada, r.recibida_en
          from reposiciones r
          join productos p on p.sku = r.producto_sku
         where r.estado = 'EN_CAMINO' or r.recibida_en > ?
         order by r.estado desc, r.fecha_pedido desc
         limit 60`).all(semanaPasada).map(fila => ({
      ...fila,
      segundos_restantes: Math.max(0, Math.round((Date.parse(fila.fecha_llegada) - Date.now()) / 1000))
    }));
  };

  const enCamino = (sku, grado) => db.prepare(
    "select coalesce(sum(cantidad), 0) as total from reposiciones where producto_sku = ? and grado = ? and estado = 'EN_CAMINO'"
  ).get(sku, grado).total;

  return { moverStock, revisarReposicion, procesarReposiciones, listarMovimientos, listarReposiciones, enCamino, MINUTOS_REPOSICION };
};

module.exports = { crearStockModelo };
