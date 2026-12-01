/**
 * Graded & Sealed TCG — Configuración de Supabase (base de datos en la nube)
 * Solo lleva la clave pública (publishable/anon); nunca la service_role.
 * Si la tienda la sirve el servidor Express, se usa SQLite en su lugar (ver js/configuracion/entorno.js).
 *
 * Nota sobre funciones flecha: los métodos que usan `this` (isConfigured, getClient…) se escriben
 * como método abreviado `nombre() {}`; con una flecha `this` dejaría de apuntar al objeto.
 */
((global) => {
  'use strict';

  const getEnv = (key) => {
    if (typeof window !== 'undefined' && window.__ENV && window.__ENV[key]) {
      return window.__ENV[key];
    }
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem('gstcg_' + key.toLowerCase());
        if (stored) return stored;
      }
    } catch (e) {
      // Ignorar restricciones de almacenamiento local
    }
    return '';
  };

  const SUPABASE_URL = getEnv('SUPABASE_URL') || 'https://dlbsjkdolegcxcnwgike.supabase.co';
  const SUPABASE_ANON_KEY = getEnv('SUPABASE_ANON_KEY') || 'sb_publishable_gypPzlCYkQyxttpVAcQoTw_DYZNm7EY';

  let clientInstance = null;

  const SupabaseConfig = {
    SUPABASE_CONFIG: {
      url: SUPABASE_URL,
      anonKey: SUPABASE_ANON_KEY
    },

    isConfigured() {
      const url = this.SUPABASE_CONFIG.url || '';
      const key = this.SUPABASE_CONFIG.anonKey || '';

      if (!url || !key) return false;
      if (url.indexOf('TU-PROYECTO') !== -1 || url.indexOf('YOUR-PROJECT') !== -1 || url.indexOf('example') !== -1) {
        return false;
      }
      return url.startsWith('https://') && url.includes('.supabase.co') && key.length > 20;
    },

    getClient() {
      if (!this.isConfigured()) {
        return null;
      }
      if (clientInstance) {
        return clientInstance;
      }

      let supabaseLib = null;
      if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
        supabaseLib = window.supabase;
      } else if (typeof globalThis !== 'undefined' && globalThis.supabase && typeof globalThis.supabase.createClient === 'function') {
        supabaseLib = globalThis.supabase;
      }

      if (supabaseLib) {
        try {
          clientInstance = supabaseLib.createClient(this.SUPABASE_CONFIG.url, this.SUPABASE_CONFIG.anonKey);
          return clientInstance;
        } catch (err) {
          console.warn('[SupabaseConfig] Error al inicializar cliente Supabase:', err);
          return null;
        }
      }
      return null;
    },

    resetClient() {
      clientInstance = null;
    }
  };

  global.SupabaseConfig = SupabaseConfig;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SupabaseConfig;
  }
})(typeof window !== 'undefined' ? window : globalThis);
