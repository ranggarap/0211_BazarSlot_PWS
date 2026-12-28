const path = require('path');
const crypto = require('crypto');
const ApiError = require('./ApiError');
const { saveBuffer, deleteFile } = require('./storage');
const { dateTimeStamp } = require('./request');

const MIME_BY_EXTENSION = {
  jpg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  jpeg: ['image/jpeg', 'image/jpg', 'image/pjpeg'],
  png: ['image/png', 'image/x-png'],
  pdf: ['application/pdf'],
};

function detectMime(buffer) {
  if (!buffer || buffer.length < 4) return 'application/octet-stream';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf';
  }
  return 'application/octet-stream';
}

function getUploadedFile(req, field) {
  const files = Array.isArray(req.files) ? req.files : [];
  const matches = files.filter((file) => file.fieldname === field);
  if (!matches.length) return null;
  const file = matches[matches.length - 1];
  if (!file || !file.originalname) return null;
  return file;
}

/**
 * Menyimpan berkas unggahan dari multipart ke penyimpanan aktif.
 * Mengembalikan path relatif (mis. "lapak/20261228_101010_abc123def456.png")
 * atau null bila opsional dan tidak ada berkas.
 */
async function uploadFile(req, field, subdir, allowedExtensions, maxMb, required = false) {
  const file = getUploadedFile(req, field);

  if (!file) {
    if (required) {
      throw new ApiError(422, 'Validasi gagal.', { [field]: 'Berkas wajib diunggah.' });
    }
    return null;
  }

  if (Number(file.size) > maxMb * 1024 * 1024) {
    throw new ApiError(422, 'Validasi gagal.', { [field]: `Ukuran berkas maksimal ${maxMb} MB.` });
  }

  const extension = path.extname(String(file.originalname || '')).replace(/^\./, '').toLowerCase();
  if (!allowedExtensions.includes(extension)) {
    throw new ApiError(422, 'Validasi gagal.', {
      [field]: `Format berkas harus ${allowedExtensions.join(', ')}.`,
    });
  }

  const allowedMimes = MIME_BY_EXTENSION[extension] || [];
  const detected = detectMime(file.buffer);
  if (!allowedMimes.includes(detected)) {
    throw new ApiError(422, 'Validasi gagal.', {
      [field]: `Isi berkas tidak sesuai dengan format ${extension}.`,
    });
  }

  const cleanSubdir = String(subdir).replace(/^\/+|\/+$/g, '');
  const filename = `${dateTimeStamp()}_${crypto.randomBytes(6).toString('hex')}.${extension}`;
  const relativePath = cleanSubdir ? `${cleanSubdir}/${filename}` : filename;

  try {
    await saveBuffer(relativePath, file.buffer, allowedMimes[0]);
  } catch (error) {
    console.error('[upload] gagal menyimpan berkas:', error.message);
    throw new ApiError(500, 'Berkas gagal disimpan di server.');
  }
  return relativePath;
}

async function deleteUpload(relativePath) {
  if (!relativePath) return;
  await deleteFile(relativePath);
}

function mimeFromExtension(filename) {
  const extension = path.extname(String(filename || '')).replace(/^\./, '').toLowerCase();
  if (extension === 'pdf') return 'application/pdf';
  if (extension === 'png') return 'image/png';
  return 'image/jpeg';
}

module.exports = {
  uploadFile,
  deleteUpload,
  mimeFromExtension,
  detectMime,
};
