/**
 * Graded & Sealed TCG — Entorno de ejecución
 *
 * Este archivo decide qué base de datos usa la tienda:
 *   - Servido como archivo estático (link web, python -m http.server): Supabase (nube).
 *   - Servido por el servidor Express (npm start): el servidor responde esta misma
 *     ruta con baseDatos: 'sqlite' y la tienda usa la base local SQLite.
 * Así no hay que tocar nada al pasar el proyecto a otra persona.
 */
window.ENTORNO = { baseDatos: 'supabase' };
