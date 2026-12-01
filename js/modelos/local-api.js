const LocalAPI = {
  activo: () => typeof window !== 'undefined' && !!window.ENTORNO && window.ENTORNO.baseDatos === 'sqlite',

  pedir: async (ruta, opciones) => {
    try {
      const resp = await fetch(ruta, opciones);
      const json = await resp.json();
      if (resp.ok && !json.error) return { data: json.data ?? null, error: null };
      return { data: null, error: { message: json.error || 'Error del servidor local' } };
    } catch (err) {
      return { data: null, error: { message: 'Sin conexión con el servidor local.' } };
    }
  },

  cliente: () => ({
    rpc: (fn, args) => LocalAPI.pedir(`api/rpc/${encodeURIComponent(fn)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    }),
    from: () => ({ select: () => LocalAPI.pedir('api/catalogo') })
  })
};

if (typeof window !== 'undefined') {
  window.LocalAPI = LocalAPI;
}
