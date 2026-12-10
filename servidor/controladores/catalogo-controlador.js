const crearCatalogoControlador = ({ productos, stock }) => ({
  listar: () => productos.catalogo(),
  verificar_bolsa: a => productos.verificarBolsa(a.p_items),
  procesar_reposiciones: () => stock.procesarReposiciones()
});

module.exports = { crearCatalogoControlador };
