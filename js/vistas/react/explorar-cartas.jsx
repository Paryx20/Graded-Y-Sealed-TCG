const PasoGuia = ({ numero, texto }) => (
  <li className="flex items-start gap-2">
    <span className="w-6 h-6 rounded-full bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center flex-shrink-0" aria-hidden="true">{numero}</span>
    <span className="text-slate-700">{texto}</span>
  </li>
);

const EncabezadoBusqueda = () => (
  <div className="mb-6 pb-5 border-b border-slate-200">
    <nav aria-label="Ruta de navegación" className="text-xs text-slate-600 mb-1.5">
      <a href="index.html" className="hover:text-[#BE123C] hover:underline">Inicio</a>
      <span aria-hidden="true" className="mx-1">/</span>
      <span aria-current="page">Explorar cartas</span>
    </nav>
    <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">Explorar cartas</h1>
    <p className="text-base text-slate-600 mt-1 max-w-2xl">
      Busca <strong className="text-[#0F172A]">cualquier carta Pokémon</strong> para ver su información y su
      {' '}<strong className="text-[#0F172A]">precio de mercado</strong> de referencia. Útil para saber cuánto vale una carta que ya tienes.
    </p>
    <ol className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm max-w-3xl">
      <PasoGuia numero="1" texto="Escribe el nombre del Pokémon o elige una expansión." />
      <PasoGuia numero="2" texto="Toca un resultado para ver la carta grande y su precio." />
      <PasoGuia numero="3" texto='Si dice "En la tienda", puedes comprarla aquí.' />
    </ol>
  </div>
);

const AvisoReferencia = () => (
  <div className="flex items-start gap-3 rounded-md border border-[#B45309]/30 bg-[#FEF3C7]/50 px-4 py-3 mb-6 text-sm text-[#78350F]" role="note">
    <Icono nombre="Info" clase="w-4 h-4 mt-0.5 flex-shrink-0" />
    <p>
      Estas cartas vienen de una base de datos pública y <strong>no forman parte de nuestro inventario</strong>.
      El precio de mercado es una referencia de TCGplayer (en dólares) y puede variar. Para comprar, usa el buscador de la tienda o
      {' '}<a href={app.url('catalog')} className="font-semibold underline underline-offset-2 hover:text-[#BE123C]">revisa el catálogo</a>.
    </p>
  </div>
);

const SelectorExpansion = () => {
  const expansiones = SearchResultsView.expansiones;
  if (!expansiones.length) return null;
  return (
    <div className="sm:w-60">
      <label htmlFor="search-view-expansion" className="sr-only">Expansión</label>
      <select id="search-view-expansion" value={SearchResultsView.expansion}
        onChange={evento => BusquedaControlador.cambiarExpansion(evento.target.value)}
        className="w-full py-2.5 px-3 text-sm bg-white border border-slate-300 rounded-md text-[#0F172A] focus:border-[#0F172A]">
        <option value="">Todas las expansiones</option>
        {expansiones.map(expansion => <option key={expansion.id} value={expansion.id}>{expansion.nombre}</option>)}
      </select>
    </div>
  );
};

const BuscadorCartas = () => {
  const enviar = evento => {
    evento.preventDefault();
    BusquedaControlador.submitForm();
  };
  return (
    <form onSubmit={enviar} role="search" aria-label="Buscar en la base de cartas" className="flex flex-col sm:flex-row gap-2 mb-3">
      <label htmlFor="search-view-input" className="sr-only">Nombre de la carta o del Pokémon</label>
      <div className="relative flex-1">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500">
          <Icono nombre="Database" />
        </span>
        <input id="search-view-input" type="search" autoComplete="off" autoFocus
          placeholder="Ej.: Charizard, Umbreon, Lugia"
          className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-[#0F172A] placeholder-slate-500 focus:border-[#0F172A]"
          value={SearchResultsView.textoEscrito}
          onChange={evento => BusquedaControlador.handleInput(evento.target.value)} />
      </div>
      <SelectorExpansion />
      <button type="submit" className="px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold rounded-md touch-target">
        Buscar en la base
      </button>
    </form>
  );
};

const BusquedasRapidas = () => (
  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mb-8">
    <span>Prueba con:</span>
    {SearchResultsView.BUSQUEDAS_SUGERIDAS.map(nombre => (
      <button key={nombre} type="button" onClick={() => BusquedaControlador.quickSearch(nombre)}
        className="px-2.5 py-1 min-h-[28px] border border-slate-300 hover:border-[#0F172A] rounded-md text-slate-700 bg-white">{nombre}</button>
    ))}
  </div>
);

const EstadoInicial = () => (
  <div className="border border-dashed border-slate-300 rounded-lg p-10 text-center bg-white">
    <span className="inline-block text-slate-400 mb-3"><Icono nombre="Database" clase="w-8 h-8" /></span>
    <h2 className="text-base font-semibold text-[#0F172A]">Comienza a escribir para buscar</h2>
    <p className="text-sm text-slate-600 mt-1">Escribe el nombre de una carta o de un Pokémon, o elige una expansión, para ver su precio de mercado. Los resultados son solo informativos.</p>
  </div>
);

const EsqueletoCarga = () => (
  <div id="search-skeletons">
    <p className="sr-only">Buscando cartas…</p>
    <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white" aria-hidden="true">
      {Array.from({ length: 8 }, (_, indice) => (
        <li key={indice} className="skeleton-card motion-safe:animate-pulse flex items-center gap-4 p-3">
          <div className="w-12 h-16 rounded bg-slate-200"></div>
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-slate-200"></div>
            <div className="h-3 w-1/2 rounded bg-slate-100"></div>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

const EstadoVacio = ({ consulta }) => (
  <div id="search-zero-state" className="border border-slate-200 rounded-lg p-10 text-center bg-white">
    <span className="inline-block text-slate-400 mb-3"><Icono nombre="SearchX" clase="w-8 h-8" /></span>
    <h2 className="text-base font-semibold text-[#0F172A]">No encontramos resultados para "{SearchResultsView.consultaSegura(consulta)}"</h2>
    <p className="text-sm text-slate-600 mt-1">Revisa la ortografía, busca solo el nombre del Pokémon o elige otra expansión.</p>
  </div>
);

const EstadoError = ({ consulta }) => (
  <div className="border border-rose-200 bg-rose-50 rounded-lg p-8 text-center">
    <span className="inline-block text-[#BE123C] mb-3"><Icono nombre="WifiOff" clase="w-8 h-8" /></span>
    <h2 className="text-base font-semibold text-[#0F172A]">No se pudo conectar con la base de cartas</h2>
    <p className="text-sm text-slate-700 mt-1">Ocurrió un error inesperado al consultar la base. Inténtalo de nuevo en unos minutos.</p>
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <button type="button" onClick={() => BusquedaControlador.executeSearch(SearchResultsView.currentQuery)}
        className="px-4 py-2 bg-[#0F172A] text-white text-sm font-semibold rounded-md">Reintentar Búsqueda</button>
      <a href={app.url('catalog', { q: consulta })} className="px-4 py-2 border border-slate-300 bg-white text-sm font-semibold rounded-md text-[#0F172A]">Buscar "{consulta}" en la tienda</a>
    </div>
  </div>
);

const usarImagenDeRespaldo = (evento, respaldo = SearchResultsView.IMAGEN_RESPALDO) => {
  const imagen = evento.currentTarget;
  if (imagen.dataset.respaldo) return;
  imagen.dataset.respaldo = 'si';
  imagen.src = respaldo;
};

const PrecioEnLista = ({ carta }) => {
  if (carta.precioMercado) {
    return (
      <span className="flex-shrink-0 text-right">
        <span className="block text-[11px] text-slate-600">Precio de mercado</span>
        <span className="block text-sm font-bold text-[#0F172A]">{SearchResultsView.formatMarket(carta.precioMercado)}</span>
      </span>
    );
  }
  const aviso = carta.fuente === 'tcgdex.net' ? 'Precio: ábrela para verlo' : 'Sin precio de mercado';
  return <span className="hidden sm:block text-[11px] text-slate-500 flex-shrink-0">{aviso}</span>;
};

const EnlaceTienda = ({ producto, nombre }) => (
  <a href={app.url('pdp', { id: producto.id })}
    className="flex-shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#047857] border border-[#047857]/40 bg-[#D1FAE5]/50 rounded-md px-2.5 py-1.5 hover:bg-[#D1FAE5]"
    aria-label={`${nombre} está disponible en la tienda: ver ficha`}>
    <Icono nombre="Store" clase="w-3.5 h-3.5" />
    En la tienda
  </a>
);

const TarjetaCarta = ({ carta, indice }) => {
  const producto = SearchResultsView.findStoreMatch(carta);
  const numero = SearchResultsView.cardNumber(carta);
  const detalle = `${SearchResultsView.setLabel(carta)}${numero ? ` · #${numero}` : ''} · ${carta.rareza || ''}`;
  return (
    <li className="explore-row flex items-center gap-4 p-3" data-source={carta.fuente}>
      <button type="button" onClick={evento => BusquedaControlador.openCard(indice, evento.currentTarget)}
        className="flex items-center gap-4 flex-1 min-w-0 text-left rounded-md hover:bg-slate-50 -m-1 p-1"
        aria-label={`Ver detalles de ${carta.nombre}`}>
        <img src={carta.imagen || SearchResultsView.IMAGEN_RESPALDO} alt="" width="48" height="67" loading="lazy" decoding="async"
          className="w-12 h-[67px] object-contain bg-slate-50 rounded border border-slate-200 flex-shrink-0"
          onError={evento => usarImagenDeRespaldo(evento)} />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[#0F172A] truncate">{carta.nombre}</span>
          <span className="block text-xs text-slate-600 truncate">{detalle}</span>
        </span>
      </button>
      <PrecioEnLista carta={carta} />
      {producto && <EnlaceTienda producto={producto} nombre={carta.nombre} />}
    </li>
  );
};

const tituloDeResultados = (cantidad, consulta, expansion) => {
  const enExpansion = expansion ? ` en ${expansion.nombre}` : '';
  return consulta ? `${cantidad} cartas para "${consulta}"${enExpansion}` : `${cantidad} cartas${enExpansion}`;
};

const GrillaResultados = ({ cartas, consulta, expansion = null }) => (
  <>
    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
      <h2 className="text-sm font-semibold text-[#0F172A]">{tituloDeResultados(cartas.length, consulta, expansion)}</h2>
      <p className="text-xs text-slate-600">Fuente: {SearchResultsView.fuentes(cartas)} · de la expansión más reciente a la más antigua</p>
    </div>
    <ul id="search-results-grid" className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
      {cartas.map((carta, indice) => <TarjetaCarta key={`${carta.id}-${indice}`} carta={carta} indice={indice} />)}
    </ul>
  </>
);

const ResultadosBusqueda = () => {
  const vista = SearchResultsView;
  const expansion = vista.expansionElegida ? vista.expansionElegida() : null;
  const consultaVisible = vista.consultaMostrada || (expansion ? expansion.nombre : '');
  if (vista.estado === 'cargando') return <EsqueletoCarga />;
  if (vista.estado === 'vacio') return <EstadoVacio consulta={consultaVisible} />;
  if (vista.estado === 'error') return <EstadoError consulta={consultaVisible} />;
  if (vista.estado === 'resultados') return <GrillaResultados cartas={vista.results} consulta={vista.consultaMostrada} expansion={expansion} />;
  return <EstadoInicial />;
};

const FilaDato = ({ titulo, children }) => (
  <div className="py-2 flex justify-between gap-3">
    <dt className="text-slate-600">{titulo}</dt>
    <dd className="font-medium text-right">{children}</dd>
  </div>
);

const PrecioDeMercado = ({ carta }) => {
  if (SearchResultsView.precioCargando) return <span className="font-normal text-slate-600">Consultando…</span>;
  const precio = carta.precioMercado;
  if (!precio) return <span className="font-normal text-slate-600">No disponible</span>;
  return (
    <>
      {SearchResultsView.formatMarket(precio)}
      <span className="block text-xs font-normal text-slate-600">Referencia de {precio.fuente}{precio.fecha ? ` · ${precio.fecha}` : ''}</span>
    </>
  );
};

const FichaCarta = ({ carta }) => {
  const producto = SearchResultsView.findStoreMatch(carta);
  const numero = SearchResultsView.cardNumber(carta);
  const set = SearchResultsView.setLabel(carta);
  return (
    <>
      <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200">
        <h2 id="explore-card-title" className="text-lg font-semibold text-[#0F172A]">{carta.nombre}</h2>
        <button type="button" onClick={BusquedaControlador.closeCard} className="icon-btn" aria-label="Cerrar">
          <Icono nombre="X" clase="w-5 h-5" />
        </button>
      </div>
      <div className="p-4 grid sm:grid-cols-2 gap-5">
        <img src={SearchResultsView.largeImage(carta)} alt={`Carta ${carta.nombre} de ${set}`}
          width="300" height="418" className="w-full max-w-[300px] mx-auto h-auto rounded-md"
          onError={evento => usarImagenDeRespaldo(evento, carta.imagen)} />
        <div className="text-sm">
          <dl className="divide-y divide-slate-100">
            <FilaDato titulo="Set">{set}</FilaDato>
            {numero && <FilaDato titulo="Número">#{numero}</FilaDato>}
            <FilaDato titulo="Rareza">{carta.rareza}</FilaDato>
            {carta.tipo && <FilaDato titulo="Tipo">{carta.tipo}</FilaDato>}
            <div className="py-2 flex justify-between gap-3">
              <dt className="text-slate-600">Precio de mercado</dt>
              <dd id="explore-card-price" className="font-bold text-[#0F172A] text-right"><PrecioDeMercado carta={carta} /></dd>
            </div>
            <FilaDato titulo="Fuente">{SearchResultsView.SOURCE_LABELS[carta.fuente] || carta.fuente}</FilaDato>
          </dl>
          {producto
            ? (
              <a href={app.url('pdp', { id: producto.id })} className="mt-5 w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold rounded-md">
                <Icono nombre="Store" /> Ver en la tienda
              </a>
            )
            : <p className="mt-5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3">Esta carta no está en nuestro inventario.</p>}
        </div>
      </div>
    </>
  );
};

const DetalleCarta = () => {
  const carta = SearchResultsView.cartaSeleccionada();
  const aperturas = SearchResultsView.aperturas;

  React.useEffect(() => {
    if (aperturas > 0) app.openDialog('explore-card-dialog');
  }, [aperturas]);

  const cerrarAlTocarFondo = evento => {
    if (evento.target === evento.currentTarget) BusquedaControlador.closeCard();
  };

  return (
    <div id="explore-card-dialog" className="explore-dialog fixed inset-0 z-50 items-center justify-center bg-slate-900/60 p-4"
      role="dialog" aria-hidden="true" aria-modal="true" aria-labelledby="explore-card-title" onClick={cerrarAlTocarFondo}>
      <div className="bg-white rounded-lg shadow-md w-full max-w-2xl max-h-[90vh] overflow-y-auto" id="explore-card-dialog-body">
        {carta && <FichaCarta carta={carta} />}
      </div>
    </div>
  );
};

const ExplorarCartas = () => {
  usarVista(SearchResultsView);
  return (
    <>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16">
        <EncabezadoBusqueda />
        <AvisoReferencia />
        <BuscadorCartas />
        <BusquedasRapidas />
        <div id="search-results-container" aria-live="polite">
          <ResultadosBusqueda />
        </div>
      </div>
      <DetalleCarta />
    </>
  );
};

const ComponentesBusqueda = {
  ExplorarCartas,
  ResultadosBusqueda,
  EsqueletoCarga,
  EstadoInicial,
  EstadoVacio,
  EstadoError,
  GrillaResultados,
  TarjetaCarta,
  FichaCarta
};

if (typeof window !== 'undefined') {
  window.ExplorarCartas = ExplorarCartas;
  window.ComponentesBusqueda = ComponentesBusqueda;
}
