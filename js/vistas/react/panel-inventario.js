const CLASE_CAMPO = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#0F172A]";
const borradorDe = (producto) => Object.fromEntries((producto.grados || []).map((grado) => [
  grado.grado,
  { precio: String(grado.precio ?? ""), stock: String(grado.stock ?? "") }
]));
const FormularioAcceso = () => {
  const [correo, setCorreo] = React.useState("");
  const [clave, setClave] = React.useState("");
  const [enviando, setEnviando] = React.useState(false);
  const enviar = async (evento) => {
    evento.preventDefault();
    setEnviando(true);
    await AdminControlador.login(correo.trim(), clave);
    setClave("");
    setEnviando(false);
  };
  return React.createElement("section", { id: "admin-login", "aria-labelledby": "admin-login-title", className: "max-w-sm mx-auto bg-white border border-slate-200 rounded-lg p-6 shadow-sm" }, React.createElement("h1", { id: "admin-login-title", className: "text-lg font-semibold mb-1" }, "Iniciar sesión"), React.createElement("p", { className: "text-sm text-slate-600 mb-5" }, "Acceso restringido."), React.createElement("form", { id: "admin-login-form", noValidate: true, className: "space-y-4", onSubmit: enviar }, React.createElement("div", null, React.createElement("label", { htmlFor: "admin-email", className: "block text-sm font-medium mb-1" }, "Correo"), React.createElement(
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
  )), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-password", className: "block text-sm font-medium mb-1" }, "Contraseña"), React.createElement(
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
  )), React.createElement("p", { id: "admin-login-error", role: "alert", "aria-live": "assertive", className: "text-sm text-[#BE123C] min-h-[1.25rem]" }, AdminView.errorAcceso), React.createElement(
    "button",
    {
      type: "submit",
      id: "admin-login-submit",
      disabled: enviando,
      className: "w-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold rounded-md px-4 py-2.5 disabled:opacity-60"
    },
    "Entrar"
  )));
};
const FiltrosInventario = () => {
  const filtros = AdminView.filters;
  return React.createElement("div", { className: "flex flex-wrap items-end gap-3" }, React.createElement("div", null, React.createElement("label", { htmlFor: "admin-search", className: "block text-xs font-medium text-slate-600 mb-1" }, "Buscar"), React.createElement(
    "input",
    {
      id: "admin-search",
      type: "search",
      placeholder: "Nombre o SKU",
      className: "w-56 rounded-md border border-slate-300 px-3 py-2 text-sm",
      value: filtros.search,
      onChange: (evento) => AdminControlador.cambiarFiltro("search", evento.target.value)
    }
  )), React.createElement("div", null, React.createElement("label", { htmlFor: "admin-category", className: "block text-xs font-medium text-slate-600 mb-1" }, "Categoría"), React.createElement(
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
  )), React.createElement("label", { className: "inline-flex items-center gap-2 text-sm py-2 cursor-pointer" }, React.createElement(
    "input",
    {
      id: "admin-low-stock",
      type: "checkbox",
      className: "w-4 h-4 accent-[#0F172A]",
      checked: filtros.lowStock,
      onChange: (evento) => AdminControlador.cambiarFiltro("lowStock", evento.target.checked)
    }
  ), "Solo stock bajo (≤ 1)"));
};
const CampoGrado = ({ sku, grado, valores, stockBajo, alCambiar }) => {
  const idPrecio = AdminView.inputId(sku, grado, "precio");
  const idStock = AdminView.inputId(sku, grado, "stock");
  const claseStock = stockBajo ? "border-[#B45309] bg-[#FEF3C7]/40" : "border-slate-300";
  return React.createElement("fieldset", { className: "admin-grade flex items-end gap-2", "data-grade": grado }, React.createElement("legend", { className: "text-xs font-semibold text-slate-700 mb-1" }, AdminView.GRADE_LABELS[grado] || grado), React.createElement("div", null, React.createElement("label", { htmlFor: idPrecio, className: "block text-[11px] text-slate-600" }, "Precio (USD)"), React.createElement(
    "input",
    {
      id: idPrecio,
      "data-field": "precio",
      type: "number",
      min: "0.01",
      step: "0.01",
      inputMode: "decimal",
      className: "w-24 rounded-md border border-slate-300 px-2 py-1.5 text-sm",
      value: valores.precio,
      onChange: (evento) => alCambiar(grado, "precio", evento.target.value)
    }
  )), React.createElement("div", null, React.createElement("label", { htmlFor: idStock, className: "block text-[11px] text-slate-600" }, "Stock"), React.createElement(
    "input",
    {
      id: idStock,
      "data-field": "stock",
      type: "number",
      min: "0",
      step: "1",
      inputMode: "numeric",
      className: `w-16 rounded-md border px-2 py-1.5 text-sm ${claseStock}`,
      value: valores.stock,
      onChange: (evento) => alCambiar(grado, "stock", evento.target.value)
    }
  )));
};
const MiniaturaProducto = ({ imagen }) => imagen ? React.createElement(
  "img",
  {
    src: imagen,
    alt: "",
    width: "40",
    height: "56",
    loading: "lazy",
    className: "w-10 h-14 object-contain bg-slate-50 border border-slate-200 rounded",
    onError: (evento) => {
      evento.currentTarget.style.visibility = "hidden";
    }
  }
) : React.createElement("span", { className: "w-10 h-14 bg-slate-100 border border-slate-200 rounded inline-block", "aria-hidden": "true" });
const FilaProducto = ({ producto }) => {
  const [borrador, setBorrador] = React.useState(() => borradorDe(producto));
  const [guardando, setGuardando] = React.useState(false);
  const grados = producto.grados || [];
  const esCarta = producto.tipo !== "PRODUCTO_SELLADO" && grados.some((grado) => grado.grado === "raw");
  const cambiarCampo = (grado, campo, valor) => {
    setBorrador((actual) => ({ ...actual, [grado]: { ...actual[grado], [campo]: valor } }));
  };
  const guardar = async () => {
    setGuardando(true);
    const editados = Object.entries(borrador).map(([grado, valores]) => ({
      grado,
      precio: valores.precio.trim(),
      stock: valores.stock.trim()
    }));
    const error = await AdminControlador.saveRow(producto.sku, editados);
    setGuardando(false);
    if (error) {
      const campo = document.getElementById(AdminView.inputId(producto.sku, error.grado, error.campo));
      if (campo) campo.focus();
    }
  };
  const recalcularPsa = () => {
    const precios = AdminControlador.recalcRow(borrador.raw ? borrador.raw.precio : "");
    if (!precios) return;
    setBorrador((actual) => {
      const nuevo = { ...actual };
      Object.entries(precios).forEach(([grado, precio]) => {
        if (nuevo[grado]) nuevo[grado] = { ...nuevo[grado], precio: precio.toFixed(2) };
      });
      return nuevo;
    });
  };
  const textoVisible = producto.activo ? "Visible" : "Oculto";
  const claseVisible = producto.activo ? "border-[#047857] text-[#047857]" : "border-slate-400 text-slate-600";
  return React.createElement("tr", { "data-sku": producto.sku, className: producto.activo ? "" : "bg-slate-50 text-slate-500" }, React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex items-start gap-3 min-w-[14rem]" }, React.createElement(MiniaturaProducto, { imagen: producto.imagen }), React.createElement("div", null, React.createElement("p", { className: "font-medium text-[#0F172A]" }, producto.nombre), React.createElement("p", { className: "text-xs text-slate-600" }, producto.set || ""), React.createElement("p", { className: "text-[11px] text-slate-500 font-mono" }, producto.sku)))), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex flex-wrap gap-x-5 gap-y-3" }, grados.length ? grados.map((grado) => React.createElement(
    CampoGrado,
    {
      key: grado.grado,
      sku: producto.sku,
      grado: grado.grado,
      valores: borrador[grado.grado] || { precio: "", stock: "" },
      stockBajo: Number(grado.stock) <= AdminView.LOW_STOCK,
      alCambiar: cambiarCampo
    }
  )) : React.createElement("span", { className: "text-xs text-slate-500" }, "Sin grados"))), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement(
    "button",
    {
      type: "button",
      "data-action": "toggle",
      "aria-pressed": producto.activo ? "true" : "false",
      "aria-label": `${producto.activo ? "Ocultar" : "Mostrar"} ${producto.nombre} en la tienda`,
      className: `inline-flex items-center gap-1.5 text-xs font-medium rounded-md border px-2.5 py-1.5 min-h-[32px] ${claseVisible}`,
      onClick: () => AdminControlador.toggleActive(producto.sku)
    },
    React.createElement(Icono, { nombre: producto.activo ? "Eye" : "EyeOff", clase: "w-3.5 h-3.5" }),
    textoVisible
  )), React.createElement("td", { className: "px-3 py-3 align-top" }, React.createElement("div", { className: "flex flex-col items-stretch gap-2 min-w-[9rem]" }, React.createElement(
    "button",
    {
      type: "button",
      "data-action": "save",
      disabled: guardando,
      onClick: guardar,
      className: "bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold rounded-md px-3 py-2 disabled:opacity-60"
    },
    "Guardar cambios"
  ), esCarta && React.createElement(
    "button",
    {
      type: "button",
      "data-action": "recalc",
      onClick: recalcularPsa,
      className: "text-xs font-medium text-[#0F172A] border border-slate-300 hover:border-[#0F172A] rounded-md px-3 py-2"
    },
    "Recalcular PSA desde Raw"
  ))));
};
const TablaInventario = ({ productos }) => React.createElement("div", { className: "bg-white border border-slate-200 rounded-lg overflow-x-auto" }, React.createElement("table", { className: "w-full text-sm" }, React.createElement("caption", { className: "sr-only" }, "Productos del inventario con precio y stock por grado"), React.createElement("thead", { className: "bg-slate-50 text-left text-xs font-semibold text-slate-600 border-b border-slate-200" }, React.createElement("tr", null, React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Producto"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Precio y stock por grado"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, "Visible"), React.createElement("th", { scope: "col", className: "px-3 py-2.5" }, React.createElement("span", { className: "sr-only" }, "Acciones")))), React.createElement("tbody", { id: "admin-rows", className: "divide-y divide-slate-100" }, productos.length ? productos.map((producto) => React.createElement(FilaProducto, { key: producto.sku, producto })) : React.createElement("tr", null, React.createElement("td", { colSpan: "4", className: "px-3 py-8 text-center text-sm text-slate-600" }, "No hay productos que coincidan con los filtros.")))));
const Inventario = () => {
  const { texto, tipo } = AdminView.mensaje;
  return React.createElement("section", { id: "admin-panel", "aria-labelledby": "admin-panel-title" }, React.createElement("div", { className: "flex flex-wrap items-end justify-between gap-4 mb-5" }, React.createElement("div", null, React.createElement("h1", { id: "admin-panel-title", tabIndex: "-1", className: "text-xl font-semibold" }, "Inventario"), React.createElement("p", { id: "admin-summary", className: "text-sm text-slate-600" }, AdminView.resumen())), React.createElement(FiltrosInventario, null)), React.createElement(
    "p",
    {
      id: "admin-status",
      role: "status",
      "aria-live": "polite",
      className: `text-sm min-h-[1.25rem] mb-3 ${tipo === "error" ? "text-[#BE123C]" : "text-[#047857]"}`
    },
    texto
  ), React.createElement(TablaInventario, { productos: AdminView.filterProducts() }));
};
const CabeceraAdmin = () => React.createElement("header", { className: "bg-[#0F172A] text-white border-b border-slate-800" }, React.createElement("div", { className: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3" }, React.createElement("div", { className: "flex items-center gap-2.5" }, React.createElement("img", { src: "assets/img/logo/logo.png", alt: "", width: "41", height: "32", className: "h-8 w-auto" }), React.createElement("span", { className: "text-sm font-semibold" }, "Panel de inventario")), AdminView.panelVisible && React.createElement(
  "button",
  {
    type: "button",
    id: "admin-logout",
    onClick: AdminControlador.logout,
    className: "inline-flex items-center gap-1.5 text-sm font-medium text-slate-200 hover:text-white px-3 py-1.5 rounded-md border border-slate-600 hover:border-slate-400"
  },
  React.createElement(Icono, { nombre: "LogOut" }),
  "Cerrar sesión"
)));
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
  return React.createElement(React.Fragment, null, React.createElement(CabeceraAdmin, null), React.createElement("main", { id: "admin-main", tabIndex: "-1", className: "flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" }, AdminView.panelVisible ? React.createElement(Inventario, null) : React.createElement(FormularioAcceso, null)));
};
if (typeof window !== "undefined") {
  window.PanelInventario = PanelInventario;
  montar(PanelInventario, "raiz-admin");
  AdminControlador.init();
}
