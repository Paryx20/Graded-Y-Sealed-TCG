/**
 * Rutas de la API local:
 *   GET  /api/catalogo     → catálogo público (precios, stock e historial)
 *   POST /api/rpc/:accion  → mismas funciones y parámetros que las RPC de Supabase
 * Respuestas: { data } si todo va bien, { error: 'CODIGO:detalle' } si el modelo rechaza la operación.
 * Los rechazos esperados (contraseña incorrecta, sin stock…) van con estado 200 para que el navegador
 * no registre un error en la consola; solo un fallo inesperado responde 500.
 */
const express = require('express');
const { crearUsuarioModelo } = require('../modelos/usuario-modelo');
const { crearProductoModelo } = require('../modelos/producto-modelo');
const { crearOrdenModelo } = require('../modelos/orden-modelo');
const { crearUsuariosControlador } = require('../controladores/usuarios-controlador');
const { crearOrdenesControlador } = require('../controladores/ordenes-controlador');
const { crearCatalogoControlador } = require('../controladores/catalogo-controlador');
const { crearAdminControlador } = require('../controladores/admin-controlador');

// Errores esperados del negocio: códigos en mayúsculas como SIN_STOCK o PRECIO_CAMBIO:Pikachu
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
  const usuarios = crearUsuarioModelo(db);
  const productos = crearProductoModelo(db);
  const ordenes = crearOrdenModelo(db, usuarios);

  const catalogo = crearCatalogoControlador({ productos });
  const acciones = {
    ...crearUsuariosControlador({ usuarios }),
    ...crearOrdenesControlador({ ordenes }),
    ...crearAdminControlador({ usuarios, productos })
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
