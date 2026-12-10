const fallo = codigo => { throw new Error(codigo); };

const UBICACIONES = {
  Quito: ['Pichincha', 'Sierra'], Guayaquil: ['Guayas', 'Costa'], Cuenca: ['Azuay', 'Sierra'],
  Ambato: ['Tungurahua', 'Sierra'], Loja: ['Loja', 'Sierra'], Ibarra: ['Imbabura', 'Sierra'],
  Riobamba: ['Chimborazo', 'Sierra'], Latacunga: ['Cotopaxi', 'Sierra'], Manta: ['Manabí', 'Costa'],
  Portoviejo: ['Manabí', 'Costa'], Machala: ['El Oro', 'Costa'], 'Santo Domingo': ['Santo Domingo de los Tsáchilas', 'Costa'],
  Esmeraldas: ['Esmeraldas', 'Costa'], Tena: ['Napo', 'Amazonía'], Puyo: ['Pastaza', 'Amazonía'],
  'Nueva Loja': ['Sucumbíos', 'Amazonía'], 'Puerto Ayora': ['Galápagos', 'Insular']
};

const redondear = valor => Math.round(valor * 100) / 100;
const categoriaDeGrado = grado => (grado.startsWith('psa') ? 'psa' : grado === 'sealed' ? 'sealed' : 'raw');

const ciudadDeOrden = (detalle, metodoEntrega) => {
  let ciudad = '';
  try { ciudad = String(JSON.parse(detalle || '{}').shippingCity || '').trim(); } catch (err) { ciudad = ''; }
  const conMayuscula = ciudad.toLowerCase().replace(/(^|\s)\p{L}/gu, letra => letra.toUpperCase());
  return conMayuscula || (metodoEntrega === 'courier' ? 'Guayaquil' : 'Quito');
};

const ubicacionDe = ciudad => {
  const [provincia, region] = UBICACIONES[ciudad] || ['Otra provincia', 'Sierra'];
  return { ciudad, provincia, region };
};

const sumarEn = (mapa, clave, fila, extra = {}) => {
  const actual = mapa.get(clave) || { ...extra, ingresos: 0, unidades: 0, ordenes: new Set() };
  actual.ingresos += fila.subtotal;
  actual.unidades += fila.cantidad;
  actual.ordenes.add(fila.numero_orden);
  mapa.set(clave, actual);
  return actual;
};

const crearReporteModelo = db => {
  const ventas = () => db.prepare(`
    select o.numero_orden, o.fecha_creacion, o.metodo_entrega, o.detalle,
           i.sku, i.grado, i.cantidad, i.subtotal, p.nombre
      from items_orden i
      join ordenes_compra o on o.numero_orden = i.numero_orden
      join productos p on p.sku = i.sku
     where o.estado <> 'Cancelado'`).all()
    .map(fila => ({
      ...fila,
      mes: `${String(fila.fecha_creacion).slice(0, 7)}-01`,
      categoria: categoriaDeGrado(fila.grado),
      ...ubicacionDe(ciudadDeOrden(fila.detalle, fila.metodo_entrega))
    }));

  const kpis = filas => {
    const ordenes = new Set(filas.map(fila => fila.numero_orden)).size;
    const ingresos = redondear(filas.reduce((total, fila) => total + fila.subtotal, 0));
    const meses = filas.map(fila => fila.mes).sort();
    return {
      ingresos,
      unidades: filas.reduce((total, fila) => total + fila.cantidad, 0),
      ordenes,
      ticket_promedio: ordenes ? redondear(ingresos / ordenes) : null,
      desde: meses[0] || null,
      hasta: meses[meses.length - 1] || null
    };
  };

  const ventasPorMes = filas => {
    const meses = new Map();
    filas.forEach(fila => sumarEn(meses, fila.mes, fila, { mes: fila.mes }));
    const acumulados = {};
    return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map(mes => {
      const anio = mes.mes.slice(0, 4);
      acumulados[anio] = redondear((acumulados[anio] || 0) + mes.ingresos);
      return { mes: mes.mes, ingresos: redondear(mes.ingresos), unidades: mes.unidades, acumulado_anual: acumulados[anio] };
    });
  };

  const categoriasConTotales = filas => {
    const grupos = new Map();
    filas.forEach(fila => {
      const anio = Number(fila.mes.slice(0, 4));
      sumarEn(grupos, `${anio}|${fila.categoria}`, fila, { anio, categoria: fila.categoria, es_total: false });
      sumarEn(grupos, `${anio}|Total`, fila, { anio, categoria: 'Total', es_total: true });
      sumarEn(grupos, 'total', fila, { anio: null, categoria: 'Total', es_total: true });
    });
    return [...grupos.values()]
      .map(({ ordenes, ...grupo }) => ({ ...grupo, ingresos: redondear(grupo.ingresos) }))
      .sort((a, b) => (a.anio ?? 9999) - (b.anio ?? 9999) || a.es_total - b.es_total || b.ingresos - a.ingresos);
  };

  const topProductos = filas => {
    const productos = new Map();
    filas.forEach(fila => sumarEn(productos, fila.sku, fila, { sku: fila.sku, nombre: fila.nombre, categoria: fila.categoria }));
    return [...productos.values()]
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 10)
      .map(({ ordenes, ...producto }, indice) => ({ puesto: indice + 1, ...producto, ingresos: redondear(producto.ingresos) }));
  };

  const regiones = filas => {
    const total = filas.reduce((suma, fila) => suma + fila.subtotal, 0) || 1;
    const porRegion = new Map();
    filas.forEach(fila => {
      const region = porRegion.get(fila.region) || { ingresos: 0, provincias: new Map() };
      region.ingresos += fila.subtotal;
      region.provincias.set(fila.provincia, (region.provincias.get(fila.provincia) || 0) + fila.subtotal);
      porRegion.set(fila.region, region);
    });
    const participacion = valor => Math.round((1000 * valor) / total) / 10;
    return [...porRegion.entries()]
      .sort((a, b) => b[1].ingresos - a[1].ingresos)
      .flatMap(([region, datos]) => [
        { region, provincia: null, ingresos: redondear(datos.ingresos), participacion: participacion(datos.ingresos), es_total_region: true },
        ...[...datos.provincias.entries()].sort((a, b) => b[1] - a[1])
          .map(([provincia, ingresos]) => ({ region, provincia, ingresos: redondear(ingresos), participacion: participacion(ingresos), es_total_region: false }))
      ]);
  };

  const entregaCube = filas => {
    const celdas = new Map();
    filas.forEach(fila => {
      [[fila.region, fila.metodo_entrega], [fila.region, 'Todas'], ['Todas', fila.metodo_entrega], ['Todas', 'Todas']]
        .forEach(([region, entrega]) => {
          const clave = `${region}|${entrega}`;
          celdas.set(clave, { region, entrega, ingresos: (celdas.get(clave)?.ingresos || 0) + fila.subtotal });
        });
    });
    const orden = valor => (valor === 'Todas' ? 'zzz' : valor);
    return [...celdas.values()]
      .map(celda => ({ ...celda, ingresos: redondear(celda.ingresos) }))
      .sort((a, b) => orden(a.region).localeCompare(orden(b.region)) || orden(a.entrega).localeCompare(orden(b.entrega)));
  };

  const reporteDw = () => {
    const filas = ventas();
    return {
      kpis: kpis(filas),
      ventas_mes: ventasPorMes(filas),
      categorias: categoriasConTotales(filas),
      top_productos: topProductos(filas),
      regiones: regiones(filas),
      entrega_cube: entregaCube(filas)
    };
  };

  const estadoBd = () => ({
    motor: `SQLite ${db.prepare('select sqlite_version() as version').get().version}`,
    solo_supabase: true,
    ultima_carga: null,
    cargas_programadas: [],
    fragmentos: [],
    replicacion: { publicacion: null, suscriptores: [], slots: [] },
    paralelismo: { workers_maximos: 0, pruebas: [] }
  });

  const soloEnSupabase = () => fallo('SOLO_SUPABASE');

  return { reporteDw, estadoBd, soloEnSupabase };
};

module.exports = { crearReporteModelo, ciudadDeOrden, ubicacionDe };
