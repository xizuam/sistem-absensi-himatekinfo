// Fitur Ketua Divisi: membuat & mengelola acara khusus divisinya sendiri, panitia, sesi absensi, dan presensi.
const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./auth');
const { handle, bad, httpError, teks, id, tanggal, buatKodeAbsen } = require('./util');
const { refreshDW } = require('./etl');

const router = express.Router();
router.use(requireRole('ketua_divisi'));

const SKALA = ['Internal', 'Regional', 'Nasional'];
const STATUS_HADIR = ['Hadir', 'Izin', 'Alpa'];

// Verifikasi langsung ke DB agar pencabutan jabatan oleh Super Admin langsung berlaku.
async function cekKetuaAktif(req) {
  const uid = req.session.user.pengguna_id;
  const [[u]] = await pool.execute(
    'SELECT pengguna_id, nim, nama_lengkap, bidang_hima, peran, aktif FROM pengguna WHERE pengguna_id = ?',
    [uid]
  );
  if (!u || !u.aktif || u.peran !== 'ketua_divisi' || !u.bidang_hima) {
    throw httpError(403, 'Akses Ketua Divisi tidak aktif. Silakan login ulang.');
  }
  req.session.user.bidang_hima = u.bidang_hima;
  req.session.user.peran = u.peran;
  return u;
}

async function pastikanMilikDivisi(kegiatanId, divisi) {
  const [[k]] = await pool.execute('SELECT kegiatan_id, divisi, nama_kegiatan FROM kegiatan WHERE kegiatan_id = ?', [kegiatanId]);
  if (!k) throw httpError(404, 'Kegiatan tidak ditemukan.');
  if (k.divisi !== divisi) throw httpError(403, `Anda hanya dapat mengelola acara milik Divisi ${divisi}.`);
  return k;
}

router.get('/referensi', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const [sie] = await pool.query('SELECT sie_id, nama_sie FROM sie ORDER BY sie_id');
  const [jabatan] = await pool.query('SELECT jabatan_id, nama_jabatan FROM jabatan ORDER BY level_tanggung_jawab DESC');
  const [anggota] = await pool.query(`
    SELECT pengguna_id, nim, nama_lengkap, angkatan, bidang_hima, peran
    FROM pengguna WHERE aktif = 1 AND peran IN ('anggota', 'ketua_divisi')
    ORDER BY (bidang_hima = ?) DESC, CAST(LEFT(nim, 2) AS UNSIGNED) ASC, CAST(RIGHT(nim, 2) AS UNSIGNED) ASC, nim ASC`, [u.bidang_hima]);
  res.json({ user: u, divisi: u.bidang_hima, sie, jabatan, skala: SKALA, anggota });
}));

// ================= Kegiatan milik Divisi ini =================
router.get('/kegiatan', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const [rows] = await pool.execute(`
    SELECT k.kegiatan_id, k.kode_kegiatan, k.nama_kegiatan, k.skala_acara, k.tanggal_acara, k.lokasi, k.divisi,
      (SELECT COUNT(*) FROM panitia_kegiatan pk WHERE pk.kegiatan_id = k.kegiatan_id) AS jumlah_panitia,
      (SELECT COUNT(*) FROM sesi_absensi s WHERE s.kegiatan_id = k.kegiatan_id) AS jumlah_sesi,
      (SELECT COUNT(*) FROM sesi_absensi s WHERE s.kegiatan_id = k.kegiatan_id AND s.status = 'Dibuka') AS sesi_dibuka
    FROM kegiatan k
    WHERE k.divisi = ?
    ORDER BY k.tanggal_acara DESC, k.kegiatan_id DESC`, [u.bidang_hima]);
  res.json(rows);
}));

function bacaKegiatanDivisi(body) {
  const skala = String(body?.skala_acara || 'Internal');
  if (!SKALA.includes(skala)) throw bad(`Skala acara harus salah satu dari: ${SKALA.join(', ')}.`);
  return [
    teks(body?.kode_kegiatan, 10, 'Kode acara').toUpperCase(),
    teks(body?.nama_kegiatan, 100, 'Nama acara'),
    skala,
    tanggal(body?.tanggal_acara, 'Tanggal acara'),
    teks(body?.lokasi, 100, 'Lokasi', false),
  ];
}

router.post('/kegiatan', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const vals = bacaKegiatanDivisi(req.body);
  const rawTarget = req.body?.target_peserta;
  const target = rawTarget !== undefined && rawTarget !== null && rawTarget !== ''
    ? String(rawTarget)
    : (req.body?.otomatis_anggota_divisi === false ? 'kosong' : 'semua');
  if (!['semua', 'divisi', 'kosong'].includes(target)) {
    throw bad('Target peserta harus "semua", "divisi", atau "kosong".');
  }
  const [ins] = await pool.execute(
    `INSERT INTO kegiatan (kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, lokasi, divisi, dibuat_oleh)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [...vals, u.bidang_hima, u.pengguna_id]
  );
  if (target === 'semua') {
    await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
      SELECT ?, pengguna_id, 1, IF(pengguna_id = ?, 1, 5)
      FROM pengguna WHERE aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`,
    [ins.insertId, u.pengguna_id]);
  } else if (target === 'divisi') {
    await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
      SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi', 1, 5)
      FROM pengguna WHERE bidang_hima = ? AND aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`,
    [ins.insertId, u.bidang_hima]);
  }
  await refreshDW();
  res.status(201).json({ kegiatan_id: ins.insertId, divisi: u.bidang_hima });
}));

router.put('/kegiatan/:id', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  await pool.execute(
    `UPDATE kegiatan SET kode_kegiatan = ?, nama_kegiatan = ?, skala_acara = ?, tanggal_acara = ?, lokasi = ?
     WHERE kegiatan_id = ?`,
    [...bacaKegiatanDivisi(req.body), kid]
  );
  await refreshDW();
  res.json({ ok: true });
}));

router.delete('/kegiatan/:id', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  await pool.execute('DELETE FROM kegiatan WHERE kegiatan_id = ?', [kid]);
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Panitia / Peserta acara divisi =================
router.get('/kegiatan/:id/panitia', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  const [rows] = await pool.execute(`
    SELECT pk.panitia_id, pk.pengguna_id, u.nim, u.nama_lengkap, u.bidang_hima,
           pk.sie_id, s.nama_sie, pk.jabatan_id, j.nama_jabatan
    FROM panitia_kegiatan pk
    JOIN pengguna u ON u.pengguna_id = pk.pengguna_id
    JOIN sie s ON s.sie_id = pk.sie_id
    JOIN jabatan j ON j.jabatan_id = pk.jabatan_id
    WHERE pk.kegiatan_id = ? ORDER BY s.sie_id, j.level_tanggung_jawab DESC, u.nama_lengkap`, [kid]);
  res.json(rows);
}));

router.post('/kegiatan/:id/panitia', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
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
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  const [ins] = await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
    SELECT ?, pengguna_id, 1, IF(peran = 'ketua_divisi', 1, 5)
    FROM pengguna WHERE bidang_hima = ? AND aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [kid, u.bidang_hima]);
  await refreshDW();
  res.json({ ditambah: ins.affectedRows, divisi: u.bidang_hima });
}));

router.post('/kegiatan/:id/panitia-semua', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  const [ins] = await pool.execute(`INSERT IGNORE INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id)
    SELECT ?, pengguna_id, 1, IF(pengguna_id = ?, 1, 5)
    FROM pengguna WHERE aktif = 1 AND peran IN ('anggota', 'ketua_divisi')`, [kid, u.pengguna_id]);
  await refreshDW();
  res.json({ ditambah: ins.affectedRows });
}));

router.delete('/panitia/:id', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const pid = id(req.params.id);
  const [[pk]] = await pool.execute(
    'SELECT pk.panitia_id, k.divisi FROM panitia_kegiatan pk JOIN kegiatan k ON k.kegiatan_id = pk.kegiatan_id WHERE pk.panitia_id = ?',
    [pid]
  );
  if (!pk) throw httpError(404, 'Data panitia tidak ditemukan.');
  if (pk.divisi !== u.bidang_hima) throw httpError(403, `Bukan acara Divisi ${u.bidang_hima}.`);
  await pool.execute('DELETE FROM panitia_kegiatan WHERE panitia_id = ?', [pid]);
  await refreshDW();
  res.json({ ok: true });
}));

// ================= Sesi Absensi & Presensi acara divisi =================
async function pastikanSesiMilikDivisi(sesiId, divisi) {
  const [[s]] = await pool.execute(
    `SELECT s.sesi_id, s.kegiatan_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status, k.nama_kegiatan, k.divisi
     FROM sesi_absensi s JOIN kegiatan k ON k.kegiatan_id = s.kegiatan_id WHERE s.sesi_id = ?`,
    [sesiId]
  );
  if (!s) throw httpError(404, 'Sesi tidak ditemukan.');
  if (s.divisi !== divisi) throw httpError(403, `Sesi ini bukan milik Divisi ${divisi}.`);
  return s;
}

router.get('/kegiatan/:id/sesi', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  const [rows] = await pool.execute(`
    SELECT s.sesi_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status,
      COALESCE(SUM(p.status_hadir = 'Hadir'), 0) AS hadir,
      COALESCE(SUM(p.status_hadir = 'Izin'), 0) AS izin,
      COALESCE(SUM(p.status_hadir = 'Alpa'), 0) AS alpa,
      (SELECT COUNT(*) FROM panitia_kegiatan pk WHERE pk.kegiatan_id = s.kegiatan_id) AS total_panitia
    FROM sesi_absensi s LEFT JOIN presensi p ON p.sesi_id = s.sesi_id
    WHERE s.kegiatan_id = ?
    GROUP BY s.sesi_id, s.kegiatan_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, s.kode_absen, s.status
    ORDER BY s.tanggal_sesi DESC, s.sesi_id DESC`, [kid]);
  res.json(rows);
}));

router.post('/kegiatan/:id/sesi', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const kid = id(req.params.id);
  await pastikanMilikDivisi(kid, u.bidang_hima);
  const jenis = String(req.body?.jenis_sesi || 'Rapat');
  if (!['Rapat', 'Hari-H'].includes(jenis)) throw bad('Jenis sesi harus "Rapat" atau "Hari-H".');
  const langsungBuka = Boolean(req.body?.langsung_buka);
  const kode = buatKodeAbsen();
  const [ins] = await pool.execute(
    `INSERT INTO sesi_absensi (kegiatan_id, nama_sesi, jenis_sesi, tanggal_sesi, kode_absen, status, dibuka_pada)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [kid, teks(req.body?.nama_sesi, 80, 'Nama sesi'), jenis,
      tanggal(req.body?.tanggal_sesi, 'Tanggal sesi'), kode, langsungBuka ? 'Dibuka' : 'Draf', langsungBuka ? new Date() : null]
  );
  res.status(201).json({ sesi_id: ins.insertId, kode_absen: kode });
}));

router.put('/sesi/:id/status', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const sid = id(req.params.id);
  const s = await pastikanSesiMilikDivisi(sid, u.bidang_hima);
  const status = String(req.body?.status || '');
  if (!['Dibuka', 'Ditutup'].includes(status)) throw bad('Status harus "Dibuka" atau "Ditutup".');

  if (status === 'Dibuka') {
    await pool.execute("DELETE FROM presensi WHERE sesi_id = ? AND sumber = 'Otomatis'", [sid]);
    await pool.execute("UPDATE sesi_absensi SET status = 'Dibuka', dibuka_pada = NOW(), ditutup_pada = NULL WHERE sesi_id = ?", [sid]);
  } else {
    await pool.execute(`INSERT IGNORE INTO presensi (sesi_id, pengguna_id, status_hadir, sumber, keterangan)
      SELECT ?, pk.pengguna_id, 'Alpa', 'Otomatis', 'Tidak absen hingga sesi ditutup'
      FROM panitia_kegiatan pk WHERE pk.kegiatan_id = ?`, [sid, s.kegiatan_id]);
    await pool.execute("UPDATE sesi_absensi SET status = 'Ditutup', ditutup_pada = NOW() WHERE sesi_id = ?", [sid]);
  }
  await refreshDW();
  res.json({ ok: true });
}));

router.post('/sesi/:id/kode-baru', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const sid = id(req.params.id);
  await pastikanSesiMilikDivisi(sid, u.bidang_hima);
  const kode = buatKodeAbsen();
  await pool.execute('UPDATE sesi_absensi SET kode_absen = ? WHERE sesi_id = ?', [kode, sid]);
  res.json({ kode_absen: kode });
}));

router.delete('/sesi/:id', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const sid = id(req.params.id);
  await pastikanSesiMilikDivisi(sid, u.bidang_hima);
  await pool.execute('DELETE FROM sesi_absensi WHERE sesi_id = ?', [sid]);
  await refreshDW();
  res.json({ ok: true });
}));

router.get('/sesi/:id/presensi', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const sid = id(req.params.id);
  const s = await pastikanSesiMilikDivisi(sid, u.bidang_hima);
  const [daftar] = await pool.execute(`
    SELECT pk.pengguna_id, u.nim, u.nama_lengkap, sie.nama_sie,
      p.status_hadir, p.sumber, p.keterangan, DATE_FORMAT(p.waktu_absen, '%H:%i') AS jam
    FROM panitia_kegiatan pk
    JOIN pengguna u ON u.pengguna_id = pk.pengguna_id
    JOIN sie ON sie.sie_id = pk.sie_id
    LEFT JOIN presensi p ON p.sesi_id = ? AND p.pengguna_id = pk.pengguna_id
    WHERE pk.kegiatan_id = ? ORDER BY sie.sie_id, u.nama_lengkap`, [sid, s.kegiatan_id]);
  res.json({ sesi: s, daftar });
}));

router.put('/sesi/:id/presensi', handle(async (req, res) => {
  const u = await cekKetuaAktif(req);
  const sid = id(req.params.id);
  await pastikanSesiMilikDivisi(sid, u.bidang_hima);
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

module.exports = router;
