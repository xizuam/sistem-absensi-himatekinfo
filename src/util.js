// Utilitas kecil bersama untuk router.
const crypto = require('crypto');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALFABET_KODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // tanpa huruf/angka yang mirip (I, L, O, 0, 1)

function buatKodeAbsen() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALFABET_KODE[crypto.randomInt(ALFABET_KODE.length)];
  return s;
}

const httpError = (status, message) => Object.assign(new Error(message), { status });
const bad = (msg) => httpError(400, msg);

const handle = (fn) => (req, res) => fn(req, res).catch((err) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Data sudah terdaftar (NIM, kode kegiatan, atau panitia ganda).' });
  if (err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST') {
    return res.status(503).json({ error: 'Basis data tidak dapat dihubungi. Pastikan container MySQL dw_hima_kepanitiaan berjalan.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

const teks = (v, max, label, wajib = true) => {
  const s = String(v ?? '').trim();
  if (wajib && !s) throw bad(`${label} wajib diisi.`);
  if (s.length > max) throw bad(`${label} maksimal ${max} karakter.`);
  return s || null;
};

const id = (v, label = 'ID') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw bad(`${label} tidak valid.`);
  return n;
};

const tanggal = (v, label) => {
  const s = String(v ?? '').trim();
  if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s))) throw bad(`${label} wajib berformat tanggal yang valid.`);
  return s;
};

module.exports = { buatKodeAbsen, httpError, bad, handle, teks, id, tanggal };
