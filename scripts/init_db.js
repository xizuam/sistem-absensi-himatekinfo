// Inisialisasi skema MySQL (OLTP + Star Schema DW), akun admin, master sie/jabatan, dan data demo.
// Jalankan: npm.cmd run db:init          (dengan data demo siap pakai)
//           npm.cmd run db:init:kosong   (hanya skema + master + akun admin)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { hashPassword } = require('../src/auth');
const { PENGATURAN_DEFAULT } = require('../src/klasifikasi');
const { refreshDW } = require('../src/etl');
const { pool } = require('../src/db');

const KOSONG = process.argv.includes('--kosong');

const SIE = [
  ['ACR', 'Sie Acara', 'Rundown, pengisi acara, dan alur pelaksanaan'],
  ['HMS', 'Sie Humas', 'Publikasi eksternal, undangan, dan relasi mitra'],
  ['PDD', 'Sie PDD', 'Publikasi, dekorasi, dan dokumentasi'],
  ['PKP', 'Sie Perlengkapan', 'Logistik, peralatan, dan tata ruang'],
  ['KSM', 'Sie Konsumsi', 'Penyediaan konsumsi panitia dan peserta'],
  ['DNU', 'Sie Dana Usaha', 'Sponsorship, penjualan, dan penggalangan dana'],
];

const JABATAN = [
  ['Koordinator Sie', 5],
  ['Wakil Koordinator Sie', 4],
  ['Sekretaris Sie', 3],
  ['Staf Senior', 2],
  ['Staf Anggota', 1],
];

const ANGGOTA_DEMO = [
  ['231106040001', 'Ahmad Pratama', 2023, 'Inroh'],
  ['231106040002', 'Citra Lestari', 2023, 'Kominfo'],
  ['231106040003', 'Fajar Hidayat', 2023, 'Ristek'],
  ['231106040004', 'Gita Kusuma', 2023, 'SBM'],
  ['231106040005', 'Indra Nugroho', 2023, 'Kesekretariatan'],
  ['231106040006', 'Kartika Maharani', 2023, 'Inroh'],
  ['241106040001', 'Lukman Firmansyah', 2024, 'Kesekretariatan'],
  ['241106040002', 'Maya Anggraini', 2024, 'Kominfo'],
  ['241106040003', 'Nanda Setiawan', 2024, 'Ristek'],
  ['241106040004', 'Putri Puspita', 2024, 'SBM'],
  ['241106040005', 'Rizky Ramadhan', 2024, 'Inroh'],
  ['241106040006', 'Sari Wulandari', 2024, 'Kesekretariatan'],
  ['251106040001', 'Taufik Hakim', 2025, 'Ristek'],
  ['251106040002', 'Vina Safitri', 2025, 'Kominfo'],
  ['251106040003', 'Wahyu Prasetyo', 2025, 'SBM'],
  ['251106040004', 'Zahra Utami', 2025, 'Inroh'],
  ['251106040005', 'Bayu Wijaya', 2025, 'Kesekretariatan'],
  ['251106040006', 'Intan Permata', 2025, 'Kominfo'],
];

const KEGIATAN_DEMO = [
  ['K01', 'Seminar Nasional Teknologi Informasi 2025', 'Nasional', '2025-10-18', 'Auditorium Kampus'],
  ['K02', 'Latihan Kepemimpinan Mahasiswa (LKM) 2025', 'Internal', '2025-11-22', 'Villa Puncak'],
  ['K03', 'Workshop Pengembangan Web 2026', 'Regional', '2026-03-14', 'Lab Komputer Terpadu'],
  ['K04', 'Dies Natalis HIMA 2026', 'Internal', '2026-12-28', 'Gedung Serbaguna'],
];

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
  });

  console.log(`Terhubung ke MySQL ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`);
  const ddl = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
  await conn.query(ddl);
  console.log('Skema OLTP + Star Schema Data Warehouse berhasil dibuat.');

  await conn.query('INSERT INTO sie (kode_sie, nama_sie, fokus_tugas) VALUES ?', [SIE]);
  await conn.query('INSERT INTO jabatan (nama_jabatan, level_tanggung_jawab) VALUES ?', [JABATAN]);
  await conn.query('INSERT INTO pengaturan (kunci, nilai) VALUES ?', [Object.entries(PENGATURAN_DEFAULT)]);

  const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
  await conn.execute(
    `INSERT INTO pengguna (nim, nama_lengkap, angkatan, bidang_hima, peran, password_hash)
     VALUES ('admin', 'Super Admin BPH HIMA', NULL, NULL, 'super_admin', ?)`,
    [hashPassword(adminPass)]
  );
  console.log(`Akun Super Admin dibuat -> NIM: admin | Password: ${adminPass}`);

  if (!KOSONG) {
    // 1. Anggota demo (password awal = NIM masing-masing)
    const anggotaIds = [];
    for (const [nim, nama, angkatan, bidang] of ANGGOTA_DEMO) {
      const [ins] = await conn.execute(
        `INSERT INTO pengguna (nim, nama_lengkap, angkatan, bidang_hima, peran, password_hash)
         VALUES (?, ?, ?, ?, 'anggota', ?)`,
        [nim, nama, angkatan, bidang, hashPassword(nim)]
      );
      anggotaIds.push(ins.insertId);
    }

    // 2. Kegiatan demo
    const kegiatanIds = [];
    for (const [kode, nama, skala, tgl, lokasi] of KEGIATAN_DEMO) {
      const [ins] = await conn.execute(
        'INSERT INTO kegiatan (kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, lokasi) VALUES (?, ?, ?, ?, ?)',
        [kode, nama, skala, tgl, lokasi]
      );
      kegiatanIds.push(ins.insertId);
    }

    // 3. Penugasan panitia & sesi absensi realistis (membentuk distribusi Sangat Baik, Cukup, Perlu Pembinaan)
    const profilStatus = (anggotaIdx, sesiIdx) => {
      // 7 anggota rajin (Sangat Baik), 7 sedang (Cukup), 4 kurang aktif (Perlu Pembinaan)
      if (anggotaIdx < 7) return (anggotaIdx + sesiIdx) % 9 === 0 ? 'Izin' : 'Hadir';
      if (anggotaIdx < 14) {
        const m = (anggotaIdx * 3 + sesiIdx) % 5;
        return m === 0 ? 'Alpa' : m === 1 ? 'Izin' : 'Hadir';
      }
      const m = (anggotaIdx + sesiIdx * 2) % 4;
      return m === 0 ? 'Hadir' : m === 1 ? 'Izin' : 'Alpa';
    };

    const sesiTemplate = [
      // K01 (selesai)
      [
        ['Rapat Pembentukan Panitia', 'Rapat', '2025-09-10', 'HIMA01', 'Ditutup'],
        ['Rapat Koordinasi 1', 'Rapat', '2025-09-24', 'HIMA02', 'Ditutup'],
        ['Rapat Gladi Bersih', 'Rapat', '2025-10-14', 'HIMA03', 'Ditutup'],
        ['Pelaksanaan Hari-H Seminar', 'Hari-H', '2025-10-18', 'HIMA04', 'Ditutup'],
      ],
      // K02 (selesai)
      [
        ['Rapat Persiapan LKM', 'Rapat', '2025-10-25', 'LKM25A', 'Ditutup'],
        ['Rapat Teknis Lapangan', 'Rapat', '2025-11-12', 'LKM25B', 'Ditutup'],
        ['Pelaksanaan Hari-H LKM', 'Hari-H', '2025-11-22', 'LKM25C', 'Ditutup'],
      ],
      // K03 (selesai)
      [
        ['Rapat Konsep Workshop', 'Rapat', '2026-02-07', 'WKS26A', 'Ditutup'],
        ['Rapat Persiapan Lab', 'Rapat', '2026-02-28', 'WKS26B', 'Ditutup'],
        ['Rapat Finalisasi', 'Rapat', '2026-03-10', 'WKS26C', 'Ditutup'],
        ['Pelaksanaan Hari-H Workshop', 'Hari-H', '2026-03-14', 'WKS26D', 'Ditutup'],
      ],
      // K04 (sedang berjalan: 2 rapat tertutup + 1 sesi SEDANG DIBUKA untuk langsung diuji anggota!)
      [
        ['Rapat Perdana Dies Natalis', 'Rapat', '2026-12-05', 'DIES01', 'Ditutup'],
        ['Rapat Evaluasi Persiapan', 'Rapat', '2026-12-15', 'DIES02', 'Ditutup'],
        ['Rapat Pemantapan Hari-H (Sedang Dibuka)', 'Rapat', '2026-12-22', 'HIMA26', 'Dibuka'],
      ],
    ];

    for (let ki = 0; ki < kegiatanIds.length; ki++) {
      const kid = kegiatanIds[ki];
      const peserta = [];
      for (let ai = 0; ai < anggotaIds.length; ai++) {
        // K04 melibatkan seluruh 18 anggota agar akun anggota mana pun bisa langsung coba absen!
        if (ki < 3 && (ai + ki) % 6 === 5) continue;
        const sieId = (ai % 6) + 1;
        const jabId = ai < 6 ? 1 : ai < 12 ? 3 : 5;
        await conn.execute(
          'INSERT INTO panitia_kegiatan (kegiatan_id, pengguna_id, sie_id, jabatan_id) VALUES (?, ?, ?, ?)',
          [kid, anggotaIds[ai], sieId, jabId]
        );
        peserta.push({ ai, uid: anggotaIds[ai] });
      }

      for (let si = 0; si < sesiTemplate[ki].length; si++) {
        const [namaSesi, jenis, tgl, kode, status] = sesiTemplate[ki][si];
        const [insS] = await conn.execute(
          `INSERT INTO sesi_absensi (kegiatan_id, nama_sesi, jenis_sesi, tanggal_sesi, kode_absen, status, dibuka_pada, ditutup_pada)
           VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)`,
          [kid, namaSesi, jenis, tgl, kode, status, status === 'Ditutup' ? new Date() : null]
        );
        if (status === 'Ditutup') {
          const batch = peserta.map(({ ai, uid }) => {
            const st = profilStatus(ai, ki * 4 + si);
            const sumber = st === 'Hadir' ? 'Mandiri' : st === 'Izin' ? 'Admin' : 'Otomatis';
            const ket = st === 'Izin' ? 'Izin kegiatan akademik' : st === 'Alpa' ? 'Tidak absen hingga sesi ditutup' : null;
            return [insS.insertId, uid, st, sumber, ket];
          });
          await conn.query('INSERT INTO presensi (sesi_id, pengguna_id, status_hadir, sumber, keterangan) VALUES ?', [batch]);
        }
      }
    }

    console.log(`Data demo dibuat: ${ANGGOTA_DEMO.length} anggota (password awal = NIM), ${KEGIATAN_DEMO.length} kegiatan, dan 1 sesi terbuka (kode: HIMA26).`);
  }

  await conn.end();
  const etl = await refreshDW();
  console.log(`ETL Star Schema selesai: ${etl.fakta} baris fact_kinerja_kepanitiaan.`);
  await pool.end();
})().catch((err) => {
  console.error('Gagal menginisialisasi database:', err.message);
  process.exit(1);
});
