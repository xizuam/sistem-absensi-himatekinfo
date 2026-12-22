// Panel Ketua Divisi: kelola acara & absensi khusus divisinya + tab Absensi Saya.
(() => {
  'use strict';
  const h = window.hima;

  const st = {
    ref: null,
    acaraList: [],
    acaraAktif: null,
    sesiList: [],
    sesiAktif: null,
    presensiBaris: [],
    modalAcara: null,
    lastAcaraListKey: '',
  };

  const notif = (pesan, tipe = 'success') => h.tampilkanNotif('notifKetua', pesan, tipe);
  const runLoading = (btn, fn, text = 'Menyimpan…') =>
    (btn && typeof h.withLoading === 'function') ? h.withLoading(btn, fn, text) : fn();
  const flash = (el) => { if (el && typeof h.flashEl === 'function') h.flashEl(el); };
  const shake = (el) => { if (el && typeof h.shakeEl === 'function') h.shakeEl(el); };
  const stagger = (container, selector = ':scope > *') => {
    if (container && typeof h.staggerChildren === 'function') h.staggerChildren(container, selector);
  };
  const triggerPanelEnter = (el) => {
    if (!el) return;
    el.classList.remove('panel-enter');
    void el.offsetWidth;
    el.classList.add('panel-enter');
  };
  const liveBadge = (teks) =>
    `<span class="badge bg-success ms-1"><span class="live-dot" aria-hidden="true"></span>${h.esc(teks)}</span>`;

  // ==================== 1. ACARA & ABSENSI DIVISI ====================
  async function muatAcara(pilihId = null) {
    const box = document.getElementById('daftarAcaraDiv');
    try {
      st.acaraList = await h.api('/api/ketua/kegiatan');
    } catch (err) {
      box.innerHTML = `<div class="text-danger py-3 text-center small">${h.esc(err.message)}</div>`;
      throw err;
    }
    document.getElementById('badgeJmlAcaraDiv').textContent = h.fmtBulat(st.acaraList.length);
    if (!st.acaraList.length) {
      st.lastAcaraListKey = '';
      box.innerHTML = '<div class="text-muted py-3 text-center">Belum ada acara divisi. Klik <b>+ Buat Acara Divisi</b>.</div>';
      st.acaraAktif = null;
      document.getElementById('placeholderAcaraDiv').classList.remove('d-none');
      document.getElementById('panelDetailAcaraDiv').classList.add('d-none');
      return;
    }

    const targetId = pilihId || (st.acaraAktif && st.acaraAktif.kegiatan_id) || st.acaraList[0].kegiatan_id;
    st.acaraAktif = st.acaraList.find((a) => Number(a.kegiatan_id) === Number(targetId)) || st.acaraList[0];

    box.innerHTML = st.acaraList.map((a) => {
      const aktif = Number(a.kegiatan_id) === Number(st.acaraAktif.kegiatan_id);
      const live = Number(a.sesi_dibuka) > 0 ? liveBadge('Absen Dibuka') : '';
      return `
        <div class="list-group-item item-pilih px-2 py-2 ${aktif ? 'active' : ''}" data-pilih-acara="${h.esc(a.kegiatan_id)}">
          <span class="badge bg-secondary me-1">${h.esc(a.kode_kegiatan)}</span>${live}
          <div class="fw-semibold mt-1">${h.esc(a.nama_kegiatan)}</div>
          <div class="text-muted" style="font-size:.76rem">${h.esc(a.tanggal_acara)} • ${h.fmtBulat(a.jumlah_panitia)} peserta • ${h.fmtBulat(a.jumlah_sesi)} sesi</div>
        </div>`;
    }).join('');

    const listKey = st.acaraList.map((a) => a.kegiatan_id).join(',');
    if (listKey !== st.lastAcaraListKey) {
      st.lastAcaraListKey = listKey;
      stagger(box, ':scope > .item-pilih');
    }

    await tampilkanDetailAcara();
  }

  async function tampilkanDetailAcara() {
    const a = st.acaraAktif;
    if (!a) return;
    document.getElementById('placeholderAcaraDiv').classList.add('d-none');
    const panel = document.getElementById('panelDetailAcaraDiv');
    panel.classList.remove('d-none');
    triggerPanelEnter(panel);
    document.getElementById('detKodeDiv').textContent = a.kode_kegiatan;
    document.getElementById('detDivisiBadge').textContent = `Divisi ${a.divisi}`;
    document.getElementById('detSkalaDiv').textContent = a.skala_acara;
    document.getElementById('detNamaDiv').textContent = a.nama_kegiatan;
    document.getElementById('detMetaDiv').textContent = `${a.tanggal_acara}${a.lokasi ? ` • ${a.lokasi}` : ''}`;

    st.sesiAktif = null;
    document.getElementById('cardLembarPresensiDiv').classList.add('d-none');
    await Promise.all([muatSesi(), muatPanitia()]);
  }

  function bukaModalAcara(edit = false) {
    document.getElementById('formAcaraDiv').reset();
    if (edit && st.acaraAktif) {
      const a = st.acaraAktif;
      document.getElementById('judulModalAcaraDiv').textContent = `Edit Acara (${a.kode_kegiatan})`;
      document.getElementById('acaraDivId').value = a.kegiatan_id;
      document.getElementById('acaraDivKode').value = a.kode_kegiatan;
      document.getElementById('acaraDivSkala').value = a.skala_acara;
      document.getElementById('acaraDivNama').value = a.nama_kegiatan;
      document.getElementById('acaraDivTanggal').value = a.tanggal_acara;
      document.getElementById('acaraDivLokasi').value = a.lokasi || '';
      document.getElementById('grupOtomatisDiv').classList.add('d-none');
    } else {
      document.getElementById('judulModalAcaraDiv').textContent = `Buat Acara Divisi ${st.ref.divisi}`;
      document.getElementById('acaraDivId').value = '';
      document.getElementById('acaraDivTanggal').value = new Date().toISOString().slice(0, 10);
      document.getElementById('acaraDivTarget').value = 'semua';
      document.getElementById('grupOtomatisDiv').classList.remove('d-none');
    }
    st.modalAcara.show();
  }

  async function tambahSemuaAnggotaHima(btn) {
    if (!st.acaraAktif) return;
    const kegiatanId = st.acaraAktif.kegiatan_id;
    const sesiAktifId = st.sesiAktif ? st.sesiAktif.sesi_id : null;
    await runLoading(btn, async () => {
      try {
        const r = await h.api(`/api/ketua/kegiatan/${kegiatanId}/panitia-semua`, { method: 'POST' });
        const jml = Number(r.ditambah) || 0;
        notif(
          jml > 0
            ? `${h.fmtBulat(jml)} anggota HIMA ditambahkan ke acara ini.`
            : 'Seluruh anggota aktif HIMA sudah terdaftar pada acara ini.',
          jml > 0 ? 'success' : 'info'
        );
        await muatAcara(kegiatanId);
        if (sesiAktifId) {
          await bukaLembarPresensi(sesiAktifId);
          if (jml > 0) flash(document.getElementById('cardLembarPresensiDiv'));
        } else if (jml > 0) {
          flash(document.getElementById('badgeJmlPanitiaDiv'));
        }
        await muatAbsensiSaya();
      } catch (err) { notif(err.message, 'danger'); }
    }, 'Menambahkan…');
  }

  async function muatPanitia() {
    if (!st.acaraAktif) return;
    const rows = await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}/panitia`);
    document.getElementById('badgeJmlPanitiaDiv').textContent = h.fmtBulat(rows.length);

    const sudah = new Set(rows.map((r) => Number(r.pengguna_id)));
    const kandidat = (st.ref.anggota || []).filter((a) => !sudah.has(Number(a.pengguna_id)));
    document.getElementById('panitiaAnggotaDiv').innerHTML = kandidat.length
      ? kandidat.map((a) => `<option value="${h.esc(a.pengguna_id)}">${h.esc(a.nim)} — ${h.esc(a.nama_lengkap)} (${h.esc(a.bidang_hima || '-')})</option>`).join('')
      : '<option disabled>Semua anggota sudah terdaftar</option>';

    const tb = document.getElementById('tabelPanitiaDiv');
    tb.innerHTML = rows.length ? rows.map((r) => `
      <tr>
        <td class="font-monospace">${h.esc(r.nim)}</td>
        <td class="fw-medium">${h.esc(r.nama_lengkap)}</td>
        <td>${h.esc(r.bidang_hima || '-')}</td>
        <td>${h.esc(r.nama_sie)}</td>
        <td>${h.esc(r.nama_jabatan)}</td>
        <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger py-0" data-hapus-panitia="${h.esc(r.panitia_id)}">Hapus</button></td>
      </tr>`).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada peserta terdaftar.</td></tr>';
  }

  async function muatSesi() {
    if (!st.acaraAktif) return;
    st.sesiList = await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}/sesi`);
    const tb = document.getElementById('tabelSesiDiv');
    if (!st.sesiList.length) {
      tb.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada sesi absensi.</td></tr>';
      return;
    }
    tb.innerHTML = st.sesiList.map((s) => {
      const badgeSt = s.status === 'Dibuka'
        ? '<span class="badge bg-success"><span class="live-dot" aria-hidden="true"></span>Dibuka</span>'
        : `<span class="badge ${s.status === 'Ditutup' ? 'bg-secondary' : 'bg-warning text-dark'}">${h.esc(s.status)}</span>`;
      const btnStatus = s.status === 'Dibuka'
        ? `<button type="button" class="btn btn-sm btn-warning py-0 me-1" data-status-sesi="${h.esc(s.sesi_id)}" data-target="Ditutup">Tutup</button>`
        : `<button type="button" class="btn btn-sm btn-success py-0 me-1" data-status-sesi="${h.esc(s.sesi_id)}" data-target="Dibuka">Buka</button>`;
      return `
        <tr class="${st.sesiAktif && Number(st.sesiAktif.sesi_id) === Number(s.sesi_id) ? 'table-primary' : ''}">
          <td><div class="fw-semibold">${h.esc(s.nama_sesi)}</div><span class="badge bg-light text-dark border" style="font-size:.7rem">${h.esc(s.jenis_sesi)}</span></td>
          <td class="text-nowrap">${h.esc(s.tanggal_sesi)}</td>
          <td>${badgeSt}</td>
          <td class="font-monospace fw-bold text-primary">${h.esc(s.kode_absen)}</td>
          <td class="text-center text-nowrap">${h.fmtBulat(s.hadir)} / ${h.fmtBulat(s.izin)} / ${h.fmtBulat(s.alpa)} <span class="text-muted">(dr ${h.fmtBulat(s.total_panitia)})</span></td>
          <td class="text-end text-nowrap">
            ${btnStatus}
            <button type="button" class="btn btn-sm btn-outline-primary py-0 me-1" data-buka-presensi="${h.esc(s.sesi_id)}">Presensi</button>
            <button type="button" class="btn btn-sm btn-outline-danger py-0" data-hapus-sesi="${h.esc(s.sesi_id)}">Hapus</button>
          </td>
        </tr>`;
    }).join('');
  }

  async function bukaLembarPresensi(sesiId) {
    const data = await h.api(`/api/ketua/sesi/${sesiId}/presensi`);
    st.sesiAktif = data.sesi;
    st.presensiBaris = (data.daftar || []).map((r) => ({ ...r, status_hadir: r.status_hadir || '', keterangan: r.keterangan || '' }));

    const card = document.getElementById('cardLembarPresensiDiv');
    card.classList.remove('d-none');
    triggerPanelEnter(card);
    document.getElementById('judulLembarSesiDiv').textContent = `${data.sesi.nama_sesi} (${data.sesi.jenis_sesi} — ${data.sesi.status})`;
    document.getElementById('subLembarSesiDiv').textContent = `${data.sesi.nama_kegiatan} • Tanggal ${data.sesi.tanggal_sesi}`;
    document.getElementById('kotakKodeAbsenDiv').textContent = data.sesi.kode_absen;

    const tb = document.getElementById('tabelLembarPresensiDiv');
    tb.innerHTML = st.presensiBaris.length ? st.presensiBaris.map((r, idx) => {
      const radio = (val, lbl, cls) => `
        <input type="radio" class="btn-check" name="kpr_${idx}" id="kpr_${idx}_${val || 'kosong'}" value="${val}"
          data-pr-idx="${idx}" ${r.status_hadir === val ? 'checked' : ''}>
        <label class="btn btn-sm ${cls} py-0 px-2" for="kpr_${idx}_${val || 'kosong'}">${lbl}</label>`;
      return `
        <tr>
          <td class="font-monospace">${h.esc(r.nim)}</td>
          <td class="fw-medium">${h.esc(r.nama_lengkap)}</td>
          <td>${h.esc(r.nama_sie)}</td>
          <td class="text-muted">${h.esc(r.sumber ? `${r.sumber}${r.jam ? ` (${r.jam})` : ''}` : 'Belum')}</td>
          <td class="text-center text-nowrap"><div class="btn-group">${radio('Hadir', 'Hadir', 'btn-outline-success')}${radio('Izin', 'Izin', 'btn-outline-warning')}${radio('Alpa', 'Alpa', 'btn-outline-danger')}${radio('', 'Kosong', 'btn-outline-secondary')}</div></td>
          <td><input type="text" class="form-control form-control-sm py-0" data-ket-idx="${idx}" value="${h.esc(r.keterangan)}" maxlength="150" placeholder="Keterangan…"></td>
        </tr>`;
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada peserta pada acara ini.</td></tr>';
    await muatSesi();
  }

  // ==================== 2. ABSENSI SAYA ====================
  async function muatAbsensiSaya() {
    const data = await h.api('/api/anggota/beranda');
    const list = data.sesiTerbuka || [];
    const wadah = document.getElementById('wadahSesiSaya');
    wadah.innerHTML = list.length ? list.map((s) => {
      const aksi = s.status_hadir
        ? `<div class="alert alert-success py-2 px-3 mb-0 small d-flex justify-content-between"><span>Sudah tercatat: <strong>${h.esc(s.status_hadir)}</strong></span><span class="text-muted">${h.esc(s.waktu_absen || '')}</span></div>`
        : `<form class="d-flex gap-2 form-absen-saya" data-sesi-id="${h.esc(s.sesi_id)}">
             <input type="text" class="form-control form-control-sm kode-input" name="kode" maxlength="6" placeholder="KODE 6 HURUF" autocomplete="off" required>
             <button type="submit" class="btn btn-sm btn-hima text-nowrap">Catat Hadir</button>
           </form>`;
      return `
        <div class="col-md-6"><div class="border rounded p-3 h-100 bg-white card-hover d-flex flex-column justify-content-between gap-2" data-card-sesi="${h.esc(s.sesi_id)}">
          <div>
            <div class="d-flex justify-content-between align-items-center mb-1">
              <div class="d-flex align-items-center gap-1 flex-wrap">
                <span class="badge bg-secondary">${h.esc(s.jenis_sesi)}</span>
                <span class="badge bg-success-subtle text-success border border-success-subtle"><span class="live-dot" aria-hidden="true"></span>Sedang Dibuka</span>
              </div>
              <span class="small text-muted">${h.esc(s.tanggal_sesi)}</span>
            </div>
            <div class="fw-semibold">${h.esc(s.nama_sesi)}</div>
            <div class="small text-muted">${h.esc(s.nama_kegiatan)} • ${h.esc(s.nama_sie)}</div>
          </div>
          <div class="mt-2">${aksi}</div>
        </div></div>`;
    }).join('') : '<div class="col-12"><div class="alert alert-light border small text-muted mb-0">Tidak ada sesi absensi yang sedang dibuka untuk Anda saat ini.</div></div>';
    if (list.length) stagger(wadah, ':scope > *');

    const kep = data.kepanitiaan || [];
    document.getElementById('tabelKepanitiaanSaya').innerHTML = kep.length ? kep.map((k) => {
      const kls = k.kelas_kinerja || 'Belum Dinilai';
      return `<tr>
        <td><div class="fw-medium">${h.esc(k.nama_kegiatan)}</div><div class="text-muted" style="font-size:.75rem">${h.esc(k.tanggal_acara)}</div></td>
        <td><div>${h.esc(k.nama_sie)}</div><div class="text-muted" style="font-size:.75rem">${h.esc(k.nama_jabatan)}</div></td>
        <td class="text-end">${h.fmtPersen(k.kehadiran_rapat, 1)}</td>
        <td class="text-end">${h.fmtPersen(k.kehadiran_hari_h, 1)}</td>
        <td class="text-end fw-semibold">${h.fmtAngka(k.skor_kinerja, 1)}</td>
        <td>${h.badgeKelas(kls)}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada kepanitiaan.</td></tr>';

    const riw = data.riwayat || [];
    document.getElementById('tabelRiwayatSaya').innerHTML = riw.length ? riw.map((r) => `
      <tr>
        <td class="text-nowrap">${h.esc(r.tanggal_sesi)}</td>
        <td>${h.esc(r.nama_kegiatan)}</td>
        <td class="fw-medium">${h.esc(r.nama_sesi)}</td>
        <td>${h.esc(r.jenis_sesi)}</td>
        <td>${h.badgeHadir(r.status_hadir)}</td>
        <td class="text-muted text-nowrap">${h.esc(r.waktu_absen || '–')}</td>
      </tr>`).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada riwayat presensi.</td></tr>';
  }

  function ikatEvent() {
    st.modalAcara = new bootstrap.Modal(document.getElementById('modalAcaraDiv'));
    document.getElementById('sesiTanggalDiv').value = new Date().toISOString().slice(0, 10);

    document.getElementById('btnTambahAcaraDiv').addEventListener('click', () => bukaModalAcara(false));
    document.getElementById('btnEditAcaraDiv').addEventListener('click', () => bukaModalAcara(true));
    document.getElementById('formAcaraDiv').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const form = ev.currentTarget;
      const btn = ev.submitter || form.querySelector('button[type="submit"]');
      const id = document.getElementById('acaraDivId').value;
      const body = {
        kode_kegiatan: document.getElementById('acaraDivKode').value.trim(),
        skala_acara: document.getElementById('acaraDivSkala').value,
        nama_kegiatan: document.getElementById('acaraDivNama').value.trim(),
        tanggal_acara: document.getElementById('acaraDivTanggal').value,
        lokasi: document.getElementById('acaraDivLokasi').value.trim(),
        target_peserta: document.getElementById('acaraDivTarget').value,
      };
      await runLoading(btn, async () => {
        try {
          const r = await h.api(id ? `/api/ketua/kegiatan/${id}` : '/api/ketua/kegiatan', {
            method: id ? 'PUT' : 'POST', body: JSON.stringify(body),
          });
          st.modalAcara.hide();
          notif(id ? 'Acara divisi diperbarui.' : 'Acara divisi berhasil dibuat.');
          await muatAcara(id || r.kegiatan_id);
          await muatAbsensiSaya();
        } catch (err) {
          notif(err.message, 'danger');
          shake(form);
        }
      }, 'Menyimpan…');
    });
    document.getElementById('btnHapusAcaraDiv').addEventListener('click', async () => {
      if (!st.acaraAktif || !confirm(`Hapus acara "${st.acaraAktif.nama_kegiatan}"?`)) return;
      try {
        await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}`, { method: 'DELETE' });
        notif('Acara divisi dihapus.');
        st.acaraAktif = null;
        await muatAcara();
      } catch (err) { notif(err.message, 'danger'); }
    });
    document.getElementById('daftarAcaraDiv').addEventListener('click', (e) => {
      const item = e.target.closest('[data-pilih-acara]');
      if (item) muatAcara(Number(item.dataset.pilihAcara)).catch((err) => notif(err.message, 'danger'));
    });

    document.getElementById('btnSemuaAnggotaHimaDiv').addEventListener('click', (e) => {
      tambahSemuaAnggotaHima(e.currentTarget);
    });
    document.getElementById('btnSinkronSemuaHimaDiv').addEventListener('click', (e) => {
      tambahSemuaAnggotaHima(e.currentTarget);
    });
    document.getElementById('btnSemuaAnggotaDiv').addEventListener('click', (e) => {
      if (!st.acaraAktif) return;
      runLoading(e.currentTarget, async () => {
        try {
          const r = await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}/panitia-divisi`, { method: 'POST' });
          notif(`${r.ditambah} anggota Divisi ${r.divisi} ditambahkan.`);
          await muatAcara(st.acaraAktif.kegiatan_id);
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambahkan…');
    });
    document.getElementById('formTambahPanitiaDiv').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!st.acaraAktif) return;
      const sel = document.getElementById('panitiaAnggotaDiv');
      const ids = Array.from(sel.selectedOptions).map((o) => Number(o.value)).filter((n) => n > 0);
      if (!ids.length) {
        shake(sel);
        return notif('Pilih minimal satu anggota.', 'warning');
      }
      const btn = ev.submitter || ev.currentTarget.querySelector('button[type="submit"]');
      await runLoading(btn, async () => {
        try {
          const r = await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}/panitia`, {
            method: 'POST',
            body: JSON.stringify({
              pengguna_ids: ids,
              sie_id: Number(document.getElementById('panitiaSieDiv').value),
              jabatan_id: Number(document.getElementById('panitiaJabatanDiv').value),
            }),
          });
          notif(`${r.ditambah} peserta ditambahkan.`);
          await muatAcara(st.acaraAktif.kegiatan_id);
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambah…');
    });
    document.getElementById('tabelPanitiaDiv').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-hapus-panitia]');
      if (!btn || !confirm('Keluarkan peserta ini dari acara?')) return;
      try {
        await h.api(`/api/ketua/panitia/${btn.dataset.hapusPanitia}`, { method: 'DELETE' });
        notif('Peserta dikeluarkan.');
        await muatAcara(st.acaraAktif.kegiatan_id);
      } catch (err) { notif(err.message, 'danger'); }
    });

    document.getElementById('formSesiDiv').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!st.acaraAktif) return;
      const btn = ev.submitter || ev.currentTarget.querySelector('button[type="submit"]');
      await runLoading(btn, async () => {
        try {
          const r = await h.api(`/api/ketua/kegiatan/${st.acaraAktif.kegiatan_id}/sesi`, {
            method: 'POST',
            body: JSON.stringify({
              nama_sesi: document.getElementById('sesiNamaDiv').value.trim(),
              jenis_sesi: document.getElementById('sesiJenisDiv').value,
              tanggal_sesi: document.getElementById('sesiTanggalDiv').value,
              langsung_buka: document.getElementById('sesiLangsungBukaDiv').checked,
            }),
          });
          document.getElementById('sesiNamaDiv').value = '';
          notif(`Sesi dibuat dengan kode absen: ${r.kode_absen}`);
          await muatAcara(st.acaraAktif.kegiatan_id);
          await bukaLembarPresensi(r.sesi_id);
          await muatAbsensiSaya();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambah…');
    });
    document.getElementById('tabelSesiDiv').addEventListener('click', async (e) => {
      const bSt = e.target.closest('[data-status-sesi]');
      if (bSt) {
        const sid = Number(bSt.dataset.statusSesi);
        const target = bSt.dataset.target;
        if (target === 'Ditutup' && !confirm('Tutup sesi ini? Peserta yang belum absen otomatis dicatat Alpa.')) return;
        await runLoading(bSt, async () => {
          try {
            await h.api(`/api/ketua/sesi/${sid}/status`, { method: 'PUT', body: JSON.stringify({ status: target }) });
            notif(`Status sesi diubah menjadi ${target}.`);
            await muatAcara(st.acaraAktif.kegiatan_id);
            await bukaLembarPresensi(sid);
            await muatAbsensiSaya();
          } catch (err) { notif(err.message, 'danger'); }
        }, target === 'Ditutup' ? 'Menutup…' : 'Membuka…');
        return;
      }
      const bPr = e.target.closest('[data-buka-presensi]');
      if (bPr) return bukaLembarPresensi(Number(bPr.dataset.bukaPresensi)).catch((err) => notif(err.message, 'danger'));
      const bDel = e.target.closest('[data-hapus-sesi]');
      if (bDel && confirm('Hapus sesi absensi ini?')) {
        try {
          await h.api(`/api/ketua/sesi/${bDel.dataset.hapusSesi}`, { method: 'DELETE' });
          notif('Sesi dihapus.');
          await muatAcara(st.acaraAktif.kegiatan_id);
        } catch (err) { notif(err.message, 'danger'); }
      }
    });

    document.getElementById('tabelLembarPresensiDiv').addEventListener('change', (e) => {
      if (e.target.dataset.prIdx != null) st.presensiBaris[Number(e.target.dataset.prIdx)].status_hadir = e.target.value;
    });
    document.getElementById('tabelLembarPresensiDiv').addEventListener('input', (e) => {
      if (e.target.dataset.ketIdx != null) st.presensiBaris[Number(e.target.dataset.ketIdx)].keterangan = e.target.value;
    });
    document.getElementById('btnSalinKodeDiv').addEventListener('click', async () => {
      if (!st.sesiAktif) return;
      flash(document.getElementById('kotakKodeAbsenDiv'));
      try { await navigator.clipboard.writeText(st.sesiAktif.kode_absen); notif(`Kode "${st.sesiAktif.kode_absen}" disalin.`, 'info'); }
      catch { notif(`Kode: ${st.sesiAktif.kode_absen}`, 'info'); }
    });
    document.getElementById('btnKodeBaruDiv').addEventListener('click', (e) => {
      if (!st.sesiAktif) return;
      runLoading(e.currentTarget, async () => {
        try {
          const r = await h.api(`/api/ketua/sesi/${st.sesiAktif.sesi_id}/kode-baru`, { method: 'POST' });
          st.sesiAktif.kode_absen = r.kode_absen;
          const kotak = document.getElementById('kotakKodeAbsenDiv');
          kotak.textContent = r.kode_absen;
          flash(kotak);
          notif(`Kode absen baru: ${r.kode_absen}`);
          await muatSesi();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Mengganti…');
    });
    document.getElementById('btnSimpanPresensiDiv').addEventListener('click', (e) => {
      if (!st.sesiAktif || !st.presensiBaris.length) return;
      runLoading(e.currentTarget, async () => {
        try {
          const items = st.presensiBaris.map((r) => ({ pengguna_id: Number(r.pengguna_id), status_hadir: r.status_hadir, keterangan: r.keterangan || null }));
          await h.api(`/api/ketua/sesi/${st.sesiAktif.sesi_id}/presensi`, { method: 'PUT', body: JSON.stringify({ items }) });
          notif('Koreksi presensi tersimpan.');
          await bukaLembarPresensi(st.sesiAktif.sesi_id);
          await muatAbsensiSaya();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menyimpan…');
    });

    // Absensi saya
    document.getElementById('btnSegarkanSaya').addEventListener('click', (e) => {
      runLoading(e.currentTarget, async () => {
        try {
          await muatAbsensiSaya();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menyegarkan…');
    });
    document.getElementById('wadahSesiSaya').addEventListener('submit', async (ev) => {
      const form = ev.target.closest('.form-absen-saya');
      if (!form) return;
      ev.preventDefault();
      const input = form.querySelector('input[name="kode"]');
      const btn = form.querySelector('button[type="submit"]');
      const sesiId = Number(form.dataset.sesiId);
      const kode = input.value.trim().toUpperCase();
      await runLoading(btn, async () => {
        try {
          const r = await h.api('/api/anggota/absen', { method: 'POST', body: JSON.stringify({ sesi_id: sesiId, kode }) });
          notif(r.pesan || 'Kehadiran tercatat.');
          await muatAbsensiSaya();
          const card = document.querySelector(`#wadahSesiSaya [data-card-sesi="${sesiId}"]`);
          flash(card);
        } catch (err) {
          notif(err.message, 'danger');
          shake(input);
          input.focus();
          input.select();
        }
      }, 'Mengirim…');
    });
  }

  async function init() {
    h.pasangLogoutDanPassword();
    ikatEvent();
    try {
      const ref = await h.api('/api/ketua/referensi');
      st.ref = ref;
      document.getElementById('subBrandKetua').textContent = `Panel Ketua Divisi ${ref.divisi}`;
      document.getElementById('infoKetua').textContent = `${ref.user.nama_lengkap} (${ref.user.nim})`;
      document.getElementById('judulDivisi').textContent = `Acara & Absensi Divisi ${ref.divisi}`;
      document.getElementById('acaraDivSkala').innerHTML = ref.skala.map((s) => `<option value="${h.esc(s)}">${h.esc(s)}</option>`).join('');
      document.getElementById('panitiaSieDiv').innerHTML = ref.sie.map((s) => `<option value="${s.sie_id}">${h.esc(s.nama_sie)}</option>`).join('');
      document.getElementById('panitiaJabatanDiv').innerHTML = ref.jabatan.map((j) => `<option value="${j.jabatan_id}">${h.esc(j.nama_jabatan)}</option>`).join('');
      await Promise.allSettled([muatAcara(), muatAbsensiSaya()]);
    } catch (err) {
      notif(err.message, 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
