const crearCatalogoControlador = ({ productos, stock }) => ({
  listar: () => productos.catalogo(),
  procesar_reposiciones: () => stock.procesarReposiciones()
});

module.exports = { crearCatalogoControlador };
