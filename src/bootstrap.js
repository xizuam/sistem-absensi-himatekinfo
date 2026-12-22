// Inisialisasi skema OLTP + Star Schema DW (idempoten untuk cloud deploy & bisa dipaksa lewat npm run db:init).
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { getDbConfig } = require('./db');
const { hashPassword } = require('./auth');
const { PENGATURAN_DEFAULT } = require('./klasifikasi');
const { refreshDW } = require('./etl');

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
  ['251106040001', 'Taufik Hakim', 2025, 'Anggota Muda'],
  ['251106040002', 'Vina Safitri', 2025, 'Anggota Muda'],
  ['251106040003', 'Wahyu Prasetyo', 2025, 'Anggota Muda'],
  ['251106040004', 'Zahra Utami', 2025, 'Anggota Muda'],
  ['251106040005', 'Bayu Wijaya', 2025, 'Anggota Muda'],
  ['251106040006', 'Intan Permata', 2025, 'Anggota Muda'],
];

const KEGIATAN_DEMO = [
  ['K01', 'Seminar Nasional Teknologi Informasi 2025', 'Nasional', '2025-10-18', 'Auditorium Kampus'],
  ['K02', 'Latihan Kepemimpinan Mahasiswa (LKM) 2025', 'Internal', '2025-11-22', 'Villa Puncak'],
  ['K03', 'Workshop Pengembangan Web 2026', 'Regional', '2026-03-14', 'Lab Komputer Terpadu'],
  ['K04', 'Dies Natalis HIMA 2026', 'Internal', '2026-12-28', 'Gedung Serbaguna'],
];

async function bootstrapDatabase({ kosong = false, force = false } = {}) {
  const cfg = getDbConfig({ multipleStatements: true });
  const conn = await mysql.createConnection(cfg);
  try {
    if (!force) {
      const [tables] = await conn.query("SHOW TABLES LIKE 'pengguna'");
      if (tables.length > 0) {
        // Migrasi satu kali: seluruh anggota dengan NIM berawalan 25 -> Divisi Anggota Muda.
        const [sudah] = await conn.query("SELECT nilai FROM pengaturan WHERE kunci = 'migrasi_nim25_am'");
        if (!sudah.length) {
          const [upd] = await conn.query(
            `UPDATE pengguna
             SET peran = IF(peran = 'ketua_divisi' AND bidang_hima <> 'Anggota Muda', 'anggota', peran),
                 bidang_hima = 'Anggota Muda'
             WHERE peran IN ('anggota', 'ketua_divisi') AND nim LIKE '25%'`
          );
          await conn.query("INSERT INTO pengaturan (kunci, nilai) VALUES ('migrasi_nim25_am', '1')");
          console.log(`Migrasi NIM 25* -> Anggota Muda selesai (${upd.affectedRows} anggota diperbarui).`);
          return { initialized: false, migrated: true };
        }
        return { initialized: false, migrated: false };
      }
      console.log('Database kosong terdeteksi — menjalankan inisialisasi skema & data awal secara otomatis...');
    }

    const ddl = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
    await conn.query(ddl);
    console.log(`Skema OLTP + Star Schema dibuat pada ${cfg.host}:${cfg.port}/${cfg.database}.`);

    await conn.query('INSERT INTO sie (kode_sie, nama_sie, fokus_tugas) VALUES ?', [SIE]);
    await conn.query('INSERT INTO jabatan (nama_jabatan, level_tanggung_jawab) VALUES ?', [JABATAN]);
    await conn.query('INSERT INTO pengaturan (kunci, nilai) VALUES ?', [
      [...Object.entries(PENGATURAN_DEFAULT), ['migrasi_nim25_am', '1']],
    ]);

    const adminPass = process.env.ADMIN_PASSWORD || 'admin123';
    await conn.execute(
      `INSERT INTO pengguna (nim, nama_lengkap, angkatan, bidang_hima, peran, password_hash)
       VALUES ('admin', 'Super Admin BPH HIMA', NULL, NULL, 'super_admin', ?)`,
      [hashPassword(adminPass)]
    );
    console.log('Akun Super Admin dibuat (NIM: admin).');

    if (!kosong) {
      const anggotaIds = [];
      for (const [nim, nama, angkatan, bidang] of ANGGOTA_DEMO) {
        const [ins] = await conn.execute(
          `INSERT INTO pengguna (nim, nama_lengkap, angkatan, bidang_hima, peran, password_hash)
           VALUES (?, ?, ?, ?, 'anggota', ?)`,
          [nim, nama, angkatan, bidang, hashPassword(nim)]
        );
        anggotaIds.push(ins.insertId);
      }

      const kegiatanIds = [];
      for (const [kode, nama, skala, tgl, lokasi] of KEGIATAN_DEMO) {
        const [ins] = await conn.execute(
          'INSERT INTO kegiatan (kode_kegiatan, nama_kegiatan, skala_acara, tanggal_acara, lokasi) VALUES (?, ?, ?, ?, ?)',
          [kode, nama, skala, tgl, lokasi]
        );
        kegiatanIds.push(ins.insertId);
      }

      const profilStatus = (anggotaIdx, sesiIdx) => {
        if (anggotaIdx < 7) return (anggotaIdx + sesiIdx) % 9 === 0 ? 'Izin' : 'Hadir';
        if (anggotaIdx < 14) {
          const m = (anggotaIdx * 3 + sesiIdx) % 5;
          return m === 0 ? 'Alpa' : m === 1 ? 'Izin' : 'Hadir';
        }
        const m = (anggotaIdx + sesiIdx * 2) % 4;
        return m === 0 ? 'Hadir' : m === 1 ? 'Izin' : 'Alpa';
      };

      const sesiTemplate = [
        [
          ['Rapat Pembentukan Panitia', 'Rapat', '2025-09-10', 'HIMA01', 'Ditutup'],
          ['Rapat Koordinasi 1', 'Rapat', '2025-09-24', 'HIMA02', 'Ditutup'],
          ['Rapat Gladi Bersih', 'Rapat', '2025-10-14', 'HIMA03', 'Ditutup'],
          ['Pelaksanaan Hari-H Seminar', 'Hari-H', '2025-10-18', 'HIMA04', 'Ditutup'],
        ],
        [
          ['Rapat Persiapan LKM', 'Rapat', '2025-10-25', 'LKM25A', 'Ditutup'],
          ['Rapat Teknis Lapangan', 'Rapat', '2025-11-12', 'LKM25B', 'Ditutup'],
          ['Pelaksanaan Hari-H LKM', 'Hari-H', '2025-11-22', 'LKM25C', 'Ditutup'],
        ],
        [
          ['Rapat Konsep Workshop', 'Rapat', '2026-02-07', 'WKS26A', 'Ditutup'],
          ['Rapat Persiapan Lab', 'Rapat', '2026-02-28', 'WKS26B', 'Ditutup'],
          ['Rapat Finalisasi', 'Rapat', '2026-03-10', 'WKS26C', 'Ditutup'],
          ['Pelaksanaan Hari-H Workshop', 'Hari-H', '2026-03-14', 'WKS26D', 'Ditutup'],
        ],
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
      console.log(`Data demo dibuat: ${ANGGOTA_DEMO.length} anggota, ${KEGIATAN_DEMO.length} kegiatan, 1 sesi terbuka (kode: HIMA26).`);
    }
  } finally {
    await conn.end();
  }

  const etl = await refreshDW();
  return { initialized: true, fakta: etl.fakta };
}

module.exports = { bootstrapDatabase };
