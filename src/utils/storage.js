const fs = require('fs/promises');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

function storageDriver() {
  return String(process.env.STORAGE_DRIVER || 'local').trim().toLowerCase() === 'supabase'
    ? 'supabase'
    : 'local';
}

function supabaseConfig() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(process.env.SUPABASE_BUCKET || 'bazarslot').trim() || 'bazarslot';
  if (!url || !key) {
    throw new Error('Konfigurasi Supabase Storage belum lengkap (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  }
  return { url, key, bucket };
}

function normalizeRelative(relativePath) {
  return String(relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function encodePath(relativePath) {
  return normalizeRelative(relativePath).split('/').map(encodeURIComponent).join('/');
}

function localFilePath(relativePath) {
  const root = path.resolve(UPLOAD_DIR);
  const target = path.resolve(root, normalizeRelative(relativePath));
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error('Path berkas tidak valid.');
  }
  return target;
}

async function supabaseRequest(method, relativePath, { body, contentType, cache = 'no-store' } = {}) {
  const { url, key, bucket } = supabaseConfig();
  const endpoint = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodePath(relativePath)}`;
  const headers = {
    Authorization: `Bearer ${key}`,
    apikey: key,
  };
  if (contentType) headers['Content-Type'] = contentType;
  if (method === 'POST') headers['x-upsert'] = 'true';
  return fetch(endpoint, {
    method,
    headers,
    body,
    cache,
  });
}

/**
 * Menyimpan berkas dari buffer ke driver penyimpanan aktif.
 * @param {string} relativePath contoh: "qris/20261228_101010_abcdef123456.png"
 * @param {Buffer} buffer
 * @param {string} contentType
 */
async function saveBuffer(relativePath, buffer, contentType = 'application/octet-stream') {
  const relative = normalizeRelative(relativePath);
  if (storageDriver() === 'supabase') {
    // Supabase Storage: unggah objek (upsert agar aman saat menerbitkan ulang).
    const { url, key, bucket } = supabaseConfig();
    const endpoint = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodePath(relative)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        'Content-Type': contentType,
        'x-upsert': 'true',
      },
      body: buffer,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Supabase Storage gagal menyimpan berkas (${response.status}): ${detail}`);
    }
    return relative;
  }

  const target = localFilePath(relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, buffer);
  return relative;
}

/** Membaca isi berkas. Mengembalikan null bila berkas tidak ditemukan. */
async function readBuffer(relativePath) {
  const relative = normalizeRelative(relativePath);
  if (!relative) return null;

  if (storageDriver() === 'supabase') {
    const response = await supabaseRequest('GET', relative);
    if (response.status === 404 || response.status === 400) return null;
    if (!response.ok) {
      throw new Error(`Supabase Storage gagal membaca berkas (${response.status}).`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  try {
    return await fs.readFile(localFilePath(relative));
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Menghapus berkas; kegagalan penghapusan tidak menggagalkan permintaan. */
async function deleteFile(relativePath) {
  const relative = normalizeRelative(relativePath);
  if (!relative) return;

  try {
    if (storageDriver() === 'supabase') {
      await supabaseRequest('DELETE', relative);
      return;
    }
    await fs.unlink(localFilePath(relative));
  } catch (error) {
    if (error && error.code === 'ENOENT') return;
    console.error('[storage] gagal menghapus berkas:', error.message);
  }
}

function publicBaseUrl(req) {
  const configured = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return `${req.protocol}://${req.get('host')}`;
}

/** URL publik untuk berkas unggahan (setara file_url() sebelumnya). */
function fileUrl(req, relativePath) {
  const relative = normalizeRelative(relativePath);
  if (!relative) return null;

  if (storageDriver() === 'supabase') {
    try {
      const { url, bucket } = supabaseConfig();
      return `${url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodePath(relative)}`;
    } catch {
      // Konfigurasi belum lengkap: jatuh ke URL lokal di bawah.
    }
  }
  return `${publicBaseUrl(req)}/uploads/${relative}`;
}

/** URL dasar API (tanpa /v1), dipakai root info. */
function baseUrl(req) {
  return publicBaseUrl(req);
}

module.exports = {
  UPLOAD_DIR,
  storageDriver,
  saveBuffer,
  readBuffer,
  deleteFile,
  fileUrl,
  baseUrl,
  normalizeRelative,
};
