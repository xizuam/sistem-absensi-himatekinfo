// ETL: memuat ulang Star Schema (5 dimensi + 1 fakta) dari tabel operasional.
// Hanya sesi berstatus "Ditutup" yang dihitung; panitia tanpa catatan pada sesi tertutup dianggap Alpa.
const { pool } = require('./db');
const { bacaPengaturan, klasifikasi } = require('./klasifikasi');

async function jalankanEtl() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const p = await bacaPengaturan(conn);

    // Extract + Transform + Load dimensi
    await conn.query('DELETE FROM fact_kinerja_kepanitiaan');
    for (const t of ['dim_anggota_hima', 'dim_kegiatan', 'dim_sie_kepanitiaan', 'dim_jabatan_panitia', 'dim_periode']) {
      await conn.query(`DELETE FROM ${t}`);
    }
    await conn.query(`INSERT INTO dim_anggota_hima (anggota_key, nim, nama_lengkap, angkatan, bidang_hima)
      SELECT pengguna_id, nim, nama_lengkap, angkatan, bidang_hima FROM pengguna WHERE peran IN ('anggota', 'ketua_divisi')`);
    await conn.query(`INSERT INTO dim_kegiatan (kegiatan_key, kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, divisi)
      SELECT kegiatan_id, kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, divisi FROM kegiatan`);
    await conn.query(`INSERT INTO dim_sie_kepanitiaan (sie_key, kode_sie, nama_sie, fokus_tugas)
      SELECT sie_id, kode_sie, nama_sie, fokus_tugas FROM sie`);
    await conn.query(`INSERT INTO dim_jabatan_panitia (jabatan_key, nama_jabatan, level_tanggung_jawab)
      SELECT jabatan_id, nama_jabatan, level_tanggung_jawab FROM jabatan`);

    // Periode kepengurusan: Agustus–Juli; semester Ganjil = Agustus–Januari.
    const TAHUN = `IF(MONTH(k.tanggal_acara) >= 8,
      CONCAT(YEAR(k.tanggal_acara), '/', YEAR(k.tanggal_acara) + 1),
      CONCAT(YEAR(k.tanggal_acara) - 1, '/', YEAR(k.tanggal_acara)))`;
    const SEMESTER = `IF(MONTH(k.tanggal_acara) >= 8 OR MONTH(k.tanggal_acara) = 1, 'Ganjil', 'Genap')`;
    await conn.query(`INSERT INTO dim_periode (tahun_kepengurusan, semester)
      SELECT DISTINCT ${TAHUN}, ${SEMESTER} FROM kegiatan k`);

    // Fakta: rekap kehadiran per panitia per kegiatan.
    // Aturan klasifikasi kinerja hanya berlaku untuk kegiatan umum (k.divisi IS NULL);
    // kegiatan divisi tetap mencatat kehadiran, namun skor_kinerja = NULL & kelas_kinerja = 'Kegiatan Divisi'.
    const [rekap] = await conn.query(`
      SELECT pk.pengguna_id, pk.kegiatan_id, pk.sie_id, pk.jabatan_id, dp.periode_key, k.divisi,
        COALESCE(SUM(s.jenis_sesi = 'Rapat'), 0) AS total_sesi_rapat,
        COALESCE(SUM(s.jenis_sesi = 'Rapat' AND pr.status_hadir = 'Hadir'), 0) AS hadir_rapat,
        COALESCE(SUM(s.jenis_sesi = 'Rapat' AND pr.status_hadir = 'Izin'), 0) AS izin_rapat,
        COALESCE(SUM(s.jenis_sesi = 'Hari-H'), 0) AS total_sesi_hari_h,
        COALESCE(SUM(s.jenis_sesi = 'Hari-H' AND pr.status_hadir = 'Hadir'), 0) AS hadir_hari_h,
        COALESCE(SUM(s.jenis_sesi = 'Hari-H' AND pr.status_hadir = 'Izin'), 0) AS izin_hari_h
      FROM panitia_kegiatan pk
      JOIN pengguna u ON u.pengguna_id = pk.pengguna_id AND u.peran IN ('anggota', 'ketua_divisi')
      JOIN kegiatan k ON k.kegiatan_id = pk.kegiatan_id
      JOIN dim_periode dp ON dp.tahun_kepengurusan = ${TAHUN} AND dp.semester = ${SEMESTER}
      LEFT JOIN sesi_absensi s ON s.kegiatan_id = pk.kegiatan_id AND s.status = 'Ditutup'
      LEFT JOIN presensi pr ON pr.sesi_id = s.sesi_id AND pr.pengguna_id = pk.pengguna_id
      GROUP BY pk.panitia_id, pk.pengguna_id, pk.kegiatan_id, pk.sie_id, pk.jabatan_id, dp.periode_key, k.divisi`);

    const rows = rekap.map((r) => {
      const adalahKegiatanDivisi = Boolean(r.divisi);
      const n = Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'divisi').map(([k, v]) => [k, Number(v)]));
      const k = klasifikasi(n, p);
      return [
        n.pengguna_id, n.kegiatan_id, n.sie_id, n.jabatan_id, n.periode_key,
        n.total_sesi_rapat, n.hadir_rapat, n.izin_rapat, n.total_sesi_rapat - n.hadir_rapat - n.izin_rapat,
        n.total_sesi_hari_h, n.hadir_hari_h, n.izin_hari_h, n.total_sesi_hari_h - n.hadir_hari_h - n.izin_hari_h,
        k.kehadiran_rapat, k.kehadiran_hari_h,
        adalahKegiatanDivisi ? null : k.skor_kinerja,
        adalahKegiatanDivisi ? 'Kegiatan Divisi' : k.kelas_kinerja,
      ];
    });
    for (let i = 0; i < rows.length; i += 500) {
      await conn.query(`INSERT INTO fact_kinerja_kepanitiaan
        (anggota_key, kegiatan_key, sie_key, jabatan_key, periode_key,
         total_sesi_rapat, hadir_rapat, izin_rapat, alpa_rapat,
         total_sesi_hari_h, hadir_hari_h, izin_hari_h, alpa_hari_h,
         kehadiran_rapat, kehadiran_hari_h, skor_kinerja, kelas_kinerja) VALUES ?`, [rows.slice(i, i + 500)]);
    }

    await conn.commit();
    return { fakta: rows.length, waktu: new Date().toISOString() };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// Antrikan ETL agar tidak berjalan bersamaan.
let antrian = Promise.resolve();
let terakhir = null;
function refreshDW() {
  const job = antrian.then(jalankanEtl).then((r) => { terakhir = r; return r; });
  antrian = job.catch(() => {});
  return job;
}

module.exports = { refreshDW, etlTerakhir: () => terakhir };
