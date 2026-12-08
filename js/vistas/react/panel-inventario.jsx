const CLASE_CAMPO = 'w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:border-[#0F172A]';
const CLASE_ETIQUETA = 'block text-sm font-medium text-[#0F172A] mb-1';
const CLASE_BOTON_AVANZAR = 'inline-flex items-center justify-center gap-2 bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold rounded-md px-4 py-2.5 disabled:opacity-60';
const CLASE_BOTON_SECUNDARIO = 'inline-flex items-center justify-center gap-2 bg-white border border-slate-300 hover:border-[#0F172A] text-[#0F172A] text-sm font-semibold rounded-md px-4 py-2.5';
const CLASE_BOTON_PELIGRO = 'inline-flex items-center justify-center gap-2 bg-[#BE123C] hover:bg-[#9F1239] text-white text-sm font-semibold rounded-md px-4 py-2.5 disabled:opacity-60';
const GRADOS_DE_CARTA = ['raw', 'psa8', 'psa9', 'psa10'];

const MiniaturaProducto = ({ imagen, nombre = '' }) => imagen
  ? <img src={imagen} alt={nombre ? `Foto de ${nombre}` : ''} width="44" height="60" loading="lazy" className="w-11 h-[60px] object-contain bg-slate-50 border border-slate-200 rounded"
      onError={evento => { evento.currentTarget.src = 'assets/img/cards/card-back.png'; }} />
  : <span className="w-11 h-[60px] bg-slate-100 border border-slate-200 rounded inline-block" aria-hidden="true"></span>;

const Insignia = ({ tono, icono, children }) => {
  const tonos = {
    verde: 'bg-[#D1FAE5] text-[#065F46]',
    rojo: 'bg-rose-100 text-[#9F1239]',
    ambar: 'bg-[#FEF3C7] text-[#92400E]',
    gris: 'bg-slate-100 text-slate-700',
    azul: 'bg-[#EFF6FF] text-[#1D4ED8]'
  };
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold rounded px-2 py-0.5 ${tonos[tono] || tonos.gris}`}>
      {icono && <Icono nombre={icono} clase="w-3.5 h-3.5" />}
      {children}
    </span>
  );
};

const MensajeEstado = () => {
  const { texto, tipo } = AdminView.mensaje;
  const esError = tipo === 'error';
  return (
    <p id="admin-status" role="status" aria-live="polite"
      className={`text-sm min-h-[1.5rem] mb-4 flex items-center gap-1.5 font-medium ${esError ? 'text-[#BE123C]' : 'text-[#047857]'}`}>
      {texto && <Icono nombre={esError ? 'AlertCircle' : 'CheckCircle'} />}
      {texto}
    </p>
  );
};

const FormularioAcceso = () => {
  const [correo, setCorreo] = React.useState('');
  const [clave, setClave] = React.useState('');
  const [enviando, setEnviando] = React.useState(false);
  const conSesion = !!AdminControlador.tokenDeLaTienda();

  const enviar = async evento => {
    evento.preventDefault();
    setEnviando(true);
    await AdminControlador.login(correo.trim(), clave);
    setClave('');
    setEnviando(false);
  };

  return (
    <section id="admin-login" aria-labelledby="admin-login-title" className="max-w-md mx-auto bg-white border border-slate-200 rounded-lg p-6 shadow-sm">
      <span className="w-11 h-11 rounded-md bg-[#0F172A] text-[#FEF3C7] flex items-center justify-center mb-3"><Icono nombre="ShieldCheck" clase="w-6 h-6" /></span>
      <h1 id="admin-login-title" className="text-xl font-semibold mb-1">Panel de administración</h1>
      <p className="text-sm text-slate-600 mb-5">
        {conSesion && AdminView.errorAcceso
          ? 'Tu cuenta no tiene permisos de administrador. Entra con la cuenta del administrador de la tienda.'
          : 'Esta sección es solo para el administrador. Inicia sesión con tu cuenta de administrador.'}
      </p>
      <form id="admin-login-form" noValidate className="space-y-4" onSubmit={enviar}>
        <div>
          <label htmlFor="admin-email" className={CLASE_ETIQUETA}>Correo</label>
          <input id="admin-email" name="email" type="email" autoComplete="username" required className={CLASE_CAMPO}
            value={correo} onChange={evento => setCorreo(evento.target.value)} />
        </div>
        <div>
          <label htmlFor="admin-password" className={CLASE_ETIQUETA}>Contraseña</label>
          <input id="admin-password" name="password" type="password" autoComplete="current-password" required className={CLASE_CAMPO}
            value={clave} onChange={evento => setClave(evento.target.value)} />
        </div>
        <p id="admin-login-error" role="alert" aria-live="assertive" className="text-sm text-[#BE123C] min-h-[1.25rem]">{AdminView.errorAcceso}</p>
        <button type="submit" id="admin-login-submit" disabled={enviando} className={`w-full ${CLASE_BOTON_AVANZAR}`}>
          <Icono nombre="LogIn" />
          Entrar al panel
        </button>
      </form>
      <a href="index.html" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1D4ED8] hover:underline">
        <Icono nombre="ArrowLeft" />Volver a la tienda
      </a>
    </section>
  );
};

const TarjetaMetrica = ({ titulo, valor, detalle, icono, tono, alPulsar }) => {
  const tonos = { navy: 'bg-[#0F172A] text-[#FEF3C7]', verde: 'bg-[#D1FAE5] text-[#047857]', ambar: 'bg-[#FEF3C7] text-[#B45309]', rojo: 'bg-rose-100 text-[#BE123C]', azul: 'bg-[#EFF6FF] text-[#1D4ED8]' };
  const contenido = (
    <>
      <span className={`w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 ${tonos[tono]}`}><Icono nombre={icono} clase="w-5 h-5" /></span>
      <span className="text-left">
        <span className="block text-sm text-slate-600">{titulo}</span>
        <span className="block text-2xl font-bold text-[#0F172A]">{valor}</span>
        {detalle && <span className="block text-xs text-slate-600">{detalle}</span>}
      </span>
    </>
  );
  const clase = 'flex items-start gap-3 bg-white border border-slate-200 rounded-lg p-4 w-full';
  return alPulsar
    ? <button type="button" className={`${clase} hover:border-[#0F172A] transition`} onClick={alPulsar}>{contenido}</button>
    : <div className={clase}>{contenido}</div>;
};

const ResumenInventario = () => {
  const m = AdminView.metricas();
  const alertas = AdminView.productosConAlerta();
  return (
    <section aria-labelledby="admin-resumen-title">
      <h2 id="admin-resumen-title" className="sr-only">Resumen del inventario</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaMetrica titulo="Productos a la venta" valor={m.activos} detalle={`${m.ocultos} ocultos`} icono="Package" tono="navy" alPulsar={() => AdminControlador.verProductosConFiltro('activos')} />
        <TarjetaMetrica titulo="Unidades en stock" valor={m.unidades} detalle={`Valor: ${AdminView.formatoPrecio(m.valor)}`} icono="Boxes" tono="verde" />
        <TarjetaMetrica titulo="Con stock bajo" valor={m.stockBajo} detalle={`${m.agotados} agotados`} icono="AlertTriangle" tono="ambar" alPulsar={() => AdminControlador.verProductosConFiltro('bajo')} />
        <TarjetaMetrica titulo="Reposiciones en camino" valor={m.enCamino} detalle="Se piden solas" icono="Truck" tono="azul" alPulsar={() => AdminControlador.cambiarPestana('reposiciones')} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem] mt-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold mb-1">Productos que necesitan atención</h3>
          <p className="text-sm text-slate-600 mb-4">Tienen igual o menos unidades que su stock mínimo. Si no hay una reposición en camino, se pedirá con la próxima venta.</p>
          {alertas.length
            ? <ul className="divide-y divide-slate-100">
                {alertas.map(producto => (
                  <li key={producto.sku} className="py-2.5 flex items-center gap-3">
                    <MiniaturaProducto imagen={producto.imagen} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{producto.nombre}</span>
                      <span className="block text-xs text-slate-600">
                        {(producto.grados || []).filter(grado => AdminView.gradoBajo(grado)).map(grado => `${AdminView.GRADE_LABELS[grado.grado]}: ${grado.stock} (mín. ${AdminView.minimoDe(grado)})`).join(' · ')}
                      </span>
                    </span>
                    {AdminView.tieneReposicion(producto)
                      ? <Insignia tono="azul" icono="Truck">En camino</Insignia>
                      : <Insignia tono="ambar" icono="Clock">Pendiente</Insignia>}
                  </li>
                ))}
              </ul>
            : <p className="text-sm text-[#047857] flex items-center gap-1.5"><Icono nombre="CheckCircle" />Todo el inventario está sobre el mínimo.</p>}
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-base font-semibold mb-3">Cómo se mueve el stock</h3>
          <ol className="space-y-3 text-sm text-slate-700">
            <li className="flex gap-2"><Insignia tono="gris" icono="ShoppingBag">Venta</Insignia><span>Cada compra resta las unidades sola.</span></li>
            <li className="flex gap-2"><Insignia tono="ambar" icono="Undo2">Cancelación</Insignia><span>Si el cliente cancela, las unidades vuelven.</span></li>
            <li className="flex gap-2"><Insignia tono="azul" icono="Truck">Reposición</Insignia><span>Bajo el mínimo se pide al proveedor y llega en {3} minutos.</span></li>
            <li className="flex gap-2"><Insignia tono="verde" icono="PackagePlus">Ingreso</Insignia><span>Cuando llega mercadería nueva se registra con su cantidad.</span></li>
          </ol>
        </div>
      </div>
    </section>
  );
};

const FiltrosInventario = () => {
  const filtros = AdminView.filters;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="admin-search" className="block text-sm font-medium text-slate-700 mb-1">Buscar</label>
        <input id="admin-search" type="search" placeholder="Nombre, SKU o expansión" className="w-64 rounded-md border border-slate-300 px-3 py-2 text-sm"
          value={filtros.search} onChange={evento => AdminControlador.cambiarFiltro('search', evento.target.value)} />
      </div>
      <div>
        <label htmlFor="admin-category" className="block text-sm font-medium text-slate-700 mb-1">Categoría</label>
        <select id="admin-category" className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
          value={filtros.category} onChange={evento => AdminControlador.cambiarFiltro('category', evento.target.value)}>
          <option value="all">Todas</option>
          <option value="psa">Slabs PSA</option>
          <option value="raw">Raw</option>
          <option value="sealed">Sellado</option>
        </select>
      </div>
      <div>
        <label htmlFor="admin-estado" className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
        <select id="admin-estado" className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
          value={filtros.estado} onChange={evento => AdminControlador.cambiarFiltro('estado', evento.target.value)}>
          <option value="all">Todos</option>
          <option value="activos">Visibles</option>
          <option value="ocultos">Ocultos</option>
          <option value="bajo">Stock bajo</option>
          <option value="agotado">Agotados</option>
          <option value="camino">Reposición en camino</option>
        </select>
      </div>
    </div>
  );
};

const CeldaGrado = ({ grado }) => {
  const agotado = Number(grado.stock) <= 0;
  const bajo = AdminView.gradoBajo(grado);
  return (
    <li className="admin-grade flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-grade={grado.grado}>
      <span className="w-14 font-semibold text-[#0F172A]">{AdminView.GRADE_LABELS[grado.grado] || grado.grado}</span>
      <span className="min-w-[5.5rem] tabular-nums">{AdminView.formatoPrecio(grado.precio)}</span>
      <span className={`tabular-nums font-semibold ${agotado ? 'text-[#BE123C]' : bajo ? 'text-[#B45309]' : 'text-[#047857]'}`}>
        {grado.stock} u.
      </span>
      <span className="text-xs text-slate-600">mín. {AdminView.minimoDe(grado)}</span>
      {Number(grado.en_camino) > 0 && <Insignia tono="azul" icono="Truck">+{grado.en_camino} en camino</Insignia>}
    </li>
  );
};

const FilaProducto = ({ producto }) => {
  const grados = producto.grados || [];
  const textoVisible = producto.activo ? 'Visible' : 'Oculto';
  const claseVisible = producto.activo ? 'border-[#047857] text-[#047857]' : 'border-slate-400 text-slate-600';
  return (
    <tr data-sku={producto.sku} className={producto.activo ? '' : 'bg-slate-50 text-slate-600'}>
      <td className="px-3 py-3 align-top">
        <div className="flex items-start gap-3 min-w-[15rem]">
          <MiniaturaProducto imagen={producto.imagen} />
          <div>
            <p className="font-medium text-[#0F172A]">{producto.nombre}</p>
            <p className="text-xs text-slate-600">{AdminView.CATEGORY_LABELS[producto.categoria] || producto.categoria}{producto.set ? ` · ${producto.set}` : ''}</p>
            <p className="text-xs text-slate-500 font-mono">{producto.sku}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 align-top">
        {grados.length
          ? <ul className="space-y-1 min-w-[17rem]">{grados.map(grado => <CeldaGrado key={grado.grado} grado={grado} />)}</ul>
          : <span className="text-xs text-slate-600">Sin grados</span>}
      </td>
      <td className="px-3 py-3 align-top">
        <div className="flex flex-col items-start gap-1.5">
          <button type="button" data-action="toggle" aria-pressed={producto.activo ? 'true' : 'false'}
            aria-label={`${producto.activo ? 'Ocultar' : 'Mostrar'} ${producto.nombre} en la tienda`}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold rounded-md border px-2.5 py-1.5 min-h-[32px] ${claseVisible}`}
            onClick={() => AdminControlador.toggleActive(producto.sku)}>
            <Icono nombre={producto.activo ? 'Eye' : 'EyeOff'} clase="w-3.5 h-3.5" />
            {textoVisible}
          </button>
          {AdminView.estaAgotado(producto) && <Insignia tono="rojo" icono="XCircle">Agotado</Insignia>}
          {!AdminView.estaAgotado(producto) && AdminView.isLowStock(producto) && <Insignia tono="ambar" icono="AlertTriangle">Stock bajo</Insignia>}
        </div>
      </td>
      <td className="px-3 py-3 align-top">
        <div className="flex flex-col items-stretch gap-2 min-w-[10rem]">
          <button type="button" data-action="edit" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] border border-slate-300 hover:border-[#0F172A] rounded-md px-3 py-2"
            onClick={() => AdminControlador.abrirDialogo('editar', producto.sku)} aria-label={`Editar ${producto.nombre}`}>
            <Icono nombre="Pencil" clase="w-3.5 h-3.5" />Editar
          </button>
          <button type="button" data-action="incoming" className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-md px-3 py-2"
            onClick={() => AdminControlador.abrirDialogo('ingreso', producto.sku)} aria-label={`Registrar ingreso de ${producto.nombre}`}>
            <Icono nombre="PackagePlus" clase="w-3.5 h-3.5" />Registrar ingreso
          </button>
          <button type="button" data-action="delete" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] border border-[#BE123C] hover:bg-rose-50 rounded-md px-3 py-2"
            onClick={() => AdminControlador.abrirDialogo('eliminar', producto.sku)} aria-label={`Eliminar ${producto.nombre}`}>
            <Icono nombre="Trash2" clase="w-3.5 h-3.5" />Eliminar
          </button>
        </div>
      </td>
    </tr>
  );
};

const Paginacion = ({ total }) => {
  const paginas = AdminView.totalPaginas();
  if (paginas <= 1) return null;
  const actual = Math.min(AdminView.pagina, paginas);
  return (
    <nav aria-label="Páginas del inventario" className="flex items-center justify-between gap-3 mt-4 text-sm">
      <span className="text-slate-600">Página {actual} de {paginas} · {total} productos</span>
      <span className="flex gap-2">
        <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={actual <= 1} onClick={() => AdminControlador.cambiarPagina(actual - 1)}>
          <Icono nombre="ChevronLeft" />Anterior
        </button>
        <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={actual >= paginas} onClick={() => AdminControlador.cambiarPagina(actual + 1)}>
          Siguiente<Icono nombre="ChevronRight" />
        </button>
      </span>
    </nav>
  );
};

const TablaInventario = () => {
  const filtrados = AdminView.filterProducts();
  const productos = AdminView.paginaActual(filtrados);
  return (
    <section aria-labelledby="admin-productos-title">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div>
          <h2 id="admin-productos-title" className="text-lg font-semibold">Productos de la tienda</h2>
          <p id="admin-summary" className="text-sm text-slate-600">{AdminView.resumen()}</p>
        </div>
        <FiltrosInventario />
      </div>
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Productos del inventario con precio, stock y stock mínimo por grado</caption>
          <thead className="bg-slate-50 text-left text-sm font-semibold text-slate-700 border-b border-slate-200">
            <tr>
              <th scope="col" className="px-3 py-2.5">Producto</th>
              <th scope="col" className="px-3 py-2.5">Precio y stock por grado</th>
              <th scope="col" className="px-3 py-2.5">Estado</th>
              <th scope="col" className="px-3 py-2.5">Acciones</th>
            </tr>
          </thead>
          <tbody id="admin-rows" className="divide-y divide-slate-100">
            {productos.length
              ? productos.map(producto => <FilaProducto key={producto.sku} producto={producto} />)
              : <tr><td colSpan="4" className="px-3 py-8 text-center text-sm text-slate-600">No hay productos que coincidan con los filtros.</td></tr>}
          </tbody>
        </table>
      </div>
      <Paginacion total={filtrados.length} />
    </section>
  );
};

const gradosIniciales = () => ({
  raw: { activo: true, precio: '', stock: '1', minimo: '2' },
  psa8: { activo: false, precio: '', stock: '1', minimo: '0' },
  psa9: { activo: false, precio: '', stock: '1', minimo: '0' },
  psa10: { activo: false, precio: '', stock: '1', minimo: '0' },
  sealed: { activo: true, precio: '', stock: '5', minimo: '1' }
});

const formularioInicial = () => ({
  tipo: 'CARTA_INDIVIDUAL', nombre: '', numero: '', rareza: 'Rara', energia: 'Incoloro', categoria: 'raw',
  setElegido: '', setNuevo: '', anio: String(new Date().getFullYear()), descripcion: '', imagen: '', sobres: '1',
  psaAutomatico: true, grados: gradosIniciales()
});

const precioMostrado = (formulario, grado) => {
  if (!grado.startsWith('psa') || !formulario.psaAutomatico) return formulario.grados[grado].precio;
  const calculados = AdminView.psaFromRaw(formulario.grados.raw.precio);
  return calculados ? calculados[grado].toFixed(2) : '';
};

const gradosParaEnviar = formulario => {
  const lista = formulario.tipo === 'PRODUCTO_SELLADO' ? ['sealed'] : GRADOS_DE_CARTA;
  return lista
    .filter(grado => formulario.tipo === 'PRODUCTO_SELLADO' || formulario.grados[grado].activo)
    .map(grado => ({
      grado,
      precio: precioMostrado(formulario, grado),
      stock: formulario.grados[grado].stock,
      stock_minimo: formulario.grados[grado].minimo
    }));
};

const datosDelFormulario = formulario => ({
  tipo: formulario.tipo,
  nombre: formulario.nombre.trim(),
  categoria: formulario.tipo === 'PRODUCTO_SELLADO' ? 'sealed' : formulario.categoria,
  numero: formulario.numero.trim(),
  rareza: formulario.rareza.trim(),
  energia: formulario.energia,
  setElegido: formulario.setElegido,
  codigo_set: formulario.setElegido && formulario.setElegido !== 'nuevo' ? formulario.setElegido : '',
  set_nuevo: formulario.setElegido === 'nuevo' ? formulario.setNuevo.trim() : '',
  anio: formulario.anio,
  descripcion: formulario.descripcion.trim(),
  imagen: formulario.imagen.trim(),
  sobres: formulario.sobres,
  grados: gradosParaEnviar(formulario)
});

const FilaGradoNuevo = ({ formulario, grado, alCambiarGrado }) => {
  const datos = formulario.grados[grado];
  const esSellado = grado === 'sealed';
  const calculado = grado.startsWith('psa') && formulario.psaAutomatico;
  const habilitado = esSellado || datos.activo;
  return (
    <tr>
      <th scope="row" className="px-3 py-2 text-left font-medium">
        {esSellado
          ? 'Sellado'
          : <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#047857]" checked={datos.activo}
                onChange={evento => alCambiarGrado(grado, 'activo', evento.target.checked)} />
              {AdminView.GRADE_LABELS[grado]}
            </label>}
      </th>
      <td className="px-3 py-2">
        <label htmlFor={`nuevo-${grado}-precio`} className="sr-only">Precio {AdminView.GRADE_LABELS[grado]} en USD</label>
        <input id={`nuevo-${grado}-precio`} type="number" min="0.01" step="0.01" inputMode="decimal" disabled={!habilitado} readOnly={calculado}
          className={`w-28 rounded-md border border-slate-300 px-2 py-1.5 text-sm ${calculado ? 'bg-slate-100' : 'bg-white'}`}
          value={precioMostrado(formulario, grado)} onChange={evento => alCambiarGrado(grado, 'precio', evento.target.value)} />
      </td>
      <td className="px-3 py-2">
        <label htmlFor={`nuevo-${grado}-stock`} className="sr-only">Unidades recibidas {AdminView.GRADE_LABELS[grado]}</label>
        <input id={`nuevo-${grado}-stock`} type="number" min="0" step="1" inputMode="numeric" disabled={!habilitado}
          className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white"
          value={datos.stock} onChange={evento => alCambiarGrado(grado, 'stock', evento.target.value)} />
      </td>
      <td className="px-3 py-2">
        <label htmlFor={`nuevo-${grado}-minimo`} className="sr-only">Stock mínimo {AdminView.GRADE_LABELS[grado]}</label>
        <input id={`nuevo-${grado}-minimo`} type="number" min="0" step="1" inputMode="numeric" disabled={!habilitado}
          className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white"
          value={datos.minimo} onChange={evento => alCambiarGrado(grado, 'minimo', evento.target.value)} />
      </td>
    </tr>
  );
};

const SelectorExpansionAdmin = ({ formulario, alCambiar }) => (
  <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
    <div>
      <label htmlFor="nuevo-set" className={CLASE_ETIQUETA}>Expansión</label>
      <select id="nuevo-set" className={CLASE_CAMPO} value={formulario.setElegido} onChange={evento => alCambiar('setElegido', evento.target.value)}>
        <option value="">Sin expansión</option>
        {AdminView.sets.map(set => <option key={set.codigo} value={set.codigo}>{set.nombre}</option>)}
        <option value="nuevo">Otra expansión (escribir nombre)</option>
      </select>
    </div>
    {formulario.setElegido === 'nuevo' && (
      <div className="grid grid-cols-[1fr_6rem] gap-3 sm:col-span-2">
        <div>
          <label htmlFor="nuevo-set-nombre" className={CLASE_ETIQUETA}>Nombre de la expansión</label>
          <input id="nuevo-set-nombre" className={CLASE_CAMPO} value={formulario.setNuevo} onChange={evento => alCambiar('setNuevo', evento.target.value)} />
        </div>
        <div>
          <label htmlFor="nuevo-set-anio" className={CLASE_ETIQUETA}>Año</label>
          <input id="nuevo-set-anio" type="number" min="1996" max="2100" className={CLASE_CAMPO} value={formulario.anio} onChange={evento => alCambiar('anio', evento.target.value)} />
        </div>
      </div>
    )}
  </div>
);

const DatosDeCarta = ({ formulario, alCambiar }) => (
  <div className="grid gap-4 sm:grid-cols-3">
    <div>
      <label htmlFor="nuevo-numero" className={CLASE_ETIQUETA}>Número de carta</label>
      <input id="nuevo-numero" className={CLASE_CAMPO} placeholder="Ej. 160/159" value={formulario.numero} onChange={evento => alCambiar('numero', evento.target.value)} />
    </div>
    <div>
      <label htmlFor="nuevo-rareza" className={CLASE_ETIQUETA}>Rareza</label>
      <input id="nuevo-rareza" list="lista-rarezas" className={CLASE_CAMPO} value={formulario.rareza} onChange={evento => alCambiar('rareza', evento.target.value)} />
      <datalist id="lista-rarezas">{AdminView.RAREZAS.map(rareza => <option key={rareza} value={rareza} />)}</datalist>
    </div>
    <div>
      <label htmlFor="nuevo-energia" className={CLASE_ETIQUETA}>Tipo de energía</label>
      <select id="nuevo-energia" className={CLASE_CAMPO} value={formulario.energia} onChange={evento => alCambiar('energia', evento.target.value)}>
        {AdminView.ENERGIAS.map(energia => <option key={energia} value={energia}>{energia}</option>)}
      </select>
    </div>
    <fieldset className="sm:col-span-3">
      <legend className={CLASE_ETIQUETA}>¿Dónde se muestra en el catálogo?</legend>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="inline-flex items-center gap-2"><input type="radio" name="nuevo-categoria" value="raw" className="accent-[#047857]" checked={formulario.categoria === 'raw'} onChange={() => alCambiar('categoria', 'raw')} />Cartas raw</label>
        <label className="inline-flex items-center gap-2"><input type="radio" name="nuevo-categoria" value="psa" className="accent-[#047857]" checked={formulario.categoria === 'psa'} onChange={() => alCambiar('categoria', 'psa')} />Slabs PSA</label>
      </div>
    </fieldset>
  </div>
);

const TablaGradosNuevos = ({ formulario, alCambiar, alCambiarGrado }) => {
  const esSellado = formulario.tipo === 'PRODUCTO_SELLADO';
  const grados = esSellado ? ['sealed'] : GRADOS_DE_CARTA;
  return (
    <fieldset id="nuevo-grados" tabIndex="-1">
      <legend className="text-base font-semibold mb-1">Precio y unidades que llegaron</legend>
      <p className="text-sm text-slate-600 mb-3">
        {esSellado
          ? 'Las unidades recibidas entran al stock como "Ingreso de mercadería".'
          : 'Marca los grados que llegaron. Los precios PSA se calculan desde el precio Raw (×1,6 PSA 8 · ×2,4 PSA 9 · ×4,5 PSA 10).'}
      </p>
      {!esSellado && (
        <label className="inline-flex items-center gap-2 text-sm mb-3 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-[#047857]" checked={formulario.psaAutomatico} onChange={evento => alCambiar('psaAutomatico', evento.target.checked)} />
          Calcular los precios PSA automáticamente
        </label>
      )}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left">
            <tr>
              <th scope="col" className="px-3 py-2">Grado</th>
              <th scope="col" className="px-3 py-2">Precio (USD)</th>
              <th scope="col" className="px-3 py-2">Unidades recibidas</th>
              <th scope="col" className="px-3 py-2">Stock mínimo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {grados.map(grado => <FilaGradoNuevo key={grado} formulario={formulario} grado={grado} alCambiarGrado={alCambiarGrado} />)}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
};

const FormularioNuevoProducto = () => {
  const [formulario, setFormulario] = React.useState(formularioInicial);
  const [error, setError] = React.useState('');
  const [enviando, setEnviando] = React.useState(false);
  const [buscando, setBuscando] = React.useState(false);
  const esSellado = formulario.tipo === 'PRODUCTO_SELLADO';

  const alCambiar = (campo, valor) => setFormulario(actual => ({ ...actual, [campo]: valor }));
  const alCambiarGrado = (grado, campo, valor) => setFormulario(actual => ({
    ...actual, grados: { ...actual.grados, [grado]: { ...actual.grados[grado], [campo]: valor } }
  }));

  const completar = async () => {
    setBuscando(true);
    setError('');
    const datos = await AdminControlador.completarDesdeApi(formulario.nombre);
    setBuscando(false);
    if (!datos) {
      setError('No encontramos esa carta en la base pública. Completa los datos a mano.');
      return;
    }
    const set = AdminView.sets.find(item => item.nombre.toLowerCase().startsWith(String(datos.set || '').toLowerCase()));
    setFormulario(actual => ({
      ...actual,
      nombre: datos.nombre, numero: datos.numero || actual.numero, rareza: datos.rareza || actual.rareza, imagen: datos.imagen || actual.imagen,
      setElegido: set ? set.codigo : 'nuevo', setNuevo: set ? actual.setNuevo : (datos.set || '')
    }));
  };

  const enviar = async evento => {
    evento.preventDefault();
    setEnviando(true);
    const resultado = await AdminControlador.crearProducto(datosDelFormulario(formulario));
    setEnviando(false);
    if (!resultado) return;
    setError(resultado.texto);
    const campo = document.getElementById(resultado.campo);
    if (campo) campo.focus();
  };

  return (
    <section aria-labelledby="admin-nuevo-title" className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
      <h2 id="admin-nuevo-title" className="text-lg font-semibold mb-1">Agregar un producto que llegó</h2>
      <p className="text-sm text-slate-600 mb-5">Completa los datos y las unidades recibidas. Al guardar, el producto aparece en la tienda y su stock queda registrado en el historial.</p>
      <form id="admin-nuevo-form" noValidate className="space-y-6" onSubmit={enviar}>
        <fieldset>
          <legend className={CLASE_ETIQUETA}>Tipo de producto</legend>
          <div className="flex flex-wrap gap-3">
            {[['CARTA_INDIVIDUAL', 'Carta', 'Layers'], ['PRODUCTO_SELLADO', 'Sobre o caja sellada', 'Package']].map(([valor, texto, icono]) => (
              <label key={valor} className={`inline-flex items-center gap-2 border rounded-md px-3 py-2 cursor-pointer text-sm ${formulario.tipo === valor ? 'border-[#0F172A] bg-slate-50 font-semibold' : 'border-slate-300'}`}>
                <input type="radio" name="nuevo-tipo" value={valor} className="accent-[#047857]" checked={formulario.tipo === valor} onChange={() => alCambiar('tipo', valor)} />
                <Icono nombre={icono} />{texto}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 lg:grid-cols-[1fr_12rem]">
          <div className="space-y-4">
            <div>
              <label htmlFor="nuevo-nombre" className={CLASE_ETIQUETA}>Nombre del producto</label>
              <div className="flex gap-2">
                <input id="nuevo-nombre" required className={CLASE_CAMPO} placeholder={esSellado ? 'Ej. Booster Box Surging Sparks' : 'Ej. Pikachu ex'}
                  value={formulario.nombre} onChange={evento => alCambiar('nombre', evento.target.value)} />
                {!esSellado && (
                  <button type="button" className={`${CLASE_BOTON_SECUNDARIO} whitespace-nowrap`} onClick={completar} disabled={buscando}>
                    <Icono nombre="Search" />{buscando ? 'Buscando…' : 'Completar desde la API'}
                  </button>
                )}
              </div>
            </div>
            {esSellado
              ? <div className="w-48">
                  <label htmlFor="nuevo-sobres" className={CLASE_ETIQUETA}>Sobres por unidad</label>
                  <input id="nuevo-sobres" type="number" min="1" className={CLASE_CAMPO} value={formulario.sobres} onChange={evento => alCambiar('sobres', evento.target.value)} />
                </div>
              : <DatosDeCarta formulario={formulario} alCambiar={alCambiar} />}
            <SelectorExpansionAdmin formulario={formulario} alCambiar={alCambiar} />
            <div>
              <label htmlFor="nuevo-descripcion" className={CLASE_ETIQUETA}>Descripción</label>
              <textarea id="nuevo-descripcion" rows="3" className={CLASE_CAMPO} value={formulario.descripcion} onChange={evento => alCambiar('descripcion', evento.target.value)} />
            </div>
            <div>
              <label htmlFor="nuevo-imagen" className={CLASE_ETIQUETA}>URL de la imagen</label>
              <input id="nuevo-imagen" type="url" className={CLASE_CAMPO} placeholder="https://…" value={formulario.imagen} onChange={evento => alCambiar('imagen', evento.target.value)} />
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-1">Vista previa</p>
            <div className="aspect-[5/7] bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden">
              {formulario.imagen
                ? <img src={formulario.imagen} alt={`Vista previa de ${formulario.nombre || 'el producto'}`} width="180" height="252" className="w-full h-full object-contain"
                    onError={evento => { evento.currentTarget.src = 'assets/img/cards/card-back.png'; }} />
                : <span className="text-xs text-slate-600 px-4 text-center">Pega la URL de la foto para verla aquí</span>}
            </div>
          </div>
        </div>

        <TablaGradosNuevos formulario={formulario} alCambiar={alCambiar} alCambiarGrado={alCambiarGrado} />

        <p id="admin-nuevo-error" role="alert" aria-live="assertive" className="text-sm text-[#BE123C] min-h-[1.25rem] flex items-center gap-1.5">
          {error && <Icono nombre="AlertCircle" />}{error}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="submit" id="admin-nuevo-submit" disabled={enviando} className={CLASE_BOTON_AVANZAR}>
            <Icono nombre="PackagePlus" />{enviando ? 'Guardando…' : 'Crear producto'}
          </button>
          <button type="button" className={CLASE_BOTON_SECUNDARIO} onClick={() => { setFormulario(formularioInicial()); setError(''); }}>
            Limpiar formulario
          </button>
        </div>
      </form>
    </section>
  );
};

const insigniaDeMovimiento = tipo => ({
  VENTA: ['gris', 'ShoppingBag'],
  CANCELACION: ['ambar', 'Undo2'],
  INGRESO: ['verde', 'PackagePlus'],
  REPOSICION: ['azul', 'Truck']
}[tipo] || ['gris', 'Circle']);

const HistorialMovimientos = () => {
  const productos = [...AdminView.products].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return (
    <section aria-labelledby="admin-mov-title">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div>
          <h2 id="admin-mov-title" className="text-lg font-semibold">Movimientos de stock</h2>
          <p className="text-sm text-slate-600">Cada cambio de stock queda registrado: nadie lo escribe a mano.</p>
        </div>
        <div>
          <label htmlFor="admin-mov-producto" className="block text-sm font-medium text-slate-700 mb-1">Producto</label>
          <select id="admin-mov-producto" className="rounded-md border border-slate-300 px-3 py-2 text-sm bg-white max-w-xs"
            value={AdminView.filtroMovimientos} onChange={evento => AdminControlador.cargarMovimientos(evento.target.value)}>
            <option value="">Todos los productos</option>
            {productos.map(producto => <option key={producto.sku} value={producto.sku}>{producto.nombre}</option>)}
          </select>
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table id="admin-movimientos" className="w-full text-sm">
          <caption className="sr-only">Historial de movimientos de stock</caption>
          <thead className="bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200">
            <tr>
              <th scope="col" className="px-3 py-2.5">Fecha</th>
              <th scope="col" className="px-3 py-2.5">Producto</th>
              <th scope="col" className="px-3 py-2.5">Movimiento</th>
              <th scope="col" className="px-3 py-2.5 text-right">Cantidad</th>
              <th scope="col" className="px-3 py-2.5 text-right">Stock final</th>
              <th scope="col" className="px-3 py-2.5">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {AdminView.movimientos.length
              ? AdminView.movimientos.map(movimiento => {
                const [tono, icono] = insigniaDeMovimiento(movimiento.tipo);
                return (
                  <tr key={movimiento.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap">{AdminView.formatoFecha(movimiento.fecha)}</td>
                    <td className="px-3 py-2.5">{movimiento.nombre} <span className="text-slate-600">· {AdminView.GRADE_LABELS[movimiento.grado] || movimiento.grado}</span></td>
                    <td className="px-3 py-2.5"><Insignia tono={tono} icono={icono}>{AdminView.MOVEMENT_LABELS[movimiento.tipo] || movimiento.tipo}</Insignia></td>
                    <td className={`px-3 py-2.5 text-right tabular-nums font-semibold ${movimiento.cantidad < 0 ? 'text-[#0F172A]' : 'text-[#047857]'}`}>
                      {movimiento.cantidad > 0 ? `+${movimiento.cantidad}` : movimiento.cantidad}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{movimiento.stock}</td>
                    <td className="px-3 py-2.5 text-slate-600">{[movimiento.referencia, movimiento.nota].filter(Boolean).join(' · ')}</td>
                  </tr>
                );
              })
              : <tr><td colSpan="6" className="px-3 py-8 text-center text-slate-600">Todavía no hay movimientos registrados.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const usarReloj = () => {
  const [ahora, setAhora] = React.useState(() => Date.now());
  React.useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(intervalo);
  }, []);
  return ahora;
};

const ListaReposiciones = () => {
  const ahora = usarReloj();
  const enCamino = AdminView.reposiciones.filter(reposicion => reposicion.estado === 'EN_CAMINO');
  const vencida = enCamino.some(reposicion => Date.parse(reposicion.fecha_llegada) <= ahora);
  const avisado = React.useRef(false);

  React.useEffect(() => {
    if (vencida && !avisado.current) {
      avisado.current = true;
      AdminControlador.reposicionLlego().then(() => { avisado.current = false; });
    }
  }, [vencida]);

  return (
    <section aria-labelledby="admin-rep-title">
      <h2 id="admin-rep-title" className="text-lg font-semibold">Reposiciones automáticas</h2>
      <p className="text-sm text-slate-600 mb-4">
        Cuando un grado queda igual o por debajo de su stock mínimo, el sistema pide más unidades al proveedor. Al llegar, el stock sube solo.
      </p>
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table id="admin-reposiciones" className="w-full text-sm">
          <caption className="sr-only">Pedidos de reposición al proveedor</caption>
          <thead className="bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200">
            <tr>
              <th scope="col" className="px-3 py-2.5">Producto</th>
              <th scope="col" className="px-3 py-2.5 text-right">Unidades</th>
              <th scope="col" className="px-3 py-2.5">Estado</th>
              <th scope="col" className="px-3 py-2.5">Pedido</th>
              <th scope="col" className="px-3 py-2.5">Llegada</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {AdminView.reposiciones.length
              ? AdminView.reposiciones.map(reposicion => (
                <tr key={reposicion.id}>
                  <td className="px-3 py-2.5">{reposicion.nombre} <span className="text-slate-600">· {AdminView.GRADE_LABELS[reposicion.grado] || reposicion.grado}</span></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">+{reposicion.cantidad}</td>
                  <td className="px-3 py-2.5">
                    {reposicion.estado === 'EN_CAMINO'
                      ? <Insignia tono="azul" icono="Truck">En camino</Insignia>
                      : <Insignia tono="verde" icono="CheckCircle">Recibida</Insignia>}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{AdminView.formatoFecha(reposicion.fecha_pedido)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {reposicion.estado === 'EN_CAMINO'
                      ? <span className="tabular-nums">Llega en {AdminView.cuentaRegresiva(reposicion.fecha_llegada, ahora)}</span>
                      : AdminView.formatoFecha(reposicion.recibida_en)}
                  </td>
                </tr>
              ))
              : <tr><td colSpan="5" className="px-3 py-8 text-center text-slate-600">No hay reposiciones. Se crean solas cuando un producto baja de su stock mínimo.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
};

const VentanaDialogo = ({ titulo, idTitulo, children }) => {
  const referencia = React.useRef(null);
  React.useEffect(() => {
    const dialogo = referencia.current;
    if (dialogo && typeof dialogo.showModal === 'function' && !dialogo.open) dialogo.showModal();
  }, []);
  return (
    <dialog ref={referencia} aria-labelledby={idTitulo} className="admin-dialog rounded-lg p-0 w-[min(40rem,calc(100vw-2rem))] shadow-xl backdrop:bg-slate-900/60"
      onCancel={evento => { evento.preventDefault(); AdminControlador.cerrarDialogo(); }}>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <h2 id={idTitulo} className="text-lg font-semibold">{titulo}</h2>
          <button type="button" onClick={AdminControlador.cerrarDialogo} aria-label="Cerrar" className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100">
            <Icono nombre="X" clase="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

const borradorDePrecios = producto => Object.fromEntries((producto.grados || []).map(grado => [
  grado.grado, { precio: String(grado.precio ?? ''), minimo: String(AdminView.minimoDe(grado)) }
]));

const CamposDeCartaEditables = ({ datos, alCambiar }) => (
  <div className="grid gap-4 sm:grid-cols-3">
    <div>
      <label htmlFor="editar-numero" className={CLASE_ETIQUETA}>Número</label>
      <input id="editar-numero" className={CLASE_CAMPO} value={datos.numero} onChange={evento => alCambiar('numero', evento.target.value)} />
    </div>
    <div>
      <label htmlFor="editar-rareza" className={CLASE_ETIQUETA}>Rareza</label>
      <input id="editar-rareza" list="lista-rarezas-editar" className={CLASE_CAMPO} value={datos.rareza} onChange={evento => alCambiar('rareza', evento.target.value)} />
      <datalist id="lista-rarezas-editar">{AdminView.RAREZAS.map(rareza => <option key={rareza} value={rareza} />)}</datalist>
    </div>
    <div>
      <label htmlFor="editar-energia" className={CLASE_ETIQUETA}>Energía</label>
      <select id="editar-energia" className={CLASE_CAMPO} value={datos.energia} onChange={evento => alCambiar('energia', evento.target.value)}>
        {[...new Set([datos.energia, ...AdminView.ENERGIAS])].filter(Boolean).map(energia => <option key={energia} value={energia}>{energia}</option>)}
      </select>
    </div>
  </div>
);

const TablaPreciosEditables = ({ producto, precios, psaAutomatico, alCambiarPrecio, alCambiarAutomatico }) => {
  const tieneRaw = (producto.grados || []).some(grado => grado.grado === 'raw');
  return (
    <fieldset>
      <legend className="text-base font-semibold mb-1">Precios y stock mínimo</legend>
      <p className="text-sm text-slate-600 mb-2">El stock actual no se escribe: cambia solo con ventas, cancelaciones, reposiciones e ingresos.</p>
      {tieneRaw && (
        <label className="inline-flex items-center gap-2 text-sm mb-2 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-[#047857]" checked={psaAutomatico} onChange={evento => alCambiarAutomatico(evento.target.checked)} />
          Calcular los precios PSA automáticamente desde Raw
        </label>
      )}
      <table className="w-full text-sm border border-slate-200 rounded-lg">
        <thead className="bg-slate-50 text-left">
          <tr>
            <th scope="col" className="px-3 py-2">Grado</th>
            <th scope="col" className="px-3 py-2">Precio (USD)</th>
            <th scope="col" className="px-3 py-2">Stock mínimo</th>
            <th scope="col" className="px-3 py-2 text-right">Stock actual</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {(producto.grados || []).map(grado => {
            const calculado = psaAutomatico && tieneRaw && grado.grado.startsWith('psa');
            return (
              <tr key={grado.grado}>
                <th scope="row" className="px-3 py-2 text-left font-medium">{AdminView.GRADE_LABELS[grado.grado]}</th>
                <td className="px-3 py-2">
                  <label htmlFor={AdminView.inputId(producto.sku, grado.grado, 'precio')} className="sr-only">Precio {AdminView.GRADE_LABELS[grado.grado]}</label>
                  <input id={AdminView.inputId(producto.sku, grado.grado, 'precio')} type="number" min="0.01" step="0.01" readOnly={calculado}
                    className={`w-28 rounded-md border border-slate-300 px-2 py-1.5 text-sm ${calculado ? 'bg-slate-100' : 'bg-white'}`}
                    value={precios[grado.grado].precio} onChange={evento => alCambiarPrecio(grado.grado, 'precio', evento.target.value)} />
                </td>
                <td className="px-3 py-2">
                  <label htmlFor={AdminView.inputId(producto.sku, grado.grado, 'minimo')} className="sr-only">Stock mínimo {AdminView.GRADE_LABELS[grado.grado]}</label>
                  <input id={AdminView.inputId(producto.sku, grado.grado, 'minimo')} type="number" min="0" step="1"
                    className="w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white"
                    value={precios[grado.grado].minimo} onChange={evento => alCambiarPrecio(grado.grado, 'minimo', evento.target.value)} />
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{grado.stock}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </fieldset>
  );
};

const DialogoEditar = ({ producto }) => {
  const [datos, setDatos] = React.useState(() => ({
    nombre: producto.nombre || '', descripcion: producto.descripcion || '', imagen: producto.imagen || '',
    numero: producto.numero || '', rareza: producto.rareza || '', energia: producto.energia || ''
  }));
  const [precios, setPrecios] = React.useState(() => borradorDePrecios(producto));
  const [psaAutomatico, setPsaAutomatico] = React.useState(false);
  const [error, setError] = React.useState('');
  const [guardando, setGuardando] = React.useState(false);
  const esCarta = producto.tipo !== 'PRODUCTO_SELLADO';

  const alCambiar = (campo, valor) => setDatos(actual => ({ ...actual, [campo]: valor }));
  const aplicarPsa = (borrador, activo) => {
    const calculados = activo && borrador.raw ? AdminView.psaFromRaw(borrador.raw.precio) : null;
    if (!calculados) return borrador;
    const nuevo = { ...borrador };
    Object.entries(calculados).forEach(([grado, precio]) => {
      if (nuevo[grado]) nuevo[grado] = { ...nuevo[grado], precio: precio.toFixed(2) };
    });
    return nuevo;
  };
  const alCambiarPrecio = (grado, campo, valor) => setPrecios(actual => aplicarPsa({ ...actual, [grado]: { ...actual[grado], [campo]: valor } }, psaAutomatico));
  const alCambiarAutomatico = activo => {
    setPsaAutomatico(activo);
    setPrecios(actual => aplicarPsa(actual, activo));
  };

  const guardar = async evento => {
    evento.preventDefault();
    setGuardando(true);
    const editados = Object.entries(precios).map(([grado, valores]) => ({ grado, precio: valores.precio.trim(), stock_minimo: valores.minimo.trim() }));
    const resultado = await AdminControlador.guardarEdicion(producto.sku, datos, editados);
    setGuardando(false);
    if (!resultado) return;
    setError(resultado.texto);
    const id = resultado.campo === 'nombre' ? 'editar-nombre' : AdminView.inputId(producto.sku, resultado.grado || '', resultado.campo);
    const campo = document.getElementById(id);
    if (campo) campo.focus();
  };

  return (
    <VentanaDialogo titulo={`Editar ${producto.nombre}`} idTitulo="admin-editar-title">
      <form id="admin-editar-form" noValidate className="space-y-4" onSubmit={guardar}>
        <div>
          <label htmlFor="editar-nombre" className={CLASE_ETIQUETA}>Nombre</label>
          <input id="editar-nombre" className={CLASE_CAMPO} value={datos.nombre} onChange={evento => alCambiar('nombre', evento.target.value)} />
        </div>
        {esCarta && <CamposDeCartaEditables datos={datos} alCambiar={alCambiar} />}
        <div>
          <label htmlFor="editar-descripcion" className={CLASE_ETIQUETA}>Descripción</label>
          <textarea id="editar-descripcion" rows="2" className={CLASE_CAMPO} value={datos.descripcion} onChange={evento => alCambiar('descripcion', evento.target.value)} />
        </div>
        <div>
          <label htmlFor="editar-imagen" className={CLASE_ETIQUETA}>URL de la imagen</label>
          <input id="editar-imagen" type="url" className={CLASE_CAMPO} value={datos.imagen} onChange={evento => alCambiar('imagen', evento.target.value)} />
        </div>
        <TablaPreciosEditables producto={producto} precios={precios} psaAutomatico={psaAutomatico}
          alCambiarPrecio={alCambiarPrecio} alCambiarAutomatico={alCambiarAutomatico} />
        <p role="alert" aria-live="assertive" className="text-sm text-[#BE123C] min-h-[1.25rem]">{error}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={CLASE_BOTON_SECUNDARIO} onClick={AdminControlador.cerrarDialogo}>Cancelar</button>
          <button type="submit" disabled={guardando} className={CLASE_BOTON_AVANZAR}><Icono nombre="Save" />{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </form>
    </VentanaDialogo>
  );
};

const DialogoIngreso = ({ producto }) => {
  const grados = producto.grados || [];
  const [grado, setGrado] = React.useState(grados[0] ? grados[0].grado : '');
  const [cantidad, setCantidad] = React.useState('1');
  const [nota, setNota] = React.useState('');
  const [error, setError] = React.useState('');
  const [guardando, setGuardando] = React.useState(false);
  const actual = grados.find(item => item.grado === grado);

  const guardar = async evento => {
    evento.preventDefault();
    setGuardando(true);
    const resultado = await AdminControlador.registrarIngreso(producto.sku, grado, cantidad, nota.trim());
    setGuardando(false);
    if (resultado) setError(resultado);
  };

  return (
    <VentanaDialogo titulo="Registrar ingreso de mercadería" idTitulo="admin-ingreso-title">
      <p className="text-sm text-slate-600 mb-4">{producto.nombre}. Las unidades se suman al stock y quedan en el historial como "Ingreso de mercadería".</p>
      <form id="admin-ingreso-form" noValidate className="space-y-4" onSubmit={guardar}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ingreso-grado" className={CLASE_ETIQUETA}>Grado</label>
            <select id="ingreso-grado" className={CLASE_CAMPO} value={grado} onChange={evento => setGrado(evento.target.value)}>
              {grados.map(item => <option key={item.grado} value={item.grado}>{AdminView.GRADE_LABELS[item.grado]} (hay {item.stock})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ingreso-cantidad" className={CLASE_ETIQUETA}>Unidades recibidas</label>
            <input id="ingreso-cantidad" type="number" min="1" step="1" className={CLASE_CAMPO} value={cantidad} onChange={evento => setCantidad(evento.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="ingreso-nota" className={CLASE_ETIQUETA}>Nota (opcional)</label>
          <input id="ingreso-nota" className={CLASE_CAMPO} placeholder="Ej. Factura del proveedor 001-245" value={nota} onChange={evento => setNota(evento.target.value)} />
        </div>
        {actual && <p className="text-sm text-slate-700">Stock después del ingreso: <strong>{Number(actual.stock) + (Number.parseInt(cantidad, 10) || 0)}</strong> unidades.</p>}
        <p role="alert" aria-live="assertive" className="text-sm text-[#BE123C] min-h-[1.25rem]">{error}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={CLASE_BOTON_SECUNDARIO} onClick={AdminControlador.cerrarDialogo}>Cancelar</button>
          <button type="submit" disabled={guardando} className={CLASE_BOTON_AVANZAR}><Icono nombre="PackagePlus" />Registrar ingreso</button>
        </div>
      </form>
    </VentanaDialogo>
  );
};

const DialogoEliminar = ({ producto }) => {
  const [eliminando, setEliminando] = React.useState(false);
  const eliminar = async () => {
    setEliminando(true);
    await AdminControlador.eliminarProducto(producto.sku);
    setEliminando(false);
  };
  return (
    <VentanaDialogo titulo="¿Eliminar este producto?" idTitulo="admin-eliminar-title">
      <div className="flex gap-3 items-start mb-5">
        <span className="w-10 h-10 rounded-full bg-rose-100 text-[#BE123C] flex items-center justify-center flex-shrink-0"><Icono nombre="Trash2" clase="w-5 h-5" /></span>
        <p className="text-sm text-slate-700">
          Se borrará <strong>{producto.nombre}</strong> del inventario y de la tienda. Esta acción no se puede deshacer.
          Si el producto ya tiene ventas, no se puede borrar: en ese caso usa "Ocultar".
        </p>
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className={CLASE_BOTON_SECUNDARIO} onClick={AdminControlador.cerrarDialogo}>Cancelar</button>
        <button type="button" disabled={eliminando} className={CLASE_BOTON_PELIGRO} onClick={eliminar}><Icono nombre="Trash2" />Eliminar producto</button>
      </div>
    </VentanaDialogo>
  );
};

const DialogoActual = () => {
  const dialogo = AdminView.dialogo;
  const producto = dialogo ? AdminView.producto(dialogo.sku) : null;
  if (!producto) return null;
  const componentes = { editar: DialogoEditar, ingreso: DialogoIngreso, eliminar: DialogoEliminar };
  const Componente = componentes[dialogo.tipo];
  return Componente ? <Componente key={`${dialogo.tipo}-${producto.sku}`} producto={producto} /> : null;
};

const PestanasAdmin = () => (
  <div role="tablist" aria-label="Secciones del panel" className="flex gap-1 overflow-x-auto border-b border-slate-200 mb-5">
    {AdminView.PESTANAS.map(pestana => {
      const activa = AdminView.pestana === pestana.id;
      return (
        <button key={pestana.id} type="button" role="tab" id={`tab-${pestana.id}`} aria-selected={activa ? 'true' : 'false'} aria-controls="admin-contenido"
          className={`inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px ${activa ? 'border-[#0F172A] text-[#0F172A]' : 'border-transparent text-slate-600 hover:text-[#0F172A]'}`}
          onClick={() => AdminControlador.cambiarPestana(pestana.id)}>
          <Icono nombre={pestana.icono} />{pestana.titulo}
        </button>
      );
    })}
  </div>
);

const ContenidoPestana = () => {
  const contenidos = {
    resumen: ResumenInventario,
    productos: TablaInventario,
    nuevo: FormularioNuevoProducto,
    movimientos: HistorialMovimientos,
    reposiciones: ListaReposiciones
  };
  const Componente = contenidos[AdminView.pestana] || ResumenInventario;
  return <div id="admin-contenido" role="tabpanel" aria-labelledby={`tab-${AdminView.pestana}`}><Componente /></div>;
};

const Inventario = () => (
  <section id="admin-panel" aria-labelledby="admin-panel-title">
    <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
      <div>
        <p className="text-sm font-semibold text-[#1D4ED8]">Administración</p>
        <h1 id="admin-panel-title" tabIndex="-1" className="text-2xl font-semibold">Panel de administración</h1>
        {AdminView.pestana !== 'productos' && <p className="text-sm text-slate-600">{AdminView.products.length} productos en el inventario</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={CLASE_BOTON_AVANZAR} onClick={() => AdminControlador.cambiarPestana('nuevo')}>
          <Icono nombre="PackagePlus" />Nuevo producto
        </button>
        <button type="button" id="admin-logout" onClick={AdminControlador.logout} className={CLASE_BOTON_SECUNDARIO}>
          <Icono nombre="LogOut" />Cerrar sesión
        </button>
      </div>
    </div>
    <PestanasAdmin />
    <MensajeEstado />
    <ContenidoPestana />
    <DialogoActual />
  </section>
);

const PanelInventario = () => {
  usarVista(AdminView);
  const primeraVez = React.useRef(true);

  React.useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    const destino = document.getElementById(AdminView.panelVisible ? 'admin-panel-title' : 'admin-email');
    if (destino) destino.focus();
  }, [AdminView.panelVisible]);

  const esperandoDatos = AdminView.cargando && !AdminView.panelVisible;
  return (
    <div id="admin-main" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {esperandoDatos
        ? <p role="status" className="text-sm text-slate-600 flex items-center gap-2"><Icono nombre="Loader2" clase="w-4 h-4 animate-spin" />Cargando el inventario…</p>
        : AdminView.panelVisible ? <Inventario /> : <FormularioAcceso />}
    </div>
  );
};

if (typeof window !== 'undefined') {
  window.PanelInventario = PanelInventario;
}
