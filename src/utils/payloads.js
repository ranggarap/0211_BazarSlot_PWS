const { fileUrl } = require('./storage');

function two(n) {
  return String(n).padStart(2, '0');
}

/**
 * Mengubah nilai Date (dari driver PostgreSQL) menjadi string
 * "YYYY-MM-DD HH:MM:SS" agar bentuk respons konsisten dengan API sebelumnya.
 */
function formatDateTime(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return value;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} `
    + `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

/** Menyalin baris hasil query dan menormalkan semua kolom Date. */
function normalizeRow(row) {
  if (!row) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value instanceof Date ? formatDateTime(value) : value;
  }
  return out;
}

function eventPayload(req, row) {
  const out = normalizeRow(row);
  out.id_event = Number(out.id_event);
  out.kuota = Number(out.kuota);
  out.biaya_sewa = Number(out.biaya_sewa);
  if (Object.prototype.hasOwnProperty.call(out, 'jumlah_lapak')) out.jumlah_lapak = Number(out.jumlah_lapak);
  if (Object.prototype.hasOwnProperty.call(out, 'jumlah_lapak_tersedia')) {
    out.jumlah_lapak_tersedia = Number(out.jumlah_lapak_tersedia);
  }
  out.banner_url = fileUrl(req, out.banner ?? null);
  return out;
}

function lapakPayload(req, row) {
  const out = normalizeRow(row);
  out.id_lapak = Number(out.id_lapak);
  out.id_event = Number(out.id_event);
  out.biaya_sewa = Number(out.biaya_sewa);
  out.gambar_url = fileUrl(req, out.gambar ?? null);
  return out;
}

function pendaftaranPayload(req, row) {
  const out = normalizeRow(row);
  for (const field of ['id_pendaftaran', 'id_user', 'id_event', 'id_lapak']) {
    if (out[field] !== undefined && out[field] !== null) out[field] = Number(out[field]);
  }
  if (out.biaya_sewa !== undefined && out.biaya_sewa !== null) out.biaya_sewa = Number(out.biaya_sewa);
  if (out.jumlah_produk !== undefined && out.jumlah_produk !== null) out.jumlah_produk = Number(out.jumlah_produk);
  if (out.id_pembayaran !== undefined && out.id_pembayaran !== null) out.id_pembayaran = Number(out.id_pembayaran);
  out.dokumen_url = fileUrl(req, out.dokumen ?? null);
  return out;
}

function pembayaranPayload(req, row) {
  const out = normalizeRow(row);
  for (const field of ['id_pembayaran', 'id_pendaftaran', 'jumlah']) {
    if (out[field] !== undefined && out[field] !== null) out[field] = Number(out[field]);
  }
  if (out.verified_by !== undefined && out.verified_by !== null) out.verified_by = Number(out.verified_by);
  if (out.id_dokumen !== undefined && out.id_dokumen !== null) out.id_dokumen = Number(out.id_dokumen);
  out.bukti_bayar_url = fileUrl(req, out.bukti_bayar ?? null);
  return out;
}

function produkPayload(req, row) {
  const out = normalizeRow(row);
  for (const field of ['id_produk', 'id_pendaftaran', 'harga', 'stok']) {
    if (out[field] !== undefined && out[field] !== null) out[field] = Number(out[field]);
  }
  if (out.id_user !== undefined && out.id_user !== null) out.id_user = Number(out.id_user);
  out.gambar_url = fileUrl(req, out.gambar ?? null);
  return out;
}

function dokumenPayload(req, row) {
  const out = normalizeRow(row);
  for (const field of ['id_dokumen', 'id_pembayaran', 'id_user', 'jumlah']) {
    if (out[field] !== undefined && out[field] !== null) out[field] = Number(out[field]);
  }
  out.file_url = fileUrl(req, out.file_path ?? null);
  return out;
}

function qrisPayload(req, row) {
  const out = normalizeRow(row);
  return {
    id_qris: Number(out.id_qris),
    kode_qris: out.kode_qris,
    gambar: out.gambar,
    gambar_url: fileUrl(req, out.gambar),
    aktif: Number(out.aktif),
    created_at: out.created_at ?? null,
    updated_at: out.updated_at ?? null,
  };
}

module.exports = {
  formatDateTime,
  normalizeRow,
  eventPayload,
  lapakPayload,
  pendaftaranPayload,
  pembayaranPayload,
  produkPayload,
  dokumenPayload,
  qrisPayload,
};
