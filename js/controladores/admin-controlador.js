/**
 * Controlador de pages/admin.html
 * Panel de inventario: acceso, cargar productos, guardar precios/stock y ocultar productos.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (AdminView, js/vistas/admin.js) que se vuelva a dibujar.
 */
const AdminControlador = {
  loadProducts: async () => {
    AdminView.products = await SupabaseAPI.adminListProducts(AdminView.token);
    AdminView.showPanel(true);
    AdminView.renderRows();
  },

  login: async (email, password) => {
    const msg = document.getElementById('admin-login-error');
    if (msg) msg.textContent = '';
    if (!email || !password) {
      if (msg) msg.textContent = 'Escribe tu correo y tu contraseña.';
      return false;
    }
    try {
      const user = await SupabaseAPI.login(email, password);
      AdminView.saveToken(user && user.token);
      await AdminControlador.loadProducts();
      const title = document.getElementById('admin-panel-title');
      if (title && title.focus) title.focus();
      return true;
    } catch (err) {
      if (!AdminView.handleAuthError(err) && msg) msg.textContent = err.message || 'No se pudo iniciar sesión.';
      return false;
    }
  },

  logout: () => {
    AdminView.saveToken(null);
    AdminView.products = [];
    AdminView.showPanel(false);
    const email = document.getElementById('admin-email');
    if (email && email.focus) email.focus();
  },

  saveRow: async (sku, row) => {
    const product = AdminView.products.find(p => p.sku === sku);
    if (!product) return;
    const edited = AdminView.readRowGrades(row);
    for (const g of edited) {
      const error = AdminView.validateGrade(g.precio, g.stock);
      if (error) {
        AdminView.setStatus(`${product.nombre} (${AdminView.GRADE_LABELS[g.grado] || g.grado}): ${error}`, 'error');
        const input = row.querySelector(`[data-grade="${g.grado}"] [data-field="${error.startsWith('El precio') ? 'precio' : 'stock'}"]`);
        if (input && input.focus) input.focus();
        return;
      }
    }
    const changed = edited.filter(g => {
      const old = (product.grados || []).find(o => o.grado === g.grado) || {};
      return Number(old.precio) !== Number(g.precio) || Number(old.stock) !== Number(g.stock);
    });
    if (!changed.length) {
      AdminView.setStatus(`${product.nombre}: no hay cambios que guardar.`);
      return;
    }
    try {
      for (const g of changed) {
        const saved = await SupabaseAPI.adminUpdateGrade(AdminView.token, sku, g.grado, Number(g.precio), Number(g.stock));
        const target = product.grados.find(o => o.grado === g.grado);
        if (target) {
          target.precio = saved && saved.precio != null ? Number(saved.precio) : Number(g.precio);
          target.stock = saved && saved.stock != null ? Number(saved.stock) : Number(g.stock);
        }
      }
      AdminView.setStatus(`${product.nombre}: cambios guardados.`);
      AdminView.renderRows();
    } catch (err) {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudieron guardar los cambios.', 'error');
    }
  },

  toggleActive: async (sku) => {
    const product = AdminView.products.find(p => p.sku === sku);
    if (!product) return;
    try {
      await SupabaseAPI.adminSetActive(AdminView.token, sku, !product.activo);
      product.activo = !product.activo;
      AdminView.setStatus(`${product.nombre}: ${product.activo ? 'visible en la tienda' : 'oculto en la tienda'}.`);
      AdminView.renderRows();
      const btn = document.querySelector(`tr[data-sku="${sku}"] [data-action="toggle"]`);
      if (btn && btn.focus) btn.focus();
    } catch (err) {
      if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudo cambiar la visibilidad.', 'error');
    }
  },

  recalcRow: (row) => {
    const rawInput = row.querySelector('[data-grade="raw"] [data-field="precio"]');
    const prices = rawInput ? AdminView.psaFromRaw(rawInput.value) : null;
    if (!prices) {
      AdminView.setStatus('Escribe primero un precio Raw válido.', 'error');
      return;
    }
    Object.entries(prices).forEach(([grade, price]) => {
      const input = row.querySelector(`[data-grade="${grade}"] [data-field="precio"]`);
      if (input) input.value = price.toFixed(2);
    });
    AdminView.setStatus('Precios PSA recalculados. Pulsa "Guardar cambios" para aplicarlos.');
  },

  init: () => {
    const form = document.getElementById('admin-login-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('admin-login-submit');
      if (btn) btn.disabled = true;
      await AdminControlador.login(document.getElementById('admin-email').value.trim(), document.getElementById('admin-password').value);
      document.getElementById('admin-password').value = '';
      if (btn) btn.disabled = false;
    });

    document.getElementById('admin-logout').addEventListener('click', () => AdminControlador.logout());

    document.getElementById('admin-search').addEventListener('input', (e) => {
      AdminView.filters.search = e.target.value;
      AdminView.renderRows();
    });
    document.getElementById('admin-category').addEventListener('change', (e) => {
      AdminView.filters.category = e.target.value;
      AdminView.renderRows();
    });
    document.getElementById('admin-low-stock').addEventListener('change', (e) => {
      AdminView.filters.lowStock = e.target.checked;
      AdminView.renderRows();
    });

    document.getElementById('admin-rows').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const row = btn.closest('tr[data-sku]');
      const sku = row && row.getAttribute('data-sku');
      if (!sku) return;
      const action = btn.getAttribute('data-action');
      if (action === 'save') {
        btn.disabled = true;
        AdminControlador.saveRow(sku, row).finally(() => { btn.disabled = false; });
      } else if (action === 'toggle') {
        AdminControlador.toggleActive(sku);
      } else if (action === 'recalc') {
        AdminControlador.recalcRow(row);
      }
    });

    if (typeof lucide !== 'undefined') lucide.createIcons();

    let saved = null;
    try { saved = sessionStorage.getItem(AdminView.STORAGE_KEY); } catch (e) { saved = null; }
    if (saved) {
      AdminView.token = saved;
      AdminControlador.loadProducts().catch(err => {
        if (!AdminView.handleAuthError(err)) AdminView.setStatus(err.message || 'No se pudo cargar el inventario.', 'error');
      });
    }
  }
};

if (typeof window !== 'undefined') {
  window.AdminControlador = AdminControlador;
  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('admin-login-form')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => AdminControlador.init());
    else AdminControlador.init();
  }
}
