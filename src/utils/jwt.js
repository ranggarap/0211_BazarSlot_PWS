const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const TOKEN_ISSUER = 'bazarslot-api';
const DEV_FALLBACK_SECRET = 'bazarslot-dev-secret-ganti-sebelum-deploy';

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    // Jangan pernah memakai secret pengembangan di production.
    throw new Error('JWT_SECRET wajib diatur di environment production.');
  }
  return DEV_FALLBACK_SECRET;
}

/**
 * Access Token JWT HS256 tanpa klaim "exp" (berlaku sampai logout).
 * Klaim "sid" menunjuk baris refresh_tokens yang menjadi sesi login.
 */
function issueAccessToken(user, sessionId) {
  // Tanpa expiresIn: jsonwebtoken hanya menambahkan klaim iat (tanpa exp),
  // sehingga token berlaku sampai sesi dicabut lewat logout.
  return jwt.sign(
    {
      iss: TOKEN_ISSUER,
      sub: Number(user.id_user),
      role: user.role,
      sid: Number(sessionId),
      typ: 'access',
      jti: crypto.randomBytes(8).toString('hex'),
    },
    jwtSecret(),
    { algorithm: 'HS256' }
  );
}

function verifyAccessToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, jwtSecret(), {
      algorithms: ['HS256'],
      ignoreExpiration: true,
    });
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

/** Refresh Token berupa string acak 64 karakter heksadesimal. */
function issueRefreshToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

module.exports = {
  TOKEN_ISSUER,
  DEV_FALLBACK_SECRET,
  issueAccessToken,
  verifyAccessToken,
  issueRefreshToken,
  hashToken,
};
