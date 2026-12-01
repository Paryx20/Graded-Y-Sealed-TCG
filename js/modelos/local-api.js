/**
 * Graded & Sealed TCG — Cliente de la base local (SQLite vía el servidor Express)
 *
 * Imita la forma del cliente de Supabase ({ data, error }) para que SupabaseAPI
 * funcione igual con las dos bases: las funciones RPC tienen el mismo nombre y
 * los mismos parámetros en servidor/rutas/api.js.
 */
const LocalAPI = {
  // true cuando la página la sirve el servidor Express (ver js/configuracion/entorno.js)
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
    // Solo se usa con la vista del catálogo: from('v_catalogo').select('*')
    from: () => ({ select: () => LocalAPI.pedir('api/catalogo') })
  })
};

if (typeof window !== 'undefined') {
  window.LocalAPI = LocalAPI;
}
