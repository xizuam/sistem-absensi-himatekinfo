// Server Express v2: Login peran (admin/anggota), absensi sesi berkode, ETL Star Schema & klasifikasi berbasis aturan.
require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const authRoutes = require('./src/routes_auth');
const adminRoutes = require('./src/routes_admin');
const ketuaRoutes = require('./src/routes_ketua');
const anggotaRoutes = require('./src/routes_anggota');
const { bootstrapDatabase } = require('./src/bootstrap');
const { refreshDW } = require('./src/etl');

const app = express();
const PUBLIC_DIR = path.join(__dirname, 'public');

// Penting agar cookie login bekerja di balik reverse proxy HTTPS (Render, Railway, dll).
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));
app.use(session({
  name: 'hima.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: 'auto',
    maxAge: 8 * 60 * 60 * 1000, // 8 jam
  },
}));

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

// REST API
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ketua', ketuaRoutes);
app.use('/api/anggota', anggotaRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint API tidak ditemukan.' }));

const PORT = Number(process.env.PORT) || 3000;
(async () => {
  try {
    const boot = await bootstrapDatabase({ kosong: process.env.INIT_EMPTY === 'true', force: false });
    if (boot.initialized) {
      console.log(`Database baru diinisialisasi otomatis (${boot.fakta} baris fakta).`);
    } else {
      const r = await refreshDW();
      console.log(`ETL awal Star Schema selesai (${r.fakta} baris fakta).`);
    }
  } catch (err) {
    console.warn('Peringatan inisialisasi/ETL awal:', err.message);
  }
})();

app.listen(PORT, () => console.log(`Sistem Analitik DW HIMA berjalan di http://localhost:${PORT}`));
