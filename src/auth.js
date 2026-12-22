// Hash password (scrypt bawaan Node) dan middleware hak akses.
const crypto = require('crypto');

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain, stored) {
  const [algo, salt, hash] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(plain), salt, expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

const requireLogin = (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  next();
};

const requireRole = (...peranList) => (req, res, next) => {
  if (!req.session.user) return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  if (!peranList.includes(req.session.user.peran)) return res.status(403).json({ error: 'Anda tidak memiliki akses ke fitur ini.' });
  next();
};

module.exports = { hashPassword, verifyPassword, requireLogin, requireRole };
