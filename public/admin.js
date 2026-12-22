// Logika antarmuka Panel Admin: Dasbor DW, Acara & Absensi Sesi, Anggota HIMA, dan Aturan Klasifikasi.
(() => {
  'use strict';
  const h = window.hima;

  const st = {
    ref: null,
    dwKegiatanSemua: [],
    chartSie: null,
    chartTren: null,
    anggotaSemua: [],
    acaraList: [],
    acaraAktif: null,
    sesiList: [],
    sesiAktif: null,
    presensiBaris: [],
    modalAcara: null,
    kpiStaggered: false,
    lastAcaraListKey: '',
  };

  const notif = (pesan, tipe = 'success') => h.tampilkanNotif('notifAdmin', pesan, tipe);
  const runLoading = (btn, fn, text = 'Menyimpan…') =>
    (btn && typeof h.withLoading === 'function') ? h.withLoading(btn, fn, text) : fn();
  const animNum = (el, val, fmt) => {
    if (!el) return;
    if (typeof h.animateNumber === 'function') h.animateNumber(el, val, fmt);
    else el.textContent = fmt ? fmt(val) : String(val ?? '–');
  };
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
  const skeletonListHtml = (count = 3) => Array.from({ length: count }, (_, i) => `
    <div class="list-group-item px-2 py-2">
      <div class="skeleton-line mb-2" style="height:12px;width:${42 + (i % 2) * 10}%"></div>
      <div class="skeleton-line mb-1" style="height:15px;width:${78 + (i % 3) * 6}%"></div>
      <div class="skeleton-line" style="height:11px;width:${58 + (i % 2) * 8}%"></div>
    </div>`).join('');

  // ==================== 1. DASBOR EKSEKUTIF ====================
  function isiFilterKegiatan(periode) {
    const sel = document.getElementById('filterKegiatan');
    const lama = sel.value;
    const list = periode
      ? st.dwKegiatanSemua.filter((k) => String(k.tahun_kepengurusan) === String(periode))
      : st.dwKegiatanSemua;
    sel.innerHTML = '<option value="">Semua Kegiatan</option>' + list.map((k) =>
      `<option value="${h.esc(k.kegiatan_key)}">${h.esc(k.nama_kegiatan)}${periode ? '' : ` (${h.esc(k.tahun_kepengurusan)})`}</option>`
    ).join('');
    sel.value = list.some((k) => String(k.kegiatan_key) === String(lama)) ? lama : '';
  }

  function qsFilter() {
    const d = document.getElementById('filterDivisiDw').value;
    const p = document.getElementById('filterPeriode').value;
    const k = document.getElementById('filterKegiatan').value;
    const sp = new URLSearchParams();
    if (d) sp.set('divisi', d);
    if (p) sp.set('periode', p);
    if (k) sp.set('kegiatan', k);
    return sp.toString() ? `?${sp.toString()}` : '';
  }

  async function muatFilterDw() {
    const data = await h.api('/api/admin/dashboard/filter');
    const selP = document.getElementById('filterPeriode');
    const lamaP = selP.value;
    st.dwKegiatanSemua = data.kegiatan || [];
    selP.innerHTML = '<option value="">Semua Periode</option>' +
      (data.periode || []).map((p) => `<option value="${h.esc(p)}">${h.esc(p)}</option>`).join('');
    selP.value = (data.periode || []).includes(lamaP) ? lamaP : '';
    isiFilterKegiatan(selP.value);
  }

  async function muatDasbor() {
    const qs = qsFilter();
    const [ring, sie, tren, keg, ang] = await Promise.all([
      h.api(`/api/admin/dashboard/ringkasan${qs}`),
      h.api(`/api/admin/dashboard/sie${qs}`),
      h.api('/api/admin/dashboard/tren'),
      h.api(`/api/admin/dashboard/kegiatan${qs}`),
      h.api(`/api/admin/dashboard/anggota${qs}`),
    ]);

    const total = Number(ring.total_penilaian) || 0;
    const sb = Number(ring.sangat_baik) || 0;
    const ck = Number(ring.cukup) || 0;
    const pp = Number(ring.perlu_pembinaan) || 0;
    const dinilai = sb + ck + pp;

    const elTotal = document.getElementById('kpiTotal');
    const elRapat = document.getElementById('kpiRapat');
    const elSkor = document.getElementById('kpiSkor');
    const elSB = document.getElementById('kpiSB');

    animNum(elTotal, total, h.fmtBulat);
    document.getElementById('kpiTotalSub').textContent = `${h.fmtBulat(ring.jumlah_kegiatan)} kegiatan • ${h.fmtBulat(ring.jumlah_anggota)} anggota`;

    if (ring.rata_kehadiran_rapat !== null && ring.rata_kehadiran_rapat !== undefined && ring.rata_kehadiran_rapat !== '') {
      animNum(elRapat, Number(ring.rata_kehadiran_rapat), (v) => h.fmtPersen(v, 1));
    } else {
      elRapat.textContent = '–';
    }
    document.getElementById('kpiRapatSub').textContent = `Kehadiran hari-H rata-rata ${h.fmtPersen(ring.rata_kehadiran_hari_h, 1)}`;

    if (ring.rata_skor !== null && ring.rata_skor !== undefined && ring.rata_skor !== '') {
      animNum(elSkor, Number(ring.rata_skor), (v) => h.fmtAngka(v, 1));
    } else {
      elSkor.textContent = '–';
    }
    document.getElementById('kpiSkorSub').textContent = ring.belum_dinilai ? `${h.fmtBulat(ring.belum_dinilai)} penugasan belum ada sesi tertutup` : 'Seluruh penugasan telah dinilai';

    if (dinilai) {
      animNum(elSB, (sb / dinilai) * 100, (v) => h.fmtPersen(v, 1));
    } else {
      elSB.textContent = '–';
    }
    document.getElementById('kpiSBSub').textContent = `Sangat Baik: ${h.fmtBulat(sb)} • Cukup: ${h.fmtBulat(ck)} • Pembinaan: ${h.fmtBulat(pp)}`;

    if (!st.kpiStaggered) {
      st.kpiStaggered = true;
      stagger(document.getElementById('rowKpiAdmin'), ':scope > *');
    }

    renderChartSie(sie || []);
    renderChartTren(tren || []);

    const tbK = document.getElementById('tabelDwKegiatan');
    tbK.innerHTML = keg.length ? keg.map((r) => `
      <tr>
        <td class="fw-medium">${h.esc(r.nama_kegiatan)} ${r.divisi ? `<span class="badge bg-primary-subtle text-primary ms-1">Div. ${h.esc(r.divisi)}</span>` : '<span class="badge bg-light text-secondary border ms-1">Umum</span>'}</td>
        <td>${h.esc(r.tahun_kepengurusan)}</td>
        <td class="text-end">${h.fmtBulat(r.jumlah_panitia)}</td>
        <td class="text-end">${h.fmtBulat(r.sesi_rapat)} / ${h.fmtBulat(r.sesi_hari_h)}</td>
        <td class="text-end">${h.fmtPersen(r.rata_kehadiran_rapat, 1)}</td>
        <td class="text-end">${h.fmtPersen(r.rata_kehadiran_hari_h, 1)}</td>
        <td class="text-end fw-semibold">${h.fmtAngka(r.rata_skor, 1)}</td>
        <td class="text-end text-success fw-semibold">${h.fmtPersen(r.persen_sangat_baik, 1)}</td>
        <td class="text-end text-danger fw-semibold">${h.fmtPersen(r.persen_perlu_pembinaan, 1)}</td>
      </tr>`).join('') : '<tr><td colspan="9" class="text-center text-muted py-3">Belum ada data kegiatan pada filter ini.</td></tr>';

    const tbA = document.getElementById('tabelDwAnggota');
    tbA.innerHTML = ang.length ? ang.map((r, i) => `
      <tr>
        <td class="text-muted">${i + 1}</td>
        <td class="font-monospace">${h.esc(r.nim)}</td>
        <td class="fw-medium">${h.esc(r.nama_lengkap)}</td>
        <td>${h.esc(r.bidang_hima || '-')}</td>
        <td class="text-end">${h.fmtBulat(r.jumlah_kepanitiaan)}</td>
        <td class="text-end">${h.fmtPersen(r.rata_kehadiran_rapat, 1)}</td>
        <td class="text-end">${h.fmtPersen(r.rata_kehadiran_hari_h, 1)}</td>
        <td class="text-end fw-bold">${h.fmtAngka(r.rata_skor, 1)}</td>
        <td>${h.badgeKelas(r.kelas_kinerja)} <span class="text-muted" style="font-size:.76rem">${h.esc(h.teksKelasLengkap(r.kelas_kinerja).split('—')[1] || '')}</span></td>
      </tr>`).join('') : '<tr><td colspan="9" class="text-center text-muted py-3">Belum ada anggota dengan sesi absensi tertutup.</td></tr>';
  }

  function renderChartSie(rows) {
    if (st.chartSie) st.chartSie.destroy();
    st.chartSie = new Chart(document.getElementById('chartSie'), {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.nama_sie),
        datasets: [
          { label: 'Sangat Baik', data: rows.map((r) => Number(r.sangat_baik) || 0), backgroundColor: '#198754', borderRadius: 4 },
          { label: 'Cukup', data: rows.map((r) => Number(r.cukup) || 0), backgroundColor: '#f0ad4e', borderRadius: 4 },
          { label: 'Perlu Pembinaan', data: rows.map((r) => Number(r.perlu_pembinaan) || 0), backgroundColor: '#dc3545', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 520, easing: 'easeOutQuart' },
        plugins: { legend: { position: 'bottom' } },
        scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
      },
    });
  }

  function renderChartTren(rows) {
    if (st.chartTren) st.chartTren.destroy();
    st.chartTren = new Chart(document.getElementById('chartTren'), {
      type: 'bar',
      data: {
        labels: rows.map((r) => r.tahun_kepengurusan),
        datasets: [
          { label: 'Kehadiran Rapat (%)', data: rows.map((r) => Number(r.rata_kehadiran_rapat) || 0), backgroundColor: '#3b82f6', borderRadius: 4 },
          { label: 'Kehadiran Hari-H (%)', data: rows.map((r) => Number(r.rata_kehadiran_hari_h) || 0), backgroundColor: '#198754', borderRadius: 4 },
          { label: 'Skor Kinerja', data: rows.map((r) => Number(r.rata_skor) || 0), backgroundColor: '#1f3c88', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 520, easing: 'easeOutQuart' },
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true, max: 100 } },
      },
    });
  }

  // ==================== 2. ACARA, PANITIA & ABSENSI ====================
  async function muatAcara(pilihId = null) {
    const box = document.getElementById('daftarAcara');
    const fDiv = document.getElementById('filterDivisiAcara').value;
    const qs = fDiv ? `?divisi=${encodeURIComponent(fDiv)}` : '';
    if (!st.acaraList.length) box.innerHTML = skeletonListHtml(3);
    try {
      st.acaraList = await h.api(`/api/admin/kegiatan${qs}`);
    } catch (err) {
      box.innerHTML = `<div class="text-danger py-3 text-center small">${h.esc(err.message)}</div>`;
      throw err;
    }
    document.getElementById('badgeJmlAcara').textContent = h.fmtBulat(st.acaraList.length);
    if (!st.acaraList.length) {
      st.lastAcaraListKey = '';
      box.innerHTML = '<div class="text-muted py-3 text-center">Belum ada acara pada lingkup ini. Klik <b>+ Buat Acara Baru</b>.</div>';
      st.acaraAktif = null;
      document.getElementById('placeholderAcara').classList.remove('d-none');
      document.getElementById('panelDetailAcara').classList.add('d-none');
      return;
    }

    const targetId = pilihId || (st.acaraAktif && st.acaraAktif.kegiatan_id) || st.acaraList[0].kegiatan_id;
    st.acaraAktif = st.acaraList.find((a) => Number(a.kegiatan_id) === Number(targetId)) || st.acaraList[0];

    box.innerHTML = st.acaraList.map((a) => {
      const aktif = Number(a.kegiatan_id) === Number(st.acaraAktif.kegiatan_id);
      const live = Number(a.sesi_dibuka) > 0 ? liveBadge('Absen Dibuka') : '';
      const badgeLingkup = a.divisi
        ? `<span class="badge bg-primary ms-1">Div. ${h.esc(a.divisi)}</span>`
        : '<span class="badge bg-light text-dark border ms-1">Umum</span>';
      return `
        <div class="list-group-item item-pilih px-2 py-2 ${aktif ? 'active' : ''}" data-pilih-acara="${h.esc(a.kegiatan_id)}">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <span class="badge bg-secondary">${h.esc(a.kode_kegiatan)}</span>${badgeLingkup}${live}
              <div class="fw-semibold mt-1">${h.esc(a.nama_kegiatan)}</div>
              <div class="text-muted" style="font-size:.76rem">${h.esc(a.tanggal_acara)} • ${h.fmtBulat(a.jumlah_panitia)} panitia • ${h.fmtBulat(a.jumlah_sesi)} sesi</div>
            </div>
          </div>
        </div>`;
    }).join('');

    const listKey = `${fDiv}:${st.acaraList.map((a) => a.kegiatan_id).join(',')}`;
    if (listKey !== st.lastAcaraListKey) {
      st.lastAcaraListKey = listKey;
      stagger(box, ':scope > .item-pilih');
    }

    await tampilkanDetailAcara();
  }

  async function tampilkanDetailAcara() {
    const a = st.acaraAktif;
    if (!a) return;
    document.getElementById('placeholderAcara').classList.add('d-none');
    const panel = document.getElementById('panelDetailAcara');
    panel.classList.remove('d-none');
    triggerPanelEnter(panel);
    document.getElementById('detKode').textContent = a.kode_kegiatan;
    document.getElementById('detLingkup').textContent = a.divisi ? `Divisi ${a.divisi}` : 'Acara HIMA (Umum)';
    document.getElementById('detSkala').textContent = a.skala_acara;
    document.getElementById('detNama').textContent = a.nama_kegiatan;
    document.getElementById('detMeta').textContent = `${a.tanggal_acara}${a.lokasi ? ` • ${a.lokasi}` : ''}${a.pembuat ? ` • Dibuat oleh ${a.pembuat}` : ''}`;
    document.getElementById('btnTambahSemuaDivisi').classList.toggle('d-none', !a.divisi);

    st.sesiAktif = null;
    document.getElementById('cardLembarPresensi').classList.add('d-none');
    await Promise.all([muatSesiAcara(), muatPanitiaAcara()]);
  }

  function sinkronOpsiTargetAcara() {
    const isNew = !document.getElementById('acaraId').value;
    const hasDiv = Boolean(document.getElementById('acaraDivisi').value);
    document.getElementById('grupOtomatisAdmin').classList.toggle('d-none', !isNew);
    const sel = document.getElementById('acaraTargetPeserta');
    const optDiv = sel.querySelector('option[value="divisi"]');
    if (optDiv) optDiv.disabled = !hasDiv;
    if (!hasDiv && sel.value === 'divisi') sel.value = 'semua';
  }

  function bukaModalAcara(edit = false) {
    document.getElementById('formAcara').reset();
    if (edit && st.acaraAktif) {
      const a = st.acaraAktif;
      document.getElementById('judulModalAcara').textContent = `Edit Acara (${a.kode_kegiatan})`;
      document.getElementById('acaraId').value = a.kegiatan_id;
      document.getElementById('acaraKode').value = a.kode_kegiatan;
      document.getElementById('acaraSkala').value = a.skala_acara;
      document.getElementById('acaraNama').value = a.nama_kegiatan;
      document.getElementById('acaraTanggal').value = a.tanggal_acara;
      document.getElementById('acaraLokasi').value = a.lokasi || '';
      document.getElementById('acaraDivisi').value = a.divisi || '';
      document.getElementById('grupOtomatisAdmin').classList.add('d-none');
    } else {
      document.getElementById('judulModalAcara').textContent = 'Buat Acara Baru';
      document.getElementById('acaraId').value = '';
      document.getElementById('acaraTanggal').value = new Date().toISOString().slice(0, 10);
      const fDiv = document.getElementById('filterDivisiAcara').value;
      document.getElementById('acaraDivisi').value = (fDiv && fDiv !== '__UMUM__') ? fDiv : '';
      document.getElementById('acaraTargetPeserta').value = 'semua';
      sinkronOpsiTargetAcara();
    }
    st.modalAcara.show();
  }

  async function tambahSemuaAnggotaHimaAdmin(btn) {
    if (!st.acaraAktif) return;
    const kegiatanId = st.acaraAktif.kegiatan_id;
    const sesiAktifId = st.sesiAktif ? st.sesiAktif.sesi_id : null;
    await runLoading(btn, async () => {
      try {
        const r = await h.api(`/api/admin/kegiatan/${kegiatanId}/panitia-semua`, { method: 'POST' });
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
          if (jml > 0) flash(document.getElementById('cardLembarPresensi'));
        } else if (jml > 0) {
          flash(document.getElementById('badgeJmlPanitia'));
        }
        await segarkanDasbor();
      } catch (err) { notif(err.message, 'danger'); }
    }, 'Menambahkan…');
  }

  async function simpanAcara(ev) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const btn = ev.submitter || form.querySelector('button[type="submit"]');
    const id = document.getElementById('acaraId').value;
    const divVal = document.getElementById('acaraDivisi').value;
    const body = {
      kode_kegiatan: document.getElementById('acaraKode').value.trim(),
      skala_acara: document.getElementById('acaraSkala').value,
      nama_kegiatan: document.getElementById('acaraNama').value.trim(),
      tanggal_acara: document.getElementById('acaraTanggal').value,
      lokasi: document.getElementById('acaraLokasi').value.trim(),
      divisi: divVal || null,
      target_peserta: document.getElementById('acaraTargetPeserta').value,
    };
    await runLoading(btn, async () => {
      try {
        const res = await h.api(id ? `/api/admin/kegiatan/${id}` : '/api/admin/kegiatan', {
          method: id ? 'PUT' : 'POST',
          body: JSON.stringify(body),
        });
        st.modalAcara.hide();
        notif(id ? 'Acara berhasil diperbarui.' : 'Acara baru berhasil dibuat.');
        await Promise.all([muatAcara(id || res.kegiatan_id), muatKetuaDivisi(), segarkanDasbor()]);
      } catch (err) {
        notif(err.message, 'danger');
        shake(form);
      }
    }, 'Menyimpan…');
  }

  async function muatPanitiaAcara() {
    if (!st.acaraAktif) return;
    const rows = await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}/panitia`);
    document.getElementById('badgeJmlPanitia').textContent = h.fmtBulat(rows.length);

    // Opsi anggota yang belum menjadi panitia acara ini
    const sudah = new Set(rows.map((r) => Number(r.pengguna_id)));
    const kandidat = st.anggotaSemua.filter((a) => !sudah.has(Number(a.pengguna_id)));
    document.getElementById('panitiaAnggota').innerHTML = kandidat.length
      ? kandidat.map((a) => `<option value="${h.esc(a.pengguna_id)}">${h.esc(a.nim)} — ${h.esc(a.nama_lengkap)} (${h.esc(a.bidang_hima || '-')})</option>`).join('')
      : '<option disabled>Semua anggota sudah terdaftar di acara ini</option>';

    const tb = document.getElementById('tabelPanitia');
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-3">Belum ada panitia terdaftar. Tambahkan dari formulir di atas.</td></tr>';
      return;
    }
    const opsiSie = (cur) => (st.ref.sie || []).map((s) => `<option value="${s.sie_id}" ${Number(s.sie_id) === Number(cur) ? 'selected' : ''}>${h.esc(s.nama_sie)}</option>`).join('');
    const opsiJab = (cur) => (st.ref.jabatan || []).map((j) => `<option value="${j.jabatan_id}" ${Number(j.jabatan_id) === Number(cur) ? 'selected' : ''}>${h.esc(j.nama_jabatan)}</option>`).join('');

    tb.innerHTML = rows.map((r) => `
      <tr data-panitia-id="${h.esc(r.panitia_id)}">
        <td class="font-monospace">${h.esc(r.nim)}</td>
        <td class="fw-medium">${h.esc(r.nama_lengkap)}</td>
        <td><select class="form-select form-select-sm py-0 ubah-panitia" data-field="sie">${opsiSie(r.sie_id)}</select></td>
        <td><select class="form-select form-select-sm py-0 ubah-panitia" data-field="jabatan">${opsiJab(r.jabatan_id)}</select></td>
        <td class="text-end"><button type="button" class="btn btn-sm btn-outline-danger py-0" data-hapus-panitia="${h.esc(r.panitia_id)}">Hapus</button></td>
      </tr>`).join('');
  }

  async function muatSesiAcara() {
    if (!st.acaraAktif) return;
    st.sesiList = await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}/sesi`);
    const tb = document.getElementById('tabelSesi');
    if (!st.sesiList.length) {
      tb.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada sesi absensi untuk acara ini.</td></tr>';
      return;
    }
    tb.innerHTML = st.sesiList.map((s) => {
      const badgeSt = s.status === 'Dibuka'
        ? '<span class="badge bg-success"><span class="live-dot" aria-hidden="true"></span>Dibuka</span>'
        : `<span class="badge ${s.status === 'Ditutup' ? 'bg-secondary' : 'bg-warning text-dark'}">${h.esc(s.status)}</span>`;
      const badgeJn = s.jenis_sesi === 'Hari-H' ? 'bg-primary' : 'bg-light text-dark border';
      const btnStatus = s.status === 'Dibuka'
        ? `<button type="button" class="btn btn-sm btn-warning py-0 me-1" data-status-sesi="${h.esc(s.sesi_id)}" data-target="Ditutup">Tutup</button>`
        : `<button type="button" class="btn btn-sm btn-success py-0 me-1" data-status-sesi="${h.esc(s.sesi_id)}" data-target="Dibuka">Buka</button>`;
      return `
        <tr class="${st.sesiAktif && Number(st.sesiAktif.sesi_id) === Number(s.sesi_id) ? 'table-primary' : ''}">
          <td>
            <div class="fw-semibold">${h.esc(s.nama_sesi)}</div>
            <span class="badge ${badgeJn}" style="font-size:.7rem">${h.esc(s.jenis_sesi)}</span>
          </td>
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
    const data = await h.api(`/api/admin/sesi/${sesiId}/presensi`);
    st.sesiAktif = data.sesi;
    st.presensiBaris = (data.daftar || []).map((r) => ({
      ...r,
      status_hadir: r.status_hadir || '',
      keterangan: r.keterangan || '',
    }));

    const card = document.getElementById('cardLembarPresensi');
    card.classList.remove('d-none');
    triggerPanelEnter(card);
    document.getElementById('judulLembarSesi').textContent = `${data.sesi.nama_sesi} (${data.sesi.jenis_sesi} — ${data.sesi.status})`;
    document.getElementById('subLembarSesi').textContent = `${data.sesi.nama_kegiatan} • Tanggal ${data.sesi.tanggal_sesi}`;
    document.getElementById('kotakKodeAbsen').textContent = data.sesi.kode_absen;

    renderLembarPresensi();
    await muatSesiAcara();
  }

  function renderLembarPresensi() {
    const tb = document.getElementById('tabelLembarPresensi');
    if (!st.presensiBaris.length) {
      tb.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">Belum ada panitia pada acara ini. Tambahkan di sub-tab Susunan Panitia.</td></tr>';
      return;
    }
    tb.innerHTML = st.presensiBaris.map((r, idx) => {
      const radio = (val, label, cls) => `
        <input type="radio" class="btn-check" name="pr_${idx}" id="pr_${idx}_${val || 'kosong'}" value="${val}"
          data-pr-idx="${idx}" ${r.status_hadir === val ? 'checked' : ''}>
        <label class="btn btn-sm ${cls} py-0 px-2" for="pr_${idx}_${val || 'kosong'}">${label}</label>`;
      return `
        <tr>
          <td class="font-monospace">${h.esc(r.nim)}</td>
          <td class="fw-medium">${h.esc(r.nama_lengkap)}</td>
          <td>${h.esc(r.nama_sie)}</td>
          <td class="text-muted">${h.esc(r.sumber ? `${r.sumber}${r.jam ? ` (${r.jam})` : ''}` : 'Belum')}</td>
          <td class="text-center text-nowrap">
            <div class="btn-group" role="group">
              ${radio('Hadir', 'Hadir', 'btn-outline-success')}
              ${radio('Izin', 'Izin', 'btn-outline-warning')}
              ${radio('Alpa', 'Alpa', 'btn-outline-danger')}
              ${radio('', 'Kosong', 'btn-outline-secondary')}
            </div>
          </td>
          <td><input type="text" class="form-control form-control-sm py-0" data-ket-idx="${idx}" value="${h.esc(r.keterangan)}" maxlength="150" placeholder="Keterangan…"></td>
        </tr>`;
    }).join('');
  }

  // ==================== 2B. KETUA DIVISI ====================
  async function muatKetuaDivisi() {
    const rows = await h.api('/api/admin/ketua-divisi');
    const tb = document.getElementById('tabelKetuaDivisi');
    tb.innerHTML = rows.map((r) => {
      const ketuaNow = r.ketua
        ? `<div class="fw-semibold">${h.esc(r.ketua.nama_lengkap)}</div><div class="text-muted font-monospace" style="font-size:.76rem">${h.esc(r.ketua.nim)}</div>`
        : '<span class="text-muted fst-italic">Belum ditetapkan</span>';
      const opsi = ['<option value="">— Kosongkan Ketua —</option>']
        .concat((r.kandidat || []).map((k) =>
          `<option value="${h.esc(k.pengguna_id)}" ${r.ketua && Number(r.ketua.pengguna_id) === Number(k.pengguna_id) ? 'selected' : ''}>${h.esc(k.nim)} — ${h.esc(k.nama_lengkap)}</option>`
        )).join('');
      const badgeLive = r.sesi_dibuka > 0 ? liveBadge(`${h.fmtBulat(r.sesi_dibuka)} dibuka`) : '';
      return `
        <tr>
          <td class="fw-semibold">${h.esc(r.divisi)}</td>
          <td>${ketuaNow}</td>
          <td class="text-center">${h.fmtBulat(r.jumlah_anggota)}</td>
          <td class="text-center">${h.fmtBulat(r.jumlah_acara)}${badgeLive}</td>
          <td><select class="form-select form-select-sm" data-select-ketua="${h.esc(r.divisi)}">${opsi}</select></td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-sm btn-hima py-0 me-1" data-simpan-ketua="${h.esc(r.divisi)}">Simpan</button>
            <button type="button" class="btn btn-sm btn-outline-primary py-0" data-lihat-acara-div="${h.esc(r.divisi)}">Kelola Acara</button>
          </td>
        </tr>`;
    }).join('');
    stagger(tb, ':scope > tr');
  }

  // ==================== 3. ANGGOTA HIMA ====================
  async function muatAnggota(q = '') {
    const rows = await h.api(`/api/admin/anggota${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    if (!q) st.anggotaSemua = rows;
    document.getElementById('badgeJmlAnggota').textContent = h.fmtBulat(rows.length);
    const tb = document.getElementById('tabelAnggota');
    tb.innerHTML = rows.length ? rows.map((a) => `
      <tr>
        <td class="font-monospace">${h.esc(a.nim)}</td>
        <td class="fw-medium">${h.esc(a.nama_lengkap)} ${a.peran === 'ketua_divisi' ? '<span class="badge bg-primary ms-1">Ketua Divisi</span>' : ''}</td>
        <td class="text-center">${h.esc(a.angkatan || '-')}</td>
        <td>${h.esc(a.bidang_hima || '-')}</td>
        <td class="text-center">${a.aktif ? '<span class="badge bg-success">Aktif</span>' : '<span class="badge bg-secondary">Nonaktif</span>'}</td>
        <td class="text-end">${h.fmtBulat(a.jumlah_kepanitiaan)}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary py-0 me-1" data-edit-anggota="${h.esc(a.pengguna_id)}">Edit</button>
          <button type="button" class="btn btn-sm btn-outline-warning py-0 me-1" data-reset-pw="${h.esc(a.pengguna_id)}" title="Reset password jadi NIM">Reset PW</button>
          <button type="button" class="btn btn-sm btn-outline-danger py-0" data-hapus-anggota="${h.esc(a.pengguna_id)}">Hapus</button>
        </td>
      </tr>`).join('') : '<tr><td colspan="7" class="text-center text-muted py-3">Tidak ada anggota ditemukan.</td></tr>';
    if (!q && st.acaraAktif) await muatPanitiaAcara();
  }

  function resetFormAnggota() {
    document.getElementById('formAnggota').reset();
    document.getElementById('anggotaId').value = '';
    document.getElementById('anggotaAngkatan').value = '2025';
    document.getElementById('anggotaAktif').checked = true;
    document.getElementById('judulFormAnggota').textContent = 'Tambah Anggota HIMA';
    document.getElementById('btnSimpanAnggota').textContent = 'Simpan Anggota';
    document.getElementById('btnBatalAnggota').classList.add('d-none');
    document.getElementById('grupPasswordAwal').classList.remove('d-none');
    document.getElementById('grupAktifAnggota').classList.add('d-none');
  }

  // ==================== 4. ATURAN KLASIFIKASI ====================
  async function muatPengaturan() {
    const p = await h.api('/api/admin/pengaturan');
    document.getElementById('setBobotRapat').value = p.bobot_rapat;
    document.getElementById('setBobotHariH').value = p.bobot_hari_h;
    document.getElementById('setNilaiIzin').value = p.nilai_izin;
    document.getElementById('setAmbangSB').value = p.ambang_sangat_baik;
    document.getElementById('setAmbangCukup').value = p.ambang_cukup;
    renderPratinjauAturan(p);
  }

  function renderPratinjauAturan(p) {
    document.getElementById('pratinjauAturan').innerHTML = `
      <div class="label-kinerja sangat-baik">Skor ≥ ${h.esc(p.ambang_sangat_baik)}% — ${h.esc(h.teksKelasLengkap('Sangat Baik'))}</div>
      <div class="label-kinerja cukup">Skor ${h.esc(p.ambang_cukup)}% – ${h.esc(Number(p.ambang_sangat_baik) - 0.01)}% — ${h.esc(h.teksKelasLengkap('Cukup'))}</div>
      <div class="label-kinerja perlu-pembinaan">Skor &lt; ${h.esc(p.ambang_cukup)}% — ${h.esc(h.teksKelasLengkap('Perlu Pembinaan'))}</div>`;
  }

  async function segarkanDasbor() {
    await muatFilterDw();
    await muatDasbor();
  }

  // ==================== EVENT BINDING ====================
  function ikatEvent() {
    st.modalAcara = new bootstrap.Modal(document.getElementById('modalAcara'));
    document.getElementById('sesiTanggal').value = new Date().toISOString().slice(0, 10);

    // Filter dasbor
    document.getElementById('filterDivisiDw').addEventListener('change', () => muatDasbor().catch((err) => notif(err.message, 'danger')));
    document.getElementById('filterPeriode').addEventListener('change', (e) => {
      isiFilterKegiatan(e.target.value);
      muatDasbor().catch((err) => notif(err.message, 'danger'));
    });
    document.getElementById('filterKegiatan').addEventListener('change', () => muatDasbor().catch((err) => notif(err.message, 'danger')));
    document.getElementById('btnResetFilter').addEventListener('click', () => {
      document.getElementById('filterDivisiDw').value = '';
      document.getElementById('filterPeriode').value = '';
      isiFilterKegiatan('');
      muatDasbor().catch((err) => notif(err.message, 'danger'));
    });
    document.getElementById('btnJalankanEtl').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      runLoading(btn, async () => {
        try {
          const r = await h.api('/api/admin/etl', { method: 'POST' });
          notif(`Data Warehouse diperbarui (${h.fmtBulat(r.fakta)} baris fakta).`);
          await segarkanDasbor();
          document.querySelectorAll('#rowKpiAdmin .kpi-card').forEach((el) => flash(el));
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Memperbarui…');
    });

    // Acara
    document.getElementById('filterDivisiAcara').addEventListener('change', () => {
      st.acaraAktif = null;
      st.acaraList = [];
      muatAcara().catch((err) => notif(err.message, 'danger'));
    });
    document.getElementById('acaraDivisi').addEventListener('change', sinkronOpsiTargetAcara);
    document.getElementById('btnTambahSemuaHima').addEventListener('click', (e) => {
      tambahSemuaAnggotaHimaAdmin(e.currentTarget);
    });
    document.getElementById('btnSinkronSemuaHimaAdmin').addEventListener('click', (e) => {
      tambahSemuaAnggotaHimaAdmin(e.currentTarget);
    });
    document.getElementById('btnTambahSemuaDivisi').addEventListener('click', (e) => {
      if (!st.acaraAktif) return;
      runLoading(e.currentTarget, async () => {
        try {
          const r = await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}/panitia-divisi`, { method: 'POST' });
          notif(`${r.ditambah} anggota Divisi ${r.divisi} ditambahkan.`);
          await muatAcara(st.acaraAktif.kegiatan_id);
          await segarkanDasbor();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambahkan…');
    });
    document.getElementById('tabelKetuaDivisi').addEventListener('click', async (e) => {
      const btnSave = e.target.closest('[data-simpan-ketua]');
      if (btnSave) {
        const div = btnSave.dataset.simpanKetua;
        const sel = document.querySelector(`[data-select-ketua="${CSS.escape(div)}"]`);
        await runLoading(btnSave, async () => {
          try {
            const r = await h.api(`/api/admin/ketua-divisi/${encodeURIComponent(div)}`, {
              method: 'PUT',
              body: JSON.stringify({ pengguna_id: sel.value ? Number(sel.value) : null }),
            });
            notif(r.pesan);
            await Promise.all([muatKetuaDivisi(), muatAnggota()]);
          } catch (err) { notif(err.message, 'danger'); }
        }, 'Menyimpan…');
        return;
      }
      const btnGo = e.target.closest('[data-lihat-acara-div]');
      if (btnGo) {
        document.getElementById('filterDivisiAcara').value = btnGo.dataset.lihatAcaraDiv;
        st.acaraAktif = null;
        st.acaraList = [];
        new bootstrap.Tab(document.querySelector('[data-bs-target="#tab-acara"]')).show();
        muatAcara().catch((err) => notif(err.message, 'danger'));
      }
    });
    document.getElementById('btnTambahAcara').addEventListener('click', () => bukaModalAcara(false));
    document.getElementById('btnEditAcara').addEventListener('click', () => bukaModalAcara(true));
    document.getElementById('formAcara').addEventListener('submit', simpanAcara);
    document.getElementById('btnHapusAcara').addEventListener('click', async () => {
      if (!st.acaraAktif || !confirm(`Hapus acara "${st.acaraAktif.nama_kegiatan}" beserta seluruh sesi absensi & panitianya?`)) return;
      try {
        await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}`, { method: 'DELETE' });
        notif('Acara berhasil dihapus.');
        st.acaraAktif = null;
        await muatAcara();
        await segarkanDasbor();
      } catch (err) { notif(err.message, 'danger'); }
    });
    document.getElementById('daftarAcara').addEventListener('click', (e) => {
      const item = e.target.closest('[data-pilih-acara]');
      if (item) muatAcara(Number(item.dataset.pilihAcara)).catch((err) => notif(err.message, 'danger'));
    });

    // Panitia
    document.getElementById('formTambahPanitia').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!st.acaraAktif) return;
      const sel = document.getElementById('panitiaAnggota');
      const ids = Array.from(sel.selectedOptions).map((o) => Number(o.value)).filter((n) => n > 0);
      if (!ids.length) {
        shake(sel);
        return notif('Pilih minimal satu anggota.', 'warning');
      }
      const btn = ev.submitter || ev.currentTarget.querySelector('button[type="submit"]');
      await runLoading(btn, async () => {
        try {
          const r = await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}/panitia`, {
            method: 'POST',
            body: JSON.stringify({
              pengguna_ids: ids,
              sie_id: Number(document.getElementById('panitiaSie').value),
              jabatan_id: Number(document.getElementById('panitiaJabatan').value),
            }),
          });
          notif(`${r.ditambah} panitia ditambahkan ke acara ini.`);
          await muatAcara(st.acaraAktif.kegiatan_id);
          await segarkanDasbor();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambah…');
    });
    document.getElementById('tabelPanitia').addEventListener('change', async (e) => {
      if (!e.target.classList.contains('ubah-panitia')) return;
      const tr = e.target.closest('tr');
      const pid = tr.dataset.panitiaId;
      const sieId = Number(tr.querySelector('[data-field="sie"]').value);
      const jabId = Number(tr.querySelector('[data-field="jabatan"]').value);
      try {
        await h.api(`/api/admin/panitia/${pid}`, { method: 'PUT', body: JSON.stringify({ sie_id: sieId, jabatan_id: jabId }) });
        notif('Sie/jabatan panitia diperbarui.');
        await segarkanDasbor();
      } catch (err) { notif(err.message, 'danger'); }
    });
    document.getElementById('tabelPanitia').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-hapus-panitia]');
      if (!btn || !confirm('Keluarkan anggota ini dari panitia acara?')) return;
      try {
        await h.api(`/api/admin/panitia/${btn.dataset.hapusPanitia}`, { method: 'DELETE' });
        notif('Panitia dikeluarkan dari acara.');
        await muatAcara(st.acaraAktif.kegiatan_id);
        await segarkanDasbor();
      } catch (err) { notif(err.message, 'danger'); }
    });

    // Sesi Absensi
    document.getElementById('formSesi').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!st.acaraAktif) return;
      const btn = ev.submitter || ev.currentTarget.querySelector('button[type="submit"]');
      await runLoading(btn, async () => {
        try {
          const r = await h.api(`/api/admin/kegiatan/${st.acaraAktif.kegiatan_id}/sesi`, {
            method: 'POST',
            body: JSON.stringify({
              nama_sesi: document.getElementById('sesiNama').value.trim(),
              jenis_sesi: document.getElementById('sesiJenis').value,
              tanggal_sesi: document.getElementById('sesiTanggal').value,
              langsung_buka: document.getElementById('sesiLangsungBuka').checked,
            }),
          });
          document.getElementById('sesiNama').value = '';
          notif(`Sesi dibuat dengan kode absen: ${r.kode_absen}`);
          await muatAcara(st.acaraAktif.kegiatan_id);
          await bukaLembarPresensi(r.sesi_id);
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menambah…');
    });
    document.getElementById('tabelSesi').addEventListener('click', async (e) => {
      const btnSt = e.target.closest('[data-status-sesi]');
      if (btnSt) {
        const sid = Number(btnSt.dataset.statusSesi);
        const target = btnSt.dataset.target;
        if (target === 'Ditutup' && !confirm('Tutup sesi ini? Panitia yang belum absen akan otomatis dicatat Alpa dan Data Warehouse diperbarui.')) return;
        await runLoading(btnSt, async () => {
          try {
            await h.api(`/api/admin/sesi/${sid}/status`, { method: 'PUT', body: JSON.stringify({ status: target }) });
            notif(`Status sesi diubah menjadi ${target}.`);
            await muatAcara(st.acaraAktif.kegiatan_id);
            await bukaLembarPresensi(sid);
            await segarkanDasbor();
          } catch (err) { notif(err.message, 'danger'); }
        }, target === 'Ditutup' ? 'Menutup…' : 'Membuka…');
        return;
      }
      const btnPr = e.target.closest('[data-buka-presensi]');
      if (btnPr) {
        bukaLembarPresensi(Number(btnPr.dataset.bukaPresensi)).catch((err) => notif(err.message, 'danger'));
        return;
      }
      const btnDel = e.target.closest('[data-hapus-sesi]');
      if (btnDel && confirm('Hapus sesi absensi ini beserta seluruh catatan presensinya?')) {
        try {
          await h.api(`/api/admin/sesi/${btnDel.dataset.hapusSesi}`, { method: 'DELETE' });
          notif('Sesi absensi dihapus.');
          await muatAcara(st.acaraAktif.kegiatan_id);
          await segarkanDasbor();
        } catch (err) { notif(err.message, 'danger'); }
      }
    });

    // Lembar Presensi
    document.getElementById('tabelLembarPresensi').addEventListener('change', (e) => {
      if (e.target.dataset.prIdx != null) st.presensiBaris[Number(e.target.dataset.prIdx)].status_hadir = e.target.value;
    });
    document.getElementById('tabelLembarPresensi').addEventListener('input', (e) => {
      if (e.target.dataset.ketIdx != null) st.presensiBaris[Number(e.target.dataset.ketIdx)].keterangan = e.target.value;
    });
    document.getElementById('btnSalinKode').addEventListener('click', async () => {
      if (!st.sesiAktif) return;
      flash(document.getElementById('kotakKodeAbsen'));
      try {
        await navigator.clipboard.writeText(st.sesiAktif.kode_absen);
        notif(`Kode absen "${st.sesiAktif.kode_absen}" disalin ke clipboard.`, 'info');
      } catch { notif(`Kode absen: ${st.sesiAktif.kode_absen}`, 'info'); }
    });
    document.getElementById('btnKodeBaru').addEventListener('click', (e) => {
      if (!st.sesiAktif) return;
      runLoading(e.currentTarget, async () => {
        try {
          const r = await h.api(`/api/admin/sesi/${st.sesiAktif.sesi_id}/kode-baru`, { method: 'POST' });
          st.sesiAktif.kode_absen = r.kode_absen;
          const kotak = document.getElementById('kotakKodeAbsen');
          kotak.textContent = r.kode_absen;
          flash(kotak);
          notif(`Kode absen diperbarui menjadi: ${r.kode_absen}`);
          await muatSesiAcara();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Mengganti…');
    });
    document.getElementById('btnSimpanPresensi').addEventListener('click', (e) => {
      if (!st.sesiAktif || !st.presensiBaris.length) return;
      runLoading(e.currentTarget, async () => {
        try {
          const items = st.presensiBaris.map((r) => ({
            pengguna_id: Number(r.pengguna_id),
            status_hadir: r.status_hadir,
            keterangan: r.keterangan || null,
          }));
          await h.api(`/api/admin/sesi/${st.sesiAktif.sesi_id}/presensi`, { method: 'PUT', body: JSON.stringify({ items }) });
          notif('Koreksi presensi tersimpan & Data Warehouse diperbarui.');
          await bukaLembarPresensi(st.sesiAktif.sesi_id);
          await segarkanDasbor();
        } catch (err) { notif(err.message, 'danger'); }
      }, 'Menyimpan…');
    });

    // Anggota
    document.getElementById('formAnggota').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const form = ev.currentTarget;
      const btn = document.getElementById('btnSimpanAnggota');
      const id = document.getElementById('anggotaId').value;
      const body = {
        nim: document.getElementById('anggotaNim').value.trim(),
        nama_lengkap: document.getElementById('anggotaNama').value.trim(),
        angkatan: Number(document.getElementById('anggotaAngkatan').value),
        bidang_hima: document.getElementById('anggotaBidang').value,
        aktif: document.getElementById('anggotaAktif').checked,
      };
      if (!id) body.password = document.getElementById('anggotaPassword').value;
      let sukses = false;
      await runLoading(btn, async () => {
        try {
          await h.api(id ? `/api/admin/anggota/${id}` : '/api/admin/anggota', {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(body),
          });
          sukses = true;
          notif(id ? 'Data anggota diperbarui.' : 'Anggota baru berhasil ditambahkan.');
          document.getElementById('cariAnggota').value = '';
          await muatAnggota();
          await segarkanDasbor();
        } catch (err) {
          notif(err.message, 'danger');
          shake(form);
        }
      }, 'Menyimpan…');
      if (sukses) resetFormAnggota();
    });
    document.getElementById('btnBatalAnggota').addEventListener('click', resetFormAnggota);
    let tCari;
    document.getElementById('cariAnggota').addEventListener('input', (e) => {
      clearTimeout(tCari);
      tCari = setTimeout(() => muatAnggota(e.target.value.trim()).catch((err) => notif(err.message, 'danger')), 250);
    });
    document.getElementById('tabelAnggota').addEventListener('click', async (e) => {
      const ed = e.target.closest('[data-edit-anggota]');
      if (ed) {
        const a = st.anggotaSemua.find((x) => String(x.pengguna_id) === ed.dataset.editAnggota);
        if (!a) return;
        document.getElementById('anggotaId').value = a.pengguna_id;
        document.getElementById('anggotaNim').value = a.nim;
        document.getElementById('anggotaNama').value = a.nama_lengkap;
        document.getElementById('anggotaAngkatan').value = a.angkatan || 2025;
        document.getElementById('anggotaBidang').value = a.bidang_hima || st.ref.bidangHima[0];
        document.getElementById('anggotaAktif').checked = Boolean(a.aktif);
        document.getElementById('judulFormAnggota').textContent = `Edit Anggota (${a.nim})`;
        document.getElementById('btnSimpanAnggota').textContent = 'Perbarui Anggota';
        document.getElementById('btnBatalAnggota').classList.remove('d-none');
        document.getElementById('grupPasswordAwal').classList.add('d-none');
        document.getElementById('grupAktifAnggota').classList.remove('d-none');
        return;
      }
      const rst = e.target.closest('[data-reset-pw]');
      if (rst && confirm('Reset password anggota ini kembali menjadi NIM-nya?')) {
        try {
          const r = await h.api(`/api/admin/anggota/${rst.dataset.resetPw}/reset-password`, { method: 'POST' });
          notif(r.pesan, 'info');
        } catch (err) { notif(err.message, 'danger'); }
        return;
      }
      const del = e.target.closest('[data-hapus-anggota]');
      if (del && confirm('Hapus anggota ini?')) {
        try {
          await h.api(`/api/admin/anggota/${del.dataset.hapusAnggota}`, { method: 'DELETE' });
          notif('Anggota berhasil dihapus.');
          await muatAnggota();
          await segarkanDasbor();
        } catch (err) { notif(err.message, 'danger'); }
      }
    });

    // Pengaturan aturan klasifikasi
    document.getElementById('formPengaturan').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const form = ev.currentTarget;
      const btn = document.getElementById('btnSimpanPengaturan');
      const body = {
        bobot_rapat: Number(document.getElementById('setBobotRapat').value),
        bobot_hari_h: Number(document.getElementById('setBobotHariH').value),
        nilai_izin: Number(document.getElementById('setNilaiIzin').value),
        ambang_sangat_baik: Number(document.getElementById('setAmbangSB').value),
        ambang_cukup: Number(document.getElementById('setAmbangCukup').value),
      };
      await runLoading(btn, async () => {
        try {
          await h.api('/api/admin/pengaturan', { method: 'PUT', body: JSON.stringify(body) });
          renderPratinjauAturan(body);
          flash(document.getElementById('pratinjauAturan'));
          notif('Aturan klasifikasi disimpan dan seluruh Data Warehouse telah dihitung ulang.');
          await segarkanDasbor();
        } catch (err) {
          notif(err.message, 'danger');
          shake(form);
        }
      }, 'Menyimpan…');
    });

    document.querySelectorAll('[data-bs-toggle="tab"]').forEach((t) => {
      t.addEventListener('shown.bs.tab', (ev) => {
        if (st.chartSie) st.chartSie.resize();
        if (st.chartTren) st.chartTren.resize();
        if (ev.target.dataset.bsTarget === '#tab-acara' && !st.acaraList.length) {
          muatAcara().catch((err) => notif(err.message, 'danger'));
        }
        if (ev.target.dataset.bsTarget === '#tab-ketua-divisi') {
          muatKetuaDivisi().catch((err) => notif(err.message, 'danger'));
        }
      });
    });
  }

  async function init() {
    h.pasangLogoutDanPassword();
    ikatEvent();
    try {
      const [me, ref] = await Promise.all([h.api('/api/auth/me'), h.api('/api/admin/referensi')]);
      document.getElementById('infoAdmin').textContent = `${me.user.nama_lengkap} (${me.user.nim})`;
      st.ref = ref;

      document.getElementById('anggotaBidang').innerHTML = ref.bidangHima.map((b) => `<option value="${h.esc(b)}">${h.esc(b)}</option>`).join('');
      const opsiLingkup = '<option value="">Semua Lingkup</option><option value="__UMUM__">Acara HIMA (Umum)</option>' +
        ref.bidangHima.map((b) => `<option value="${h.esc(b)}">Divisi ${h.esc(b)}</option>`).join('');
      document.getElementById('filterDivisiDw').innerHTML = opsiLingkup;
      document.getElementById('filterDivisiAcara').innerHTML = opsiLingkup;
      document.getElementById('acaraDivisi').innerHTML = '<option value="">Acara HIMA (Umum)</option>' +
        ref.bidangHima.map((b) => `<option value="${h.esc(b)}">Kegiatan Divisi ${h.esc(b)}</option>`).join('');
      document.getElementById('acaraSkala').innerHTML = ref.skala.map((s) => `<option value="${h.esc(s)}">${h.esc(s)}</option>`).join('');
      document.getElementById('panitiaSie').innerHTML = ref.sie.map((s) => `<option value="${s.sie_id}">${h.esc(s.nama_sie)}</option>`).join('');
      document.getElementById('panitiaJabatan').innerHTML = ref.jabatan.map((j) => `<option value="${j.jabatan_id}">${h.esc(j.nama_jabatan)}</option>`).join('');

      const hasil = await Promise.allSettled([
        segarkanDasbor(),
        muatAnggota().then(() => muatAcara()),
        muatKetuaDivisi(),
        muatPengaturan(),
      ]);
      const gagal = hasil.find((r) => r.status === 'rejected');
      if (gagal) notif(gagal.reason?.message || 'Sebagian data gagal dimuat.', 'danger');
    } catch (err) {
      notif(err.message, 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
