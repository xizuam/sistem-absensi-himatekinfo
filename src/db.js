// Koneksi pool MySQL bersama (mendukung Docker lokal, Render + TiDB/Aiven SSL, dan Railway).
require('dotenv').config();
const mysql = require('mysql2/promise');

function getDbConfig(extra = {}) {
  const uri = process.env.DATABASE_URL || process.env.MYSQL_URL || '';
  let cfg;

  if (uri) {
    const u = new URL(uri);
    cfg = {
      host: u.hostname,
      port: Number(u.port) || 3306,
      database: u.pathname.replace(/^\//, ''),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
    };
  } else {
    cfg = {
      host: process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || process.env.MYSQLPORT) || 3307,
      database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'dw_hima_kepanitiaan',
      user: process.env.DB_USER || process.env.MYSQLUSER || 'admin_hima',
      password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
    };
  }

  const hostLower = String(cfg.host || '').toLowerCase();
  const butuhSsl =
    String(process.env.DB_SSL || '').toLowerCase() === 'true' ||
    /ssl(-mode)?=(required|true)/i.test(uri) ||
    hostLower.includes('tidbcloud.com') ||
    hostLower.includes('aivencloud.com') ||
    hostLower.includes('planetscale');

  if (butuhSsl) {
    cfg.ssl = {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: String(process.env.DB_SSL_REJECT_UNAUTHORIZED || 'false').toLowerCase() === 'true',
    };
  }

  return {
    ...cfg,
    decimalNumbers: true,
    dateStrings: true,
    allowPublicKeyRetrieval: true,
    ...extra,
  };
}

const pool = mysql.createPool(getDbConfig({
  waitForConnections: true,
  connectionLimit: 10,
}));

module.exports = { pool, getDbConfig };
