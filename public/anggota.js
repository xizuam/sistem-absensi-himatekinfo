(() => {
  'use strict';
  const h = window.hima;

  const runLoading = (btn, fn, text = 'Memproses…') =>
    (btn && typeof h.withLoading === 'function') ? h.withLoading(btn, fn, text) : fn();
  const flash = (el) => { if (el && typeof h.flashEl === 'function') h.flashEl(el); };
  const shake = (el) => { if (el && typeof h.shakeEl === 'function') h.shakeEl(el); };
  const stagger = (container, selector = ':scope > *') => {
    if (container && typeof h.staggerChildren === 'function') h.staggerChildren(container, selector);
  };

  async function muatBeranda() {
    try {
      const data = await h.api('/api/anggota/beranda');
      const u = data.user || {};
      const labelUser = `${u.nama_lengkap} (${u.nim})`;
      document.getElementById('infoPengguna').textContent = labelUser;
      const mobUser = document.getElementById('infoPenggunaMobile');
      if (mobUser) mobUser.textContent = labelUser;
      renderSesiTerbuka(data.sesiTerbuka || []);
      renderKepanitiaan(data.kepanitiaan || []);
      renderRiwayat(data.riwayat || []);
    } catch (err) {
      h.tampilkanNotif('notifAnggota', err.message, 'danger');
    }
  }

  function renderSesiTerbuka(list) {
    const box = document.getElementById('wadahSesiTerbuka');
    if (!list.length) {
      box.innerHTML = '<div class="col-12"><div class="alert alert-light border small text-muted mb-0">Saat ini tidak ada sesi absensi yang sedang dibuka untuk kepanitiaan Anda.</div></div>';
      return;
    }
    box.innerHTML = list.map((s) => {
      const badgeJenis = s.jenis_sesi === 'Hari-H' ? 'bg-primary' : 'bg-secondary';
      const aksi = s.status_hadir
        ? `<div class="alert alert-success py-2 px-3 mb-0 small d-flex justify-content-between align-items-center">
             <span>Sudah tercatat: <strong>${h.esc(s.status_hadir)}</strong></span>
             <span class="text-muted">${h.esc(s.waktu_absen || '')}</span>
           </div>`
        : `<form class="d-flex gap-2 align-items-center form-absen" data-sesi-id="${h.esc(s.sesi_id)}">
             <input type="text" class="form-control form-control-sm kode-input" name="kode"
               maxlength="6" placeholder="KODE 6 HURUF" autocomplete="off" required>
             <button type="submit" class="btn btn-sm btn-hima text-nowrap">Catat Hadir</button>
           </form>`;
      return `
        <div class="col-md-6">
          <div class="border rounded p-3 h-100 bg-white card-hover d-flex flex-column justify-content-between gap-2" data-card-sesi="${h.esc(s.sesi_id)}">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-1">
                <div class="d-flex align-items-center gap-1 flex-wrap">
                  <span class="badge ${badgeJenis}">${h.esc(s.jenis_sesi)}</span>
                  <span class="badge bg-success-subtle text-success border border-success-subtle"><span class="live-dot" aria-hidden="true"></span>Sedang Dibuka</span>
                </div>
                <span class="small text-muted">${h.esc(s.tanggal_sesi)}</span>
              </div>
              <div class="fw-semibold">${h.esc(s.nama_sesi)}</div>
              <div class="small text-muted">${h.esc(s.nama_kegiatan)} • ${h.esc(s.nama_sie)}</div>
            </div>
            <div class="mt-2">${aksi}</div>
          </div>
        </div>`;
    }).join('');
    stagger(box, ':scope > *');
  }

  function renderKepanitiaan(list) {
    const tb = document.getElementById('tabelKepanitiaan');
    if (!list.length) {
      tb.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">Anda belum terdaftar pada kepanitiaan kegiatan mana pun.</td></tr>';
      return;
    }
    tb.innerHTML = list.map((k) => {
      const kls = k.kelas_kinerja || 'Belum Dinilai';
      return `
        <tr>
          <td>
            <div class="fw-medium">${h.esc(k.nama_kegiatan)}</div>
            <div class="text-muted" style="font-size:.75rem">${h.esc(k.tanggal_acara)}</div>
          </td>
          <td>
            <div>${h.esc(k.nama_sie)}</div>
            <div class="text-muted" style="font-size:.75rem">${h.esc(k.nama_jabatan)}</div>
          </td>
          <td class="text-end">${h.esc(h.fmtPersen(k.kehadiran_rapat, 1))}</td>
          <td class="text-end">${h.esc(h.fmtPersen(k.kehadiran_hari_h, 1))}</td>
          <td class="text-end fw-semibold">${h.esc(h.fmtAngka(k.skor_kinerja, 1))}</td>
          <td>
            <div class="label-kinerja ${h.esc(h.slugKelas(kls))} py-1 px-2" style="font-size:.78rem">
              ${h.esc(h.teksKelasLengkap(kls))}
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  function renderRiwayat(list) {
    const tb = document.getElementById('tabelRiwayat');
    if (!list.length) {
      tb.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada riwayat presensi.</td></tr>';
      return;
    }
    tb.innerHTML = list.map((r) => `
      <tr>
        <td class="text-nowrap">${h.esc(r.tanggal_sesi)}</td>
        <td>${h.esc(r.nama_kegiatan)}</td>
        <td class="fw-medium">${h.esc(r.nama_sesi)}</td>
        <td>${h.esc(r.jenis_sesi)}</td>
        <td>${h.badgeHadir(r.status_hadir)}</td>
        <td class="text-nowrap text-muted">${h.esc(r.waktu_absen || '–')}</td>
      </tr>`).join('');
  }

  document.addEventListener('DOMContentLoaded', () => {
    h.pasangLogoutDanPassword();
    document.getElementById('btnSegarkanAnggota').addEventListener('click', (e) => {
      runLoading(e.currentTarget, muatBeranda, 'Menyegarkan…');
    });
    document.getElementById('wadahSesiTerbuka').addEventListener('submit', async (ev) => {
      const form = ev.target.closest('.form-absen');
      if (!form) return;
      ev.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const input = form.querySelector('input[name="kode"]');
      const sesiId = Number(form.dataset.sesiId);
      const kode = input.value.trim().toUpperCase();
      await runLoading(btn, async () => {
        try {
          const res = await h.api('/api/anggota/absen', {
            method: 'POST',
            body: JSON.stringify({ sesi_id: sesiId, kode }),
          });
          h.tampilkanNotif('notifAnggota', res.pesan || 'Kehadiran berhasil dicatat.', 'success');
          await muatBeranda();
          const card = document.querySelector(`#wadahSesiTerbuka [data-card-sesi="${sesiId}"]`);
          flash(card);
        } catch (err) {
          h.tampilkanNotif('notifAnggota', err.message, 'danger');
          shake(input);
          input.focus();
          input.select();
        }
      }, 'Mengirim…');
    });
    muatBeranda();
  });
})();
