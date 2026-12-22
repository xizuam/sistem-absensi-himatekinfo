// Inisialisasi ulang skema MySQL (OLTP + Star Schema DW), akun Super Admin, dan data demo.
// Jalankan: npm.cmd run db:init          (dengan data demo siap pakai)
//           npm.cmd run db:init:kosong   (hanya skema + master + akun Super Admin)
require('dotenv').config();
const { bootstrapDatabase } = require('../src/bootstrap');
const { pool } = require('../src/db');

const KOSONG = process.argv.includes('--kosong');

bootstrapDatabase({ kosong: KOSONG, force: true })
  .then((r) => {
    console.log(`ETL Star Schema selesai: ${r.fakta} baris fact_kinerja_kepanitiaan.`);
    return pool.end();
  })
  .catch((err) => {
    console.error('Gagal menginisialisasi database:', err.message);
    process.exit(1);
  });
