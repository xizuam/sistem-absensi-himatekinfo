// Pembuat workbook Excel (.xlsx) dari Star Schema DW & catatan presensi sesi.
const ExcelJS = require('exceljs');
const { pool } = require('./db');

const STYLE = {
  font: 'Calibri',
  navy: 'FF1B365D',
  subHeader: 'FF2B4C7E',
  zebra: 'FFF8FAFC',
  border: 'FFD1D5DB',
  kelas: {
    'Sangat Baik': { fill: 'FFDCFCE7', text: 'FF166534' },
    Cukup: { fill: 'FFFEF3C7', text: 'FF92400E' },
    'Perlu Pembinaan': { fill: 'FFFEE2E2', text: 'FF991B1B' },
    'Belum Dinilai': { fill: 'FFE2E8F0', text: 'FF475569' },
    'Kegiatan Divisi': { fill: 'FFE0E7FF', text: 'FF3730A3' },
  },
  statusHadir: {
    Hadir: { fill: 'FFDCFCE7', text: 'FF166534' },
    Izin: { fill: 'FFFEF3C7', text: 'FF92400E' },
    Alpa: { fill: 'FFFEE2E2', text: 'FF991B1B' },
  },
};

const BORDER = {
  top: { style: 'thin', color: { argb: STYLE.border } },
  left: { style: 'thin', color: { argb: STYLE.border } },
  bottom: { style: 'thin', color: { argb: STYLE.border } },
  right: { style: 'thin', color: { argb: STYLE.border } },
};

function colLetter(n) {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) {
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  }
  return s;
}

function addTableSheet(wb, name, columns, rows, { freezeCols = 0, badgeCols = {} } = {}) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1, xSplit: freezeCols }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 14 }));

  const hRow = ws.getRow(1);
  hRow.height = 28;
  hRow.eachCell((cell) => {
    cell.font = { name: STYLE.font, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STYLE.navy } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDER;
  });

  rows.forEach((r, idx) => {
    const obj = {};
    for (const c of columns) obj[c.key] = c.value ? c.value(r) : r[c.key];
    const row = ws.addRow(obj);
    row.height = 20;
    columns.forEach((c, ci) => {
      const cell = row.getCell(ci + 1);
      cell.font = { name: STYLE.font, size: 10.5, color: { argb: 'FF1F2937' } };
      cell.alignment = { vertical: 'middle', horizontal: c.align || 'left' };
      cell.border = BORDER;
      if (c.numFmt) cell.numFmt = c.numFmt;
      const palette = badgeCols[c.key];
      if (palette && palette[cell.value]) {
        const st = palette[cell.value];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
        cell.font = { name: STYLE.font, size: 10.5, bold: true, color: { argb: st.text } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STYLE.zebra } };
      }
    });
  });

  ws.autoFilter = `A1:${colLetter(columns.length)}${Math.max(1, rows.length + 1)}`;
  return ws;
}

async function buatWorkbook() {
  const [[fakta], [presensi], [dimAnggota], [dimKegiatan], [dimSie], [dimJabatan], [dimPeriode]] = await Promise.all([
    pool.query(`
      SELECT f.fakta_id, a.nim, a.nama_lengkap, a.angkatan, a.bidang_hima,
             p.tahun_kepengurusan, p.semester, k.kode_kegiatan, k.nama_kegiatan, COALESCE(k.divisi, 'Acara HIMA') AS lingkup, k.tanggal_acara,
             s.nama_sie, j.nama_jabatan,
             f.total_sesi_rapat, f.hadir_rapat, f.izin_rapat, f.alpa_rapat, f.kehadiran_rapat,
             f.total_sesi_hari_h, f.hadir_hari_h, f.izin_hari_h, f.alpa_hari_h, f.kehadiran_hari_h,
             f.skor_kinerja, f.kelas_kinerja
      FROM fact_kinerja_kepanitiaan f
      JOIN dim_anggota_hima a ON a.anggota_key = f.anggota_key
      JOIN dim_kegiatan k ON k.kegiatan_key = f.kegiatan_key
      JOIN dim_sie_kepanitiaan s ON s.sie_key = f.sie_key
      JOIN dim_jabatan_panitia j ON j.jabatan_key = f.jabatan_key
      JOIN dim_periode p ON p.periode_key = f.periode_key
      ORDER BY k.tanggal_acara DESC, s.sie_key, a.nama_lengkap
    `),
    pool.query(`
      SELECT k.nama_kegiatan, COALESCE(k.divisi, 'Acara HIMA') AS lingkup, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.status AS status_sesi,
             u.nim, u.nama_lengkap, pr.status_hadir, pr.sumber, COALESCE(pr.keterangan, '') AS keterangan,
             DATE_FORMAT(pr.waktu_absen, '%Y-%m-%d %H:%i') AS waktu_absen
      FROM presensi pr
      JOIN sesi_absensi s ON s.sesi_id = pr.sesi_id
      JOIN kegiatan k ON k.kegiatan_id = s.kegiatan_id
      JOIN pengguna u ON u.pengguna_id = pr.pengguna_id
      ORDER BY s.tanggal_sesi DESC, s.sesi_id DESC, u.nama_lengkap
    `),
    pool.query('SELECT anggota_key, nim, nama_lengkap, angkatan, bidang_hima FROM dim_anggota_hima ORDER BY CAST(LEFT(nim, 2) AS UNSIGNED) ASC, CAST(RIGHT(nim, 2) AS UNSIGNED) ASC, nim ASC'),
    pool.query("SELECT kegiatan_key, kode_kegiatan, nama_kegiatan, COALESCE(divisi, 'Acara HIMA') AS lingkup, skala_acara, tanggal_acara FROM dim_kegiatan ORDER BY tanggal_acara DESC"),
    pool.query('SELECT sie_key, kode_sie, nama_sie, fokus_tugas FROM dim_sie_kepanitiaan ORDER BY sie_key'),
    pool.query('SELECT jabatan_key, nama_jabatan, level_tanggung_jawab FROM dim_jabatan_panitia ORDER BY level_tanggung_jawab DESC'),
    pool.query('SELECT periode_key, tahun_kepengurusan, semester FROM dim_periode ORDER BY tahun_kepengurusan DESC, semester'),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sistem Analitik DW HIMA';
  wb.created = new Date();

  // Sheet 1: Ringkasan
  const ws = wb.addWorksheet('Ringkasan');
  ws.mergeCells('A1:F1');
  ws.getCell('A1').value = 'RINGKASAN DATA WAREHOUSE & KLASIFIKASI KINERJA KEPANITIAAN HIMA';
  ws.getCell('A1').font = { name: STYLE.font, size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STYLE.navy } };
  ws.getCell('A1').alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 32;

  const dinilai = fakta.filter((r) => r.skor_kinerja != null);
  const avg = (k) => {
    const valid = fakta.filter((r) => r[k] != null);
    return valid.length ? valid.reduce((s, r) => s + Number(r[k]), 0) / valid.length : 0;
  };
  const headerSub = (rNum, text, endCol) => {
    ws.mergeCells(`A${rNum}:${endCol}${rNum}`);
    const c = ws.getCell(`A${rNum}`);
    c.value = text;
    c.font = { name: STYLE.font, size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STYLE.subHeader } };
    c.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    ws.getRow(rNum).height = 24;
  };
  const tableHead = (rNum, cols) => {
    const r = ws.getRow(rNum); r.height = 22;
    cols.forEach((h, i) => {
      const c = r.getCell(i + 1);
      c.value = h;
      c.font = { name: STYLE.font, size: 10.5, bold: true, color: { argb: 'FF1E293B' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      c.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'center' };
      c.border = BORDER;
    });
  };

  headerSub(3, '1. Indikator Utama', 'C');
  tableHead(4, ['Metrik', 'Nilai', 'Keterangan']);
  [
    ['Total Penilaian Kepanitiaan', fakta.length, 'baris fakta (panitia × kegiatan)', '#,##0'],
    ['Jumlah Anggota Terdaftar', dimAnggota.length, 'anggota HIMA', '#,##0'],
    ['Jumlah Kegiatan HIMA', dimKegiatan.length, 'acara kepanitiaan', '#,##0'],
    ['Rata-rata Kehadiran Rapat', Number(avg('kehadiran_rapat').toFixed(2)), '%', '0.00"%"'],
    ['Rata-rata Kehadiran Hari-H', Number(avg('kehadiran_hari_h').toFixed(2)), '%', '0.00"%"'],
    ['Rata-rata Skor Kinerja', Number(avg('skor_kinerja').toFixed(2)), 'skala 0–100', '0.00'],
    ['Total Catatan Presensi Sesi', presensi.length, 'baris hadir/izin/alpa', '#,##0'],
  ].forEach(([lbl, val, ket, fmt], idx) => {
    const r = ws.getRow(5 + idx); r.height = 20;
    [lbl, val, ket].forEach((v, i) => {
      const c = r.getCell(i + 1);
      c.value = v;
      c.font = { name: STYLE.font, size: 10.5, bold: i === 1 };
      c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'right' : 'left' };
      c.border = BORDER;
      if (i === 1) c.numFmt = fmt;
    });
  });

  headerSub(13, '2. Distribusi Kelas Kinerja (Khusus Kegiatan Umum HIMA)', 'C');
  tableHead(14, ['Kelas Kinerja', 'Jumlah', 'Proporsi']);
  ['Sangat Baik', 'Cukup', 'Perlu Pembinaan', 'Belum Dinilai', 'Kegiatan Divisi'].forEach((kls, idx) => {
    const r = ws.getRow(15 + idx); r.height = 21;
    const n = fakta.filter((x) => x.kelas_kinerja === kls).length;
    const pct = fakta.length ? n / fakta.length : 0;
    [kls, n, pct].forEach((v, i) => {
      const c = r.getCell(i + 1); c.value = v; c.border = BORDER;
      if (i === 0) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STYLE.kelas[kls].fill } };
        c.font = { name: STYLE.font, size: 10.5, bold: true, color: { argb: STYLE.kelas[kls].text } };
        c.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        c.alignment = { vertical: 'middle', horizontal: 'right' };
        c.numFmt = i === 2 ? '0.00%' : '#,##0';
      }
    });
  });
  ws.columns = [{ width: 32 }, { width: 16 }, { width: 30 }, { width: 16 }, { width: 16 }, { width: 16 }];

  // Sheet 2: Rekap Kinerja (Fact joined)
  addTableSheet(wb, 'Rekap Kinerja', [
    { header: 'NIM', key: 'nim', width: 14, align: 'center', value: (r) => String(r.nim), numFmt: '@' },
    { header: 'Nama Anggota', key: 'nama_lengkap', width: 24 },
    { header: 'Angkatan', key: 'angkatan', width: 11, align: 'center', value: (r) => (r.angkatan ? Number(r.angkatan) : '') },
    { header: 'Divisi', key: 'bidang_hima', width: 18 },
    { header: 'Periode', key: 'tahun_kepengurusan', width: 13, align: 'center' },
    { header: 'Kegiatan', key: 'nama_kegiatan', width: 34 },
    { header: 'Lingkup', key: 'lingkup', width: 16 },
    { header: 'Sie', key: 'nama_sie', width: 18 },
    { header: 'Jabatan', key: 'nama_jabatan', width: 20 },
    { header: 'Sesi Rapat', key: 'total_sesi_rapat', width: 11, align: 'right', numFmt: '#,##0' },
    { header: 'Hadir Rapat', key: 'hadir_rapat', width: 11, align: 'right', numFmt: '#,##0' },
    { header: 'Izin Rapat', key: 'izin_rapat', width: 11, align: 'right', numFmt: '#,##0' },
    { header: 'Alpa Rapat', key: 'alpa_rapat', width: 11, align: 'right', numFmt: '#,##0' },
    { header: 'Kehadiran Rapat (%)', key: 'kehadiran_rapat', width: 15, align: 'right', numFmt: '0.00' },
    { header: 'Sesi Hari-H', key: 'total_sesi_hari_h', width: 11, align: 'right', numFmt: '#,##0' },
    { header: 'Hadir Hari-H', key: 'hadir_hari_h', width: 12, align: 'right', numFmt: '#,##0' },
    { header: 'Kehadiran Hari-H (%)', key: 'kehadiran_hari_h', width: 16, align: 'right', numFmt: '0.00' },
    { header: 'Skor Kinerja', key: 'skor_kinerja', width: 13, align: 'right', numFmt: '0.00' },
    { header: 'Kelas Kinerja', key: 'kelas_kinerja', width: 18, align: 'center' },
  ], fakta, { freezeCols: 2, badgeCols: { kelas_kinerja: STYLE.kelas } });

  // Sheet 3: Presensi Sesi
  addTableSheet(wb, 'Presensi Sesi', [
    { header: 'Kegiatan', key: 'nama_kegiatan', width: 34 },
    { header: 'Lingkup', key: 'lingkup', width: 16 },
    { header: 'Nama Sesi', key: 'nama_sesi', width: 26 },
    { header: 'Jenis', key: 'jenis_sesi', width: 11, align: 'center' },
    { header: 'Tanggal Sesi', key: 'tanggal_sesi', width: 14, align: 'center' },
    { header: 'Status Sesi', key: 'status_sesi', width: 12, align: 'center' },
    { header: 'NIM', key: 'nim', width: 14, align: 'center', value: (r) => String(r.nim), numFmt: '@' },
    { header: 'Nama Anggota', key: 'nama_lengkap', width: 24 },
    { header: 'Status Hadir', key: 'status_hadir', width: 13, align: 'center' },
    { header: 'Sumber', key: 'sumber', width: 12, align: 'center' },
    { header: 'Waktu Absen', key: 'waktu_absen', width: 18, align: 'center' },
    { header: 'Keterangan', key: 'keterangan', width: 28 },
  ], presensi, { badgeCols: { status_hadir: STYLE.statusHadir } });

  // Sheet 4-8: Dimensi Star Schema
  addTableSheet(wb, 'Dim Anggota', [
    { header: 'Key', key: 'anggota_key', width: 10, align: 'center' },
    { header: 'NIM', key: 'nim', width: 15, align: 'center', value: (r) => String(r.nim), numFmt: '@' },
    { header: 'Nama Lengkap', key: 'nama_lengkap', width: 26 },
    { header: 'Angkatan', key: 'angkatan', width: 11, align: 'center' },
    { header: 'Divisi', key: 'bidang_hima', width: 18 },
  ], dimAnggota);

  addTableSheet(wb, 'Dim Kegiatan', [
    { header: 'Key', key: 'kegiatan_key', width: 10, align: 'center' },
    { header: 'Kode', key: 'kode_kegiatan', width: 10, align: 'center' },
    { header: 'Nama Kegiatan', key: 'nama_kegiatan', width: 38 },
    { header: 'Lingkup', key: 'lingkup', width: 16 },
    { header: 'Skala', key: 'skala_acara', width: 13, align: 'center' },
    { header: 'Tanggal Acara', key: 'tanggal_acara', width: 14, align: 'center' },
  ], dimKegiatan);

  addTableSheet(wb, 'Dim Sie', [
    { header: 'Key', key: 'sie_key', width: 10, align: 'center' },
    { header: 'Kode', key: 'kode_sie', width: 10, align: 'center' },
    { header: 'Nama Sie', key: 'nama_sie', width: 20 },
    { header: 'Fokus Tugas', key: 'fokus_tugas', width: 46 },
  ], dimSie);

  addTableSheet(wb, 'Dim Jabatan', [
    { header: 'Key', key: 'jabatan_key', width: 10, align: 'center' },
    { header: 'Nama Jabatan', key: 'nama_jabatan', width: 24 },
    { header: 'Level', key: 'level_tanggung_jawab', width: 10, align: 'center' },
  ], dimJabatan);

  addTableSheet(wb, 'Dim Periode', [
    { header: 'Key', key: 'periode_key', width: 10, align: 'center' },
    { header: 'Tahun Kepengurusan', key: 'tahun_kepengurusan', width: 20, align: 'center' },
    { header: 'Semester', key: 'semester', width: 14, align: 'center' },
  ], dimPeriode);

  return wb;
}

module.exports = { buatWorkbook };
