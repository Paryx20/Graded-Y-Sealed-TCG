/**
 * Controlador del catálogo público (equivale a leer la vista v_catalogo en Supabase).
 */
const crearCatalogoControlador = ({ productos }) => ({
  listar: () => productos.catalogo()
});

module.exports = { crearCatalogoControlador };
