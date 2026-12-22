# Sistem Analitik Data Warehouse dan Klasifikasi Kinerja Anggota HIMA dalam Kepanitiaan

Aplikasi web berbasis **Node.js (Express)** dan **MySQL 8.4 (Docker)** dengan pemisahan peran **Admin** dan **Anggota**, sistem **absensi sesi berkode**, ETL **Star Schema Data Warehouse** (5 tabel dimensi + 1 tabel fakta), serta **klasifikasi kinerja berbasis aturan kehadiran** (tanpa Naive Bayes maupun C4.5).

## Hak Akses Peran
- **Admin (`admin`):**
  - Mengelola data **Anggota HIMA** (tambah, edit, aktif/nonaktif, reset password ke NIM, hapus).
  - Membuat & mengelola **Acara / Kegiatan**, menyusun **Panitia** (sie & jabatan), membuat **Sesi Absensi** (*Rapat* atau *Hari-H*), membuka/menutup sesi, membagikan/mengganti **kode absen 6 karakter**, dan mengoreksi status presensi (*Hadir / Izin / Alpa*).
  - Mengatur **Aturan Klasifikasi** (bobot kehadiran rapat vs. hari-H, bobot nilai izin, serta ambang batas *Sangat Baik* dan *Cukup*) yang langsung menjalankan ulang proses ETL Data Warehouse.
  - Melihat **Dasbor Eksekutif BPH HIMA** dan mengunduh laporan rapi berformat **Excel (`.xlsx`)**.
- **Anggota (login menggunakan NIM):**
  - Melihat sesi absensi yang **sedang dibuka** oleh admin untuk acara tempatnya menjadi panitia.
  - Mencatat kehadiran (**Hadir**) dengan memasukkan **kode absen 6 karakter** dari admin.
  - Melihat rekap kepanitiaan, status klasifikasi kinerja pribadi, riwayat presensi, serta mengganti password sendiri.

## Cara Menjalankan
Pastikan **Docker Desktop** sudah berjalan (*Engine running*), lalu di PowerShell (dalam folder proyek):

```powershell
docker compose up -d
npm.cmd run db:init
npm.cmd start
```

Buka **http://localhost:3000** di browser.

> Gunakan `npm.cmd run db:init:kosong` apabila ingin memulai dari database bersih (hanya akun admin + master sie/jabatan tanpa data demo).

### Akun Demo (hasil `npm.cmd run db:init`)
- **Admin:** NIM `admin` | Password `admin123` (dapat diubah di `.env` lewat `ADMIN_PASSWORD`)
- **Anggota (18 akun demo):** misalnya NIM `231106040001` | Password `231106040001` (password awal = NIM masing-masing)
- **Sesi Absen Terbuka Siap Uji:** *Rapat Pemantapan Hari-H* pada acara *Dies Natalis HIMA 2026* dengan kode absen **`HIMA26`**.

## Arsitektur Data
- **Tabel Operasional (OLTP):** `pengguna`, `sie`, `jabatan`, `kegiatan`, `panitia_kegiatan`, `sesi_absensi`, `presensi`, `pengaturan`.
- **Star Schema Data Warehouse:** `dim_anggota_hima`, `dim_kegiatan`, `dim_sie_kepanitiaan`, `dim_jabatan_panitia`, `dim_periode`, dan `fact_kinerja_kepanitiaan` (diisi ulang otomatis oleh `src/etl.js` setiap kali data/sesi/aturan berubah).
