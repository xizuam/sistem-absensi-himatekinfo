(() => {
  'use strict';
  const h = window.hima;
  const form = document.getElementById('formLogin');
  const card = document.getElementById('cardLogin');
  const errEl = document.getElementById('galatLogin');
  const btn = document.getElementById('btnLogin');
  const inpNim = document.getElementById('inpNim');
  const inpPassword = document.getElementById('inpPassword');

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    errEl.classList.add('d-none');
    errEl.textContent = '';

    await h.withLoading(btn, async () => {
      try {
        const res = await h.api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            nim: inpNim.value.trim(),
            password: inpPassword.value,
          }),
        });
        h.toast('Login berhasil. Mengarahkan ke portal…', 'success', 2000);
        h.navigateTo(res.arahkan || '/');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('d-none');
        h.shakeEl(card || form);
        inpPassword.focus();
        inpPassword.select();
      }
    }, 'Memeriksa…');
  });
})();
