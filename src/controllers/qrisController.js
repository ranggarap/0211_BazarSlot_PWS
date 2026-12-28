const ApiError = require('../utils/ApiError');
const { sendOk } = require('../utils/http');
const { param, trimString } = require('../utils/request');
const { one, run, insert, transaction } = require('../utils/db');
const { requireAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload } = require('../utils/upload');
const { qrisPayload } = require('../utils/payloads');

const EMPTY_QRIS = {
  id_qris: null,
  kode_qris: null,
  gambar: null,
  gambar_url: null,
  aktif: 0,
  created_at: null,
  updated_at: null,
};

async function getQris(req, res) {
  requireAdmin(req.user);
  const row = await one('SELECT * FROM qris WHERE aktif = 1 ORDER BY id_qris DESC LIMIT 1');
  if (!row) {
    return sendOk(res, EMPTY_QRIS, 'Belum ada gambar QRIS aktif.');
  }
  return sendOk(res, qrisPayload(req, row), 'QRIS aktif.');
}

async function uploadQris(req, res) {
  requireAdmin(req.user);

  let kode = trimString(param(req, 'kode_qris', ''));
  if (kode === '') kode = 'QRIS-BAZARSLOT';
  if (Buffer.byteLength(kode, 'utf8') > 100) {
    throw new ApiError(422, 'Validasi gagal.', { kode_qris: 'Kode QRIS maksimal 100 karakter.' });
  }

  const gambar = await uploadFile(req, 'gambar', 'qris', ['jpg', 'jpeg', 'png'], 5, true);

  let newId;
  try {
    newId = await transaction(async (t) => {
      await run('UPDATE qris SET aktif = 0 WHERE aktif = 1', [], t);
      return insert(
        'INSERT INTO qris (kode_qris, gambar, aktif, updated_by) VALUES (?, ?, 1, ?)',
        [kode, gambar, Number(req.user.id_user)],
        'id_qris',
        t
      );
    });
  } catch (error) {
    await deleteUpload(gambar);
    throw error;
  }

  const row = await one('SELECT * FROM qris WHERE id_qris = ?', [newId]);
  return sendOk(res, qrisPayload(req, row), 'QRIS aktif berhasil diperbarui.');
}

module.exports = { getQris, uploadQris };
