// Klasifikasi kinerja panitia berbasis aturan (rule-based) dari persentase kehadiran.
const { pool } = require('./db');

const KELAS = ['Sangat Baik', 'Cukup', 'Perlu Pembinaan'];
const BELUM_DINILAI = 'Belum Dinilai';

const PENGATURAN_DEFAULT = {
  bobot_rapat: '60',        // % bobot kehadiran rapat dalam skor
  bobot_hari_h: '40',       // % bobot kehadiran hari-H dalam skor
  nilai_izin: '0.5',        // 1 izin dihitung setara 0,5 kehadiran
  ambang_sangat_baik: '85', // skor >= ambang -> Sangat Baik
  ambang_cukup: '60',       // skor >= ambang -> Cukup, di bawahnya Perlu Pembinaan
};

async function bacaPengaturan(conn = pool) {
  const [rows] = await conn.query('SELECT kunci, nilai FROM pengaturan');
  const out = { ...PENGATURAN_DEFAULT };
  for (const r of rows) {
    if (Object.prototype.hasOwnProperty.call(out, r.kunci)) out[r.kunci] = r.nilai;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Number(v)]));
}

function validasiPengaturan(p) {
  const n = (k) => Number(p[k]);
  const err = [];
  for (const k of Object.keys(PENGATURAN_DEFAULT)) if (!Number.isFinite(n(k))) err.push(`${k} wajib berupa angka`);
  if (err.length) return err.join(', ');
  if (n('bobot_rapat') < 0 || n('bobot_hari_h') < 0 || n('bobot_rapat') + n('bobot_hari_h') !== 100) return 'Bobot rapat + bobot hari-H harus berjumlah 100.';
  if (n('nilai_izin') < 0 || n('nilai_izin') > 1) return 'Nilai izin harus antara 0 dan 1.';
  if (!(n('ambang_cukup') >= 0 && n('ambang_cukup') < n('ambang_sangat_baik') && n('ambang_sangat_baik') <= 100)) {
    return 'Ambang harus memenuhi 0 ≤ ambang Cukup < ambang Sangat Baik ≤ 100.';
  }
  return null;
}

const r2 = (x) => Math.round(x * 100) / 100;

// rekap: { total_sesi_rapat, hadir_rapat, izin_rapat, total_sesi_hari_h, hadir_hari_h, izin_hari_h }
function klasifikasi(rekap, p) {
  const persen = (hadir, izin, total) => (total > 0 ? r2(((hadir + izin * p.nilai_izin) / total) * 100) : null);
  const kehadiran_rapat = persen(rekap.hadir_rapat, rekap.izin_rapat, rekap.total_sesi_rapat);
  const kehadiran_hari_h = persen(rekap.hadir_hari_h, rekap.izin_hari_h, rekap.total_sesi_hari_h);

  let skor = null;
  if (kehadiran_rapat != null && kehadiran_hari_h != null) {
    skor = r2((kehadiran_rapat * p.bobot_rapat + kehadiran_hari_h * p.bobot_hari_h) / 100);
  } else if (kehadiran_rapat != null) skor = kehadiran_rapat;
  else if (kehadiran_hari_h != null) skor = kehadiran_hari_h;

  let kelas = BELUM_DINILAI;
  if (skor != null) kelas = skor >= p.ambang_sangat_baik ? KELAS[0] : skor >= p.ambang_cukup ? KELAS[1] : KELAS[2];
  return { kehadiran_rapat, kehadiran_hari_h, skor_kinerja: skor, kelas_kinerja: kelas };
}

module.exports = { KELAS, BELUM_DINILAI, PENGATURAN_DEFAULT, bacaPengaturan, validasiPengaturan, klasifikasi };
