// Middleware sesi berbasis cookie bertanda tangan HMAC-SHA256 (stateless — kompatibel dengan Vercel Serverless & localhost).
const crypto = require('crypto');

function createCookieSession({ name = 'hima.sid', secret, maxAgeMs = 8 * 60 * 60 * 1000 } = {}) {
  const key = String(secret || 'hima-dev-fallback-secret-ganti-di-env');

  function sign(dataB64) {
    return crypto.createHmac('sha256', key).update(dataB64).digest('base64url');
  }

  function parseCookie(header) {
    if (!header) return null;
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      if (part.slice(0, idx).trim() === name) {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
    return null;
  }

  function decode(raw) {
    if (!raw || !raw.includes('.')) return {};
    const [b64, sig] = raw.split('.');
    if (!b64 || !sig) return {};
    const expected = sign(b64);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return {};
    try {
      const obj = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
      if (!obj || typeof obj !== 'object') return {};
      if (obj._exp && Date.now() > obj._exp) return {};
      delete obj._exp;
      return obj;
    } catch {
      return {};
    }
  }

  function encode(data) {
    const payload = { ...data, _exp: Date.now() + maxAgeMs };
    const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return `${b64}.${sign(b64)}`;
  }

  function isSecure(req) {
    return req.secure || req.headers['x-forwarded-proto'] === 'https';
  }

  return function cookieSessionMiddleware(req, res, next) {
    const initial = decode(parseCookie(req.headers.cookie));
    const initialSnap = JSON.stringify(initial);
    let destroyed = false;

    const session = { ...initial };
    Object.defineProperties(session, {
      regenerate: {
        enumerable: false,
        value(cb) {
          for (const k of Object.keys(session)) delete session[k];
          destroyed = false;
          if (cb) cb();
        },
      },
      destroy: {
        enumerable: false,
        value(cb) {
          for (const k of Object.keys(session)) delete session[k];
          destroyed = true;
          res.clearCookie(name, { httpOnly: true, sameSite: 'lax', secure: isSecure(req), path: '/' });
          if (cb) cb();
        },
      },
    });
    req.session = session;

    const origWriteHead = res.writeHead.bind(res);
    let committed = false;
    function commitCookie() {
      if (committed || res.headersSent) return;
      committed = true;
      if (destroyed) return;
      const nowSnap = JSON.stringify(session);
      if (nowSnap === initialSnap) return;
      if (Object.keys(session).length === 0) {
        res.clearCookie(name, { httpOnly: true, sameSite: 'lax', secure: isSecure(req), path: '/' });
      } else {
        res.cookie(name, encode(session), {
          httpOnly: true,
          sameSite: 'lax',
          secure: isSecure(req),
          maxAge: maxAgeMs,
          path: '/',
        });
      }
    }

    res.writeHead = function writeHeadPatched(...args) {
      commitCookie();
      return origWriteHead(...args);
    };
    const origEnd = res.end.bind(res);
    res.end = function endPatched(...args) {
      commitCookie();
      return origEnd(...args);
    };

    next();
  };
}

module.exports = { createCookieSession };
