/**
 * Aplicación Express (framework del servidor).
 *   - /js/configuracion/entorno.js → avisa al navegador que use la base SQLite.
 *   - /api/…               → rutas → controladores → modelos (servidor/rutas, controladores, modelos).
 *   - Resto                → las páginas de la tienda (vistas), igual que con un servidor estático.
 * Solo se publican las carpetas de la web: nunca servidor/, base-datos/, tests/ ni node_modules/.
 */
const path = require('path');
const express = require('express');
const { crearRutasApi } = require('./rutas/api');

const ROOT = path.resolve(__dirname, '..');
const CARPETAS_PUBLICAS = ['pages', 'js', 'css', 'assets'];

const crearApp = db => {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));

  app.get('/js/configuracion/entorno.js', (req, res) => {
    res.type('application/javascript').set('Cache-Control', 'no-store');
    res.send("window.ENTORNO = { baseDatos: 'sqlite' };\n");
  });

  app.use('/api', crearRutasApi(db));

  CARPETAS_PUBLICAS.forEach(carpeta => app.use(`/${carpeta}`, express.static(path.join(ROOT, carpeta))));
  app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(ROOT, 'index.html')));
  app.get('/favicon.ico', (req, res) => res.sendFile(path.join(ROOT, 'favicon.ico')));

  app.use((req, res) => res.status(404).type('text/plain').send('Página no encontrada'));
  return app;
};

module.exports = { crearApp };
