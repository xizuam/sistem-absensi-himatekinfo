-- Skema dw_hima_kepanitiaan v2
-- Bagian A: tabel operasional (OLTP) untuk login, acara, panitia, sesi & presensi.
-- Bagian B: Star Schema Data Warehouse (5 dimensi + 1 fakta) yang diisi oleh proses ETL (src/etl.js).
-- Dijalankan oleh: npm run db:init

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS fact_kinerja_kepanitiaan, dim_anggota_hima, dim_kegiatan, dim_sie_kepanitiaan,
  dim_jabatan_panitia, dim_periode, log_simulasi_klasifikasi, presensi_panitia, presensi, sesi_absensi,
  panitia_kegiatan, kegiatan, sie, jabatan, pengguna, pengaturan;
SET FOREIGN_KEY_CHECKS = 1;

-- ================= A. OLTP =================
CREATE TABLE pengguna (
  pengguna_id   INT AUTO_INCREMENT PRIMARY KEY,
  nim           VARCHAR(20) UNIQUE NOT NULL,          -- dipakai sebagai username login
  nama_lengkap  VARCHAR(100) NOT NULL,
  angkatan      SMALLINT NULL,
  bidang_hima   VARCHAR(40) NULL,
  peran         ENUM('super_admin', 'ketua_divisi', 'anggota') NOT NULL DEFAULT 'anggota',
  password_hash VARCHAR(200) NOT NULL,
  aktif         TINYINT(1) NOT NULL DEFAULT 1,
  dibuat_pada   DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE sie (
  sie_id      INT AUTO_INCREMENT PRIMARY KEY,
  kode_sie    VARCHAR(10) UNIQUE NOT NULL,
  nama_sie    VARCHAR(60) NOT NULL,
  fokus_tugas VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE jabatan (
  jabatan_id           INT AUTO_INCREMENT PRIMARY KEY,
  nama_jabatan         VARCHAR(40) UNIQUE NOT NULL,
  level_tanggung_jawab TINYINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE kegiatan (
  kegiatan_id   INT AUTO_INCREMENT PRIMARY KEY,
  kode_kegiatan VARCHAR(10) UNIQUE NOT NULL,
  nama_kegiatan VARCHAR(100) NOT NULL,
  skala_acara   ENUM('Internal', 'Regional', 'Nasional') NOT NULL DEFAULT 'Internal',
  tanggal_acara DATE NOT NULL,
  lokasi        VARCHAR(100) NULL,
  divisi        VARCHAR(40) NULL,                     -- NULL = Acara HIMA (Umum), isi = Kegiatan Divisi
  dibuat_oleh   INT NULL,
  dibuat_pada   DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (dibuat_oleh) REFERENCES pengguna(pengguna_id) ON DELETE SET NULL,
  INDEX idx_kegiatan_divisi (divisi)
) ENGINE=InnoDB;

CREATE TABLE panitia_kegiatan (
  panitia_id  INT AUTO_INCREMENT PRIMARY KEY,
  kegiatan_id INT NOT NULL,
  pengguna_id INT NOT NULL,
  sie_id      INT NOT NULL,
  jabatan_id  INT NOT NULL,
  UNIQUE KEY uq_panitia (kegiatan_id, pengguna_id),
  FOREIGN KEY (kegiatan_id) REFERENCES kegiatan(kegiatan_id) ON DELETE CASCADE,
  FOREIGN KEY (pengguna_id) REFERENCES pengguna(pengguna_id) ON DELETE CASCADE,
  FOREIGN KEY (sie_id) REFERENCES sie(sie_id),
  FOREIGN KEY (jabatan_id) REFERENCES jabatan(jabatan_id)
) ENGINE=InnoDB;

CREATE TABLE sesi_absensi (
  sesi_id      INT AUTO_INCREMENT PRIMARY KEY,
  kegiatan_id  INT NOT NULL,
  nama_sesi    VARCHAR(80) NOT NULL,
  jenis_sesi   ENUM('Rapat', 'Hari-H') NOT NULL DEFAULT 'Rapat',
  tanggal_sesi DATE NOT NULL,
  kode_absen   CHAR(6) NOT NULL,
  status       ENUM('Draf', 'Dibuka', 'Ditutup') NOT NULL DEFAULT 'Draf',
  dibuka_pada  DATETIME NULL,
  ditutup_pada DATETIME NULL,
  FOREIGN KEY (kegiatan_id) REFERENCES kegiatan(kegiatan_id) ON DELETE CASCADE,
  INDEX idx_sesi_status (status)
) ENGINE=InnoDB;

CREATE TABLE presensi (
  presensi_id  INT AUTO_INCREMENT PRIMARY KEY,
  sesi_id      INT NOT NULL,
  pengguna_id  INT NOT NULL,
  status_hadir ENUM('Hadir', 'Izin', 'Alpa') NOT NULL,
  sumber       ENUM('Mandiri', 'Admin', 'Otomatis') NOT NULL DEFAULT 'Mandiri',
  keterangan   VARCHAR(150) NULL,
  waktu_absen  DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_presensi (sesi_id, pengguna_id),
  FOREIGN KEY (sesi_id) REFERENCES sesi_absensi(sesi_id) ON DELETE CASCADE,
  FOREIGN KEY (pengguna_id) REFERENCES pengguna(pengguna_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE pengaturan (
  kunci VARCHAR(40) PRIMARY KEY,
  nilai VARCHAR(40) NOT NULL
) ENGINE=InnoDB;

-- ================= B. STAR SCHEMA DATA WAREHOUSE =================
CREATE TABLE dim_anggota_hima (
  anggota_key  INT PRIMARY KEY,           -- = pengguna_id
  nim          VARCHAR(20) NOT NULL,
  nama_lengkap VARCHAR(100) NOT NULL,
  angkatan     SMALLINT NULL,
  bidang_hima  VARCHAR(40) NULL
) ENGINE=InnoDB;

CREATE TABLE dim_kegiatan (
  kegiatan_key  INT PRIMARY KEY,          -- = kegiatan_id
  kode_kegiatan VARCHAR(10) NOT NULL,
  nama_kegiatan VARCHAR(100) NOT NULL,
  skala_acara   VARCHAR(20) NOT NULL,
  tanggal_acara DATE NOT NULL,
  divisi        VARCHAR(40) NULL
) ENGINE=InnoDB;

CREATE TABLE dim_sie_kepanitiaan (
  sie_key     INT PRIMARY KEY,
  kode_sie    VARCHAR(10) NOT NULL,
  nama_sie    VARCHAR(60) NOT NULL,
  fokus_tugas VARCHAR(120)
) ENGINE=InnoDB;

CREATE TABLE dim_jabatan_panitia (
  jabatan_key          INT PRIMARY KEY,
  nama_jabatan         VARCHAR(40) NOT NULL,
  level_tanggung_jawab TINYINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE dim_periode (
  periode_key        INT AUTO_INCREMENT PRIMARY KEY,
  tahun_kepengurusan VARCHAR(9) NOT NULL,
  semester           VARCHAR(10) NOT NULL,
  UNIQUE KEY uq_periode (tahun_kepengurusan, semester)
) ENGINE=InnoDB;

CREATE TABLE fact_kinerja_kepanitiaan (
  fakta_id          INT AUTO_INCREMENT PRIMARY KEY,
  anggota_key       INT NOT NULL,
  kegiatan_key      INT NOT NULL,
  sie_key           INT NOT NULL,
  jabatan_key       INT NOT NULL,
  periode_key       INT NOT NULL,
  total_sesi_rapat  SMALLINT NOT NULL,
  hadir_rapat       SMALLINT NOT NULL,
  izin_rapat        SMALLINT NOT NULL,
  alpa_rapat        SMALLINT NOT NULL,
  total_sesi_hari_h SMALLINT NOT NULL,
  hadir_hari_h      SMALLINT NOT NULL,
  izin_hari_h       SMALLINT NOT NULL,
  alpa_hari_h       SMALLINT NOT NULL,
  kehadiran_rapat   DECIMAL(5,2) NULL,
  kehadiran_hari_h  DECIMAL(5,2) NULL,
  skor_kinerja      DECIMAL(5,2) NULL,
  kelas_kinerja     VARCHAR(25) NOT NULL,
  FOREIGN KEY (anggota_key)  REFERENCES dim_anggota_hima(anggota_key),
  FOREIGN KEY (kegiatan_key) REFERENCES dim_kegiatan(kegiatan_key),
  FOREIGN KEY (sie_key)      REFERENCES dim_sie_kepanitiaan(sie_key),
  FOREIGN KEY (jabatan_key)  REFERENCES dim_jabatan_panitia(jabatan_key),
  FOREIGN KEY (periode_key)  REFERENCES dim_periode(periode_key)
) ENGINE=InnoDB;
