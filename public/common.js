// Utilitas klien bersama untuk halaman login, admin, ketua divisi, dan anggota.
(() => {
  'use strict';

  const LABEL_KELAS = {
    'Sangat Baik': 'Kinerja Panitia: Sangat Baik — Direkomendasikan untuk Apresiasi & Calon Koordinator/Ketua Pelaksana',
    'Cukup': 'Kinerja Panitia: Cukup — Memenuhi Standar Kepanitiaan, Disarankan Peningkatan Inisiatif & Kehadiran',
    'Perlu Pembinaan': 'Kinerja Panitia: Perlu Pembinaan — Disarankan Pendampingan Evaluasi oleh Bidang PSDM HIMA',
    'Belum Dinilai': 'Belum Dinilai — Belum ada sesi absensi yang ditutup untuk kegiatan ini',
    'Kegiatan Divisi': 'Kegiatan Divisi — Rekap kehadiran saja (tidak masuk perhitungan klasifikasi kinerja)',
  };

  const SLUG_KELAS = {
    'Sangat Baik': 'sangat-baik',
    'Cukup': 'cukup',
    'Perlu Pembinaan': 'perlu-pembinaan',
    'Belum Dinilai': 'belum-dinilai',
    'Kegiatan Divisi': 'kegiatan-divisi',
  };

  const prefersReducedMotion = () =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtBulat(val) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n).toLocaleString('id-ID') : '–';
  }

  function fmtAngka(val, desimal = 1) {
    if (val === null || val === undefined || val === '') return '–';
    const n = Number(val);
    return Number.isFinite(n)
      ? n.toLocaleString('id-ID', { minimumFractionDigits: desimal, maximumFractionDigits: desimal })
      : '–';
  }

  function fmtPersen(val, desimal = 1) {
    if (val === null || val === undefined || val === '') return '–';
    const n = Number(val);
    return Number.isFinite(n) ? `${fmtAngka(n, desimal)}%` : '–';
  }

  function slugKelas(kelas) {
    return SLUG_KELAS[kelas] || 'belum-dinilai';
  }

  function teksKelasLengkap(kelas) {
    return LABEL_KELAS[kelas] || String(kelas || 'Belum Dinilai');
  }

  function badgeKelas(kelas) {
    const k = kelas || 'Belum Dinilai';
    return `<span class="badge badge-kelas ${esc(slugKelas(k))}" title="${esc(teksKelasLengkap(k))}">${esc(k)}</span>`;
  }

  function badgeHadir(status) {
    if (!status) return '<span class="badge bg-light text-muted border">Belum Absen</span>';
    const cls = status === 'Hadir' ? 'badge-hadir' : status === 'Izin' ? 'badge-izin' : 'badge-alpa';
    return `<span class="badge ${cls}">${esc(status)}</span>`;
  }

  // --- Motion & UI feedback helpers ---
  function getToastWrap() {
    let wrap = document.getElementById('himaToastWrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'himaToastWrap';
      wrap.className = 'toast-container hima-toast-wrap';
      wrap.setAttribute('aria-live', 'polite');
      wrap.setAttribute('aria-atomic', 'false');
      document.body.appendChild(wrap);
    }
    return wrap;
  }

  function toast(pesan, tipe = 'success', durasiMs = 4500) {
    if (!pesan) return;
    const validTipe = ['success', 'danger', 'warning', 'info'].includes(tipe) ? tipe : 'info';
    const wrap = getToastWrap();

    const item = document.createElement('div');
    item.className = `hima-toast toast-${validTipe}`;
    item.setAttribute('role', validTipe === 'danger' ? 'alert' : 'status');
    item.style.setProperty('--toast-ms', `${durasiMs}ms`);
    item.innerHTML = `
      <span class="hima-toast-dot" aria-hidden="true"></span>
      <div class="hima-toast-body">${esc(pesan)}</div>
      <button type="button" class="hima-toast-close" aria-label="Tutup">&times;</button>
      <div class="hima-toast-progress" aria-hidden="true"></div>
    `;

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      item.classList.add('leaving');
      setTimeout(() => item.remove(), prefersReducedMotion() ? 10 : 240);
    };

    item.querySelector('.hima-toast-close').addEventListener('click', close);
    wrap.appendChild(item);

    // Batasi tumpukan agar layar tetap bersih.
    while (wrap.children.length > 4) {
      wrap.firstElementChild.remove();
    }

    const timer = setTimeout(close, durasiMs);
    return close;
  }

  function retriggerClass(el, className, fallbackMs = 900) {
    if (!el) return;
    el.classList.remove(className);
    // Paksa reflow agar animasi CSS dapat dipicu ulang.
    void el.offsetWidth;
    el.classList.add(className);
    clearTimeout(el[`_anim_${className}`]);
    el[`_anim_${className}`] = setTimeout(() => {
      el.classList.remove(className);
    }, fallbackMs);
  }

  function flashEl(el) {
    retriggerClass(el, 'flash-update', 900);
  }

  function shakeEl(el) {
    retriggerClass(el, 'shake', 480);
  }

  function staggerChildren(container, selector = ':scope > *') {
    if (!container) return;
    let items;
    try {
      items = container.querySelectorAll(selector);
    } catch {
      items = container.children;
    }
    Array.from(items).forEach((child, idx) => {
      child.style.setProperty('--i', String(idx));
      child.classList.remove('stagger-item');
      void child.offsetWidth;
      child.classList.add('stagger-item');
    });
  }

  function animateNumber(el, target, formatter = fmtBulat, durationMs = 450) {
    if (!el) return;
    const fmt = typeof formatter === 'function' ? formatter : fmtBulat;
    const numTarget = Number(target);
    if (!Number.isFinite(numTarget) || target === null || target === undefined || target === '') {
      if (el._countRaf) cancelAnimationFrame(el._countRaf);
      el._lastNum = undefined;
      el.textContent = fmt(target);
      return;
    }

    if (prefersReducedMotion() || durationMs <= 0) {
      if (el._countRaf) cancelAnimationFrame(el._countRaf);
      el._lastNum = numTarget;
      el.textContent = fmt(numTarget);
      return;
    }

    const startVal = Number.isFinite(el._lastNum) ? el._lastNum : 0;
    if (el._countRaf) cancelAnimationFrame(el._countRaf);

    if (Math.abs(numTarget - startVal) < 1e-6) {
      el._lastNum = numTarget;
      el.textContent = fmt(numTarget);
      return;
    }

    const startTime = performance.now();
    const step = (now) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (numTarget - startVal) * eased;
      el.textContent = fmt(current);
      if (t < 1) {
        el._countRaf = requestAnimationFrame(step);
      } else {
        el._countRaf = null;
        el._lastNum = numTarget;
        el.textContent = fmt(numTarget);
      }
    };
    el._countRaf = requestAnimationFrame(step);
  }

  async function withLoading(btn, asyncFn, loadingText = 'Memproses…') {
    if (typeof asyncFn !== 'function') return;
    if (!btn) return asyncFn();
    if (btn.dataset.himaLoading === '1') return;

    const origHtml = btn.innerHTML;
    const origDisabled = btn.disabled;
    btn.dataset.himaLoading = '1';
    btn.disabled = true;
    btn.innerHTML =
      `<span class="spinner-border spinner-border-sm me-1 align-middle" role="status" aria-hidden="true"></span>` +
      `<span>${esc(loadingText)}</span>`;

    try {
      return await asyncFn();
    } finally {
      delete btn.dataset.himaLoading;
      btn.innerHTML = origHtml;
      btn.disabled = origDisabled;
    }
  }

  function navigateTo(url) {
    if (!url) return;
    if (prefersReducedMotion()) {
      window.location.href = url;
      return;
    }
    document.body.classList.add('page-leaving');
    setTimeout(() => {
      window.location.href = url;
    }, 180);
  }

  async function api(url, opts = {}) {
    let res;
    try {
      res = await fetch(url, {
        ...opts,
        headers: {
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers || {}),
        },
      });
    } catch {
      throw new Error('Tidak dapat terhubung ke server aplikasi.');
    }
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      navigateTo('/login');
      throw new Error('Sesi berakhir, silakan login kembali.');
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || `Permintaan gagal (kode ${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function tampilkanNotif(elId, pesan, tipe = 'success') {
    toast(pesan, tipe);
    const el = elId ? document.getElementById(elId) : null;
    if (!el) return;
    el.className = `alert alert-${tipe} py-2 small panel-enter`;
    el.textContent = pesan;
    el.classList.remove('d-none');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('d-none'), 6000);
  }

  function pasangNavigasiMobile() {
    // Tutup menu hamburger otomatis saat tab diklik pada layar HP.
    const collapseEl = document.querySelector('.navbar-collapse');
    document.querySelectorAll('.navbar-collapse [data-bs-toggle="tab"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (collapseEl && collapseEl.classList.contains('show') && window.bootstrap) {
          window.bootstrap.Collapse.getOrCreateInstance(collapseEl).hide();
        }
      });
    });

    // Sinkronisasi Bottom Navigation Bar (HP) dengan Bootstrap Tab.
    const bottomBtns = document.querySelectorAll('.mobile-bottom-nav [data-mobile-tab]');
    if (!bottomBtns.length) return;

    bottomBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.mobileTab;
        const desktopTrigger = document.querySelector(`.navbar [data-bs-toggle="tab"][data-bs-target="${target}"]`);
        if (desktopTrigger && window.bootstrap) {
          window.bootstrap.Tab.getOrCreateInstance(desktopTrigger).show();
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
      });
    });

    document.querySelectorAll('.navbar [data-bs-toggle="tab"]').forEach((tabBtn) => {
      tabBtn.addEventListener('shown.bs.tab', (ev) => {
        const activeTarget = ev.target.dataset.bsTarget;
        bottomBtns.forEach((b) => b.classList.toggle('active', b.dataset.mobileTab === activeTarget));
      });
    });
  }

  function pasangLogoutDanPassword() {
    pasangNavigasiMobile();
    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        withLoading(btnLogout, async () => {
          try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
          navigateTo('/login');
        }, 'Keluar…');
      });
    }
    const formPw = document.getElementById('formGantiPassword');
    if (formPw) {
      formPw.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const errEl = document.getElementById('galatPassword');
        const okEl = document.getElementById('suksesPassword');
        const submitBtn = formPw.querySelector('[type="submit"]');
        errEl.classList.add('d-none');
        okEl.classList.add('d-none');
        const lama = document.getElementById('pwLama').value;
        const baru = document.getElementById('pwBaru').value;
        const konf = document.getElementById('pwKonfirmasi').value;
        if (baru !== konf) {
          errEl.textContent = 'Konfirmasi password baru tidak cocok.';
          errEl.classList.remove('d-none');
          shakeEl(formPw);
          return;
        }
        await withLoading(submitBtn, async () => {
          try {
            await api('/api/auth/password', {
              method: 'POST',
              body: JSON.stringify({ password_lama: lama, password_baru: baru }),
            });
            formPw.reset();
            okEl.textContent = 'Password berhasil diperbarui.';
            okEl.classList.remove('d-none');
            toast('Password berhasil diperbarui.', 'success');
          } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('d-none');
            shakeEl(formPw);
          }
        }, 'Menyimpan…');
      });
    }
  }

  window.hima = {
    esc, fmtBulat, fmtAngka, fmtPersen, slugKelas, teksKelasLengkap,
    badgeKelas, badgeHadir, api, tampilkanNotif, pasangLogoutDanPassword,
    toast, animateNumber, flashEl, shakeEl, staggerChildren, withLoading, navigateTo,
  };
})();
