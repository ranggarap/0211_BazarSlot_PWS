const ApiError = require('../utils/ApiError');

function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan.',
  });
}

/**
 * Semua error tak tertangani dibalas sebagai JSON dengan amplop seragam.
 * Pelanggaran unik basis data dipetakan ke 409 (setara kode MySQL 1062).
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return res.end();
  }

  if (error instanceof ApiError) {
    const payload = { success: false, message: error.message };
    if (error.errors !== null && error.errors !== undefined) {
      payload.errors = error.errors;
    }
    return res.status(error.status).json(payload);
  }

  const originalCode = error && error.original && error.original.code;
  const parentCode = error && error.parent && error.parent.code;
  if (error && (error.name === 'SequelizeUniqueConstraintError' || originalCode === '23505' || parentCode === '23505')) {
    return res.status(409).json({
      success: false,
      message: 'Data sudah ada (duplikat). Periksa kembali nilai unik yang dikirim.',
    });
  }

  const dbConnectionCodes = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '28P01', '3D000', 'ECONNRESET'];
  if (error && (dbConnectionCodes.includes(originalCode) || dbConnectionCodes.includes(parentCode) || error.name === 'SequelizeConnectionError' || error.name === 'SequelizeConnectionRefusedError' || error.name === 'SequelizeHostNotFoundError' || error.name === 'SequelizeAccessDeniedError' || error.name === 'SequelizeConnectionTimedOutError')) {
    console.error('[BazarSlot API] Koneksi database gagal:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Koneksi database gagal. Pastikan PostgreSQL berjalan dan konfigurasi database pada .env sudah benar.',
      errors: { detail: error.message },
    });
  }

  console.error('[BazarSlot API]', error && error.stack ? error.stack : error);
  return res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan pada server.',
  });
}

module.exports = { notFound, errorHandler };
