const ApiError = require('../utils/ApiError');
const { one } = require('../utils/db');
const { verifyAccessToken } = require('../utils/jwt');
const { toInt } = require('../utils/request');
const { formatDateTime } = require('../utils/payloads');

function bearerToken(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  return match ? match[1].trim() : null;
}

/**
 * Memverifikasi access token dan sesi login. Mengembalikan baris pengguna
 * (tanpa password_hash) dengan tambahan properti sid.
 */
async function authUser(req) {
  const token = bearerToken(req);
  if (token === null) {
    throw new ApiError(401, 'Token tidak ditemukan. Sertakan header Authorization: Bearer <access_token>.');
  }

  const payload = verifyAccessToken(token);
  if (!payload || payload.typ !== 'access') {
    throw new ApiError(401, 'Access Token tidak valid.');
  }

  const userId = toInt(payload.sub, 0);
  const sessionId = toInt(payload.sid, 0);
  if (userId <= 0 || sessionId <= 0) {
    throw new ApiError(401, 'Access Token tidak valid.');
  }

  const session = await one(
    'SELECT id, revoked_at FROM refresh_tokens WHERE id = ? AND id_user = ?',
    [sessionId, userId]
  );
  if (!session) {
    throw new ApiError(401, 'Sesi tidak ditemukan. Silakan login kembali.');
  }
  if (session.revoked_at !== null) {
    throw new ApiError(401, 'Sesi sudah berakhir karena logout. Silakan login kembali.');
  }

  const user = await one(
    `SELECT id_user, nama, email, role, no_hp, nama_usaha, status_aktif, created_at
       FROM users WHERE id_user = ?`,
    [userId]
  );
  if (!user) {
    throw new ApiError(401, 'Pengguna tidak ditemukan.');
  }
  if (Number(user.status_aktif) !== 1) {
    throw new ApiError(403, 'Akun sudah dinonaktifkan.');
  }

  user.sid = sessionId;
  return user;
}

async function requireAuth(req, res, next) {
  try {
    req.user = await authUser(req);
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(user) {
  if (!user || user.role !== 'ADMIN') {
    throw new ApiError(403, 'Akses ditolak. Endpoint ini hanya untuk Admin.');
  }
}

function ensureOwnerOrAdmin(user, ownerId) {
  if (user.role !== 'ADMIN' && Number(user.id_user) !== Number(ownerId)) {
    throw new ApiError(403, 'Akses ditolak. Anda tidak berhak mengakses data milik pengguna lain.');
  }
}

function publicUser(user) {
  return {
    id: Number(user.id_user),
    nama: user.nama,
    email: user.email,
    role: user.role,
    no_hp: user.no_hp,
    nama_usaha: user.nama_usaha,
    status_aktif: Number(user.status_aktif),
    created_at: formatDateTime(user.created_at),
  };
}

module.exports = {
  bearerToken,
  authUser,
  requireAuth,
  requireAdmin,
  ensureOwnerOrAdmin,
  publicUser,
};
