// Server Express v2: Login 3 peran (super_admin, ketua_divisi, anggota), absensi sesi berkode, ETL Star Schema & klasifikasi berbasis aturan.
// Mendukung eksekusi lokal (`node server.js`) maupun Vercel Serverless (`api/index.js`).
require('dotenv').config();
const path = require('path');
const express = require('express');
const { createCookieSession } = require('./src/session');
const authRoutes = require('./src/routes_auth');
const adminRoutes = require('./src/routes_admin');
const ketuaRoutes = require('./src/routes_ketua');
const anggotaRoutes = require('./src/routes_anggota');
const { bootstrapDatabase } = require('./src/bootstrap');
const { refreshDW } = require('./src/etl');

const app = express();
const PUBLIC_DIR = path.join(__dirname, 'public');

// Penting agar cookie login bekerja di balik reverse proxy HTTPS (Vercel, Render, Railway).
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));
app.use(createCookieSession({
  name: 'hima.sid',
  secret: process.env.SESSION_SECRET || 'hima-default-secret-ganti-di-vercel-env',
  maxAgeMs: 8 * 60 * 60 * 1000, // 8 jam
}));

// Pastikan database terinisialisasi otomatis pada cold start pertama (terutama di Vercel + TiDB Cloud).
let initPromise = null;
function pastikanSiap() {
  if (!initPromise) {
    initPromise = (async () => {
      const boot = await bootstrapDatabase({ kosong: process.env.INIT_EMPTY === 'true', force: false });
      if (boot.initialized) {
        console.log(`Database baru diinisialisasi otomatis (${boot.fakta} baris fakta).`);
      } else if (boot.migrated || !process.env.VERCEL) {
        const r = await refreshDW();
        console.log(`ETL Star Schema selesai (${r.fakta} baris fakta).`);
      }
      return true;
    })().catch((err) => {
      initPromise = null; // coba lagi pada permintaan berikutnya jika koneksi sempat gagal
      throw err;
    });
  }
  return initPromise;
}

app.get('/health', (req, res) => res.json({ ok: true }));

function berandaPeran(u) {
  if (!u) return '/login';
  if (u.peran === 'super_admin') return '/admin';
  if (u.peran === 'ketua_divisi') return '/ketua';
  return '/anggota';
}

// Halaman berbasis peran (mencegah akses halaman yang bukan haknya).
app.get('/', (req, res) => res.redirect(berandaPeran(req.session.user)));

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(berandaPeran(req.session.user));
  res.sendFile(path.join(PUBLIC_DIR, 'login.html'));
});

app.get('/admin', (req, res) => {
  const u = req.session.user;
  if (!u) return res.redirect('/login');
  if (u.peran !== 'super_admin') return res.redirect(berandaPeran(u));
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.get('/ketua', (req, res) => {
  const u = req.session.user;
  if (!u) return res.redirect('/login');
  if (u.peran !== 'ketua_divisi') return res.redirect(berandaPeran(u));
  res.sendFile(path.join(PUBLIC_DIR, 'ketua.html'));
});

app.get('/anggota', (req, res) => {
  const u = req.session.user;
  if (!u) return res.redirect('/login');
  if (u.peran !== 'anggota') return res.redirect(berandaPeran(u));
  res.sendFile(path.join(PUBLIC_DIR, 'anggota.html'));
});

// Blokir akses langsung ke *.html agar semua halaman wajib lewat pemeriksaan peran di atas.
app.use((req, res, next) => {
  if (/\.html$/i.test(req.path)) return res.redirect('/');
  next();
});
app.use(express.static(PUBLIC_DIR, { index: false }));

// Pastikan DB siap sebelum melayani permintaan API.
app.use('/api', (req, res, next) => {
  pastikanSiap().then(() => next()).catch((err) => {
    console.error('Gagal menginisialisasi basis data:', err.message);
    res.status(503).json({ error: `Basis data belum siap: ${err.message}` });
  });
});

// REST API
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ketua', ketuaRoutes);
app.use('/api/anggota', anggotaRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint API tidak ditemukan.' }));

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  pastikanSiap().catch((err) => console.warn('Peringatan inisialisasi/ETL awal:', err.message));
  app.listen(PORT, () => console.log(`Sistem Analitik DW HIMA berjalan di http://localhost:${PORT}`));
}

module.exports = app;
