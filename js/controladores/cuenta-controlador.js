/**
 * Controlador de pages/login.html
 * Cuenta: pestañas de acceso, iniciar sesión, registro y recuperar contraseña.
 * Recibe las acciones del usuario, actualiza el modelo (Store / SupabaseAPI) y pide a la vista
 * (CheckoutView, js/vistas/checkout.js) que se vuelva a dibujar.
 */
const CuentaControlador = {
  switchAuthTab: (tab) => {
    CheckoutView.authTab = tab;
    app.renderCurrentView();
  },

  submitRecover: async () => {
    if (!Validators.validateAll(CheckoutView.RECOVER_RULES)) return;
    const val = id => document.getElementById(id).value.trim();
    const email = val('rec-email');
    const btn = document.getElementById('rec-submit');
    if (btn) btn.disabled = true;
    try {
      await SupabaseAPI.resetPassword(email, val('rec-id'), document.getElementById('rec-pass').value);
      app.showFormError('');
      CheckoutView.authTab = 'login';
      app.renderCurrentView();
      const emailInput = document.getElementById('auth-email');
      if (emailInput) emailInput.value = email;
      const passInput = document.getElementById('auth-password');
      if (passInput) passInput.focus();
      app.showToast('Listo: tu contraseña cambió. Inicia sesión con la nueva.', 'success');
    } catch (err) {
      app.showFormError(err.message);
      app.showToast(err.message, 'error');
      if (btn) btn.disabled = false;
    }
  },

  handleQuickLogin: async () => {
    const emailEl = document.getElementById('login-email-checkout');
    const passEl = document.getElementById('login-pass-checkout');
    if (!emailEl || !passEl) return;
    await app.loginUser(emailEl.value, passEl.value, false);
  },

  submitLogin: async () => {
    const emailEl = document.getElementById('auth-email');
    const passEl = document.getElementById('auth-password');
    if (!emailEl || !passEl) return;
    await app.loginUser(emailEl.value, passEl.value, true);
  },

  submitRegister: async () => {
    if (!Validators.validateAll(CheckoutView.REGISTER_RULES)) {
      app.showToast('Revisa los campos marcados en rojo.', 'error');
      return;
    }
    const val = id => document.getElementById(id).value.trim();
    try {
      const user = await SupabaseAPI.register({
        name: val('reg-name').replace(/\s+/g, ' '),
        idCard: val('reg-id'),
        email: val('reg-email'),
        city: val('reg-city'),
        phone: `+593 ${Validators.normalizePhone(val('reg-phone'))}`,
        address: val('reg-address'),
        password: document.getElementById('reg-pass').value
      });
      await app.startSession(user);
      app.showToast(`¡Cuenta creada con éxito, ${user.name}!`, 'success');
      app.go('profile');
    } catch (err) {
      app.showFormError(err.message);
      app.showToast(err.message, 'error');
    }
  }
};

if (typeof window !== 'undefined') {
  window.CuentaControlador = CuentaControlador;
}
