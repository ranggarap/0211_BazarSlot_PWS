const express = require('express');
const multer = require('multer');
const ApiError = require('../utils/ApiError');

const MAX_RAW_BYTES = 5 * 1024 * 1024;

const jsonParser = express.json({ limit: '5mb' });
const urlencodedParser = express.urlencoded({ extended: false, limit: '5mb' });
const multipartParser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 10, fields: 200 },
}).any();

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_RAW_BYTES) {
        reject(new ApiError(400, 'Body permintaan harus berupa JSON yang valid.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Membaca body permintaan:
 *  - application/json          -> objek/array JSON (JSON tidak valid ditolak 400)
 *  - multipart/form-data       -> field teks di req.body, berkas di req.files (memori)
 *  - application/x-www-form-urlencoded -> field form biasa
 *  - tipe lain dengan isi JSON -> tetap dicoba diurai seperti perilaku php://input
 */
function parseBody(req, res, next) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  if (contentType.startsWith('multipart/form-data')) {
    multipartParser(req, res, (error) => {
      if (error) {
        if (error instanceof multer.MulterError) {
          if (error.code === 'LIMIT_FILE_SIZE') {
            return next(new ApiError(400, 'Berkas gagal diunggah (kode 1).'));
          }
          return next(new ApiError(400, `Berkas gagal diunggah (kode ${error.code}).`));
        }
        return next(error);
      }
      req.body = req.body || {};
      req.files = req.files || [];
      return next();
    });
    return;
  }

  if (contentType.startsWith('application/json')) {
    jsonParser(req, res, (error) => {
      if (error) {
        if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large' || error.status === 400 || error.status === 413) {
          return next(new ApiError(400, 'Body permintaan harus berupa JSON yang valid.'));
        }
        return next(error);
      }
      req.body = req.body || {};
      return next();
    });
    return;
  }

  if (contentType.startsWith('application/x-www-form-urlencoded')) {
    urlencodedParser(req, res, (error) => {
      if (error) return next(new ApiError(400, 'Body permintaan harus berupa JSON yang valid.'));
      req.body = req.body || {};
      return next();
    });
    return;
  }

  // Tanpa Content-Type JSON (mis. klien lama mengirim JSON mentah): baca manual.
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' || req.method === 'DELETE') {
    req.body = {};
    return next();
  }

  readRawBody(req).then((raw) => {
    if (raw.trim() === '') {
      req.body = {};
      return next();
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object') {
        return next(new ApiError(400, 'Body permintaan harus berupa JSON yang valid.'));
      }
      req.body = parsed;
      return next();
    } catch {
      return next(new ApiError(400, 'Body permintaan harus berupa JSON yang valid.'));
    }
  }).catch(next);
}

module.exports = parseBody;
