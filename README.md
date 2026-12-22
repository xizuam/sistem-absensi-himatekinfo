# Sistem Analitik Data Warehouse dan Klasifikasi Kinerja Anggota HIMA dalam Kepanitiaan

Aplikasi web berbasis **Node.js (Express)** dan **MySQL 8.4** dengan tiga peran (**Super Admin**, **Ketua Divisi**, dan **Anggota**), sistem **absensi sesi berkode 6 karakter**, ETL otomatis **Star Schema Data Warehouse** (5 tabel dimensi + 1 tabel fakta), serta **klasifikasi kinerja berbasis aturan kehadiran** khusus Acara HIMA (Umum).

## Hak Akses 3 Peran
- **Super Admin (`admin`):**
  - Menunjuk/mengganti **Ketua Divisi** pada 5 divisi (**Inroh**, **Kesekretariatan**, **Ristek**, **SBM**, **Kominfo**).
  - Mengelola anggota, seluruh acara (Acara HIMA Umum & kegiatan divisi), sesi absensi, koreksi presensi, aturan klasifikasi, Dasbor Eksekutif DW, dan ekspor Excel (`.xlsx`) 8 sheet.
- **Ketua Divisi (login NIM sendiri):**
  - Membuat & mengelola acara khusus divisinya (default peserta: seluruh anggota HIMA), membuka/menutup sesi absensi berkode, koreksi presensi divisinya, serta absen mandiri di tab *Absensi Saya*.
- **Anggota (login NIM sendiri):**
  - Mencatat kehadiran (**Hadir**) pada sesi yang sedang dibuka dengan kode 6 karakter, melihat rekap kinerja pribadi, riwayat presensi, dan mengganti password sendiri.

---

## Cara Menjalankan Lokal (Docker MySQL 8.4)
```powershell
docker compose up -d
npm.cmd run db:init
npm.cmd start
```
Buka **http://localhost:3000**.
- **Super Admin:** NIM `admin` | Password `admin123`
- **Anggota demo:** NIM `231106040001` | Password `231106040001`

---

## Cara Deploy Online Gratis (Tanpa Localhost) via GitHub + Render + TiDB Cloud
Aplikasi sudah dilengkapi **auto-init database** (`src/bootstrap.js`), `trust proxy` untuk HTTPS, dan dukungan **TLS/SSL MySQL Cloud**.

### 1. Buat Database MySQL Cloud Gratis (TiDB Cloud Serverless)
1. Daftar gratis di **https://tidbcloud.com** (bisa login dengan GitHub, tanpa kartu kredit).
2. Buat cluster **Serverless** (pilih region **Singapore** agar cepat dari Indonesia).
3. Klik **Connect → Connect with: General / Node.js**, lalu klik **Generate Password** dan catat:
   - `Host` → untuk `DB_HOST`
   - `Port` (`4000`) → untuk `DB_PORT`
   - `Username` → untuk `DB_USER`
   - `Password` → untuk `DB_PASSWORD`
   - `Database` (`test` atau buat database `dw_hima_kepanitiaan` di SQL Editor TiDB) → untuk `DB_NAME`

### 2. Deploy Web Service Gratis di Render
1. Daftar gratis di **https://render.com** menggunakan akun GitHub.
2. Klik **New + → Web Service** (atau **Blueprint** karena repo ini sudah punya `render.yaml`), lalu pilih repo `sistem-absensi-himatekinfo`.
3. Pastikan pengaturan:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Pada tab **Environment**, isi variabel berikut:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = *(isi teks acak panjang, mis. 32+ karakter)*
   - `ADMIN_PASSWORD` = `admin123` *(atau password kuat pilihanmu)*
   - `DB_SSL` = `true`
   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` *(sesuai data dari TiDB Cloud / Aiven)*
   - *(Opsional)* `INIT_EMPTY` = `false` *(isi `true` jika ingin mulai kosong tanpa 18 anggota demo)*
5. Klik **Deploy Web Service**. Saat server pertama kali menyala pada database kosong, seluruh tabel OLTP + Star Schema + akun `admin` akan **dibuat otomatis** tanpa perlu terminal manual.
6. Setelah status **Live**, buka link publik `https://<nama-app>.onrender.com` dari laptop atau HP mana saja.
