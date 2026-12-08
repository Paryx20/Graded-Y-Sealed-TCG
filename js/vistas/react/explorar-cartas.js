const PasoGuia = ({ numero, texto }) => React.createElement("li", { className: "flex items-start gap-2" }, React.createElement("span", { className: "w-6 h-6 rounded-full bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center flex-shrink-0", "aria-hidden": "true" }, numero), React.createElement("span", { className: "text-slate-700" }, texto));
const EncabezadoBusqueda = () => React.createElement("div", { className: "mb-6 pb-5 border-b border-slate-200" }, React.createElement("nav", { "aria-label": "Ruta de navegación", className: "text-xs text-slate-600 mb-1.5" }, React.createElement("a", { href: "index.html", className: "hover:text-[#1D4ED8] hover:underline" }, "Inicio"), React.createElement("span", { "aria-hidden": "true", className: "mx-1" }, "/"), React.createElement("span", { "aria-current": "page" }, "Explorar cartas")), React.createElement("h1", { className: "text-2xl sm:text-3xl font-bold text-[#0F172A]" }, "Explorar cartas"), React.createElement("p", { className: "text-base text-slate-600 mt-1 max-w-2xl" }, "Busca ", React.createElement("strong", { className: "text-[#0F172A]" }, "cualquier carta Pokémon"), " para ver su información y su", " ", React.createElement("strong", { className: "text-[#0F172A]" }, "precio de mercado"), " de referencia. Útil para saber cuánto vale una carta que ya tienes."), React.createElement("ol", { className: "mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm max-w-3xl" }, React.createElement(PasoGuia, { numero: "1", texto: "Escribe el nombre del Pokémon o elige una expansión." }), React.createElement(PasoGuia, { numero: "2", texto: "Toca un resultado para ver la carta grande y su precio." }), React.createElement(PasoGuia, { numero: "3", texto: 'Si dice "En la tienda", puedes comprarla aquí.' })));
const AvisoReferencia = () => React.createElement("div", { className: "flex items-start gap-3 rounded-md border border-[#B45309]/30 bg-[#FEF3C7]/50 px-4 py-3 mb-6 text-sm text-[#78350F]", role: "note" }, React.createElement(Icono, { nombre: "Info", clase: "w-4 h-4 mt-0.5 flex-shrink-0" }), React.createElement("p", null, "Estas cartas vienen de una base de datos pública y ", React.createElement("strong", null, "no forman parte de nuestro inventario"), ". El precio de mercado es una referencia de TCGplayer (en dólares) y puede variar. Para comprar, usa el buscador de la tienda o", " ", React.createElement("a", { href: app.url("catalog"), className: "font-semibold underline underline-offset-2 hover:text-[#1D4ED8]" }, "revisa el catálogo"), "."));
const SelectorExpansion = () => {
  const expansiones = SearchResultsView.expansiones;
  if (!expansiones.length) return null;
  return React.createElement("div", { className: "sm:w-60" }, React.createElement("label", { htmlFor: "search-view-expansion", className: "sr-only" }, "Expansión"), React.createElement(
    "select",
    {
      id: "search-view-expansion",
      value: SearchResultsView.expansion,
      onChange: (evento) => BusquedaControlador.cambiarExpansion(evento.target.value),
      className: "w-full py-2.5 px-3 text-sm bg-white border border-slate-300 rounded-md text-[#0F172A] focus:border-[#0F172A]"
    },
    React.createElement("option", { value: "" }, "Todas las expansiones"),
    expansiones.map((expansion) => React.createElement("option", { key: expansion.id, value: expansion.id }, expansion.nombre))
  ));
};
const BuscadorCartas = () => {
  const enviar = (evento) => {
    evento.preventDefault();
    BusquedaControlador.submitForm();
  };
  return React.createElement("form", { onSubmit: enviar, role: "search", "aria-label": "Buscar en la base de cartas", className: "flex flex-col sm:flex-row gap-2 mb-3" }, React.createElement("label", { htmlFor: "search-view-input", className: "sr-only" }, "Nombre de la carta o del Pokémon"), React.createElement("div", { className: "relative flex-1" }, React.createElement("span", { className: "absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500" }, React.createElement(Icono, { nombre: "Database" })), React.createElement(
    "input",
    {
      id: "search-view-input",
      type: "search",
      autoComplete: "off",
      autoFocus: true,
      placeholder: "Ej.: Charizard, Umbreon, Lugia",
      className: "w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md text-[#0F172A] placeholder-slate-500 focus:border-[#0F172A]",
      value: SearchResultsView.textoEscrito,
      onChange: (evento) => BusquedaControlador.handleInput(evento.target.value)
    }
  )), React.createElement(SelectorExpansion, null), React.createElement("button", { type: "submit", className: "px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold rounded-md touch-target" }, "Buscar en la base"));
};
const BusquedasRapidas = () => React.createElement("div", { className: "flex flex-wrap items-center gap-2 text-xs text-slate-600 mb-8" }, React.createElement("span", null, "Prueba con:"), SearchResultsView.BUSQUEDAS_SUGERIDAS.map((nombre) => React.createElement(
  "button",
  {
    key: nombre,
    type: "button",
    onClick: () => BusquedaControlador.quickSearch(nombre),
    className: "px-2.5 py-1 min-h-[28px] border border-slate-300 hover:border-[#0F172A] rounded-md text-slate-700 bg-white"
  },
  nombre
)));
const EstadoInicial = () => React.createElement("div", { className: "border border-dashed border-slate-300 rounded-lg p-10 text-center bg-white" }, React.createElement("span", { className: "inline-block text-slate-400 mb-3" }, React.createElement(Icono, { nombre: "Database", clase: "w-8 h-8" })), React.createElement("h2", { className: "text-base font-semibold text-[#0F172A]" }, "Comienza a escribir para buscar"), React.createElement("p", { className: "text-sm text-slate-600 mt-1" }, "Escribe el nombre de una carta o de un Pokémon, o elige una expansión, para ver su precio de mercado. Los resultados son solo informativos."));
const EsqueletoCarga = () => React.createElement("div", { id: "search-skeletons" }, React.createElement("p", { className: "sr-only" }, "Buscando cartas…"), React.createElement("ul", { className: "divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white", "aria-hidden": "true" }, Array.from({ length: 8 }, (_, indice) => React.createElement("li", { key: indice, className: "skeleton-card motion-safe:animate-pulse flex items-center gap-4 p-3" }, React.createElement("div", { className: "w-12 h-16 rounded bg-slate-200" }), React.createElement("div", { className: "flex-1 space-y-2" }, React.createElement("div", { className: "h-3.5 w-1/3 rounded bg-slate-200" }), React.createElement("div", { className: "h-3 w-1/2 rounded bg-slate-100" }))))));
const EstadoVacio = ({ consulta }) => React.createElement("div", { id: "search-zero-state", className: "border border-slate-200 rounded-lg p-10 text-center bg-white" }, React.createElement("span", { className: "inline-block text-slate-400 mb-3" }, React.createElement(Icono, { nombre: "SearchX", clase: "w-8 h-8" })), React.createElement("h2", { className: "text-base font-semibold text-[#0F172A]" }, 'No encontramos resultados para "', SearchResultsView.consultaSegura(consulta), '"'), React.createElement("p", { className: "text-sm text-slate-600 mt-1" }, "Revisa la ortografía, busca solo el nombre del Pokémon o elige otra expansión."));
const EstadoError = ({ consulta }) => React.createElement("div", { className: "border border-rose-200 bg-rose-50 rounded-lg p-8 text-center" }, React.createElement("span", { className: "inline-block text-[#BE123C] mb-3" }, React.createElement(Icono, { nombre: "WifiOff", clase: "w-8 h-8" })), React.createElement("h2", { className: "text-base font-semibold text-[#0F172A]" }, "No se pudo conectar con la base de cartas"), React.createElement("p", { className: "text-sm text-slate-700 mt-1" }, "Ocurrió un error inesperado al consultar la base. Inténtalo de nuevo en unos minutos."), React.createElement("div", { className: "mt-4 flex flex-wrap justify-center gap-2" }, React.createElement(
  "button",
  {
    type: "button",
    onClick: () => BusquedaControlador.executeSearch(SearchResultsView.currentQuery),
    className: "px-4 py-2 bg-[#0F172A] text-white text-sm font-semibold rounded-md"
  },
  "Reintentar Búsqueda"
), React.createElement("a", { href: app.url("catalog", { q: consulta }), className: "px-4 py-2 border border-slate-300 bg-white text-sm font-semibold rounded-md text-[#0F172A]" }, 'Buscar "', consulta, '" en la tienda')));
const usarImagenDeRespaldo = (evento, respaldo = SearchResultsView.IMAGEN_RESPALDO) => {
  const imagen = evento.currentTarget;
  if (imagen.dataset.respaldo) return;
  imagen.dataset.respaldo = "si";
  imagen.src = respaldo;
};
const PrecioEnLista = ({ carta }) => {
  if (carta.precioMercado) {
    return React.createElement("span", { className: "flex-shrink-0 text-right" }, React.createElement("span", { className: "block text-[11px] text-slate-600" }, "Precio de mercado"), React.createElement("span", { className: "block text-sm font-bold text-[#0F172A]" }, SearchResultsView.formatMarket(carta.precioMercado)));
  }
  const aviso = carta.fuente === "tcgdex.net" ? "Precio: ábrela para verlo" : "Sin precio de mercado";
  return React.createElement("span", { className: "hidden sm:block text-[11px] text-slate-500 flex-shrink-0" }, aviso);
};
const EnlaceTienda = ({ producto, nombre }) => React.createElement(
  "a",
  {
    href: app.url("pdp", { id: producto.id }),
    className: "flex-shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#047857] border border-[#047857]/40 bg-[#D1FAE5]/50 rounded-md px-2.5 py-1.5 hover:bg-[#D1FAE5]",
    "aria-label": `${nombre} está disponible en la tienda: ver ficha`
  },
  React.createElement(Icono, { nombre: "Store", clase: "w-3.5 h-3.5" }),
  "En la tienda"
);
const TarjetaCarta = ({ carta, indice }) => {
  const producto = SearchResultsView.findStoreMatch(carta);
  const numero = SearchResultsView.cardNumber(carta);
  const detalle = `${SearchResultsView.setLabel(carta)}${numero ? ` · #${numero}` : ""} · ${carta.rareza || ""}`;
  return React.createElement("li", { className: "explore-row flex items-center gap-4 p-3", "data-source": carta.fuente }, React.createElement(
    "button",
    {
      type: "button",
      onClick: (evento) => BusquedaControlador.openCard(indice, evento.currentTarget),
      className: "flex items-center gap-4 flex-1 min-w-0 text-left rounded-md hover:bg-slate-50 -m-1 p-1",
      "aria-label": `Ver detalles de ${carta.nombre}`
    },
    React.createElement(
      "img",
      {
        src: carta.imagen || SearchResultsView.IMAGEN_RESPALDO,
        alt: "",
        width: "48",
        height: "67",
        loading: "lazy",
        decoding: "async",
        className: "w-12 h-[67px] object-contain bg-slate-50 rounded border border-slate-200 flex-shrink-0",
        onError: (evento) => usarImagenDeRespaldo(evento)
      }
    ),
    React.createElement("span", { className: "min-w-0" }, React.createElement("span", { className: "block text-sm font-semibold text-[#0F172A] truncate" }, carta.nombre), React.createElement("span", { className: "block text-xs text-slate-600 truncate" }, detalle))
  ), React.createElement(PrecioEnLista, { carta }), producto && React.createElement(EnlaceTienda, { producto, nombre: carta.nombre }));
};
const tituloDeResultados = (cantidad, consulta, expansion) => {
  const enExpansion = expansion ? ` en ${expansion.nombre}` : "";
  return consulta ? `${cantidad} cartas para "${consulta}"${enExpansion}` : `${cantidad} cartas${enExpansion}`;
};
const GrillaResultados = ({ cartas, consulta, expansion = null }) => React.createElement(React.Fragment, null, React.createElement("div", { className: "flex flex-wrap items-baseline justify-between gap-2 mb-3" }, React.createElement("h2", { className: "text-sm font-semibold text-[#0F172A]" }, tituloDeResultados(cartas.length, consulta, expansion)), React.createElement("p", { className: "text-xs text-slate-600" }, "Fuente: ", SearchResultsView.fuentes(cartas), " · de la expansión más reciente a la más antigua")), React.createElement("ul", { id: "search-results-grid", className: "divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white" }, cartas.map((carta, indice) => React.createElement(TarjetaCarta, { key: `${carta.id}-${indice}`, carta, indice }))));
const ResultadosBusqueda = () => {
  const vista = SearchResultsView;
  const expansion = vista.expansionElegida ? vista.expansionElegida() : null;
  const consultaVisible = vista.consultaMostrada || (expansion ? expansion.nombre : "");
  if (vista.estado === "cargando") return React.createElement(EsqueletoCarga, null);
  if (vista.estado === "vacio") return React.createElement(EstadoVacio, { consulta: consultaVisible });
  if (vista.estado === "error") return React.createElement(EstadoError, { consulta: consultaVisible });
  if (vista.estado === "resultados") return React.createElement(GrillaResultados, { cartas: vista.results, consulta: vista.consultaMostrada, expansion });
  return React.createElement(EstadoInicial, null);
};
const FilaDato = ({ titulo, children }) => React.createElement("div", { className: "py-2 flex justify-between gap-3" }, React.createElement("dt", { className: "text-slate-600" }, titulo), React.createElement("dd", { className: "font-medium text-right" }, children));
const PrecioDeMercado = ({ carta }) => {
  if (SearchResultsView.precioCargando) return React.createElement("span", { className: "font-normal text-slate-600" }, "Consultando…");
  const precio = carta.precioMercado;
  if (!precio) return React.createElement("span", { className: "font-normal text-slate-600" }, "No disponible");
  return React.createElement(React.Fragment, null, SearchResultsView.formatMarket(precio), React.createElement("span", { className: "block text-xs font-normal text-slate-600" }, "Referencia de ", precio.fuente, precio.fecha ? ` · ${precio.fecha}` : ""));
};
const FichaCarta = ({ carta }) => {
  const producto = SearchResultsView.findStoreMatch(carta);
  const numero = SearchResultsView.cardNumber(carta);
  const set = SearchResultsView.setLabel(carta);
  return React.createElement(React.Fragment, null, React.createElement("div", { className: "flex items-start justify-between gap-3 p-4 border-b border-slate-200" }, React.createElement("h2", { id: "explore-card-title", className: "text-lg font-semibold text-[#0F172A]" }, carta.nombre), React.createElement("button", { type: "button", onClick: BusquedaControlador.closeCard, className: "icon-btn", "aria-label": "Cerrar" }, React.createElement(Icono, { nombre: "X", clase: "w-5 h-5" }))), React.createElement("div", { className: "p-4 grid sm:grid-cols-2 gap-5" }, React.createElement(
    "img",
    {
      src: SearchResultsView.largeImage(carta),
      alt: `Carta ${carta.nombre} de ${set}`,
      width: "300",
      height: "418",
      className: "w-full max-w-[300px] mx-auto h-auto rounded-md",
      onError: (evento) => usarImagenDeRespaldo(evento, carta.imagen)
    }
  ), React.createElement("div", { className: "text-sm" }, React.createElement("dl", { className: "divide-y divide-slate-100" }, React.createElement(FilaDato, { titulo: "Set" }, set), numero && React.createElement(FilaDato, { titulo: "Número" }, "#", numero), React.createElement(FilaDato, { titulo: "Rareza" }, carta.rareza), carta.tipo && React.createElement(FilaDato, { titulo: "Tipo" }, carta.tipo), React.createElement("div", { className: "py-2 flex justify-between gap-3" }, React.createElement("dt", { className: "text-slate-600" }, "Precio de mercado"), React.createElement("dd", { id: "explore-card-price", className: "font-bold text-[#0F172A] text-right" }, React.createElement(PrecioDeMercado, { carta }))), React.createElement(FilaDato, { titulo: "Fuente" }, SearchResultsView.SOURCE_LABELS[carta.fuente] || carta.fuente)), producto ? React.createElement("a", { href: app.url("pdp", { id: producto.id }), className: "mt-5 w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold rounded-md" }, React.createElement(Icono, { nombre: "Store" }), " Ver en la tienda") : React.createElement("p", { className: "mt-5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3" }, "Esta carta no está en nuestro inventario."))));
};
const DetalleCarta = () => {
  const carta = SearchResultsView.cartaSeleccionada();
  const aperturas = SearchResultsView.aperturas;
  React.useEffect(() => {
    if (aperturas > 0) app.openDialog("explore-card-dialog");
  }, [aperturas]);
  const cerrarAlTocarFondo = (evento) => {
    if (evento.target === evento.currentTarget) BusquedaControlador.closeCard();
  };
  return React.createElement(
    "div",
    {
      id: "explore-card-dialog",
      className: "explore-dialog fixed inset-0 z-50 items-center justify-center bg-slate-900/60 p-4",
      role: "dialog",
      "aria-hidden": "true",
      "aria-modal": "true",
      "aria-labelledby": "explore-card-title",
      onClick: cerrarAlTocarFondo
    },
    React.createElement("div", { className: "bg-white rounded-lg shadow-md w-full max-w-2xl max-h-[90vh] overflow-y-auto", id: "explore-card-dialog-body" }, carta && React.createElement(FichaCarta, { carta }))
  );
};
const ExplorarCartas = () => {
  usarVista(SearchResultsView);
  return React.createElement(React.Fragment, null, React.createElement("div", { className: "max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16" }, React.createElement(EncabezadoBusqueda, null), React.createElement(AvisoReferencia, null), React.createElement(BuscadorCartas, null), React.createElement(BusquedasRapidas, null), React.createElement("div", { id: "search-results-container", "aria-live": "polite" }, React.createElement(ResultadosBusqueda, null))), React.createElement(DetalleCarta, null));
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
if (typeof window !== "undefined") {
  window.ExplorarCartas = ExplorarCartas;
  window.ComponentesBusqueda = ComponentesBusqueda;
}
