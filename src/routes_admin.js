// Fitur admin: dasbor analitik DW, kelola anggota, kegiatan, panitia, sesi absensi, presensi, pengaturan, ekspor.
const express = require('express');
const { pool } = require('./db');
const { requireRole, hashPassword } = require('./auth');
const { handle, bad, httpError, teks, id, tanggal, buatKodeAbsen } = require('./util');
const { refreshDW, etlTerakhir } = require('./etl');
const { KELAS, BELUM_DINILAI, PENGATURAN_DEFAULT, bacaPengaturan, validasiPengaturan } = require('./klasifikasi');
const { buatWorkbook } = require('./excel');

const router = express.Router();
router.use(requireRole('super_admin'));

const DIVISI = ['Inroh', 'Kesekretariatan', 'Ristek', 'SBM', 'Kominfo', 'Anggota Muda'];
const SKALA = ['Internal', 'Regional', 'Nasional'];
const STATUS_HADIR = ['Hadir', 'Izin', 'Alpa'];

// ================= Referensi =================
router.get('/referensi', handle(async (req, res) => {
  const [sie] = await pool.query('SELECT sie_id, nama_sie FROM sie ORDER BY sie_id');
  const [jabatan] = await pool.query('SELECT jabatan_id, nama_jabatan FROM jabatan ORDER BY level_tanggung_jawab DESC');
  res.json({ sie, jabatan, bidangHima: DIVISI, divisi: DIVISI, skala: SKALA, statusHadir: STATUS_HADIR, kelas: KELAS });
}));

// ================= Dasbor (membaca Star Schema) =================
function filterDw(q) {
  const where = []; const args = [];
  if (q.periode) { where.push('p.tahun_kepengurusan = ?'); args.push(String(q.periode)); }
  if (q.kegiatan) { where.push('f.kegiatan_key = ?'); args.push(Number(q.kegiatan)); }
  if (q.divisi === '__UMUM__') { where.push('k.divisi IS NULL'); }
  else if (q.divisi) { where.push('k.divisi = ?'); args.push(String(q.divisi)); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
}
const FROM_DW = `FROM fact_kinerja_kepanitiaan f
  JOIN dim_periode p ON p.periode_key = f.periode_key
  JOIN dim_kegiatan k ON k.kegiatan_key = f.kegiatan_key
  JOIN dim_sie_kepanitiaan s ON s.sie_key = f.sie_key
  JOIN dim_anggota_hima a ON a.anggota_key = f.anggota_key`;

router.get('/dashboard/filter', handle(async (req, res) => {
  const [periode] = await pool.query('SELECT DISTINCT tahun_kepengurusan FROM dim_periode ORDER BY tahun_kepengurusan DESC');
  const [kegiatan] = await pool.query(`SELECT DISTINCT k.kegiatan_key, k.nama_kegiatan, k.divisi, p.tahun_kepengurusan, k.tanggal_acara
    FROM fact_kinerja_kepanitiaan f JOIN dim_kegiatan k ON k.kegiatan_key = f.kegiatan_key
    JOIN dim_periode p ON p.periode_key = f.periode_key ORDER BY k.tanggal_acara DESC`);
  res.json({ periode: periode.map((r) => r.tahun_kepengurusan), kegiatan, etlTerakhir: etlTerakhir() });
}));

router.get('/dashboard/ringkasan', handle(async (req, res) => {
  const w = filterDw(req.query);
  const [[r]] = await pool.execute(`SELECT COUNT(*) AS total_penilaian,
      COUNT(DISTINCT f.kegiatan_key) AS jumlah_kegiatan,
      COUNT(DISTINCT f.anggota_key) AS jumlah_anggota,
      ROUND(AVG(f.kehadiran_rapat), 2) AS rata_kehadiran_rapat,
      ROUND(AVG(f.kehadiran_hari_h), 2) AS rata_kehadiran_hari_h,
      ROUND(AVG(f.skor_kinerja), 2) AS rata_skor,
      COALESCE(SUM(f.kelas_kinerja = 'Sangat Baik'), 0) AS sangat_baik,
      COALESCE(SUM(f.kelas_kinerja = 'Cukup'), 0) AS cukup,
      COALESCE(SUM(f.kelas_kinerja = 'Perlu Pembinaan'), 0) AS perlu_pembinaan,
      COALESCE(SUM(f.kelas_kinerja = '${BELUM_DINILAI}'), 0) AS belum_dinilai
    ${FROM_DW} ${w.sql}`, w.args);
  res.json(r);
}));

router.get('/dashboard/sie', handle(async (req, res) => {
  const w = filterDw(req.query);
  const [rows] = await pool.execute(`SELECT s.nama_sie,
      COALESCE(SUM(f.kelas_kinerja = 'Sangat Baik'), 0) AS sangat_baik,
      COALESCE(SUM(f.kelas_kinerja = 'Cukup'), 0) AS cukup,
      COALESCE(SUM(f.kelas_kinerja = 'Perlu Pembinaan'), 0) AS perlu_pembinaan,
      ROUND(AVG(f.skor_kinerja), 2) AS rata_skor
    ${FROM_DW} ${w.sql} GROUP BY s.sie_key, s.nama_sie ORDER BY s.sie_key`, w.args);
  res.json(rows);
}));

router.get('/dashboard/tren', handle(async (req, res) => {
  const [rows] = await pool.query(`SELECT p.tahun_kepengurusan,
      ROUND(AVG(f.kehadiran_rapat), 2) AS rata_kehadiran_rapat,
      ROUND(AVG(f.kehadiran_hari_h), 2) AS rata_kehadiran_hari_h,
      ROUND(AVG(f.skor_kinerja), 2) AS rata_skor
    FROM fact_kinerja_kepanitiaan f JOIN dim_periode p ON p.periode_key = f.periode_key
    WHERE f.skor_kinerja IS NOT NULL
    GROUP BY p.tahun_kepengurusan ORDER BY p.tahun_kepengurusan`);
  res.json(rows);
}));

router.get('/dashboard/kegiatan', handle(async (req, res) => {
  const w = filterDw(req.query);
  const [rows] = await pool.execute(`SELECT k.nama_kegiatan, k.divisi, p.tahun_kepengurusan, COUNT(*) AS jumlah_panitia,
      MAX(f.total_sesi_rapat) AS sesi_rapat, MAX(f.total_sesi_hari_h) AS sesi_hari_h,
      ROUND(AVG(f.kehadiran_rapat), 2) AS rata_kehadiran_rapat,
      ROUND(AVG(f.kehadiran_hari_h), 2) AS rata_kehadiran_hari_h,
      ROUND(AVG(f.skor_kinerja), 2) AS rata_skor,
      IF(k.divisi IS NULL, ROUND(100 * AVG(f.kelas_kinerja = 'Sangat Baik'), 1), NULL) AS persen_sangat_baik,
      IF(k.divisi IS NULL, ROUND(100 * AVG(f.kelas_kinerja = 'Perlu Pembinaan'), 1), NULL) AS persen_perlu_pembinaan
    ${FROM_DW} ${w.sql}
    GROUP BY k.kegiatan_key, k.nama_kegiatan, k.divisi, p.tahun_kepengurusan, k.tanggal_acara
    ORDER BY k.tanggal_acara DESC`, w.args);
  res.json(rows);
}));

// Rekap per anggota untuk peringkat & klasifikasi kinerja (khusus kegiatan umum: k.divisi IS NULL).
router.get('/dashboard/anggota', handle(async (req, res) => {
  const w = filterDw(req.query);
  const p = await bacaPengaturan();
  const whereUmum = w.sql ? `${w.sql} AND k.divisi IS NULL` : 'WHERE k.divisi IS NULL';
  const [rows] = await pool.execute(`SELECT a.anggota_key, a.nim, a.nama_lengkap, a.bidang_hima,
      COUNT(*) AS jumlah_kepanitiaan,
      ROUND(AVG(f.kehadiran_rapat), 2) AS rata_kehadiran_rapat,
      ROUND(AVG(f.kehadiran_hari_h), 2) AS rata_kehadiran_hari_h,
      ROUND(AVG(f.skor_kinerja), 2) AS rata_skor
    ${FROM_DW} ${whereUmum}
    GROUP BY a.anggota_key, a.nim, a.nama_lengkap, a.bidang_hima
    HAVING rata_skor IS NOT NULL
    ORDER BY rata_skor DESC, jumlah_kepanitiaan DESC`, w.args);
  res.json(rows.map((r) => ({
    ...r,
    kelas_kinerja: r.rata_skor >= p.ambang_sangat_baik ? KELAS[0] : r.rata_skor >= p.ambang_cukup ? KELAS[1] : KELAS[2],
  })));
}));

router.post('/etl', handle(async (req, res) => res.json(await refreshDW())));

// ================= Kelola Ketua Divisi (khusus Super Admin) =================
router.get('/ketua-divisi', handle(async (req, res) => {
  const [users] = await pool.query(`
    SELECT pengguna_id, nim, nama_lengkap, angkatan, bidang_hima, peran, aktif
    FROM pengguna
    WHERE peran IN ('anggota', 'ketua_divisi')
    ORDER BY CAST(LEFT(nim, 2) AS UNSIGNED) ASC, CAST(RIGHT(nim, 2) AS UNSIGNED) ASC, nim ASC`);
  const [counts] = await pool.query(`
    SELECT divisi, COUNT(*) AS jumlah_acara,
           SUM((SELECT COUNT(*) FROM sesi_absensi s WHERE s.kegiatan_id = k.kegiatan_id AND s.status = 'Dibuka')) AS sesi_dibuka
    FROM kegiatan k WHERE divisi IS NOT NULL GROUP BY divisi`);
  const byDiv = Object.fromEntries(counts.map((c) => [c.divisi, c]));

  const hasil = DIVISI.map((div) => {
    const anggotaDiv = users.filter((u) => u.bidang_hima === div);
    const ketua = anggotaDiv.find((u) => u.peran === 'ketua_divisi') || null;
    const stat = byDiv[div] || {};
    return {
      divisi: div,
      ketua,
      jumlah_anggota: anggotaDiv.length,
      jumlah_acara: Number(stat.jumlah_acara) || 0,
      sesi_dibuka: Number(stat.sesi_dibuka) || 0,
      kandidat: anggotaDiv.filter((u) => u.aktif),
    };
  });
  res.json(hasil);
}));

router.put('/ketua-divisi/:divisi', handle(async (req, res) => {
  const div = String(req.params.divisi || '').trim();
  if (!DIVISI.includes(div)) throw bad(`Divisi tidak valid. Pilih: ${DIVISI.join(', ')}.`);
  const rawId = req.body?.pengguna_id;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Turunkan ketua lama divisi ini (jika ada) kembali menjadi anggota.
    await conn.execute(
      "UPDATE pengguna SET peran = 'anggota' WHERE peran = 'ketua_divisi' AND bidang_hima = ?",
      [div]
    );
    let namaBaru = null;
    if (rawId !== null && rawId !== '' && rawId !== undefined) {
      const uid = id(rawId, 'Calon ketua divisi');
      const [[u]] = await conn.execute(
        "SELECT pengguna_id, nama_lengkap, bidang_hima, aktif FROM pengguna WHERE pengguna_id = ? AND peran IN ('anggota', 'ketua_divisi')",
        [uid]
      );
      if (!u) throw httpError(404, 'Anggota tidak ditemukan.');
      if (!u.aktif) throw bad('Tidak dapat menetapkan anggota yang nonaktif sebagai ketua divisi.');
      if (u.bidang_hima !== div) throw bad(`Anggota tersebut berada di divisi ${u.bidang_hima}, bukan ${div}.`);
      await conn.execute("UPDATE pengguna SET peran = 'ketua_divisi' WHERE pengguna_id = ?", [uid]);
      namaBaru = u.nama_lengkap;
    }
    await conn.commit();
    res.json({
      ok: true,
      pesan: namaBaru
        ? `${namaBaru} ditetapkan sebagai Ketua Divisi ${div}.`
        : `Jabatan Ketua Divisi ${div} dikosongkan.`,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

// ================= Anggota =================
router.get('/anggota', handle(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const args = [];
  let cari = '';
  if (q) { cari = 'AND (u.nim LIKE ? OR u.nama_lengkap LIKE ? OR u.bidang_hima LIKE ?)'; args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const [rows] = await pool.execute(`SELECT u.pengguna_id, u.nim, u.nama_lengkap, u.angkatan, u.bidang_hima, u.peran, u.aktif,
      (SELECT COUNT(*) FROM panitia_kegiatan pk WHERE pk.pengguna_id = u.pengguna_id) AS jumlah_kepanitiaan
    FROM pengguna u WHERE u.peran IN ('anggota', 'ketua_divisi') ${cari}
    ORDER BY CAST(LEFT(u.nim, 2) AS UNSIGNED) ASC, CAST(RIGHT(u.nim, 2) AS UNSIGNED) ASC, u.nim ASC`, args);
  res.json(rows);
}));

function bacaAnggota(body) {
  const nim = teks(body?.nim, 20, 'NIM');
  if (!/^[A-Za-z0-9._-]+$/.test(nim)) throw bad('NIM hanya boleh berisi huruf, angka, titik, garis bawah, atau strip.');
  const angkatan = Number(body?.angkatan);
  if (!Number.isInteger(angkatan) || angkatan < 2000 || angkatan > 2100) throw bad('Angkatan wajib berupa tahun 4 digit.');
  const bidang = teks(body?.bidang_hima, 40, 'Divisi');
  if (!DIVISI.includes(bidang)) throw bad(`Divisi harus salah satu dari: ${DIVISI.join(', ')}.`);
  return { nim, nama: teks(body?.nama_lengkap, 100, 'Nama lengkap'), angkatan, bidang };
}

router.post('/anggota', handle(async (req, res) => {
  const a = bacaAnggota(req.body);
  const password = String(req.body?.password || '') || a.nim;
  if (password.length < 6) throw bad('Password minimal 6 karakter (kosongkan agar password awal = NIM).');
  const [ins] = await pool.execute(`INSERT INTO pengguna (nim, nama_lengkap, angkatan, bidang_hima, peran, password_hash)
    VALUES (?, ?, ?, ?, 'anggota', ?)`, [a.nim, a.nama, a.angkatan, a.bidang, hashPassword(password)]);
  await refreshDW();
  res.status(201).json({ pengguna_id: ins.insertId });
}));

router.put('/anggota/:id', handle(async (req, res) => {
  const uid = id(req.params.id);
  const a = bacaAnggota(req.body);
  const aktif = req.body?.aktif === false || req.body?.aktif === 0 ? 0 : 1;
  const [[lama]] = await pool.execute("SELECT bidang_hima, peran FROM pengguna WHERE pengguna_id = ? AND peran IN ('anggota', 'ketua_divisi')", [uid]);
  if (!lama) throw httpError(404, 'Anggota tidak ditemukan.');
  // Jika ketua divisi dipindah divisi atau dinonaktifkan, turunkan perannya menjadi anggota.
  const peranBaru = (lama.peran === 'ketua_divisi' && (lama.bidang_hima !== a.bidang || !aktif)) ? 'anggota' : lama.peran;
  await pool.execute(`UPDATE pengguna SET nim = ?, nama_lengkap = ?, angkatan = ?, bidang_hima = ?, peran = ?, aktif = ?
    WHERE pengguna_id = ?`, [a.nim, a.nama, a.angkatan, a.bidang, peranBaru, aktif, uid]);
  await refreshDW();
  res.json({ ok: true });
}));

router.post('/anggota/:id/reset-password', handle(async (req, res) => {
  const uid = id(req.params.id);
  const [[u]] = await pool.execute("SELECT nim FROM pengguna WHERE pengguna_id = ? AND peran IN ('anggota', 'ketua_divisi')", [uid]);
  if (!u) throw httpError(404, 'Anggota tidak ditemukan.');
  await pool.execute('UPDATE pengguna SET password_hash = ? WHERE pengguna_id = ?', [hashPassword(u.nim), uid]);
  res.json({ ok: true, pesan: `Password direset menjadi NIM (${u.nim}).` });
}));

router.delete('/anggota/:id', handle(async (req, res) => {
  const uid = id(req.params.id);
  const [[c]] = await pool.execute(`SELECT
      (SELECT COUNT(*) FROM panitia_kegiatan WHERE pengguna_id = ?) +
      (SELECT COUNT(*) FROM presensi WHERE pengguna_id = ?) AS n`, [uid, uid]);
  if (Number(c.n) > 0) throw httpError(409, 'Anggota ini sudah punya riwayat kepanitiaan/absensi. Nonaktifkan akunnya saja agar data historis tetap utuh.');
  const [del] = await pool.execute("DELETE FROM pengguna WHERE pengguna_id = ? AND peran IN ('anggota', 'ketua_divisi')", [uid]);
  if (!del.affectedRows) throw httpError(404, 'Anggota tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Kegiatan (Acara HIMA & Kegiatan Divisi) =================
router.get('/kegiatan', handle(async (req, res) => {
  const div = String(req.query.divisi || '').trim();
  const args = [];
  let where = '';
  if (div === '__UMUM__') where = 'WHERE k.divisi IS NULL';
  else if (div) { where = 'WHERE k.divisi = ?'; args.push(div); }
  const [rows] = await pool.execute(`SELECT k.kegiatan_id, k.kode_kegiatan, k.nama_kegiatan, k.skala_acara, k.tanggal_acara, k.lokasi, k.divisi,
      u.nama_lengkap AS pembuat,
      (SELECT COUNT(*) FROM panitia_kegiatan pk WHERE pk.kegiatan_id = k.kegiatan_id) AS jumlah_panitia,
      (SELECT COUNT(*) FROM sesi_absensi s WHERE s.kegiatan_id = k.kegiatan_id) AS jumlah_sesi,
      (SELECT COUNT(*) FROM sesi_absensi s WHERE s.kegiatan_id = k.kegiatan_id AND s.status = 'Dibuka') AS sesi_dibuka
    FROM kegiatan k LEFT JOIN pengguna u ON u.pengguna_id = k.dibuat_oleh
    ${where} ORDER BY k.tanggal_acara DESC, k.kegiatan_id DESC`, args);
  res.json(rows);
}));

function bacaKegiatan(body) {
  const skala = String(body?.skala_acara || '');
  if (!SKALA.includes(skala)) throw bad(`Skala acara harus salah satu dari: ${SKALA.join(', ')}.`);
  const rawDiv = String(body?.divisi || '').trim();
  if (rawDiv && !DIVISI.includes(rawDiv)) throw bad(`Divisi acara harus kosong (Umum) atau salah satu dari: ${DIVISI.join(', ')}.`);
  return [
    teks(body?.kode_kegiatan, 10, 'Kode kegiatan').toUpperCase(),
    teks(body?.nama_kegiatan, 100, 'Nama kegiatan'),
    skala,
    tanggal(body?.tanggal_acara, 'Tanggal acara'),
    teks(body?.lokasi, 100, 'Lokasi', false),
    rawDiv || null,
  ];
}

router.post('/kegiatan', handle(async (req, res) => {
  const vals = bacaKegiatan(req.body);
  const rawTarget = req.body?.target_peserta;
  const target = rawTarget !== undefined && rawTarget !== null && rawTarget !== ''
    ? String(rawTarget)
    : (req.body?.otomatis_anggota_divisi ? 'divisi' : 'kosong');
  if (!['semua', 'divisi', 'kosong'].includes(target)) {
    throw bad('Target peserta harus "semua", "divisi", atau "kosong".');
  }
  const [ins] = await pool.execute(`INSERT INTO kegiatan (kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, lokasi, divisi, dibuat_oleh)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, [...vals, req.session.user.pengguna_id]);
  if (target === 'semua') {
    await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
      SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi' AND bidang_hima = ?, 1, 5)
      FROM pengguna WHERE aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [ins.insertId, vals[5]]);
  } else if (target === 'divisi' && vals[5]) {
    await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
      SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi', 1, 5)
      FROM pengguna WHERE bidang_hima = ? AND aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [ins.insertId, vals[5]]);
  }
  await refreshDW();
  res.status(201).json({ kegiatan_id: ins.insertId });
}));

router.put('/kegiatan/:id', handle(async (req, res) => {
  const kid = id(req.params.id);
  const [upd] = await pool.execute(`UPDATE kegiatan SET kode_kegiatan = ?, nama_kegiatan = ?, skala_acara = ?, tanggal_acara = ?, lokasi = ?, divisi = ?
    WHERE kegiatan_id = ?`, [...bacaKegiatan(req.body), kid]);
  if (!upd.affectedRows) throw httpError(404, 'Kegiatan tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

router.delete('/kegiatan/:id', handle(async (req, res) => {
  const [del] = await pool.execute('DELETE FROM kegiatan WHERE kegiatan_id = ?', [id(req.params.id)]);
  if (!del.affectedRows) throw httpError(404, 'Kegiatan tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Panitia per kegiatan =================
router.get('/kegiatan/:id/panitia', handle(async (req, res) => {
  const [rows] = await pool.execute(`SELECT pk.panitia_id, pk.pengguna_id, u.nim, u.nama_lengkap, pk.sie_id, s.nama_sie, pk.jabatan_id, j.nama_jabatan
    FROM panitia_kegiatan pk
    JOIN pengguna u ON u.pengguna_id = pk.pengguna_id
    JOIN sie s ON s.sie_id = pk.sie_id
    JOIN jabatan j ON j.jabatan_id = pk.jabatan_id
    WHERE pk.kegiatan_id = ? ORDER BY s.sie_id, j.level_tanggung_jawab DESC, u.nama_lengkap`, [id(req.params.id)]);
  res.json(rows);
}));

router.post('/kegiatan/:id/panitia', handle(async (req, res) => {
  const kid = id(req.params.id);
  const ids = (Array.isArray(req.body?.pengguna_ids) ? req.body.pengguna_ids : [req.body?.pengguna_id]).map((v) => id(v, 'Anggota'));
  const sieId = id(req.body?.sie_id, 'Sie');
  const jabId = id(req.body?.jabatan_id, 'Jabatan');
  let ditambah = 0;
  for (const uid of ids) {
    const [ins] = await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
      SELECT ?, pengguna_id, ?, ? FROM pengguna WHERE pengguna_id = ? AND peran IN ('anggota', 'ketua_divisi')`, [kid, sieId, jabId, uid]);
    ditambah += ins.affectedRows;
  }
  await refreshDW();
  res.status(201).json({ ditambah, dilewati: ids.length - ditambah });
}));

router.post('/kegiatan/:id/panitia-divisi', handle(async (req, res) => {
  const kid = id(req.params.id);
  const [[k]] = await pool.execute('SELECT divisi FROM kegiatan WHERE kegiatan_id = ?', [kid]);
  if (!k) throw httpError(404, 'Kegiatan tidak ditemukan.');
  if (!k.divisi) throw bad('Acara ini berlingkup HIMA Umum (bukan kegiatan khusus divisi).');
  const [ins] = await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
    SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi', 1, 5)
    FROM pengguna WHERE bidang_hima = ? AND aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [kid, k.divisi]);
  await refreshDW();
  res.json({ ditambah: ins.affectedRows, divisi: k.divisi });
}));

router.post('/kegiatan/:id/panitia-semua', handle(async (req, res) => {
  const kid = id(req.params.id);
  const [[k]] = await pool.execute('SELECT kegiatan_id, divisi FROM kegiatan WHERE kegiatan_id = ?', [kid]);
  if (!k) throw httpError(404, 'Kegiatan tidak ditemukan.');
  const [ins] = await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
    SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi' AND bidang_hima = ?, 1, 5)
    FROM pengguna WHERE aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [kid, k.divisi]);
  await refreshDW();
  res.json({ ditambah: ins.affectedRows });
}));

router.put('/panitia/:id', handle(async (req, res) => {
  const [upd] = await pool.execute('UPDATE panitia_kegiatan SET sie_id = ?, jabatan_id = ? WHERE panitia_id = ?',
    [id(req.body?.sie_id, 'Sie'), id(req.body?.jabatan_id, 'Jabatan'), id(req.params.id)]);
  if (!upd.affectedRows) throw httpError(404, 'Data panitia tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

router.delete('/panitia/:id', handle(async (req, res) => {
  const [del] = await pool.execute('DELETE FROM panitia_kegiatan WHERE panitia_id = ?', [id(req.params.id)]);
  if (!del.affectedRows) throw httpError(404, 'Data panitia tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Sesi absensi =================
router.get('/kegiatan/:id/sesi', handle(async (req, res) => {
  const [rows] = await pool.execute(`SELECT s.sesi_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status,
      DATE_FORMAT(s.dibuka_pada, '%d-%m-%Y %H:%i') AS dibuka_pada, DATE_FORMAT(s.ditutup_pada, '%d-%m-%Y %H:%i') AS ditutup_pada,
      COALESCE(SUM(p.status_hadir = 'Hadir'), 0) AS hadir,
      COALESCE(SUM(p.status_hadir = 'Izin'), 0) AS izin,
      COALESCE(SUM(p.status_hadir = 'Alpa'), 0) AS alpa,
      (SELECT COUNT(*) FROM panitia_kegiatan pk WHERE pk.kegiatan_id = s.kegiatan_id) AS total_panitia
    FROM sesi_absensi s LEFT JOIN presensi p ON p.sesi_id = s.sesi_id
    WHERE s.kegiatan_id = ?
    GROUP BY s.sesi_id, s.kegiatan_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status, s.dibuka_pada, s.ditutup_pada
    ORDER BY s.tanggal_sesi DESC, s.sesi_id DESC`, [id(req.params.id)]);
  res.json(rows);
}));

router.post('/kegiatan/:id/sesi', handle(async (req, res) => {
  const kid = id(req.params.id);
  const jenis = String(req.body?.jenis_sesi || 'Rapat');
  if (!['Rapat', 'Hari-H'].includes(jenis)) throw bad('Jenis sesi harus "Rapat" atau "Hari-H".');
  const langsungBuka = Boolean(req.body?.langsung_buka);
  const kode = buatKodeAbsen();
  const [ins] = await pool.execute(`INSERT INTO sesi_absensi (kegiatan_id, nama_sesi, jenis_sesi, tanggal_sesi, kode_absen, status, dibuka_pada)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, [kid, teks(req.body?.nama_sesi, 80, 'Nama sesi'), jenis,
    tanggal(req.body?.tanggal_sesi, 'Tanggal sesi'), kode, langsungBuka ? 'Dibuka' : 'Draf', langsungBuka ? new Date() : null]);
  res.status(201).json({ sesi_id: ins.insertId, kode_absen: kode });
}));

router.put('/sesi/:id/status', handle(async (req, res) => {
  const sid = id(req.params.id);
  const status = String(req.body?.status || '');
  if (!['Dibuka', 'Ditutup'].includes(status)) throw bad('Status harus "Dibuka" atau "Ditutup".');
  const [[s]] = await pool.execute('SELECT sesi_id, kegiatan_id, status FROM sesi_absensi WHERE sesi_id = ?', [sid]);
  if (!s) throw httpError(404, 'Sesi tidak ditemukan.');

  if (status === 'Dibuka') {
    // Membuka kembali sesi tertutup: hapus tanda Alpa otomatis agar panitia masih bisa absen.
    await pool.execute("DELETE FROM presensi WHERE sesi_id = ? AND sumber = 'Otomatis'", [sid]);
    await pool.execute("UPDATE sesi_absensi SET status = 'Dibuka', dibuka_pada = NOW(), ditutup_pada = NULL WHERE sesi_id = ?", [sid]);
  } else {
    // Menutup sesi: panitia yang belum tercatat otomatis Alpa.
    await pool.execute(`INSERT IGNORE INTO presensi (sesi_id, pengguna_id, status_hadir, sumber, keterangan)
      SELECT ?, pk.pengguna_id, 'Alpa', 'Otomatis', 'Tidak absen hingga sesi ditutup'
      FROM panitia_kegiatan pk WHERE pk.kegiatan_id = ?`, [sid, s.kegiatan_id]);
    await pool.execute("UPDATE sesi_absensi SET status = 'Ditutup', ditutup_pada = NOW() WHERE sesi_id = ?", [sid]);
  }
  await refreshDW();
  res.json({ ok: true });
}));

router.post('/sesi/:id/kode-baru', handle(async (req, res) => {
  const kode = buatKodeAbsen();
  const [upd] = await pool.execute('UPDATE sesi_absensi SET kode_absen = ? WHERE sesi_id = ?', [kode, id(req.params.id)]);
  if (!upd.affectedRows) throw httpError(404, 'Sesi tidak ditemukan.');
  res.json({ kode_absen: kode });
}));

router.delete('/sesi/:id', handle(async (req, res) => {
  const [del] = await pool.execute('DELETE FROM sesi_absensi WHERE sesi_id = ?', [id(req.params.id)]);
  if (!del.affectedRows) throw httpError(404, 'Sesi tidak ditemukan.');
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Presensi (koreksi oleh admin) =================
router.get('/sesi/:id/presensi', handle(async (req, res) => {
  const sid = id(req.params.id);
  const [[s]] = await pool.execute(`SELECT s.sesi_id, s.kegiatan_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status, k.nama_kegiatan
    FROM sesi_absensi s JOIN kegiatan k ON k.kegiatan_id = s.kegiatan_id WHERE s.sesi_id = ?`, [sid]);
  if (!s) throw httpError(404, 'Sesi tidak ditemukan.');
  const [daftar] = await pool.execute(`SELECT pk.pengguna_id, u.nim, u.nama_lengkap, sie.nama_sie,
      p.status_hadir, p.sumber, p.keterangan, DATE_FORMAT(p.waktu_absen, '%H:%i') AS jam
    FROM panitia_kegiatan pk
    JOIN pengguna u ON u.pengguna_id = pk.pengguna_id
    JOIN sie ON sie.sie_id = pk.sie_id
    LEFT JOIN presensi p ON p.sesi_id = ? AND p.pengguna_id = pk.pengguna_id
    WHERE pk.kegiatan_id = ? ORDER BY sie.sie_id, u.nama_lengkap`, [sid, s.kegiatan_id]);
  res.json({ sesi: s, daftar });
}));

router.put('/sesi/:id/presensi', handle(async (req, res) => {
  const sid = id(req.params.id);
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) throw bad('Tidak ada perubahan presensi yang dikirim.');
  let n = 0;
  for (const it of items) {
    const uid = id(it.pengguna_id, 'Anggota');
    if (it.status_hadir === '' || it.status_hadir == null) {
      await pool.execute('DELETE FROM presensi WHERE sesi_id = ? AND pengguna_id = ?', [sid, uid]);
    } else {
      if (!STATUS_HADIR.includes(it.status_hadir)) throw bad('Status hadir harus Hadir, Izin, atau Alpa.');
      await pool.execute(`INSERT INTO presensi (sesi_id, pengguna_id, status_hadir, sumber, keterangan)
        SELECT ?, pk.pengguna_id, ?, 'Admin', ? FROM panitia_kegiatan pk
        JOIN sesi_absensi s ON s.kegiatan_id = pk.kegiatan_id AND s.sesi_id = ?
        WHERE pk.pengguna_id = ?
        ON DUPLICATE KEY UPDATE status_hadir = VALUES(status_hadir), sumber = 'Admin', keterangan = VALUES(keterangan)`,
      [sid, it.status_hadir, teks(it.keterangan, 150, 'Keterangan', false), sid, uid]);
    }
    n++;
  }
  await refreshDW();
  res.json({ ok: true, diperbarui: n });
}));

// ================= Pengaturan klasifikasi =================
router.get('/pengaturan', handle(async (req, res) => res.json(await bacaPengaturan())));

router.put('/pengaturan', handle(async (req, res) => {
  const p = Object.fromEntries(Object.keys(PENGATURAN_DEFAULT).map((k) => [k, Number(req.body?.[k])]));
  const err = validasiPengaturan(p);
  if (err) throw bad(err);
  for (const [k, v] of Object.entries(p)) {
    await pool.execute('INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)', [k, String(v)]);
  }
  const etl = await refreshDW();
  res.json({ ok: true, etl });
}));

// ================= Ekspor Excel =================
router.get('/export/excel', handle(async (req, res) => {
  const wb = await buatWorkbook();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="rekap_kinerja_kepanitiaan_hima.xlsx"');
  await wb.xlsx.write(res);
  res.end();
}));

module.exports = router;
