const CLASE_CAMPO = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:border-[#0F172A]";
const CLASE_ETIQUETA = "block text-sm font-medium text-[#0F172A] mb-1";
const CLASE_BOTON_AVANZAR = "inline-flex items-center justify-center gap-2 bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold rounded-md px-4 py-2.5 disabled:opacity-60";
const CLASE_BOTON_SECUNDARIO = "inline-flex items-center justify-center gap-2 bg-white border border-slate-300 hover:border-[#0F172A] text-[#0F172A] text-sm font-semibold rounded-md px-4 py-2.5";
const CLASE_BOTON_PELIGRO = "inline-flex items-center justify-center gap-2 bg-[#BE123C] hover:bg-[#9F1239] text-white text-sm font-semibold rounded-md px-4 py-2.5 disabled:opacity-60";
const GRADOS_DE_CARTA = ["raw", "psa8", "psa9", "psa10"];
const MiniaturaProducto = ({ imagen, nombre = "" }) => imagen ? React.createElement(
  "img",
  {
    src: imagen,
    alt: nombre ? `Foto de ${nombre}` : "",
    width: "44",
    height: "60",
    loading: "lazy",
    className: "w-11 h-[60px] object-contain bg-slate-50 border border-slate-200 rounded",
    onError: (evento) => {
      evento.currentTarget.src = "assets/img/cards/card-back.png";
    }
  }
) : React.createElement("span", { className: "w-11 h-[60px] bg-slate-100 border border-slate-200 rounded inline-block", "aria-hidden": "true" });
const Insignia = ({ tono, icono, children }) => {
  const tonos = {
    verde: "bg-[#D1FAE5] text-[#065F46]",
    rojo: "bg-rose-100 text-[#9F1239]",
    ambar: "bg-[#FEF3C7] text-[#92400E]",
    gris: "bg-slate-100 text-slate-700",
    azul: "bg-[#EFF6FF] text-[#1D4ED8]"
  };
  return React.createElement("span", { className: `inline-flex items-center gap-1 text-xs font-semibold rounded px-2 py-0.5 ${tonos[tono] || tonos.gris}` }, icono && React.createElement(Icono, { nombre: icono, clase: "w-3.5 h-3.5" }), children);
};
const MensajeEstado = () => {
  const { texto, tipo } = AdminView.mensaje;
  const esError = tipo === "error";
  return React.createElement(
    "p",
    {
      id: "admin-status",
      role: "status",
      "aria-live": "polite",
      className: `text-sm min-h-[1.5rem] mb-4 flex items-center gap-1.5 font-medium ${esError ? "text-[#BE123C]" : "text-[#047857]"}`
    },
    texto && React.createElement(Icono, { nombre: esError ? "AlertCircle" : "CheckCircle" }),
    texto
  );
};
const FormularioAcceso = () => {
  const [correo, setCorreo] = React.useState("");
  const [clave, setClave] = React.useState("");
  const [enviando, setEnviando] = React.useState(false);
  const conSesion = !!AdminControlador.tokenDeLaTienda();
  const enviar = async (evento) => {
    evento.preventDefault();
    setEnviando(true);
    await AdminControlador.login(correo.trim(), clave);
    setClave("");
    setEnviando(false);
  };
  return React.createElement("section", { id: "admin-login", "aria-labelledby": "admin-login-title", className: "max-w-md mx-auto bg-white border border-slate-200 rounded-lg p-6 shadow-sm" }, React.createElement("span", { className: "w-11 h-11 rounded-md bg-[#0F172A] text-[#FEF3C7] flex items-center justify-center mb-3" }, React.createElement(Icono, { nombre: "ShieldCheck", clase: "w-6 h-6" })), React.createElement("h1", { id: "admin-login-title", className: "text-xl font-semibold mb-1" }, "Panel de administración"), React.createElement("p", { className: "text-sm text-slate-600 mb-5" }, conSesion && AdminView.errorAcceso ? "Tu cuenta no tiene permisos de administrador. Entra con la cuenta del administrador de la tienda." : "Esta sección es solo para el administrador. Inicia sesión con tu cuenta de administrador."), React.createElement("form", { id: "admin-login-form", noValidate: true, className: "space-y-4", onSubmit: enviar }, React.createElement("div", null, React.createElement("label", { htmlFor: "admin-email", className: CLASE_ETIQUETA }, "Correo"), React.createElement(
    "input",
    {
      id: "admin-email",
      name: "email",
      type: "email",
      autoComplete: "username",
      required: true,
      className: CLASE_CAMPO,
      value: correo,
      onChange: (evento) => setCorreo(evento.target.value)
    }
  )), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-password", className: CLASE_ETIQUETA }, "Contraseña"), React.createElement(
    "input",
    {
      id: "admin-password",
      name: "password",
      type: "password",
      autoComplete: "current-password",
      required: true,
      className: CLASE_CAMPO,
      value: clave,
      onChange: (evento) => setClave(evento.target.value)
    }
  )), React.createElement("p", { id: "admin-login-error", role: "alert", "aria-live": "assertive", className: "text-sm text-[#BE123C] min-h-[1.25rem]" }, AdminView.errorAcceso), React.createElement("button", { type: "submit", id: "admin-login-submit", disabled: enviando, className: `w-full ${CLASE_BOTON_AVANZAR}` }, React.createElement(Icono, { nombre: "LogIn" }), "Entrar al panel")), React.createElement("a", { href: "index.html", className: "mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#1D4ED8] hover:underline" }, React.createElement(Icono, { nombre: "ArrowLeft" }), "Volver a la tienda"));
};
const TarjetaMetrica = ({ titulo, valor, detalle, icono, tono, alPulsar }) => {
  const tonos = { navy: "bg-[#0F172A] text-[#FEF3C7]", verde: "bg-[#D1FAE5] text-[#047857]", ambar: "bg-[#FEF3C7] text-[#B45309]", rojo: "bg-rose-100 text-[#BE123C]", azul: "bg-[#EFF6FF] text-[#1D4ED8]" };
  const contenido = React.createElement(React.Fragment, null, React.createElement("span", { className: `w-10 h-10 rounded-md flex items-center justify-center flex-shrink-0 ${tonos[tono]}` }, React.createElement(Icono, { nombre: icono, clase: "w-5 h-5" })), React.createElement("span", { className: "text-left" }, React.createElement("span", { className: "block text-sm text-slate-600" }, titulo), React.createElement("span", { className: "block text-2xl font-bold text-[#0F172A]" }, valor), detalle && React.createElement("span", { className: "block text-xs text-slate-600" }, detalle)));
  const clase = "flex items-start gap-3 bg-white border border-slate-200 rounded-lg p-4 w-full";
  return alPulsar ? React.createElement("button", { type: "button", className: `${clase} hover:border-[#0F172A] transition`, onClick: alPulsar }, contenido) : React.createElement("div", { className: clase }, contenido);
};
const ResumenInventario = () => {
  const m = AdminView.metricas();
  const alertas = AdminView.productosConAlerta();
  return React.createElement("section", { "aria-labelledby": "admin-resumen-title" }, React.createElement("h2", { id: "admin-resumen-title", className: "sr-only" }, "Resumen del inventario"), React.createElement("div", { className: "grid gap-4 sm:grid-cols-2 xl:grid-cols-4" }, React.createElement(TarjetaMetrica, { titulo: "Productos a la venta", valor: m.activos, detalle: `${m.ocultos} ocultos`, icono: "Package", tono: "navy", alPulsar: () => AdminControlador.verProductosConFiltro("activos") }), React.createElement(TarjetaMetrica, { titulo: "Unidades en stock", valor: m.unidades, detalle: `Valor: ${AdminView.formatoPrecio(m.valor)}`, icono: "Boxes", tono: "verde" }), React.createElement(TarjetaMetrica, { titulo: "Con stock bajo", valor: m.stockBajo, detalle: `${m.agotados} agotados`, icono: "AlertTriangle", tono: "ambar", alPulsar: () => AdminControlador.verProductosConFiltro("bajo") }), React.createElement(TarjetaMetrica, { titulo: "Reposiciones en camino", valor: m.enCamino, detalle: "Se piden solas", icono: "Truck", tono: "azul", alPulsar: () => AdminControlador.cambiarPestana("reposiciones") })), React.createElement("div", { className: "grid gap-6 lg:grid-cols-[1fr_22rem] mt-6" }, React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg p-5" }, React.createElement("h3", { className: "text-base font-semibold mb-1" }, "Productos que necesitan atención"), React.createElement("p", { className: "text-sm text-slate-600 mb-4" }, "Tienen igual o menos unidades que su stock mínimo. Si no hay una reposición en camino, se pedirá con la próxima venta."), alertas.length ? React.createElement("ul", { className: "divide-y divide-slate-100" }, alertas.map((producto) => React.createElement("li", { key: producto.sku, className: "py-2.5 flex items-center gap-3" }, React.createElement(MiniaturaProducto, { imagen: producto.imagen }), React.createElement("span", { className: "flex-1 min-w-0" }, React.createElement("span", { className: "block text-sm font-medium truncate" }, producto.nombre), React.createElement("span", { className: "block text-xs text-slate-600" }, (producto.grados || []).filter((grado) => AdminView.gradoBajo(grado)).map((grado) => `${AdminView.GRADE_LABELS[grado.grado]}: ${grado.stock} (mín. ${AdminView.minimoDe(grado)})`).join(" · "))), AdminView.tieneReposicion(producto) ? React.createElement(Insignia, { tono: "azul", icono: "Truck" }, "En camino") : React.createElement(Insignia, { tono: "ambar", icono: "Clock" }, "Pendiente")))) : React.createElement("p", { className: "text-sm text-[#047857] flex items-center gap-1.5" }, React.createElement(Icono, { nombre: "CheckCircle" }), "Todo el inventario está sobre el mínimo.")), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg p-5" }, React.createElement("h3", { className: "text-base font-semibold mb-3" }, "Cómo se mueve el stock"), React.createElement("ol", { className: "space-y-3 text-sm text-slate-700" }, React.createElement("li", { className: "flex gap-2" }, React.createElement(Insignia, { tono: "gris", icono: "ShoppingBag" }, "Venta"), React.createElement("span", null, "Cada compra resta las unidades sola.")), React.createElement("li", { className: "flex gap-2" }, React.createElement(Insignia, { tono: "ambar", icono: "Undo2" }, "Cancelación"), React.createElement("span", null, "Si el cliente cancela, las unidades vuelven.")), React.createElement("li", { className: "flex gap-2" }, React.createElement(Insignia, { tono: "azul", icono: "Truck" }, "Reposición"), React.createElement("span", null, "Bajo el mínimo se pide al proveedor y llega en ", 3, " minutos.")), React.createElement("li", { className: "flex gap-2" }, React.createElement(Insignia, { tono: "verde", icono: "PackagePlus" }, "Ingreso"), React.createElement("span", null, "Cuando llega mercadería nueva se registra con su cantidad."))))));
};
const FiltrosInventario = () => {
  const filtros = AdminView.filters;
  return React.createElement("div", { className: "flex flex-wrap items-end gap-3" }, React.createElement("div", null, React.createElement("label", { htmlFor: "admin-search", className: "block text-sm font-medium text-slate-700 mb-1" }, "Buscar"), React.createElement(
    "input",
    {
      id: "admin-search",
      type: "search",
      placeholder: "Nombre, SKU o expansión",
      className: "w-64 rounded-md border border-slate-300 px-3 py-2 text-sm",
      value: filtros.search,
      onChange: (evento) => AdminControlador.cambiarFiltro("search", evento.target.value)
    }
  )), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-category", className: "block text-sm font-medium text-slate-700 mb-1" }, "Categoría"), React.createElement(
    "select",
    {
      id: "admin-category",
      className: "rounded-md border border-slate-300 px-3 py-2 text-sm bg-white",
      value: filtros.category,
      onChange: (evento) => AdminControlador.cambiarFiltro("category", evento.target.value)
    },
    React.createElement("option", { value: "all" }, "Todas"),
    React.createElement("option", { value: "psa" }, "Slabs PSA"),
    React.createElement("option", { value: "raw" }, "Raw"),
    React.createElement("option", { value: "sealed" }, "Sellado")
  )), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-estado", className: "block text-sm font-medium text-slate-700 mb-1" }, "Estado"), React.createElement(
    "select",
    {
      id: "admin-estado",
      className: "rounded-md border border-slate-300 px-3 py-2 text-sm bg-white",
      value: filtros.estado,
      onChange: (evento) => AdminControlador.cambiarFiltro("estado", evento.target.value)
    },
    React.createElement("option", { value: "all" }, "Todos"),
    React.createElement("option", { value: "activos" }, "Visibles"),
    React.createElement("option", { value: "ocultos" }, "Ocultos"),
    React.createElement("option", { value: "bajo" }, "Stock bajo"),
    React.createElement("option", { value: "agotado" }, "Agotados"),
    React.createElement("option", { value: "camino" }, "Reposición en camino")
  )));
};
const CeldaGrado = ({ grado }) => {
  const agotado = Number(grado.stock) <= 0;
  const bajo = AdminView.gradoBajo(grado);
  return React.createElement("li", { className: "admin-grade flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", "data-grade": grado.grado }, React.createElement("span", { className: "w-14 font-semibold text-[#0F172A]" }, AdminView.GRADE_LABELS[grado.grado] || grado.grado), React.createElement("span", { className: "min-w-[5.5rem] tabular-nums" }, AdminView.formatoPrecio(grado.precio)), React.createElement("span", { className: `tabular-nums font-semibold ${agotado ? "text-[#BE123C]" : bajo ? "text-[#B45309]" : "text-[#047857]"}` }, grado.stock, " u."), React.createElement("span", { className: "text-xs text-slate-600" }, "mín. ", AdminView.minimoDe(grado)), Number(grado.en_camino) > 0 && React.createElement(Insignia, { tono: "azul", icono: "Truck" }, "+", grado.en_camino, " en camino"));
};
const FilaProducto = ({ producto }) => {
  const grados = producto.grados || [];
  const textoVisible = producto.activo ? "Visible" : "Oculto";
  const claseVisible = producto.activo ? "border-[#047857] text-[#047857]" : "border-slate-400 text-slate-600";
  return React.createElement("tr", { "data-sku": producto.sku, className: producto.activo ? "" : "bg-slate-50 text-slate-600" }, React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex items-start gap-3 min-w-[15rem]" }, React.createElement(MiniaturaProducto, { imagen: producto.imagen }), React.createElement("div", null, React.createElement("p", { className: "font-medium text-[#0F172A]" }, producto.nombre), React.createElement("p", { className: "text-xs text-slate-600" }, AdminView.CATEGORY_LABELS[producto.categoria] || producto.categoria, producto.set ? ` · ${producto.set}` : ""), React.createElement("p", { className: "text-xs text-slate-500 font-mono" }, producto.sku)))), React.createElement("td", { className: "px-3 py-3 align-top" }, grados.length ? React.createElement("ul", { className: "space-y-1 min-w-[17rem]" }, grados.map((grado) => React.createElement(CeldaGrado, { key: grado.grado, grado }))) : React.createElement("span", { className: "text-xs text-slate-600" }, "Sin grados")), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex flex-col items-start gap-1.5" }, AdminView.puede("INVENTARIO_EDITAR") ? React.createElement(
    "button",
    {
      type: "button",
      "data-action": "toggle",
      "aria-pressed": producto.activo ? "true" : "false",
      "aria-label": `${producto.activo ? "Ocultar" : "Mostrar"} ${producto.nombre} en la tienda`,
      className: `inline-flex items-center gap-1.5 text-xs font-semibold rounded-md border px-2.5 py-1.5 min-h-[32px] ${claseVisible}`,
      onClick: () => AdminControlador.toggleActive(producto.sku)
    },
    React.createElement(Icono, { nombre: producto.activo ? "Eye" : "EyeOff", clase: "w-3.5 h-3.5" }),
    textoVisible
  ) : React.createElement(Insignia, { tono: producto.activo ? "verde" : "gris", icono: producto.activo ? "Eye" : "EyeOff" }, textoVisible), AdminView.estaAgotado(producto) && React.createElement(Insignia, { tono: "rojo", icono: "XCircle" }, "Agotado"), !AdminView.estaAgotado(producto) && AdminView.isLowStock(producto) && React.createElement(Insignia, { tono: "ambar", icono: "AlertTriangle" }, "Stock bajo"))), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex flex-col items-stretch gap-2 min-w-[10rem]" }, AdminView.puede("INVENTARIO_EDITAR") && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "edit",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] border border-slate-300 hover:border-[#0F172A] rounded-md px-3 py-2",
      onClick: () => AdminControlador.abrirDialogo("editar", producto.sku),
      "aria-label": `Editar ${producto.nombre}`
    },
    React.createElement(Icono, { nombre: "Pencil", clase: "w-3.5 h-3.5" }),
    "Editar"
  ), AdminView.puede("STOCK_INGRESAR") && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "incoming",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-md px-3 py-2",
      onClick: () => AdminControlador.abrirDialogo("ingreso", producto.sku),
      "aria-label": `Registrar ingreso de ${producto.nombre}`
    },
    React.createElement(Icono, { nombre: "PackagePlus", clase: "w-3.5 h-3.5" }),
    "Registrar ingreso"
  ), AdminView.puede("INVENTARIO_EDITAR") && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "delete",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] border border-[#BE123C] hover:bg-rose-50 rounded-md px-3 py-2",
      onClick: () => AdminControlador.abrirDialogo("eliminar", producto.sku),
      "aria-label": `Eliminar ${producto.nombre}`
    },
    React.createElement(Icono, { nombre: "Trash2", clase: "w-3.5 h-3.5" }),
    "Eliminar"
  ), !AdminView.puede("INVENTARIO_EDITAR") && !AdminView.puede("STOCK_INGRESAR") && React.createElement("span", { className: "text-xs text-slate-600" }, "Solo lectura para tu rol"))));
};
const Paginacion = ({ total }) => {
  const paginas = AdminView.totalPaginas();
  if (paginas <= 1) return null;
  const actual = Math.min(AdminView.pagina, paginas);
  return React.createElement("nav", { "aria-label": "Páginas del inventario", className: "flex items-center justify-between gap-3 mt-4 text-sm" }, React.createElement("span", { className: "text-slate-600" }, "Página ", actual, " de ", paginas, " · ", total, " productos"), React.createElement("span", { className: "flex gap-2" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, disabled: actual <= 1, onClick: () => AdminControlador.cambiarPagina(actual - 1) }, React.createElement(Icono, { nombre: "ChevronLeft" }), "Anterior"), React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, disabled: actual >= paginas, onClick: () => AdminControlador.cambiarPagina(actual + 1) }, "Siguiente", React.createElement(Icono, { nombre: "ChevronRight" }))));
};
const TablaInventario = () => {
  const filtrados = AdminView.filterProducts();
  const productos = AdminView.paginaActual(filtrados);
  return React.createElement("section", { "aria-labelledby": "admin-productos-title" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4 mb-4" }, React.createElement("div", null, React.createElement("h2", { id: "admin-productos-title", className: "text-lg font-semibold" }, "Productos de la tienda"), React.createElement("p", { id: "admin-summary", className: "text-sm text-slate-600" }, AdminView.resumen())), React.createElement(FiltrosInventario, null)), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Productos del inventario con precio, stock y stock mínimo por grado"), React.createElement("thead", { className: "bg-slate-50 text-left text-sm font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Producto"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Precio y stock por grado"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Estado"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Acciones"))), React.createElement("tbody", { id: "admin-rows", className: "divide-y divide-slate-100" }, productos.length ? productos.map((producto) => React.createElement(FilaProducto, { key: producto.sku, producto })) : React.createElement("tr", null, React.createElement("td", { colSpan: "4", className: "px-3 py-8 text-center text-sm text-slate-600" }, "No hay productos que coincidan con los filtros."))))), React.createElement(Paginacion, { total: filtrados.length }));
};
const gradosIniciales = () => ({
  raw: { activo: true, precio: "", stock: "1", minimo: "2" },
  psa8: { activo: false, precio: "", stock: "1", minimo: "0" },
  psa9: { activo: false, precio: "", stock: "1", minimo: "0" },
  psa10: { activo: false, precio: "", stock: "1", minimo: "0" },
  sealed: { activo: true, precio: "", stock: "5", minimo: "1" }
});
const formularioInicial = () => ({
  tipo: "CARTA_INDIVIDUAL",
  nombre: "",
  numero: "",
  rareza: "Rara",
  energia: "Incoloro",
  categoria: "raw",
  setElegido: "",
  setNuevo: "",
  anio: String((/* @__PURE__ */ new Date()).getFullYear()),
  descripcion: "",
  imagen: "",
  sobres: "1",
  psaAutomatico: true,
  grados: gradosIniciales()
});
const precioMostrado = (formulario, grado) => {
  if (!grado.startsWith("psa") || !formulario.psaAutomatico) return formulario.grados[grado].precio;
  const calculados = AdminView.psaFromRaw(formulario.grados.raw.precio);
  return calculados ? calculados[grado].toFixed(2) : "";
};
const gradosParaEnviar = (formulario) => {
  const lista = formulario.tipo === "PRODUCTO_SELLADO" ? ["sealed"] : GRADOS_DE_CARTA;
  return lista.filter((grado) => formulario.tipo === "PRODUCTO_SELLADO" || formulario.grados[grado].activo).map((grado) => ({
    grado,
    precio: precioMostrado(formulario, grado),
    stock: formulario.grados[grado].stock,
    stock_minimo: formulario.grados[grado].minimo
  }));
};
const datosDelFormulario = (formulario) => ({
  tipo: formulario.tipo,
  nombre: formulario.nombre.trim(),
  categoria: formulario.tipo === "PRODUCTO_SELLADO" ? "sealed" : formulario.categoria,
  numero: formulario.numero.trim(),
  rareza: formulario.rareza.trim(),
  energia: formulario.energia,
  setElegido: formulario.setElegido,
  codigo_set: formulario.setElegido && formulario.setElegido !== "nuevo" ? formulario.setElegido : "",
  set_nuevo: formulario.setElegido === "nuevo" ? formulario.setNuevo.trim() : "",
  anio: formulario.anio,
  descripcion: formulario.descripcion.trim(),
  imagen: formulario.imagen.trim(),
  sobres: formulario.sobres,
  grados: gradosParaEnviar(formulario)
});
const FilaGradoNuevo = ({ formulario, grado, alCambiarGrado }) => {
  const datos = formulario.grados[grado];
  const esSellado = grado === "sealed";
  const calculado = grado.startsWith("psa") && formulario.psaAutomatico;
  const habilitado = esSellado || datos.activo;
  return React.createElement("tr", null, React.createElement("th", { scope: "row", className: "px-3 py-2 text-left font-medium" }, esSellado ? "Sellado" : React.createElement("label", { className: "inline-flex items-center gap-2 cursor-pointer" }, React.createElement(
    "input",
    {
      type: "checkbox",
      className: "w-4 h-4 accent-[#047857]",
      checked: datos.activo,
      onChange: (evento) => alCambiarGrado(grado, "activo", evento.target.checked)
    }
  ), AdminView.GRADE_LABELS[grado])), React.createElement("td", { className: "px-3 py-2" }, React.createElement("label", { htmlFor: `nuevo-${grado}-precio`, className: "sr-only" }, "Precio ", AdminView.GRADE_LABELS[grado], " en USD"), React.createElement(
    "input",
    {
      id: `nuevo-${grado}-precio`,
      type: "number",
      min: "0.01",
      step: "0.01",
      inputMode: "decimal",
      disabled: !habilitado,
      readOnly: calculado,
      className: `w-28 rounded-md border border-slate-300 px-2 py-1.5 text-sm ${calculado ? "bg-slate-100" : "bg-white"}`,
      value: precioMostrado(formulario, grado),
      onChange: (evento) => alCambiarGrado(grado, "precio", evento.target.value)
    }
  )), React.createElement("td", { className: "px-3 py-2" }, React.createElement("label", { htmlFor: `nuevo-${grado}-stock`, className: "sr-only" }, "Unidades recibidas ", AdminView.GRADE_LABELS[grado]), React.createElement(
    "input",
    {
      id: `nuevo-${grado}-stock`,
      type: "number",
      min: "0",
      step: "1",
      inputMode: "numeric",
      disabled: !habilitado,
      className: "w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white",
      value: datos.stock,
      onChange: (evento) => alCambiarGrado(grado, "stock", evento.target.value)
    }
  )), React.createElement("td", { className: "px-3 py-2" }, React.createElement("label", { htmlFor: `nuevo-${grado}-minimo`, className: "sr-only" }, "Stock mínimo ", AdminView.GRADE_LABELS[grado]), React.createElement(
    "input",
    {
      id: `nuevo-${grado}-minimo`,
      type: "number",
      min: "0",
      step: "1",
      inputMode: "numeric",
      disabled: !habilitado,
      className: "w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white",
      value: datos.minimo,
      onChange: (evento) => alCambiarGrado(grado, "minimo", evento.target.value)
    }
  )));
};
const SelectorExpansionAdmin = ({ formulario, alCambiar }) => React.createElement("div", { className: "grid gap-4 sm:grid-cols-[1fr_auto]" }, React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-set", className: CLASE_ETIQUETA }, "Expansión"), React.createElement("select", { id: "nuevo-set", className: CLASE_CAMPO, value: formulario.setElegido, onChange: (evento) => alCambiar("setElegido", evento.target.value) }, React.createElement("option", { value: "" }, "Sin expansión"), AdminView.sets.map((set) => React.createElement("option", { key: set.codigo, value: set.codigo }, set.nombre)), React.createElement("option", { value: "nuevo" }, "Otra expansión (escribir nombre)"))), formulario.setElegido === "nuevo" && React.createElement("div", { className: "grid grid-cols-[1fr_6rem] gap-3 sm:col-span-2" }, React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-set-nombre", className: CLASE_ETIQUETA }, "Nombre de la expansión"), React.createElement("input", { id: "nuevo-set-nombre", className: CLASE_CAMPO, value: formulario.setNuevo, onChange: (evento) => alCambiar("setNuevo", evento.target.value) })), React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-set-anio", className: CLASE_ETIQUETA }, "Año"), React.createElement("input", { id: "nuevo-set-anio", type: "number", min: "1996", max: "2100", className: CLASE_CAMPO, value: formulario.anio, onChange: (evento) => alCambiar("anio", evento.target.value) }))));
const DatosDeCarta = ({ formulario, alCambiar }) => React.createElement("div", { className: "grid gap-4 sm:grid-cols-3" }, React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-numero", className: CLASE_ETIQUETA }, "Número de carta"), React.createElement("input", { id: "nuevo-numero", className: CLASE_CAMPO, placeholder: "Ej. 160/159", value: formulario.numero, onChange: (evento) => alCambiar("numero", evento.target.value) })), React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-rareza", className: CLASE_ETIQUETA }, "Rareza"), React.createElement("input", { id: "nuevo-rareza", list: "lista-rarezas", className: CLASE_CAMPO, value: formulario.rareza, onChange: (evento) => alCambiar("rareza", evento.target.value) }), React.createElement("datalist", { id: "lista-rarezas" }, AdminView.RAREZAS.map((rareza) => React.createElement("option", { key: rareza, value: rareza })))), React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-energia", className: CLASE_ETIQUETA }, "Tipo de energía"), React.createElement("select", { id: "nuevo-energia", className: CLASE_CAMPO, value: formulario.energia, onChange: (evento) => alCambiar("energia", evento.target.value) }, AdminView.ENERGIAS.map((energia) => React.createElement("option", { key: energia, value: energia }, energia)))), React.createElement("fieldset", { className: "sm:col-span-3" }, React.createElement("legend", { className: CLASE_ETIQUETA }, "¿Dónde se muestra en el catálogo?"), React.createElement("div", { className: "flex flex-wrap gap-4 text-sm" }, React.createElement("label", { className: "inline-flex items-center gap-2" }, React.createElement("input", { type: "radio", name: "nuevo-categoria", value: "raw", className: "accent-[#047857]", checked: formulario.categoria === "raw", onChange: () => alCambiar("categoria", "raw") }), "Cartas raw"), React.createElement("label", { className: "inline-flex items-center gap-2" }, React.createElement("input", { type: "radio", name: "nuevo-categoria", value: "psa", className: "accent-[#047857]", checked: formulario.categoria === "psa", onChange: () => alCambiar("categoria", "psa") }), "Slabs PSA"))));
const TablaGradosNuevos = ({ formulario, alCambiar, alCambiarGrado }) => {
  const esSellado = formulario.tipo === "PRODUCTO_SELLADO";
  const grados = esSellado ? ["sealed"] : GRADOS_DE_CARTA;
  return React.createElement("fieldset", { id: "nuevo-grados", tabIndex: "-1" }, React.createElement("legend", { className: "text-base font-semibold mb-1" }, "Precio y unidades que llegaron"), React.createElement("p", { className: "text-sm text-slate-600 mb-3" }, esSellado ? 'Las unidades recibidas entran al stock como "Ingreso de mercadería".' : "Marca los grados que llegaron. Los precios PSA se calculan desde el precio Raw (×1,6 PSA 8 · ×2,4 PSA 9 · ×4,5 PSA 10)."), !esSellado && React.createElement("label", { className: "inline-flex items-center gap-2 text-sm mb-3 cursor-pointer" }, React.createElement("input", { type: "checkbox", className: "w-4 h-4 accent-[#047857]", checked: formulario.psaAutomatico, onChange: (evento) => alCambiar("psaAutomatico", evento.target.checked) }), "Calcular los precios PSA automáticamente"), React.createElement("div", { className: "overflow-x-auto border border-slate-200 rounded-lg" }, React.createElement("table", { className: "w-full text-sm" }, React.createElement("thead", { className: "bg-slate-50 text-left" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Grado"), React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Precio (USD)"), React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Unidades recibidas"), React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Stock mínimo"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, grados.map((grado) => React.createElement(FilaGradoNuevo, { key: grado, formulario, grado, alCambiarGrado }))))));
};
const FormularioNuevoProducto = () => {
  const [formulario, setFormulario] = React.useState(formularioInicial);
  const [error, setError] = React.useState("");
  const [enviando, setEnviando] = React.useState(false);
  const [buscando, setBuscando] = React.useState(false);
  const esSellado = formulario.tipo === "PRODUCTO_SELLADO";
  const alCambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }));
  const alCambiarGrado = (grado, campo, valor) => setFormulario((actual) => ({
    ...actual,
    grados: { ...actual.grados, [grado]: { ...actual.grados[grado], [campo]: valor } }
  }));
  const completar = async () => {
    setBuscando(true);
    setError("");
    const datos = await AdminControlador.completarDesdeApi(formulario.nombre);
    setBuscando(false);
    if (!datos) {
      setError("No encontramos esa carta en la base pública. Completa los datos a mano.");
      return;
    }
    const set = AdminView.sets.find((item) => item.nombre.toLowerCase().startsWith(String(datos.set || "").toLowerCase()));
    setFormulario((actual) => ({
      ...actual,
      nombre: datos.nombre,
      numero: datos.numero || actual.numero,
      rareza: datos.rareza || actual.rareza,
      imagen: datos.imagen || actual.imagen,
      setElegido: set ? set.codigo : "nuevo",
      setNuevo: set ? actual.setNuevo : datos.set || ""
    }));
  };
  const enviar = async (evento) => {
    evento.preventDefault();
    setEnviando(true);
    const resultado = await AdminControlador.crearProducto(datosDelFormulario(formulario));
    setEnviando(false);
    if (!resultado) return;
    setError(resultado.texto);
    const campo = document.getElementById(resultado.campo);
    if (campo) campo.focus();
  };
  return React.createElement("section", { "aria-labelledby": "admin-nuevo-title", className: "bg-white border border-slate-200 rounded-lg p-5 sm:p-6" }, React.createElement("h2", { id: "admin-nuevo-title", className: "text-lg font-semibold mb-1" }, "Agregar un producto que llegó"), React.createElement("p", { className: "text-sm text-slate-600 mb-5" }, "Completa los datos y las unidades recibidas. Al guardar, el producto aparece en la tienda y su stock queda registrado en el historial."), React.createElement("form", { id: "admin-nuevo-form", noValidate: true, className: "space-y-6", onSubmit: enviar }, React.createElement("fieldset", null, React.createElement("legend", { className: CLASE_ETIQUETA }, "Tipo de producto"), React.createElement("div", { className: "flex flex-wrap gap-3" }, [["CARTA_INDIVIDUAL", "Carta", "Layers"], ["PRODUCTO_SELLADO", "Sobre o caja sellada", "Package"]].map(([valor, texto, icono]) => React.createElement("label", { key: valor, className: `inline-flex items-center gap-2 border rounded-md px-3 py-2 cursor-pointer text-sm ${formulario.tipo === valor ? "border-[#0F172A] bg-slate-50 font-semibold" : "border-slate-300"}` }, React.createElement("input", { type: "radio", name: "nuevo-tipo", value: valor, className: "accent-[#047857]", checked: formulario.tipo === valor, onChange: () => alCambiar("tipo", valor) }), React.createElement(Icono, { nombre: icono }), texto)))), React.createElement("div", { className: "grid gap-4 lg:grid-cols-[1fr_12rem]" }, React.createElement("div", { className: "space-y-4" }, React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-nombre", className: CLASE_ETIQUETA }, "Nombre del producto"), React.createElement("div", { className: "flex gap-2" }, React.createElement(
    "input",
    {
      id: "nuevo-nombre",
      required: true,
      className: CLASE_CAMPO,
      placeholder: esSellado ? "Ej. Booster Box Surging Sparks" : "Ej. Pikachu ex",
      value: formulario.nombre,
      onChange: (evento) => alCambiar("nombre", evento.target.value)
    }
  ), !esSellado && React.createElement("button", { type: "button", className: `${CLASE_BOTON_SECUNDARIO} whitespace-nowrap`, onClick: completar, disabled: buscando }, React.createElement(Icono, { nombre: "Search" }), buscando ? "Buscando…" : "Completar desde la API"))), esSellado ? React.createElement("div", { className: "w-48" }, React.createElement("label", { htmlFor: "nuevo-sobres", className: CLASE_ETIQUETA }, "Sobres por unidad"), React.createElement("input", { id: "nuevo-sobres", type: "number", min: "1", className: CLASE_CAMPO, value: formulario.sobres, onChange: (evento) => alCambiar("sobres", evento.target.value) })) : React.createElement(DatosDeCarta, { formulario, alCambiar }), React.createElement(SelectorExpansionAdmin, { formulario, alCambiar }), React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-descripcion", className: CLASE_ETIQUETA }, "Descripción"), React.createElement("textarea", { id: "nuevo-descripcion", rows: "3", className: CLASE_CAMPO, value: formulario.descripcion, onChange: (evento) => alCambiar("descripcion", evento.target.value) })), React.createElement("div", null, React.createElement("label", { htmlFor: "nuevo-imagen", className: CLASE_ETIQUETA }, "URL de la imagen"), React.createElement("input", { id: "nuevo-imagen", type: "url", className: CLASE_CAMPO, placeholder: "https://…", value: formulario.imagen, onChange: (evento) => alCambiar("imagen", evento.target.value) }))), React.createElement("div", null, React.createElement("p", { className: "text-sm font-medium mb-1" }, "Vista previa"), React.createElement("div", { className: "aspect-[5/7] bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden" }, formulario.imagen ? React.createElement(
    "img",
    {
      src: formulario.imagen,
      alt: `Vista previa de ${formulario.nombre || "el producto"}`,
      width: "180",
      height: "252",
      className: "w-full h-full object-contain",
      onError: (evento) => {
        evento.currentTarget.src = "assets/img/cards/card-back.png";
      }
    }
  ) : React.createElement("span", { className: "text-xs text-slate-600 px-4 text-center" }, "Pega la URL de la foto para verla aquí")))), React.createElement(TablaGradosNuevos, { formulario, alCambiar, alCambiarGrado }), React.createElement("p", { id: "admin-nuevo-error", role: "alert", "aria-live": "assertive", className: "text-sm text-[#BE123C] min-h-[1.25rem] flex items-center gap-1.5" }, error && React.createElement(Icono, { nombre: "AlertCircle" }), error), React.createElement("div", { className: "flex flex-wrap gap-3" }, React.createElement("button", { type: "submit", id: "admin-nuevo-submit", disabled: enviando, className: CLASE_BOTON_AVANZAR }, React.createElement(Icono, { nombre: "PackagePlus" }), enviando ? "Guardando…" : "Crear producto"), React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: () => {
    setFormulario(formularioInicial());
    setError("");
  } }, "Limpiar formulario"))));
};
const insigniaDeMovimiento = (tipo) => ({
  VENTA: ["gris", "ShoppingBag"],
  CANCELACION: ["ambar", "Undo2"],
  INGRESO: ["verde", "PackagePlus"],
  REPOSICION: ["azul", "Truck"]
})[tipo] || ["gris", "Circle"];
const HistorialMovimientos = () => {
  const productos = [...AdminView.products].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return React.createElement("section", { "aria-labelledby": "admin-mov-title" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4 mb-4" }, React.createElement("div", null, React.createElement("h2", { id: "admin-mov-title", className: "text-lg font-semibold" }, "Movimientos de stock"), React.createElement("p", { className: "text-sm text-slate-600" }, "Cada cambio de stock queda registrado: nadie lo escribe a mano.")), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-mov-producto", className: "block text-sm font-medium text-slate-700 mb-1" }, "Producto"), React.createElement(
    "select",
    {
      id: "admin-mov-producto",
      className: "rounded-md border border-slate-300 px-3 py-2 text-sm bg-white max-w-xs",
      value: AdminView.filtroMovimientos,
      onChange: (evento) => AdminControlador.cargarMovimientos(evento.target.value)
    },
    React.createElement("option", { value: "" }, "Todos los productos"),
    productos.map((producto) => React.createElement("option", { key: producto.sku, value: producto.sku }, producto.nombre))
  ))), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { id: "admin-movimientos", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Historial de movimientos de stock"), React.createElement("thead", { className: "bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Fecha"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Producto"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Movimiento"), React.createElement("th", { scope: "col", className: "px-3 py-2.5 text-right" }, "Cantidad"), React.createElement("th", { scope: "col", className: "px-3 py-2.5 text-right" }, "Stock final"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Detalle"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, AdminView.movimientos.length ? AdminView.movimientos.map((movimiento) => {
    const [tono, icono] = insigniaDeMovimiento(movimiento.tipo);
    return React.createElement("tr", { key: movimiento.id }, React.createElement("td", { className: "px-3 py-2.5 whitespace-nowrap" }, AdminView.formatoFecha(movimiento.fecha)), React.createElement("td", { className: "px-3 py-2.5" }, movimiento.nombre, " ", React.createElement("span", { className: "text-slate-600" }, "· ", AdminView.GRADE_LABELS[movimiento.grado] || movimiento.grado)), React.createElement("td", { className: "px-3 py-2.5" }, React.createElement(Insignia, { tono, icono }, AdminView.MOVEMENT_LABELS[movimiento.tipo] || movimiento.tipo)), React.createElement("td", { className: `px-3 py-2.5 text-right tabular-nums font-semibold ${movimiento.cantidad < 0 ? "text-[#0F172A]" : "text-[#047857]"}` }, movimiento.cantidad > 0 ? `+${movimiento.cantidad}` : movimiento.cantidad), React.createElement("td", { className: "px-3 py-2.5 text-right tabular-nums" }, movimiento.stock), React.createElement("td", { className: "px-3 py-2.5 text-slate-600" }, [movimiento.referencia, movimiento.nota].filter(Boolean).join(" · ")));
  }) : React.createElement("tr", null, React.createElement("td", { colSpan: "6", className: "px-3 py-8 text-center text-slate-600" }, "Todavía no hay movimientos registrados."))))));
};
const usarReloj = () => {
  const [ahora, setAhora] = React.useState(() => Date.now());
  React.useEffect(() => {
    const intervalo = setInterval(() => setAhora(Date.now()), 1e3);
    return () => clearInterval(intervalo);
  }, []);
  return ahora;
};
const ListaReposiciones = () => {
  const ahora = usarReloj();
  const enCamino = AdminView.reposiciones.filter((reposicion) => reposicion.estado === "EN_CAMINO");
  const vencida = enCamino.some((reposicion) => Date.parse(reposicion.fecha_llegada) <= ahora);
  const avisado = React.useRef(false);
  React.useEffect(() => {
    if (vencida && !avisado.current) {
      avisado.current = true;
      AdminControlador.reposicionLlego().then(() => {
        avisado.current = false;
      });
    }
  }, [vencida]);
  return React.createElement("section", { "aria-labelledby": "admin-rep-title" }, React.createElement("h2", { id: "admin-rep-title", className: "text-lg font-semibold" }, "Reposiciones automáticas"), React.createElement("p", { className: "text-sm text-slate-600 mb-4" }, "Cuando un grado queda igual o por debajo de su stock mínimo, el sistema pide más unidades al proveedor. Al llegar, el stock sube solo."), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { id: "admin-reposiciones", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Pedidos de reposición al proveedor"), React.createElement("thead", { className: "bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Producto"), React.createElement("th", { scope: "col", className: "px-3 py-2.5 text-right" }, "Unidades"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Estado"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Pedido"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Llegada"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, AdminView.reposiciones.length ? AdminView.reposiciones.map((reposicion) => React.createElement("tr", { key: reposicion.id }, React.createElement("td", { className: "px-3 py-2.5" }, reposicion.nombre, " ", React.createElement("span", { className: "text-slate-600" }, "· ", AdminView.GRADE_LABELS[reposicion.grado] || reposicion.grado)), React.createElement("td", { className: "px-3 py-2.5 text-right tabular-nums" }, "+", reposicion.cantidad), React.createElement("td", { className: "px-3 py-2.5" }, reposicion.estado === "EN_CAMINO" ? React.createElement(Insignia, { tono: "azul", icono: "Truck" }, "En camino") : React.createElement(Insignia, { tono: "verde", icono: "CheckCircle" }, "Recibida")), React.createElement("td", { className: "px-3 py-2.5 whitespace-nowrap" }, AdminView.formatoFecha(reposicion.fecha_pedido)), React.createElement("td", { className: "px-3 py-2.5 whitespace-nowrap" }, reposicion.estado === "EN_CAMINO" ? React.createElement("span", { className: "tabular-nums" }, "Llega en ", AdminView.cuentaRegresiva(reposicion.fecha_llegada, ahora)) : AdminView.formatoFecha(reposicion.recibida_en)))) : React.createElement("tr", null, React.createElement("td", { colSpan: "5", className: "px-3 py-8 text-center text-slate-600" }, "No hay reposiciones. Se crean solas cuando un producto baja de su stock mínimo."))))));
};
const TarjetaSeccion = ({ titulo, idTitulo, descripcion, children, acciones }) => React.createElement("section", { "aria-labelledby": idTitulo, className: "bg-white border border-slate-200 rounded-lg p-5" }, React.createElement("div", { className: "flex flex-wrap items-start justify-between gap-3 mb-4" }, React.createElement("div", null, React.createElement("h3", { id: idTitulo, className: "text-base font-semibold" }, titulo), descripcion && React.createElement("p", { className: "text-sm text-slate-600" }, descripcion)), acciones), children);
const GraficoVentasMes = () => {
  const barras = AdminView.barrasDeVentas();
  return React.createElement(
    TarjetaSeccion,
    {
      titulo: "Ingresos por mes",
      idTitulo: "reporte-meses",
      descripcion: "Consulta con función de ventana: el acumulado del año se calcula con sum() over (partition by año order by mes)."
    },
    barras.length ? React.createElement("table", { id: "reporte-ventas-mes", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Ingresos por mes y acumulado anual"), React.createElement("thead", { className: "text-left text-slate-700" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5 pr-3 w-24" }, "Mes"), React.createElement("th", { scope: "col", className: "py-1.5 pr-3" }, "Ingresos"), React.createElement("th", { scope: "col", className: "py-1.5 text-right w-36" }, "Acumulado del año"))), React.createElement("tbody", null, barras.map((barra) => React.createElement("tr", { key: barra.mes }, React.createElement("th", { scope: "row", className: "py-1 pr-3 font-normal whitespace-nowrap" }, barra.etiqueta), React.createElement("td", { className: "py-1 pr-3" }, React.createElement("span", { className: "flex items-center gap-2" }, React.createElement("span", { "aria-hidden": "true", className: "h-4 rounded-sm bg-[#047857]", style: { width: `${barra.porcentaje}%` } }), React.createElement("span", { className: "tabular-nums whitespace-nowrap" }, AdminView.formatoPrecio(barra.ingresos)))), React.createElement("td", { className: "py-1 text-right tabular-nums text-slate-600" }, AdminView.formatoPrecio(barra.acumulado_anual)))))) : React.createElement("p", { className: "text-sm text-slate-600" }, "Todavía no hay ventas cargadas en el Data Warehouse.")
  );
};
const TablaCategoriasRollup = () => {
  const filas = AdminView.reportes && AdminView.reportes.categorias || [];
  return React.createElement(TarjetaSeccion, { titulo: "Ventas por año y categoría", idTitulo: "reporte-categorias", descripcion: "GROUP BY ROLLUP (año, categoría): las filas en negrita son los subtotales que agrega ROLLUP." }, React.createElement("table", { id: "reporte-categorias-tabla", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Ventas por año y categoría con subtotales"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5" }, "Año"), React.createElement("th", { scope: "col", className: "py-1.5" }, "Categoría"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Unidades"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Ingresos"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, filas.map((fila) => React.createElement("tr", { key: `${fila.anio}-${fila.categoria}`, className: fila.es_total ? "font-semibold bg-slate-50" : "" }, React.createElement("td", { className: "py-1.5" }, fila.anio || "Todos"), React.createElement("td", { className: "py-1.5" }, AdminView.CATEGORIA_REPORTE[fila.categoria] || fila.categoria), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, AdminView.formatoNumero(fila.unidades)), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, AdminView.formatoPrecio(fila.ingresos)))))));
};
const TablaTopProductos = () => {
  const productos = AdminView.reportes && AdminView.reportes.top_productos || [];
  return React.createElement(TarjetaSeccion, { titulo: "Los 10 productos que más venden", idTitulo: "reporte-top", descripcion: "Ranking con rank() over (order by ingresos desc)." }, React.createElement("ol", { id: "reporte-top-lista", className: "divide-y divide-slate-100 text-sm" }, productos.map((producto) => React.createElement("li", { key: producto.sku, className: "py-2 flex items-center gap-3" }, React.createElement("span", { className: "w-7 h-7 rounded-md bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center flex-shrink-0" }, producto.puesto), React.createElement("span", { className: "flex-1 min-w-0" }, React.createElement("span", { className: "block font-medium truncate" }, producto.nombre), React.createElement("span", { className: "block text-xs text-slate-600" }, AdminView.CATEGORIA_REPORTE[producto.categoria] || producto.categoria, " · ", AdminView.formatoNumero(producto.unidades), " ", Number(producto.unidades) === 1 ? "unidad" : "unidades")), React.createElement("span", { className: "tabular-nums font-semibold" }, AdminView.formatoPrecio(producto.ingresos))))));
};
const TablaRegiones = () => {
  const filas = AdminView.reportes && AdminView.reportes.regiones || [];
  return React.createElement(TarjetaSeccion, { titulo: "Ventas por región y provincia", idTitulo: "reporte-regiones", descripcion: "Las regiones son los fragmentos de la tabla de hechos (partición por lista)." }, React.createElement("table", { id: "reporte-regiones-tabla", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Ingresos y participación por región y provincia"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5" }, "Región / provincia"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Ingresos"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Participación"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, filas.map((fila) => React.createElement("tr", { key: `${fila.region}-${fila.provincia || "total"}`, className: fila.es_total_region ? "font-semibold bg-slate-50" : "" }, React.createElement("td", { className: `py-1.5 ${fila.es_total_region ? "" : "pl-4"}` }, fila.es_total_region ? fila.region : fila.provincia), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, AdminView.formatoPrecio(fila.ingresos)), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, fila.participacion, "%"))))));
};
const TablaEntregaCube = () => {
  const celdas = AdminView.reportes && AdminView.reportes.entrega_cube || [];
  const regiones = [...new Set(celdas.map((celda) => celda.region))];
  const entregas = [...new Set(celdas.map((celda) => celda.entrega))];
  const valor = (region, entrega) => (celdas.find((celda) => celda.region === region && celda.entrega === entrega) || {}).ingresos;
  return React.createElement(TarjetaSeccion, { titulo: "Región × forma de entrega", idTitulo: "reporte-cube", descripcion: "GROUP BY CUBE (región, entrega): todas las combinaciones, con totales por fila y columna." }, React.createElement("div", { className: "overflow-x-auto" }, React.createElement("table", { id: "reporte-cube-tabla", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Ingresos por región y forma de entrega"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5 pr-3" }, "Región"), entregas.map((entrega) => React.createElement("th", { key: entrega, scope: "col", className: "py-1.5 px-2 text-right whitespace-nowrap" }, AdminView.ENTREGA_LABELS[entrega] || entrega)))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, regiones.map((region) => React.createElement("tr", { key: region, className: region === "Todas" ? "font-semibold bg-slate-50" : "" }, React.createElement("th", { scope: "row", className: "py-1.5 pr-3 text-left font-medium" }, region), entregas.map((entrega) => React.createElement("td", { key: entrega, className: `py-1.5 px-2 text-right tabular-nums ${entrega === "Todas" ? "font-semibold" : ""}` }, valor(region, entrega) === void 0 ? "—" : AdminView.formatoPrecio(valor(region, entrega))))))))));
};
const EstadoFragmentos = ({ estado }) => React.createElement(
  TarjetaSeccion,
  {
    titulo: "Distribución de la tabla de hechos",
    idTitulo: "estado-fragmentos",
    descripcion: "dw.fact_ventas está fragmentada por fecha (rango) y el año en curso por región (lista). Cada año cerrado es un fragmento propio en el servidor réplica."
  },
  (estado.fragmentos || []).length ? React.createElement("ul", { id: "estado-fragmentos-lista", className: "divide-y divide-slate-100 text-sm" }, estado.fragmentos.map((fragmento) => React.createElement("li", { key: fragmento.tabla, className: `py-2 flex flex-wrap items-center gap-2 ${fragmento.nivel > 1 ? "pl-5" : ""}` }, React.createElement("span", { className: "font-mono text-xs" }, fragmento.tabla), React.createElement(Insignia, { tono: fragmento.tipo.startsWith("REMOTO") ? "azul" : fragmento.tipo === "PARTICIONADA" ? "gris" : "verde", icono: fragmento.tipo.startsWith("REMOTO") ? "Network" : "Database" }, fragmento.tipo), React.createElement("span", { className: "text-xs text-slate-600 flex-1" }, fragmento.rango), React.createElement("span", { className: "tabular-nums text-xs" }, fragmento.filas === null || fragmento.filas === void 0 ? "" : fragmento.filas < 0 ? "Sin conexión con la réplica" : `${AdminView.formatoNumero(fragmento.filas)} filas`)))) : React.createElement("p", { className: "text-sm text-slate-600" }, "La base SQLite local no tiene fragmentos.")
);
const TONO_DE_DISTRIBUCION = { SOLO_PRINCIPAL: "gris", REPLICADA: "verde", FRAGMENTO_VERTICAL: "ambar", FRAGMENTO_HORIZONTAL: "azul" };
const NOMBRE_DE_DISTRIBUCION = { SOLO_PRINCIPAL: "Solo principal", REPLICADA: "Replicada", FRAGMENTO_VERTICAL: "Fragmento vertical", FRAGMENTO_HORIZONTAL: "Fragmento horizontal" };
const MapaDistribucion = ({ estado }) => {
  const filas = estado.distribucion || [];
  if (!filas.length) return null;
  return React.createElement("div", { className: "lg:col-span-2" }, React.createElement(
    TarjetaSeccion,
    {
      titulo: "Mapa de distribución",
      idTitulo: "estado-distribucion",
      descripcion: "Cada dato vive donde se usa. Los datos personales nunca salen del nodo principal."
    },
    React.createElement("div", { className: "overflow-x-auto" }, React.createElement("table", { id: "estado-distribucion-tabla", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "En qué servidor vive cada grupo de datos y por qué"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5 pr-3" }, "Datos"), React.createElement("th", { scope: "col", className: "py-1.5 pr-3" }, "Dónde"), React.createElement("th", { scope: "col", className: "py-1.5 pr-3" }, "Tipo"), React.createElement("th", { scope: "col", className: "py-1.5" }, "Por qué"))), React.createElement("tbody", { className: "divide-y divide-slate-100 align-top" }, filas.map((fila) => React.createElement("tr", { key: fila.datos }, React.createElement("td", { className: "py-2 pr-3 font-mono text-xs" }, fila.datos), React.createElement("td", { className: "py-2 pr-3" }, fila.nodo), React.createElement("td", { className: "py-2 pr-3" }, React.createElement(Insignia, { tono: TONO_DE_DISTRIBUCION[fila.tipo] || "gris" }, NOMBRE_DE_DISTRIBUCION[fila.tipo] || fila.tipo), React.createElement("p", { className: "text-xs text-slate-600 mt-1" }, fila.criterio)), React.createElement("td", { className: "py-2 text-slate-700" }, fila.motivo))))))
  ));
};
const UltimaSincronizacion = ({ extraccion }) => {
  if (!extraccion) return null;
  if (!extraccion.conectada) {
    return React.createElement("div", { className: "col-span-2" }, React.createElement(Insignia, { tono: "ambar", icono: "AlertTriangle" }, "Sin conexión con la réplica"));
  }
  const ultima = (extraccion.ultimas || [])[0];
  return React.createElement(React.Fragment, null, React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Sincronización"), React.createElement("dd", { className: "font-semibold" }, "Cada ", extraccion.cada)), React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Ejecuciones con cambios"), React.createElement("dd", { className: "font-semibold" }, AdminView.formatoNumero(extraccion.total))), ultima && React.createElement("div", { id: "estado-replicacion-ultima", className: "col-span-2 flex flex-wrap items-center gap-2" }, React.createElement(Insignia, { tono: ultima.estado === "OK" ? "verde" : "ambar", icono: "Server" }, "Última: ", ultima.estado), ultima.modo && React.createElement(Insignia, { tono: "gris" }, ultima.modo === "INCREMENTAL" ? "Incremental" : ultima.modo === "REPARACION" ? "Reparación" : "Completa"), React.createElement("span", { className: "text-xs text-slate-600" }, "Hace ", ultima.hace_segundos, " s · ", ultima.filas === 1 ? "1 fila cambiada" : `${AdminView.formatoNumero(ultima.filas)} filas cambiadas`, " · tardó ", AdminView.formatoNumero(ultima.milisegundos), " ms", ultima.retraso_segundos != null && ` · llegó ${ultima.retraso_segundos} s después del cambio`)));
};
const CambiosPendientes = ({ cambios }) => {
  if (!cambios) return null;
  const alDia = !cambios.pendientes;
  return React.createElement("div", { id: "estado-replicacion-cambios", className: "col-span-2 rounded-md border border-slate-200 p-3" }, React.createElement("div", { className: "flex flex-wrap items-center gap-2" }, React.createElement(Insignia, { tono: alDia ? "verde" : "ambar", icono: alDia ? "CheckCircle" : "Clock" }, alDia ? "Réplica al día" : `${AdminView.formatoNumero(cambios.pendientes)} cambios por aplicar`), React.createElement("span", { className: "text-xs text-slate-600" }, "Último cambio #", cambios.ultimo_cambio || 0, " · confirmado hasta #", cambios.confirmado || 0)), React.createElement("p", { className: "text-xs text-slate-600 mt-2" }, AdminView.formatoNumero(cambios.cambios_24h || 0), " cambios capturados en 24 h", cambios.confirmado_hace_segundos != null && ` · la réplica confirmó hace ${cambios.confirmado_hace_segundos} s`));
};
const UltimaVerificacion = ({ extraccion }) => {
  const verificacion = (extraccion && extraccion.verificaciones || [])[0];
  if (!verificacion) return null;
  const iguales = verificacion.tablas - verificacion.diferencias;
  return React.createElement("div", { id: "estado-replicacion-verificacion", className: "col-span-2 flex flex-wrap items-center gap-2" }, React.createElement(Insignia, { tono: verificacion.diferencias ? "ambar" : "verde", icono: "ShieldCheck" }, iguales, " de ", verificacion.tablas, " tablas idénticas"), React.createElement("span", { className: "text-xs text-slate-600" }, "Verificada hace ", verificacion.hace_segundos, " s por huella (conteo + md5)", (verificacion.reparadas || []).length ? ` · reparadas: ${verificacion.reparadas.join(", ")}` : ""));
};
const EstadoReplicacion = ({ estado }) => {
  const replicacion = estado.replicacion || {};
  const suscriptores = replicacion.suscriptores || [];
  return React.createElement(
    TarjetaSeccion,
    {
      titulo: "Replicación",
      idTitulo: "estado-replicacion",
      descripcion: "Un trigger anota cada cambio de la tienda (sin datos personales); la réplica los aplica cada minuto en orden, confirma hasta dónde llegó y cada 10 minutos compara las huellas de las 12 tablas."
    },
    React.createElement("dl", { className: "grid grid-cols-2 gap-3 text-sm" }, React.createElement(CambiosPendientes, { cambios: replicacion.cambios }), React.createElement(UltimaSincronizacion, { extraccion: replicacion.extraccion }), React.createElement(UltimaVerificacion, { extraccion: replicacion.extraccion }), React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Publicación"), React.createElement("dd", { className: "font-semibold" }, replicacion.publicacion ? `${replicacion.publicacion.nombre} (${replicacion.publicacion.tablas} tablas)` : "No configurada")), React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Suscripciones nativas"), React.createElement("dd", { className: "font-semibold" }, suscriptores.length)), suscriptores.map((suscriptor) => React.createElement("div", { key: suscriptor.nombre, className: "col-span-2 flex flex-wrap items-center gap-2" }, React.createElement(Insignia, { tono: suscriptor.estado === "streaming" ? "verde" : "ambar", icono: "Server" }, suscriptor.nombre, ": ", suscriptor.estado), React.createElement("span", { className: "text-xs text-slate-600" }, "Retraso de aplicación: ", suscriptor.retraso_aplicacion || "0 s"))), (replicacion.slots || []).map((slot) => React.createElement("div", { key: slot.nombre, className: "col-span-2 text-xs text-slate-600" }, "Slot ", slot.nombre, ": ", slot.activo ? "activo" : "inactivo", " · WAL retenido ", slot.wal_retenido)))
  );
};
const EstadoParalelismo = ({ estado }) => {
  const filas = AdminView.aceleracion();
  const paralelismo = estado.paralelismo || {};
  return React.createElement(
    TarjetaSeccion,
    {
      titulo: "Consultas en paralelo",
      idTitulo: "estado-paralelismo",
      descripcion: `PostgreSQL reparte la lectura de la tabla entre varios procesos (workers) y une los resultados con un nodo Gather. Máximo del servidor: ${paralelismo.workers_maximos || 0} workers.`,
      acciones: React.createElement("button", { type: "button", id: "btn-medir-paralelismo", className: CLASE_BOTON_SECUNDARIO, disabled: AdminView.midiendo || estado.solo_supabase, onClick: AdminControlador.medirParalelismo }, React.createElement(Icono, { nombre: AdminView.midiendo ? "Loader2" : "Cpu", clase: `w-4 h-4 ${AdminView.midiendo ? "animate-spin" : ""}` }), AdminView.midiendo ? "Midiendo…" : "Medir otra vez")
    },
    filas.length ? React.createElement("table", { id: "estado-paralelismo-tabla", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Tiempo de cada consulta sin y con workers en paralelo"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "py-1.5" }, "Consulta"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Sin paralelo"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "En paralelo"), React.createElement("th", { scope: "col", className: "py-1.5 text-right" }, "Más rápida"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, filas.map((fila) => React.createElement("tr", { key: fila.consulta }, React.createElement("td", { className: "py-1.5" }, fila.consulta), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, fila.serial ? `${fila.serial.milisegundos} ms` : "—"), React.createElement("td", { className: "py-1.5 text-right tabular-nums" }, fila.paralelo ? `${fila.paralelo.milisegundos} ms (${fila.paralelo.workers_usados} workers)` : "—"), React.createElement("td", { className: "py-1.5 text-right tabular-nums font-semibold text-[#047857]" }, fila.veces ? `${fila.veces}×` : "—"))))) : React.createElement("p", { className: "text-sm text-slate-600" }, estado.solo_supabase ? "La medición de paralelismo solo existe en Supabase (PostgreSQL)." : "Todavía no hay mediciones.")
  );
};
const EstadoBaseDeDatos = () => {
  const estado = AdminView.estadoBd;
  if (!estado) return null;
  const carga = estado.ultima_carga;
  return React.createElement("div", { className: "grid gap-6 lg:grid-cols-2" }, React.createElement(
    TarjetaSeccion,
    {
      titulo: "Data Warehouse",
      idTitulo: "estado-dw",
      descripcion: `Motor: ${estado.motor}. El ETL copia las ventas y los movimientos de la tienda al esquema dw.`,
      acciones: !estado.solo_supabase && React.createElement("button", { type: "button", id: "btn-actualizar-dw", className: CLASE_BOTON_AVANZAR, onClick: AdminControlador.actualizarDw }, React.createElement(Icono, { nombre: "RefreshCw" }), "Ejecutar ETL ahora")
    },
    React.createElement("dl", { className: "grid grid-cols-2 gap-3 text-sm" }, React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Última carga"), React.createElement("dd", { className: "font-semibold" }, carga ? AdminView.formatoFecha(carga.terminada_en || carga.iniciada_en) : "Sin cargas")), React.createElement("div", null, React.createElement("dt", { className: "text-slate-600" }, "Estado"), React.createElement("dd", { className: "font-semibold" }, carga ? carga.estado === "OLAP_EN_COLA" ? "Recalculando los reportes…" : carga.estado : estado.solo_supabase ? "Reportes calculados en SQLite" : "—")), React.createElement("div", { className: "col-span-2" }, React.createElement("dt", { className: "text-slate-600" }, "Carga programada"), React.createElement("dd", { className: "font-semibold" }, (estado.cargas_programadas || []).length ? estado.cargas_programadas.map((tarea) => `${tarea.nombre} (${tarea.horario})`).join(", ") : "Ninguna")))
  ), React.createElement(EstadoReplicacion, { estado }), React.createElement(EstadoFragmentos, { estado }), React.createElement(EstadoParalelismo, { estado }), React.createElement(MapaDistribucion, { estado }));
};
const ReportesDw = () => {
  const reportes = AdminView.reportes;
  if (!reportes && AdminView.cargandoReportes) {
    return React.createElement("p", { role: "status", className: "text-sm text-slate-600 flex items-center gap-2" }, React.createElement(Icono, { nombre: "Loader2", clase: "w-4 h-4 animate-spin" }), "Cargando los reportes…");
  }
  if (!reportes) {
    return React.createElement("div", { className: "flex flex-wrap items-center gap-3" }, React.createElement("p", { className: "text-sm text-slate-600" }, "Los reportes no están disponibles en este momento."), React.createElement("button", { type: "button", id: "btn-reintentar-reportes", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cargarReportes }, React.createElement(Icono, { nombre: "RefreshCw" }), "Reintentar"));
  }
  const k = reportes.kpis || {};
  return React.createElement("section", { "aria-labelledby": "admin-reportes-title", className: "space-y-6" }, React.createElement("div", null, React.createElement("h2", { id: "admin-reportes-title", className: "text-lg font-semibold" }, "Reportes del Data Warehouse"), React.createElement("p", { className: "text-sm text-slate-600" }, k.desde ? `Ventas desde ${AdminView.nombreMes(k.desde)} hasta ${AdminView.nombreMes(k.hasta)}.` : "Sin ventas registradas.", " ", AdminView.estadoBd && AdminView.estadoBd.solo_supabase ? "Con la base SQLite local, los reportes se calculan directamente desde los pedidos." : "Los datos salen del modelo estrella (dw.fact_ventas y sus dimensiones), no de las tablas de la tienda.")), React.createElement("div", { className: "grid gap-4 sm:grid-cols-2 xl:grid-cols-4" }, React.createElement(TarjetaMetrica, { titulo: "Ingresos", valor: AdminView.formatoPrecio(k.ingresos), detalle: "Sin pedidos cancelados", icono: "TrendingUp", tono: "verde" }), React.createElement(TarjetaMetrica, { titulo: "Pedidos", valor: AdminView.formatoNumero(k.ordenes), icono: "ShoppingBag", tono: "navy" }), React.createElement(TarjetaMetrica, { titulo: "Unidades vendidas", valor: AdminView.formatoNumero(k.unidades), icono: "Boxes", tono: "azul" }), React.createElement(TarjetaMetrica, { titulo: "Ticket promedio", valor: AdminView.formatoPrecio(k.ticket_promedio), detalle: "Ingresos ÷ pedidos", icono: "Receipt", tono: "ambar" })), React.createElement(GraficoVentasMes, null), React.createElement("div", { className: "grid gap-6 lg:grid-cols-2" }, React.createElement(TablaCategoriasRollup, null), React.createElement(TablaTopProductos, null), React.createElement(TablaRegiones, null), React.createElement(TablaEntregaCube, null)), React.createElement("h2", { className: "text-lg font-semibold pt-2" }, "Estado de la base de datos"), React.createElement(EstadoBaseDeDatos, null));
};
const TONO_DE_ROL = { ADMIN_PRINCIPAL: "verde", ADMIN: "azul", VENTAS: "ambar", BODEGA: "ambar", CLIENTE_REGISTRADO: "gris" };
const FilaUsuario = ({ usuario }) => {
  const [rol, setRol] = React.useState(usuario.rol);
  const [guardando, setGuardando] = React.useState(false);
  const editable = !usuario.es_yo && usuario.rol !== "ADMIN_PRINCIPAL";
  const idSelector = `rol-${usuario.email}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const guardar = async () => {
    setGuardando(true);
    const ok = await AdminControlador.cambiarRol(usuario.email, rol);
    setGuardando(false);
    if (!ok) setRol(usuario.rol);
  };
  return React.createElement("tr", null, React.createElement("td", { className: "px-3 py-2.5" }, React.createElement("span", { className: "block font-medium" }, usuario.nombre, usuario.es_yo && React.createElement("span", { className: "text-slate-600 font-normal" }, " (tú)")), React.createElement("span", { className: "block text-xs text-slate-600" }, usuario.email), usuario.cedula && React.createElement("span", { className: "block text-xs text-slate-500 font-mono" }, "Cédula ", usuario.cedula)), React.createElement("td", { className: "px-3 py-2.5" }, React.createElement(Insignia, { tono: TONO_DE_ROL[usuario.rol] || "gris", icono: usuario.rol === "CLIENTE_REGISTRADO" ? "User" : "ShieldCheck" }, AdminView.ROL_LABELS[usuario.rol] || usuario.rol)), React.createElement("td", { className: "px-3 py-2.5 text-right tabular-nums" }, usuario.pedidos), React.createElement("td", { className: "px-3 py-2.5 whitespace-nowrap text-slate-600" }, usuario.ultimo_acceso ? AdminView.formatoFecha(usuario.ultimo_acceso) : "Nunca"), React.createElement("td", { className: "px-3 py-2.5" }, editable ? React.createElement("span", { className: "flex flex-wrap items-center gap-2" }, React.createElement("label", { htmlFor: idSelector, className: "sr-only" }, "Rol de ", usuario.nombre), React.createElement("select", { id: idSelector, className: "rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white", value: rol, onChange: (evento) => setRol(evento.target.value) }, AdminView.ROLES_ASIGNABLES.map((codigo) => React.createElement("option", { key: codigo, value: codigo }, AdminView.ROL_LABELS[codigo]))), React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, disabled: guardando || rol === usuario.rol, onClick: guardar }, React.createElement(Icono, { nombre: "Save" }), "Guardar rol")) : React.createElement("span", { className: "text-xs text-slate-600" }, usuario.es_yo ? "No puedes cambiar tu propio rol" : "Protegido")));
};
const NOMBRES_DE_PERMISO = {
  INVENTARIO_VER: "Ver inventario",
  INVENTARIO_EDITAR: "Crear, editar y precios",
  STOCK_INGRESAR: "Ingresos y reposiciones",
  PEDIDOS_GESTIONAR: "Gestionar pedidos",
  DATOS_CLIENTE_VER: "Ver datos de entrega",
  REPORTES_VER: "Reportes",
  USUARIOS_ADMINISTRAR: "Usuarios y roles",
  AUDITORIA_VER: "Auditoría"
};
const MatrizDeRoles = () => React.createElement(
  TarjetaSeccion,
  {
    titulo: "Qué puede hacer cada rol",
    idTitulo: "matriz-roles",
    descripcion: "Cada función de la base revisa el permiso antes de actuar: ocultar un botón no basta para dar acceso."
  },
  React.createElement("div", { className: "overflow-x-auto" }, React.createElement("table", { id: "admin-matriz-roles", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Permisos de cada rol del personal"), React.createElement("thead", { className: "text-left text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-2 py-2" }, "Permiso"), AdminView.ROLES_DE_EMPLEADO.map((rol) => React.createElement("th", { key: rol, scope: "col", className: "px-2 py-2 text-center" }, AdminView.ROL_LABELS[rol])))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, Object.entries(NOMBRES_DE_PERMISO).map(([permiso, nombre]) => React.createElement("tr", { key: permiso }, React.createElement("th", { scope: "row", className: "px-2 py-2 font-normal text-left" }, nombre), AdminView.ROLES_DE_EMPLEADO.map((rol) => {
    const tiene = AdminView.PERMISOS_POR_ROL[rol].includes(permiso);
    return React.createElement("td", { key: rol, className: "px-2 py-2 text-center" }, tiene ? React.createElement(Icono, { nombre: "Check", clase: "w-4 h-4 inline text-[#047857]" }) : React.createElement("span", { className: "text-slate-400", "aria-hidden": "true" }, "–"), React.createElement("span", { className: "sr-only" }, tiene ? "Sí" : "No"));
  })))))),
  React.createElement("ul", { className: "mt-3 space-y-1 text-xs text-slate-600" }, AdminView.ROLES_DE_EMPLEADO.map((rol) => React.createElement("li", { key: rol }, React.createElement("strong", { className: "text-[#0F172A]" }, AdminView.ROL_LABELS[rol], ":"), " ", AdminView.ROL_DESCRIPCIONES[rol])))
);
const TablaUsuarios = () => {
  if (!AdminView.puede("USUARIOS_ADMINISTRAR")) {
    return React.createElement("p", { className: "text-sm text-slate-600" }, "Solo el dueño de la tienda puede ver los usuarios.");
  }
  const usuarios = AdminView.filtrarUsuarios();
  return React.createElement("section", { "aria-labelledby": "admin-usuarios-title", className: "space-y-5" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4" }, React.createElement("div", null, React.createElement("h2", { id: "admin-usuarios-title", className: "text-lg font-semibold" }, "Usuarios y roles"), React.createElement("p", { className: "text-sm text-slate-600" }, "Cada cambio de rol queda en la auditoría. Al cambiar el rol de alguien, su sesión se cierra.")), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-buscar-usuario", className: "block text-sm font-medium text-slate-700 mb-1" }, "Buscar por nombre o correo"), React.createElement(
    "input",
    {
      id: "admin-buscar-usuario",
      type: "search",
      className: "rounded-md border border-slate-300 px-3 py-2 text-sm bg-white w-64",
      value: AdminView.busquedaUsuarios,
      onChange: (evento) => AdminControlador.buscarUsuarios(evento.target.value)
    }
  ))), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { id: "admin-usuarios", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Cuentas registradas y su rol"), React.createElement("thead", { className: "bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Usuario"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Rol actual"), React.createElement("th", { scope: "col", className: "px-3 py-2.5 text-right" }, "Pedidos"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Último acceso"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Cambiar rol"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, usuarios.length ? usuarios.map((usuario) => React.createElement(FilaUsuario, { key: `${usuario.email}-${usuario.rol}`, usuario })) : React.createElement("tr", null, React.createElement("td", { colSpan: "5", className: "px-3 py-8 text-center text-slate-600" }, "No hay usuarios que coincidan con la búsqueda."))))), React.createElement(MatrizDeRoles, null));
};
const tonoDePedido = (paso) => Number(paso) === 4 ? "verde" : Number(paso) <= 0 ? "rojo" : "ambar";
const FilaPedido = ({ pedido }) => {
  const siguiente = AdminView.siguientePaso(pedido);
  return React.createElement("tr", { "data-pedido": pedido.numero }, React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("span", { className: "block font-mono text-xs font-semibold" }, pedido.numero), React.createElement("span", { className: "block text-xs text-slate-600" }, AdminView.formatoFecha(pedido.fecha))), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("span", { className: "block" }, pedido.cliente), React.createElement("span", { className: "block text-xs text-slate-600" }, pedido.ciudad)), React.createElement("td", { className: "px-3 py-3 align-top text-xs" }, React.createElement("ul", { className: "space-y-0.5 min-w-[12rem]" }, (pedido.productos || []).map((item) => React.createElement("li", { key: `${item.sku}-${item.grado}` }, item.cantidad, " × ", item.nombre, " ", React.createElement("span", { className: "text-slate-500" }, "(", AdminView.GRADE_LABELS[item.grado] || item.grado, ")"))))), React.createElement("td", { className: "px-3 py-3 align-top text-right tabular-nums" }, AdminView.formatoPrecio(pedido.total)), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement(Insignia, { tono: tonoDePedido(pedido.paso), icono: Number(pedido.paso) === 4 ? "CheckCircle" : Number(pedido.paso) <= 0 ? "XCircle" : "Clock" }, pedido.estado), React.createElement("span", { className: "block text-xs text-slate-600 mt-1" }, pedido.metodo_pago === "EFECTIVO" ? "Efectivo" : "Tarjeta", " · ", AdminView.ENTREGA_LABELS[pedido.metodo_entrega] || pedido.metodo_entrega)), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex flex-col items-stretch gap-2 min-w-[11rem]" }, siguiente && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "avanzar",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065F46] rounded-md px-3 py-2",
      onClick: () => AdminControlador.avanzarPedido(pedido.numero)
    },
    React.createElement(Icono, { nombre: "ArrowRight", clase: "w-3.5 h-3.5" }),
    siguiente
  ), pedido.puede_ver_datos && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "entrega",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] border border-slate-300 hover:border-[#0F172A] rounded-md px-3 py-2",
      onClick: () => AdminControlador.verEntrega(pedido.numero),
      "aria-label": `Ver datos de entrega del pedido ${pedido.numero}`
    },
    React.createElement(Icono, { nombre: "MapPin", clase: "w-3.5 h-3.5" }),
    "Datos de entrega"
  ), AdminView.sePuedeCancelar(pedido) && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "cancelar",
      className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C] border border-[#BE123C] hover:bg-rose-50 rounded-md px-3 py-2",
      onClick: () => AdminControlador.abrirDialogo("cancelar-pedido", null, pedido.numero),
      "aria-label": `Cancelar el pedido ${pedido.numero}`
    },
    React.createElement(Icono, { nombre: "XCircle", clase: "w-3.5 h-3.5" }),
    "Cancelar pedido"
  ))));
};
const TablaPedidos = () => {
  const pedidos = AdminView.filtrarPedidos();
  const filtros = [["activos", "En curso"], ["cerrados", "Entregados y cancelados"], ["todos", "Todos"]];
  return React.createElement("section", { "aria-labelledby": "admin-pedidos-title", className: "space-y-4" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4" }, React.createElement("div", null, React.createElement("h2", { id: "admin-pedidos-title", className: "text-lg font-semibold" }, "Pedidos"), React.createElement("p", { className: "text-sm text-slate-600" }, "El nombre del cliente aparece enmascarado. Los datos de entrega se abren solo cuando hacen falta y cada consulta queda registrada.")), React.createElement("div", { role: "group", "aria-label": "Filtrar pedidos", className: "flex flex-wrap gap-2" }, filtros.map(([valor, texto]) => React.createElement(
    "button",
    {
      key: valor,
      type: "button",
      "aria-pressed": AdminView.filtroPedidos === valor ? "true" : "false",
      className: `text-sm font-semibold rounded-md border px-3 py-1.5 ${AdminView.filtroPedidos === valor ? "bg-[#0F172A] text-white border-[#0F172A]" : "bg-white text-[#0F172A] border-slate-300"}`,
      onClick: () => AdminControlador.filtrarPedidos(valor)
    },
    texto
  )))), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { id: "admin-pedidos", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Pedidos de la tienda"), React.createElement("thead", { className: "bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Pedido"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Cliente"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Productos"), React.createElement("th", { scope: "col", className: "px-3 py-2.5 text-right" }, "Total"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Estado"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Acciones"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, pedidos.length ? pedidos.map((pedido) => React.createElement(FilaPedido, { key: `${pedido.numero}-${pedido.paso}`, pedido })) : React.createElement("tr", null, React.createElement("td", { colSpan: "6", className: "px-3 py-8 text-center text-slate-600" }, "No hay pedidos en esta lista."))))));
};
const RegistroAuditoria = () => {
  if (!AdminView.puede("AUDITORIA_VER")) {
    return React.createElement("p", { className: "text-sm text-slate-600" }, "Solo el dueño de la tienda puede ver la auditoría.");
  }
  const registros = AdminView.auditoria || [];
  return React.createElement("section", { "aria-labelledby": "admin-auditoria-title", className: "space-y-4" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4" }, React.createElement("div", null, React.createElement("h2", { id: "admin-auditoria-title", className: "text-lg font-semibold" }, "Auditoría"), React.createElement("p", { className: "text-sm text-slate-600" }, "Registro de solo lectura: nadie puede editarlo ni borrarlo, ni siquiera el dueño. Muestra los últimos 200 eventos.")), React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cargarAuditoria }, React.createElement(Icono, { nombre: "RefreshCw" }), "Actualizar")), React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { id: "admin-auditoria", className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Eventos de seguridad registrados"), React.createElement("thead", { className: "bg-slate-50 text-left font-semibold text-slate-700 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Fecha"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Acción"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Quién"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Sobre"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Detalle"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, registros.length ? registros.map((registro) => React.createElement("tr", { key: registro.id }, React.createElement("td", { className: "px-3 py-2.5 whitespace-nowrap text-slate-600" }, AdminView.formatoFecha(registro.fecha)), React.createElement("td", { className: "px-3 py-2.5" }, AdminView.ACCION_LABELS[registro.accion] || registro.accion), React.createElement("td", { className: "px-3 py-2.5" }, registro.actor, React.createElement("span", { className: "block text-xs text-slate-600" }, AdminView.ROL_LABELS[registro.rol] || registro.rol)), React.createElement("td", { className: "px-3 py-2.5 font-mono text-xs" }, registro.objetivo), React.createElement("td", { className: "px-3 py-2.5 text-xs text-slate-600" }, AdminView.detalleDeAuditoria(registro)))) : React.createElement("tr", null, React.createElement("td", { colSpan: "5", className: "px-3 py-8 text-center text-slate-600" }, "Todavía no hay eventos registrados."))))));
};
const DialogoEntrega = ({ entrega }) => React.createElement(VentanaDialogo, { titulo: `Datos de entrega · ${entrega.numero}`, idTitulo: "dialogo-entrega-titulo" }, React.createElement("p", { className: "text-sm text-[#92400E] bg-[#FEF3C7] rounded-md px-3 py-2 mb-4 flex items-start gap-2" }, React.createElement(Icono, { nombre: "ShieldCheck", clase: "w-4 h-4 mt-0.5" }), "Esta consulta quedó registrada en la auditoría. Usa estos datos solo para entregar el pedido."), React.createElement("dl", { id: "dialogo-entrega-datos", className: "grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm" }, React.createElement("dt", { className: "text-slate-600" }, "Nombre"), React.createElement("dd", { className: "font-medium" }, entrega.nombre), React.createElement("dt", { className: "text-slate-600" }, "Teléfono"), React.createElement("dd", null, entrega.telefono || "No registrado"), React.createElement("dt", { className: "text-slate-600" }, "Correo"), React.createElement("dd", null, entrega.email), React.createElement("dt", { className: "text-slate-600" }, "Entrega"), React.createElement("dd", null, AdminView.ENTREGA_LABELS[entrega.metodo_entrega] || entrega.metodo_entrega), React.createElement("dt", { className: "text-slate-600" }, "Dirección"), React.createElement("dd", null, entrega.direccion), React.createElement("dt", { className: "text-slate-600" }, "Cédula"), React.createElement("dd", { className: "font-mono" }, entrega.cedula)), React.createElement("div", { className: "flex justify-end mt-5" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cerrarDialogo }, "Cerrar")));
const DialogoCancelarPedido = ({ numero }) => {
  const [cancelando, setCancelando] = React.useState(false);
  const cancelar = async () => {
    setCancelando(true);
    await AdminControlador.cancelarPedido(numero);
  };
  return React.createElement(VentanaDialogo, { titulo: `¿Cancelar el pedido ${numero}?`, idTitulo: "dialogo-cancelar-pedido-titulo" }, React.createElement("p", { className: "text-sm text-slate-700" }, "El stock de cada producto vuelve al inventario y el cliente verá el pedido como cancelado. Esta acción no se puede deshacer."), React.createElement("div", { className: "flex flex-wrap justify-end gap-2 mt-5" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cerrarDialogo }, "Volver"), React.createElement("button", { type: "button", disabled: cancelando, className: CLASE_BOTON_PELIGRO, onClick: cancelar }, React.createElement(Icono, { nombre: "XCircle" }), "Cancelar pedido")));
};
const VentanaDialogo = ({ titulo, idTitulo, children }) => {
  const referencia = React.useRef(null);
  React.useEffect(() => {
    const dialogo = referencia.current;
    if (dialogo && typeof dialogo.showModal === "function" && !dialogo.open) dialogo.showModal();
  }, []);
  return React.createElement(
    "dialog",
    {
      ref: referencia,
      "aria-labelledby": idTitulo,
      className: "admin-dialog rounded-lg p-0 w-[min(40rem,calc(100vw-2rem))] shadow-xl backdrop:bg-slate-900/60",
      onCancel: (evento) => {
        evento.preventDefault();
        AdminControlador.cerrarDialogo();
      }
    },
    React.createElement("div", { className: "p-5 sm:p-6" }, React.createElement("div", { className: "flex items-start justify-between gap-4 mb-4" }, React.createElement("h2", { id: idTitulo, className: "text-lg font-semibold" }, titulo), React.createElement("button", { type: "button", onClick: AdminControlador.cerrarDialogo, "aria-label": "Cerrar", className: "p-1.5 rounded-md text-slate-600 hover:bg-slate-100" }, React.createElement(Icono, { nombre: "X", clase: "w-5 h-5" }))), children)
  );
};
const borradorDePrecios = (producto) => Object.fromEntries((producto.grados || []).map((grado) => [
  grado.grado,
  { precio: String(grado.precio ?? ""), minimo: String(AdminView.minimoDe(grado)) }
]));
const CamposDeCartaEditables = ({ datos, alCambiar }) => React.createElement("div", { className: "grid gap-4 sm:grid-cols-3" }, React.createElement("div", null, React.createElement("label", { htmlFor: "editar-numero", className: CLASE_ETIQUETA }, "Número"), React.createElement("input", { id: "editar-numero", className: CLASE_CAMPO, value: datos.numero, onChange: (evento) => alCambiar("numero", evento.target.value) })), React.createElement("div", null, React.createElement("label", { htmlFor: "editar-rareza", className: CLASE_ETIQUETA }, "Rareza"), React.createElement("input", { id: "editar-rareza", list: "lista-rarezas-editar", className: CLASE_CAMPO, value: datos.rareza, onChange: (evento) => alCambiar("rareza", evento.target.value) }), React.createElement("datalist", { id: "lista-rarezas-editar" }, AdminView.RAREZAS.map((rareza) => React.createElement("option", { key: rareza, value: rareza })))), React.createElement("div", null, React.createElement("label", { htmlFor: "editar-energia", className: CLASE_ETIQUETA }, "Energía"), React.createElement("select", { id: "editar-energia", className: CLASE_CAMPO, value: datos.energia, onChange: (evento) => alCambiar("energia", evento.target.value) }, [.../* @__PURE__ */ new Set([datos.energia, ...AdminView.ENERGIAS])].filter(Boolean).map((energia) => React.createElement("option", { key: energia, value: energia }, energia)))));
const TablaPreciosEditables = ({ producto, precios, psaAutomatico, alCambiarPrecio, alCambiarAutomatico }) => {
  const tieneRaw = (producto.grados || []).some((grado) => grado.grado === "raw");
  return React.createElement("fieldset", null, React.createElement("legend", { className: "text-base font-semibold mb-1" }, "Precios y stock mínimo"), React.createElement("p", { className: "text-sm text-slate-600 mb-2" }, "El stock actual no se escribe: cambia solo con ventas, cancelaciones, reposiciones e ingresos."), tieneRaw && React.createElement("label", { className: "inline-flex items-center gap-2 text-sm mb-2 cursor-pointer" }, React.createElement("input", { type: "checkbox", className: "w-4 h-4 accent-[#047857]", checked: psaAutomatico, onChange: (evento) => alCambiarAutomatico(evento.target.checked) }), "Calcular los precios PSA automáticamente desde Raw"), React.createElement("table", { className: "w-full text-sm border border-slate-200 rounded-lg" }, React.createElement("thead", { className: "bg-slate-50 text-left" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Grado"), React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Precio (USD)"), React.createElement("th", { scope: "col", className: "px-3 py-2" }, "Stock mínimo"), React.createElement("th", { scope: "col", className: "px-3 py-2 text-right" }, "Stock actual"))), React.createElement("tbody", { className: "divide-y divide-slate-100" }, (producto.grados || []).map((grado) => {
    const calculado = psaAutomatico && tieneRaw && grado.grado.startsWith("psa");
    return React.createElement("tr", { key: grado.grado }, React.createElement("th", { scope: "row", className: "px-3 py-2 text-left font-medium" }, AdminView.GRADE_LABELS[grado.grado]), React.createElement("td", { className: "px-3 py-2" }, React.createElement("label", { htmlFor: AdminView.inputId(producto.sku, grado.grado, "precio"), className: "sr-only" }, "Precio ", AdminView.GRADE_LABELS[grado.grado]), React.createElement(
      "input",
      {
        id: AdminView.inputId(producto.sku, grado.grado, "precio"),
        type: "number",
        min: "0.01",
        step: "0.01",
        readOnly: calculado,
        className: `w-28 rounded-md border border-slate-300 px-2 py-1.5 text-sm ${calculado ? "bg-slate-100" : "bg-white"}`,
        value: precios[grado.grado].precio,
        onChange: (evento) => alCambiarPrecio(grado.grado, "precio", evento.target.value)
      }
    )), React.createElement("td", { className: "px-3 py-2" }, React.createElement("label", { htmlFor: AdminView.inputId(producto.sku, grado.grado, "minimo"), className: "sr-only" }, "Stock mínimo ", AdminView.GRADE_LABELS[grado.grado]), React.createElement(
      "input",
      {
        id: AdminView.inputId(producto.sku, grado.grado, "minimo"),
        type: "number",
        min: "0",
        step: "1",
        className: "w-20 rounded-md border border-slate-300 px-2 py-1.5 text-sm bg-white",
        value: precios[grado.grado].minimo,
        onChange: (evento) => alCambiarPrecio(grado.grado, "minimo", evento.target.value)
      }
    )), React.createElement("td", { className: "px-3 py-2 text-right tabular-nums" }, grado.stock));
  }))));
};
const DialogoEditar = ({ producto }) => {
  const [datos, setDatos] = React.useState(() => ({
    nombre: producto.nombre || "",
    descripcion: producto.descripcion || "",
    imagen: producto.imagen || "",
    numero: producto.numero || "",
    rareza: producto.rareza || "",
    energia: producto.energia || ""
  }));
  const [precios, setPrecios] = React.useState(() => borradorDePrecios(producto));
  const [psaAutomatico, setPsaAutomatico] = React.useState(false);
  const [error, setError] = React.useState("");
  const [guardando, setGuardando] = React.useState(false);
  const esCarta = producto.tipo !== "PRODUCTO_SELLADO";
  const alCambiar = (campo, valor) => setDatos((actual) => ({ ...actual, [campo]: valor }));
  const aplicarPsa = (borrador, activo) => {
    const calculados = activo && borrador.raw ? AdminView.psaFromRaw(borrador.raw.precio) : null;
    if (!calculados) return borrador;
    const nuevo = { ...borrador };
    Object.entries(calculados).forEach(([grado, precio]) => {
      if (nuevo[grado]) nuevo[grado] = { ...nuevo[grado], precio: precio.toFixed(2) };
    });
    return nuevo;
  };
  const alCambiarPrecio = (grado, campo, valor) => setPrecios((actual) => aplicarPsa({ ...actual, [grado]: { ...actual[grado], [campo]: valor } }, psaAutomatico));
  const alCambiarAutomatico = (activo) => {
    setPsaAutomatico(activo);
    setPrecios((actual) => aplicarPsa(actual, activo));
  };
  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    const editados = Object.entries(precios).map(([grado, valores]) => ({ grado, precio: valores.precio.trim(), stock_minimo: valores.minimo.trim() }));
    const resultado = await AdminControlador.guardarEdicion(producto.sku, datos, editados);
    setGuardando(false);
    if (!resultado) return;
    setError(resultado.texto);
    const id = resultado.campo === "nombre" ? "editar-nombre" : AdminView.inputId(producto.sku, resultado.grado || "", resultado.campo);
    const campo = document.getElementById(id);
    if (campo) campo.focus();
  };
  return React.createElement(VentanaDialogo, { titulo: `Editar ${producto.nombre}`, idTitulo: "admin-editar-title" }, React.createElement("form", { id: "admin-editar-form", noValidate: true, className: "space-y-4", onSubmit: guardar }, React.createElement("div", null, React.createElement("label", { htmlFor: "editar-nombre", className: CLASE_ETIQUETA }, "Nombre"), React.createElement("input", { id: "editar-nombre", className: CLASE_CAMPO, value: datos.nombre, onChange: (evento) => alCambiar("nombre", evento.target.value) })), esCarta && React.createElement(CamposDeCartaEditables, { datos, alCambiar }), React.createElement("div", null, React.createElement("label", { htmlFor: "editar-descripcion", className: CLASE_ETIQUETA }, "Descripción"), React.createElement("textarea", { id: "editar-descripcion", rows: "2", className: CLASE_CAMPO, value: datos.descripcion, onChange: (evento) => alCambiar("descripcion", evento.target.value) })), React.createElement("div", null, React.createElement("label", { htmlFor: "editar-imagen", className: CLASE_ETIQUETA }, "URL de la imagen"), React.createElement("input", { id: "editar-imagen", type: "url", className: CLASE_CAMPO, value: datos.imagen, onChange: (evento) => alCambiar("imagen", evento.target.value) })), React.createElement(
    TablaPreciosEditables,
    {
      producto,
      precios,
      psaAutomatico,
      alCambiarPrecio,
      alCambiarAutomatico
    }
  ), React.createElement("p", { role: "alert", "aria-live": "assertive", className: "text-sm text-[#BE123C] min-h-[1.25rem]" }, error), React.createElement("div", { className: "flex flex-wrap justify-end gap-3" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cerrarDialogo }, "Cancelar"), React.createElement("button", { type: "submit", disabled: guardando, className: CLASE_BOTON_AVANZAR }, React.createElement(Icono, { nombre: "Save" }), guardando ? "Guardando…" : "Guardar cambios"))));
};
const DialogoIngreso = ({ producto }) => {
  const grados = producto.grados || [];
  const [grado, setGrado] = React.useState(grados[0] ? grados[0].grado : "");
  const [cantidad, setCantidad] = React.useState("1");
  const [nota, setNota] = React.useState("");
  const [error, setError] = React.useState("");
  const [guardando, setGuardando] = React.useState(false);
  const actual = grados.find((item) => item.grado === grado);
  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    const resultado = await AdminControlador.registrarIngreso(producto.sku, grado, cantidad, nota.trim());
    setGuardando(false);
    if (resultado) setError(resultado);
  };
  return React.createElement(VentanaDialogo, { titulo: "Registrar ingreso de mercadería", idTitulo: "admin-ingreso-title" }, React.createElement("p", { className: "text-sm text-slate-600 mb-4" }, producto.nombre, '. Las unidades se suman al stock y quedan en el historial como "Ingreso de mercadería".'), React.createElement("form", { id: "admin-ingreso-form", noValidate: true, className: "space-y-4", onSubmit: guardar }, React.createElement("div", { className: "grid gap-4 sm:grid-cols-2" }, React.createElement("div", null, React.createElement("label", { htmlFor: "ingreso-grado", className: CLASE_ETIQUETA }, "Grado"), React.createElement("select", { id: "ingreso-grado", className: CLASE_CAMPO, value: grado, onChange: (evento) => setGrado(evento.target.value) }, grados.map((item) => React.createElement("option", { key: item.grado, value: item.grado }, AdminView.GRADE_LABELS[item.grado], " (hay ", item.stock, ")")))), React.createElement("div", null, React.createElement("label", { htmlFor: "ingreso-cantidad", className: CLASE_ETIQUETA }, "Unidades recibidas"), React.createElement("input", { id: "ingreso-cantidad", type: "number", min: "1", step: "1", className: CLASE_CAMPO, value: cantidad, onChange: (evento) => setCantidad(evento.target.value) }))), React.createElement("div", null, React.createElement("label", { htmlFor: "ingreso-nota", className: CLASE_ETIQUETA }, "Nota (opcional)"), React.createElement("input", { id: "ingreso-nota", className: CLASE_CAMPO, placeholder: "Ej. Factura del proveedor 001-245", value: nota, onChange: (evento) => setNota(evento.target.value) })), actual && React.createElement("p", { className: "text-sm text-slate-700" }, "Stock después del ingreso: ", React.createElement("strong", null, Number(actual.stock) + (Number.parseInt(cantidad, 10) || 0)), " unidades."), React.createElement("p", { role: "alert", "aria-live": "assertive", className: "text-sm text-[#BE123C] min-h-[1.25rem]" }, error), React.createElement("div", { className: "flex flex-wrap justify-end gap-3" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cerrarDialogo }, "Cancelar"), React.createElement("button", { type: "submit", disabled: guardando, className: CLASE_BOTON_AVANZAR }, React.createElement(Icono, { nombre: "PackagePlus" }), "Registrar ingreso"))));
};
const DialogoEliminar = ({ producto }) => {
  const [eliminando, setEliminando] = React.useState(false);
  const eliminar = async () => {
    setEliminando(true);
    await AdminControlador.eliminarProducto(producto.sku);
    setEliminando(false);
  };
  return React.createElement(VentanaDialogo, { titulo: "¿Eliminar este producto?", idTitulo: "admin-eliminar-title" }, React.createElement("div", { className: "flex gap-3 items-start mb-5" }, React.createElement("span", { className: "w-10 h-10 rounded-full bg-rose-100 text-[#BE123C] flex items-center justify-center flex-shrink-0" }, React.createElement(Icono, { nombre: "Trash2", clase: "w-5 h-5" })), React.createElement("p", { className: "text-sm text-slate-700" }, "Se borrará ", React.createElement("strong", null, producto.nombre), ' del inventario y de la tienda. Esta acción no se puede deshacer. Si el producto ya tiene ventas, no se puede borrar: en ese caso usa "Ocultar".')), React.createElement("div", { className: "flex flex-wrap justify-end gap-3" }, React.createElement("button", { type: "button", className: CLASE_BOTON_SECUNDARIO, onClick: AdminControlador.cerrarDialogo }, "Cancelar"), React.createElement("button", { type: "button", disabled: eliminando, className: CLASE_BOTON_PELIGRO, onClick: eliminar }, React.createElement(Icono, { nombre: "Trash2" }), "Eliminar producto")));
};
const DialogoActual = () => {
  const dialogo = AdminView.dialogo;
  if (dialogo && dialogo.tipo === "entrega" && AdminView.entrega) return React.createElement(DialogoEntrega, { entrega: AdminView.entrega });
  if (dialogo && dialogo.tipo === "cancelar-pedido") return React.createElement(DialogoCancelarPedido, { numero: dialogo.numero });
  const producto = dialogo ? AdminView.producto(dialogo.sku) : null;
  if (!producto) return null;
  const componentes = { editar: DialogoEditar, ingreso: DialogoIngreso, eliminar: DialogoEliminar };
  const Componente = componentes[dialogo.tipo];
  return Componente ? React.createElement(Componente, { key: `${dialogo.tipo}-${producto.sku}`, producto }) : null;
};
const BotonPestana = ({ pestana }) => {
  const activa = AdminView.pestana === pestana.id;
  return React.createElement(
    "button",
    {
      type: "button",
      role: "tab",
      id: `tab-${pestana.id}`,
      "aria-selected": activa ? "true" : "false",
      "aria-controls": "admin-contenido",
      className: `inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition ${activa ? "bg-[#0F172A] text-white" : "text-slate-700 hover:bg-slate-100 hover:text-[#0F172A]"}`,
      onClick: () => AdminControlador.cambiarPestana(pestana.id)
    },
    React.createElement(Icono, { nombre: pestana.icono }),
    pestana.titulo
  );
};
const PestanasAdmin = () => React.createElement("div", { role: "tablist", "aria-label": "Secciones del panel", className: "flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-200 pb-3 mb-5" }, AdminView.gruposDePestanas().map((grupo) => React.createElement("div", { key: grupo.titulo, role: "presentation", className: "flex flex-wrap items-center gap-1" }, React.createElement("span", { role: "presentation", className: "mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500" }, grupo.titulo), grupo.pestanas.map((pestana) => React.createElement(BotonPestana, { key: pestana.id, pestana })))));
const ContenidoPestana = () => {
  const contenidos = {
    resumen: ResumenInventario,
    productos: TablaInventario,
    nuevo: FormularioNuevoProducto,
    movimientos: HistorialMovimientos,
    reposiciones: ListaReposiciones,
    pedidos: TablaPedidos,
    reportes: ReportesDw,
    usuarios: TablaUsuarios,
    auditoria: RegistroAuditoria
  };
  const permitida = AdminView.pestanasVisibles().some((pestana) => pestana.id === AdminView.pestana);
  const Componente = permitida && contenidos[AdminView.pestana] || contenidos[AdminView.pestanaInicial()] || ResumenInventario;
  return React.createElement("div", { id: "admin-contenido", role: "tabpanel", "aria-labelledby": `tab-${AdminView.pestana}` }, React.createElement(Componente, null));
};
const Inventario = () => React.createElement("section", { id: "admin-panel", "aria-labelledby": "admin-panel-title" }, React.createElement("div", { className: "flex flex-wrap items-center justify-between gap-4 mb-4" }, React.createElement("div", null, React.createElement("p", { className: "text-sm font-semibold text-[#1D4ED8]" }, "Administración"), React.createElement("h1", { id: "admin-panel-title", tabIndex: "-1", className: "text-2xl font-semibold" }, "Panel de administración"), AdminView.pestana !== "productos" && React.createElement("p", { className: "text-sm text-slate-600" }, AdminView.products.length, " productos en el inventario"), React.createElement("p", { id: "admin-rol-actual", className: "text-sm text-slate-600 mt-1" }, "Entraste como ", React.createElement("strong", { className: "text-[#0F172A]" }, AdminView.ROL_LABELS[(AdminView.usuarioActual() || {}).rol] || "Personal"))), React.createElement("div", { className: "flex flex-wrap gap-2" }, AdminView.puede("INVENTARIO_EDITAR") && React.createElement("button", { type: "button", className: CLASE_BOTON_AVANZAR, onClick: () => AdminControlador.cambiarPestana("nuevo") }, React.createElement(Icono, { nombre: "PackagePlus" }), "Nuevo producto"), React.createElement("button", { type: "button", id: "admin-logout", onClick: AdminControlador.logout, className: CLASE_BOTON_SECUNDARIO }, React.createElement(Icono, { nombre: "LogOut" }), "Cerrar sesión"))), React.createElement(PestanasAdmin, null), React.createElement(MensajeEstado, null), React.createElement(ContenidoPestana, null), React.createElement(DialogoActual, null));
const PanelInventario = () => {
  usarVista(AdminView);
  const primeraVez = React.useRef(true);
  React.useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    const destino = document.getElementById(AdminView.panelVisible ? "admin-panel-title" : "admin-email");
    if (destino) destino.focus();
  }, [AdminView.panelVisible]);
  const esperandoDatos = AdminView.cargando && !AdminView.panelVisible;
  return React.createElement("div", { id: "admin-main", className: "flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" }, esperandoDatos ? React.createElement("p", { role: "status", className: "text-sm text-slate-600 flex items-center gap-2" }, React.createElement(Icono, { nombre: "Loader2", clase: "w-4 h-4 animate-spin" }), "Cargando el inventario…") : AdminView.panelVisible ? React.createElement(Inventario, null) : React.createElement(FormularioAcceso, null));
};
if (typeof window !== "undefined") {
  window.PanelInventario = PanelInventario;
}
