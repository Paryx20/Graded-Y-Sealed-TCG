const PerfilControlador = {
  switchTab: (tabName) => {
    Store.data.profileActiveTab = tabName;
    app.renderCurrentView();
  },

  emailChanged: () => {
    const input = document.getElementById('prof-email');
    const user = Store.data.currentUser;
    return !!(input && user && input.value.trim().toLowerCase() !== (user.email || '').toLowerCase());
  },

  toggleEmailPassword: () => {
    const row = document.getElementById('prof-email-pass-row');
    if (row) row.classList.toggle('hidden', !PerfilControlador.emailChanged());
  },

  saveProfileChanges: async () => {
    const user = Store.data.currentUser;
    if (!user) return;
    if (!Validators.validateAll(ProfileView.PROFILE_RULES)) {
      app.showToast('Revisa los campos marcados en rojo.', 'error');
      return;
    }

    const val = id => document.getElementById(id).value.trim();
    const fields = {
      name: val('prof-name').replace(/\s+/g, ' '),
      phone: `+593 ${Validators.normalizePhone(val('prof-phone'))}`,
      city: val('prof-city'),
      address: val('prof-address')
    };

    if (PerfilControlador.emailChanged()) {
      const passEl = document.getElementById('prof-email-pass');
      if (!passEl.value) {
        Validators.showError(passEl, 'Ingresa tu contraseña actual para cambiar el correo.');
        app.showToast('Confirma el cambio de correo con tu contraseña actual.', 'error');
        return;
      }
      Validators.showError(passEl, '');
      fields.email = val('prof-email').toLowerCase();
      fields.currentPassword = passEl.value;
    }

    try {
      const updated = await SupabaseAPI.updateProfile(user.token, fields);
      Store.updateProfile(updated);
      app.updateNavbarUserUI();
      app.renderCurrentView();
      app.showToast('Perfil actualizado correctamente', 'success');
    } catch (err) {
      app.showToast(err.message, 'error');
    }
  },

  changePassword: async () => {
    const user = Store.data.currentUser;
    if (!user) return;
    if (!Validators.validateAll(ProfileView.PASSWORD_RULES)) return;
    const status = document.getElementById('pass-change-status');
    const btn = document.getElementById('pass-change-submit');
    const current = document.getElementById('pass-current');
    const nueva = document.getElementById('pass-new');
    const confirm = document.getElementById('pass-confirm');
    if (btn) btn.disabled = true;
    try {
      await SupabaseAPI.changePassword(user.token, current.value, nueva.value);
      [current, nueva, confirm].forEach(el => { el.value = ''; });
      if (status) {
        status.textContent = 'Contraseña actualizada. Úsala la próxima vez que inicies sesión.';
        status.className = 'text-xs font-semibold text-[#047857]';
      }
      app.showToast('Contraseña actualizada correctamente.', 'success');
    } catch (err) {
      if (err.code === 'PASSWORD_ACTUAL_INCORRECTA') Validators.showError(current, err.message);
      else if (err.code === 'PASSWORD_IGUAL' || err.code === 'PASSWORD_CORTA') Validators.showError(nueva, err.message);
      if (status) {
        status.textContent = err.message;
        status.className = 'text-xs font-semibold text-[#BE123C]';
      }
      app.showToast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  descargarJson: (nombre, datos) => {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return false;
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
    return true;
  },

  URL_JSPDF: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',

  cargarJsPdf: () => {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PerfilControlador.URL_JSPDF;
      script.onload = () => (window.jspdf && window.jspdf.jsPDF ? resolve(window.jspdf.jsPDF) : reject(new Error('PDF_NO_DISPONIBLE')));
      script.onerror = () => reject(new Error('PDF_NO_DISPONIBLE'));
      document.head.appendChild(script);
    });
  },

  nombreArchivoDatos: extension => `mis-datos-graded-sealed-${new Date().toISOString().slice(0, 10)}.${extension}`,

  avisarExportacion: texto => {
    const estado = document.getElementById('mis-datos-estado');
    if (estado) estado.textContent = texto;
  },

  pedirMisDatos: async () => {
    const user = Store.data.currentUser;
    if (!user) return null;
    PerfilControlador.avisarExportacion('Preparando tu copia…');
    return SupabaseAPI.exportarMisDatos(user.token);
  },

  exportarDatos: async () => {
    const boton = document.getElementById('mis-datos-exportar');
    if (boton) boton.disabled = true;
    try {
      const datos = await PerfilControlador.pedirMisDatos();
      if (!datos) return null;
      const JsPdf = await PerfilControlador.cargarJsPdf().catch(() => null);
      if (!JsPdf) {
        PerfilControlador.descargarJson(PerfilControlador.nombreArchivoDatos('json'), datos);
        PerfilControlador.avisarExportacion('No se pudo crear el PDF sin conexión; descargamos tus datos en formato JSON.');
        return datos;
      }
      ProfileView.documentoMisDatos(JsPdf, datos).save(PerfilControlador.nombreArchivoDatos('pdf'));
      PerfilControlador.avisarExportacion('Descargamos tu copia en PDF.');
      app.showToast('Descargamos una copia de tus datos en PDF.', 'success');
      return datos;
    } catch (err) {
      PerfilControlador.avisarExportacion('');
      app.showToast(err.message, 'error');
      return null;
    } finally {
      if (boton) boton.disabled = false;
    }
  },

  exportarDatosJson: async () => {
    try {
      const datos = await PerfilControlador.pedirMisDatos();
      if (!datos) return null;
      PerfilControlador.descargarJson(PerfilControlador.nombreArchivoDatos('json'), datos);
      PerfilControlador.avisarExportacion('Descargamos tu copia en formato JSON.');
      return datos;
    } catch (err) {
      PerfilControlador.avisarExportacion('');
      app.showToast(err.message, 'error');
      return null;
    }
  },

  eliminarCuenta: async () => {
    const user = Store.data.currentUser;
    if (!user) return false;
    const password = document.getElementById('eliminar-password');
    const confirmo = document.getElementById('eliminar-confirmo');
    const status = document.getElementById('eliminar-cuenta-status');
    const mostrar = texto => { if (status) status.textContent = texto; };
    if (!password || !password.value) {
      if (password) Validators.showError(password, 'Escribe tu contraseña para confirmar.');
      return false;
    }
    if (!confirmo || !confirmo.checked) {
      mostrar('Marca la casilla para confirmar que quieres borrar tus datos.');
      if (confirmo) confirmo.focus();
      return false;
    }
    try {
      await SupabaseAPI.eliminarMiCuenta(user.token, password.value);
      app.logoutUser();
      app.showToast('Tu cuenta y tus datos personales fueron eliminados.', 'success');
      app.go('home');
      return true;
    } catch (err) {
      if (err.code === 'PASSWORD_ACTUAL_INCORRECTA') Validators.showError(password, err.message);
      mostrar(err.message);
      app.showToast(err.message, 'error');
      return false;
    }
  }
};

if (typeof window !== 'undefined') {
  window.PerfilControlador = PerfilControlador;
}
