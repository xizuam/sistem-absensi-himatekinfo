// Login, logout, profil, dan ganti password.
const express = require('express');
const { pool } = require('./db');
const { hashPassword, verifyPassword, requireLogin } = require('./auth');
const { handle, bad, httpError } = require('./util');

const router = express.Router();

// Batasi percobaan login gagal per IP (sederhana, di memori).
const gagalLogin = new Map();
const BATAS_GAGAL = 8;
const JEDA_MS = 10 * 60 * 1000;

router.post('/login', handle(async (req, res) => {
  const ip = req.ip;
  const catatan = gagalLogin.get(ip);
  if (catatan && catatan.n >= BATAS_GAGAL && Date.now() - catatan.t < JEDA_MS) {
    throw httpError(429, 'Terlalu banyak percobaan login gagal. Coba lagi dalam 10 menit.');
  }
  const nim = String(req.body?.nim || '').trim();
  const password = String(req.body?.password || '');
  if (!nim || !password) throw bad('NIM dan password wajib diisi.');

  const [[u]] = await pool.execute(
    'SELECT pengguna_id, nim, nama_lengkap, bidang_hima, peran, password_hash, aktif FROM pengguna WHERE nim = ?', [nim]);
  if (!u || !verifyPassword(password, u.password_hash)) {
    const c = gagalLogin.get(ip) || { n: 0, t: Date.now() };
    gagalLogin.set(ip, { n: c.n + 1, t: Date.now() });
    throw httpError(401, 'NIM atau password salah.');
  }
  if (!u.aktif) throw httpError(403, 'Akun Anda dinonaktifkan. Hubungi admin HIMA.');
  gagalLogin.delete(ip);

  await new Promise((ok, fail) => req.session.regenerate((e) => (e ? fail(e) : ok())));
  req.session.user = {
    pengguna_id: u.pengguna_id,
    nim: u.nim,
    nama_lengkap: u.nama_lengkap,
    bidang_hima: u.bidang_hima,
    peran: u.peran,
  };
  const arahkan = u.peran === 'super_admin' ? '/admin' : u.peran === 'ketua_divisi' ? '/ketua' : '/anggota';
  res.json({ user: req.session.user, arahkan });
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('hima.sid');
    res.json({ ok: true });
  });
});

router.get('/me', requireLogin, (req, res) => res.json({ user: req.session.user }));

router.post('/password', requireLogin, handle(async (req, res) => {
  const lama = String(req.body?.password_lama || '');
  const baru = String(req.body?.password_baru || '');
  if (baru.length < 6) throw bad('Password baru minimal 6 karakter.');
  const [[u]] = await pool.execute('SELECT password_hash FROM pengguna WHERE pengguna_id = ?', [req.session.user.pengguna_id]);
  if (!u || !verifyPassword(lama, u.password_hash)) throw bad('Password lama tidak sesuai.');
  await pool.execute('UPDATE pengguna SET password_hash = ? WHERE pengguna_id = ?', [hashPassword(baru), req.session.user.pengguna_id]);
  res.json({ ok: true });
}));

module.exports = router;
