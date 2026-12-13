const express = require('express');
const { claveDe } = require('../base-datos/conexion');
const { crearSeguridadModelo } = require('../modelos/seguridad-modelo');
const { crearUsuarioModelo } = require('../modelos/usuario-modelo');
const { crearProductoModelo } = require('../modelos/producto-modelo');
const { crearOrdenModelo } = require('../modelos/orden-modelo');
const { crearStockModelo } = require('../modelos/stock-modelo');
const { crearReporteModelo } = require('../modelos/reporte-modelo');
const { crearUsuariosControlador } = require('../controladores/usuarios-controlador');
const { crearOrdenesControlador } = require('../controladores/ordenes-controlador');
const { crearCatalogoControlador } = require('../controladores/catalogo-controlador');
const { crearAdminControlador } = require('../controladores/admin-controlador');

const ES_ERROR_DE_NEGOCIO = /^[A-Z][A-Z_]+(:|$)/;

const responder = (res, fn) => {
  try {
    res.json({ data: fn() ?? null });
  } catch (err) {
    if (ES_ERROR_DE_NEGOCIO.test(err.message)) {
      res.json({ error: err.message });
      return;
    }
    console.error('[api]', err);
    res.status(500).json({ error: 'Error del servidor local. Revisa la terminal donde corre npm start.' });
  }
};

const crearRutasApi = db => {
  const seguridad = crearSeguridadModelo(db, claveDe(db));
  const usuarios = crearUsuarioModelo(db, seguridad);
  const stock = crearStockModelo(db);
  const productos = crearProductoModelo(db, stock);
  const ordenes = crearOrdenModelo(db, usuarios, stock, seguridad);
  const reportes = crearReporteModelo(db);

  const catalogo = crearCatalogoControlador({ productos, stock });
  const acciones = {
    ...crearUsuariosControlador({ usuarios }),
    ...crearOrdenesControlador({ ordenes }),
    procesar_reposiciones: catalogo.procesar_reposiciones,
    verificar_bolsa: catalogo.verificar_bolsa,
    ...crearAdminControlador({ usuarios, productos, stock, reportes, ordenes, seguridad })
  };

  const router = express.Router();
  router.get('/catalogo', (req, res) => responder(res, catalogo.listar));
  router.post('/rpc/:accion', (req, res) => {
    const accion = req.params.accion;
    if (!Object.hasOwn(acciones, accion)) {
      res.status(404).json({ error: `La acción ${accion} no existe.` });
      return;
    }
    responder(res, () => acciones[accion](req.body || {}));
  });
  router.use((req, res) => res.status(404).json({ error: 'Ruta de la API no encontrada.' }));
  return router;
};

module.exports = { crearRutasApi };
