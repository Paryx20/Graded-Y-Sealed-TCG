const crearCatalogoControlador = ({ productos }) => ({
  listar: () => productos.catalogo()
});

module.exports = { crearCatalogoControlador };
