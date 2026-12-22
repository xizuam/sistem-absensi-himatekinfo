// Fitur anggota: hanya melihat sesi absen yang terbuka, absen dengan kode, dan melihat riwayat sendiri.
const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./auth');
const { handle, bad, httpError, id } = require('./util');

const router = express.Router();
router.use(requireRole('anggota', 'ketua_divisi'));

const BATAS_SALAH_KODE = 5;

router.get('/beranda', handle(async (req, res) => {
  const uid = req.session.user.pengguna_id;

  const [sesiTerbuka] = await pool.execute(`
    SELECT s.sesi_id, s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, k.nama_kegiatan, sie.nama_sie,
           pr.status_hadir, DATE_FORMAT(pr.waktu_absen, '%d-%m-%Y %H:%i') AS waktu_absen
    FROM sesi_absensi s
    JOIN kegiatan k ON k.kegiatan_id = s.kegiatan_id
    JOIN panitia_kegiatan pk ON pk.kegiatan_id = s.kegiatan_id AND pk.pengguna_id = ?
    JOIN sie ON sie.sie_id = pk.sie_id
    LEFT JOIN presensi pr ON pr.sesi_id = s.sesi_id AND pr.pengguna_id = ?
    WHERE s.status = 'Dibuka'
    ORDER BY s.tanggal_sesi DESC, s.sesi_id DESC`, [uid, uid]);

  const [riwayat] = await pool.execute(`
    SELECT s.nama_sesi, s.jenis_sesi, s.tanggal_sesi, k.nama_kegiatan, pr.status_hadir, pr.sumber,
           DATE_FORMAT(pr.waktu_absen, '%d-%m-%Y %H:%i') AS waktu_absen
    FROM presensi pr
    JOIN sesi_absensi s ON s.sesi_id = pr.sesi_id
    JOIN kegiatan k ON k.kegiatan_id = s.kegiatan_id
    WHERE pr.pengguna_id = ?
    ORDER BY s.tanggal_sesi DESC, s.sesi_id DESC
    LIMIT 100`, [uid]);

  const [kepanitiaan] = await pool.execute(`
    SELECT k.nama_kegiatan, k.tanggal_acara, s.nama_sie, j.nama_jabatan,
           f.kehadiran_rapat, f.kehadiran_hari_h, f.skor_kinerja, f.kelas_kinerja
    FROM panitia_kegiatan pk
    JOIN kegiatan k ON k.kegiatan_id = pk.kegiatan_id
    JOIN sie s ON s.sie_id = pk.sie_id
    JOIN jabatan j ON j.jabatan_id = pk.jabatan_id
    LEFT JOIN fact_kinerja_kepanitiaan f ON f.anggota_key = pk.pengguna_id AND f.kegiatan_key = pk.kegiatan_id
    WHERE pk.pengguna_id = ?
    ORDER BY k.tanggal_acara DESC`, [uid]);

  res.json({ user: req.session.user, sesiTerbuka, riwayat, kepanitiaan });
}));

router.post('/absen', handle(async (req, res) => {
  const uid = req.session.user.pengguna_id;
  const sesiId = id(req.body?.sesi_id, 'Sesi');
  const kode = String(req.body?.kode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(kode)) throw bad('Kode absen terdiri dari 6 karakter huruf/angka.');

  const [[s]] = await pool.execute(`
    SELECT s.sesi_id, s.status, s.kode_absen, s.nama_sesi, pk.panitia_id
    FROM sesi_absensi s
    LEFT JOIN panitia_kegiatan pk ON pk.kegiatan_id = s.kegiatan_id AND pk.pengguna_id = ?
    WHERE s.sesi_id = ?`, [uid, sesiId]);
  if (!s || !s.panitia_id) throw httpError(404, 'Sesi tidak ditemukan atau Anda bukan panitia kegiatan ini.');
  if (s.status !== 'Dibuka') throw bad('Sesi absen ini belum dibuka atau sudah ditutup oleh admin.');

  const salah = req.session.salahKode || {};
  if ((salah[sesiId] || 0) >= BATAS_SALAH_KODE) {
    throw httpError(429, 'Terlalu banyak kode salah untuk sesi ini. Minta admin memeriksa kehadiran Anda.');
  }
  if (kode !== s.kode_absen) {
    salah[sesiId] = (salah[sesiId] || 0) + 1;
    req.session.salahKode = salah;
    throw bad(`Kode absen salah. Sisa percobaan: ${BATAS_SALAH_KODE - salah[sesiId]}.`);
  }

  const [ins] = await pool.execute(`INSERT IGNORE INTO presensi (sesi_id, pengguna_id, status_hadir, sumber)
    VALUES (?, ?, 'Hadir', 'Mandiri')`, [sesiId, uid]);
  if (!ins.affectedRows) throw httpError(409, 'Anda sudah tercatat pada sesi ini.');
  res.json({ ok: true, pesan: `Kehadiran pada "${s.nama_sesi}" berhasil dicatat.` });
}));

module.exports = router;
