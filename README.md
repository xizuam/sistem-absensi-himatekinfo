# Sistem Analitik Data Warehouse dan Klasifikasi Kinerja Anggota HIMA dalam Kepanitiaan

Aplikasi web berbasis **Node.js (Express)** dan **MySQL 8.4** dengan tiga peran (**Super Admin**, **Ketua Divisi**, dan **Anggota**), sistem **absensi sesi berkode 6 karakter**, ETL otomatis **Star Schema Data Warehouse** (5 tabel dimensi + 1 tabel fakta), serta **klasifikasi kinerja berbasis aturan kehadiran** khusus Acara HIMA (Umum).

## Hak Akses 3 Peran
- **Super Admin (`admin`):**
  - Menunjuk/mengganti **Ketua Divisi** pada 6 divisi (**Inroh**, **Kesekretariatan**, **Ristek**, **SBM**, **Kominfo**, **Anggota Muda**).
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

## Cara Deploy Online Gratis (Tanpa Kartu Kredit) — Vercel + TiDB Cloud
Aplikasi menggunakan **signed cookie session** (`src/session.js`), **auto-init database** (`src/bootstrap.js`), dan **TLS/SSL MySQL Cloud** sehingga langsung berjalan di Vercel Serverless tanpa kartu kredit.

### 1. Database MySQL Cloud Gratis (TiDB Cloud Starter / Serverless)
1. Daftar gratis di **https://tidbcloud.com** (login dengan GitHub, tanpa kartu kredit).
2. Klik **Create Resource** → pilih plan **Starter / Serverless (Free)**, region **Singapore (`ap-southeast-1`)**.
3. Setelah aktif, klik cluster → **Connect → Node.js / General** → klik **Generate Password** dan catat:
   - `Host` → `DB_HOST`
   - `Port` (`4000`) → `DB_PORT`
   - `Username` → `DB_USER`
   - `Password` → `DB_PASSWORD`
   - `Database` (`test` atau buat database `dw_hima_kepanitiaan`) → `DB_NAME`

### 2. Deploy di Vercel (100% Gratis, Tanpa Kartu Kredit)
1. Push kode terbaru ke GitHub (`git add . && git commit -m "Dukungan deploy Vercel" && git push origin main`).
2. Buka **https://vercel.com** → login dengan akun **GitHub**.
3. Klik **Add New… → Project**, lalu **Import** repo **`sistem-absensi-himatekinfo`**.
4. Biarkan *Framework Preset* = **Other**, lalu buka bagian **Environment Variables** dan tambahkan:
   - `DB_HOST` = *(Host dari TiDB Cloud)*
   - `DB_PORT` = `4000`
   - `DB_NAME` = `test` *(atau nama database yang kamu buat di TiDB)*
   - `DB_USER` = *(Username dari TiDB Cloud)*
   - `DB_PASSWORD` = *(Password dari TiDB Cloud)*
   - `DB_SSL` = `true`
   - `SESSION_SECRET` = *(teks acak panjang 32+ karakter, mis. hasil acak huruf+angka)*
   - `ADMIN_PASSWORD` = `admin123` *(atau password Super Admin pilihanmu)*
   - `INIT_EMPTY` = `false` *(isi `true` jika ingin mulai kosong tanpa 18 anggota demo)*
5. Klik **Deploy**. Setelah selesai (~30 detik), buka link publik `https://<project>.vercel.app` dari laptop atau HP mana saja. Saat pertama kali dibuka, seluruh tabel OLTP + Star Schema + akun `admin` akan **dibuat otomatis** ke TiDB Cloud.
