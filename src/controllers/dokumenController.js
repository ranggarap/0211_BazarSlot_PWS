const path = require('path');
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  param, queryParam, trimString, toInt, validDate, pagination, pushLike, todayString,
  numberFormatId,
} = require('../utils/request');
const { all, one, run, insert } = require('../utils/db');
const { ensureOwnerOrAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload } = require('../utils/upload');
const { saveBuffer, readBuffer } = require('../utils/storage');
const { pdfFromLines } = require('../utils/pdf');
const { dokumenPayload, formatDateTime } = require('../utils/payloads');

const DOKUMEN_JENIS = ['ASLI', 'TERBIT_ULANG'];
const DOKUMEN_JENIS_ALIAS = ['BUKTI_PEMBAYARAN', 'SURAT_IZIN'];

function dokumenDetail(id) {
  return one(
    `SELECT d.*, pb.status AS status_pembayaran, pb.jumlah, pb.kode_qris,
            pb.tgl_bayar, pb.verified_at,
            p.id_user, p.nama_usaha, p.jenis_usaha,
            u.nama AS nama_tenant, e.nama_event, e.tgl_mulai, e.tgl_selesai, e.lokasi,
            l.kode_lapak, l.blok
       FROM dokumen d
       JOIN pembayaran pb ON pb.id_pembayaran = d.id_pembayaran
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE d.id_dokumen = ?`,
    [id]
  );
}

/** Data pembayaran siap terbit beserta detail untuk PDF. */
function dokumenSource(idPembayaran) {
  return one(
    `SELECT pb.*, p.id_user, p.nama_usaha, p.jenis_usaha, p.status AS status_pendaftaran,
            u.nama AS nama_tenant, e.nama_event, e.tgl_mulai, e.tgl_selesai, e.lokasi,
            l.kode_lapak, l.blok
       FROM pembayaran pb
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE pb.id_pembayaran = ?`,
    [idPembayaran]
  );
}

/** Hash isi dokumen untuk mendeteksi perubahan data sebelum terbit ulang. */
function dokumenHash(row) {
  const parts = [
    row.nama_tenant ?? '',
    row.nama_usaha ?? '',
    row.jenis_usaha ?? '',
    row.nama_event ?? '',
    row.tgl_mulai ?? '',
    row.tgl_selesai ?? '',
    row.lokasi ?? '',
    row.kode_lapak ?? '',
    row.blok ?? '',
    String(row.jumlah ?? ''),
    row.kode_qris ?? '',
    row.status ?? '',
    row.tgl_bayar ?? '',
    formatDateTime(row.verified_at) ?? '',
  ];
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex');
}

function dokumenPdfLines(row, nomor) {
  const judul = 'BUKTI PEMBAYARAN & SURAT IZIN BERJUALAN';
  const blok = row.blok ?? '-';
  const verifiedAt = formatDateTime(row.verified_at) ?? '-';
  return [
    judul,
    '='.repeat(judul.length),
    `Nomor Dokumen : ${nomor}`,
    `Tanggal Terbit: ${todayString()}`,
    '',
    'BAGIAN 1 - RINGKASAN TRANSAKSI',
    '-'.repeat(32),
    `Nama Tenant   : ${row.nama_tenant}`,
    `Nama Usaha    : ${row.nama_usaha}`,
    `Jenis Usaha   : ${row.jenis_usaha}`,
    `Event         : ${row.nama_event}`,
    `Periode       : ${row.tgl_mulai} s.d. ${row.tgl_selesai}`,
    `Lokasi        : ${row.lokasi}`,
    `Lapak         : ${row.kode_lapak} (Blok ${blok})`,
    `Jumlah Bayar  : Rp ${numberFormatId(row.jumlah)}`,
    `Kode QRIS     : ${row.kode_qris ?? '-'}`,
    'Status        : LUNAS',
    `Waktu Bayar   : ${row.tgl_bayar ?? '-'}`,
    `Waktu Verifikasi: ${verifiedAt}`,
    '',
    'BAGIAN 2 - SURAT IZIN BERJUALAN',
    '-'.repeat(32),
    `Menyatakan bahwa Tenant ${row.nama_usaha}`,
    `diizinkan berjualan pada Event ${row.nama_event}`,
    `di Lapak ${row.kode_lapak} (Blok ${blok})`,
    'sesuai ketentuan yang ditetapkan oleh panitia BazarSlot.',
    '',
    'Dokumen ini diterbitkan otomatis oleh BazarSlot API.',
    'Simpan dokumen ini sebagai bukti resmi.',
  ];
}

async function tulisPdfDokumen(row, nomor, filename) {
  const relative = `dokumen/${filename}`;
  try {
    const buffer = pdfFromLines(dokumenPdfLines(row, nomor));
    await saveBuffer(relative, buffer, 'application/pdf');
  } catch (error) {
    console.error('[dokumen] gagal menulis PDF:', error.message);
    throw new ApiError(500, 'Berkas PDF gagal dibuat di server.');
  }
  return relative;
}

async function downloadPdfDokumen(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await dokumenDetail(id) : null;
  if (!row) throw new ApiError(404, 'Dokumen tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const relative = row.file_path ?? null;
  const buffer = relative ? await readBuffer(relative) : null;
  if (!buffer) throw new ApiError(404, 'Berkas PDF tidak ditemukan di server.');

  return res.status(200)
    .set('Content-Type', 'application/pdf')
    .set('Content-Disposition', `inline; filename="${path.basename(relative)}"`)
    .set('Content-Length', String(buffer.length))
    .send(buffer);
}

async function listDokumen(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) {
    where.push('p.id_user = ?');
    params.push(Number(req.user.id_user));
  }

  let jenis = trimString(queryParam(req, 'jenis', '')).toUpperCase();
  if (jenis !== '') {
    if (DOKUMEN_JENIS_ALIAS.includes(jenis)) jenis = 'ASLI';
    if (!DOKUMEN_JENIS.includes(jenis)) {
      throw new ApiError(422, 'Validasi gagal.', { jenis: 'Jenis dokumen harus ASLI atau TERBIT_ULANG.' });
    }
    where.push('d.jenis = ?');
    params.push(jenis);
  }

  const tanggal = trimString(queryParam(req, 'tanggal', ''));
  if (tanggal !== '') {
    if (!validDate(tanggal)) {
      throw new ApiError(422, 'Validasi gagal.', { tanggal: 'Format tanggal harus YYYY-MM-DD.' });
    }
    where.push('d.tgl_terbit = ?');
    params.push(tanggal);
  }

  pushLike(['d.nomor_dokumen', 'p.nama_usaha', 'u.nama'], queryParam(req, 'q'), where, params);

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(
    `SELECT COUNT(*) AS n FROM dokumen d
       JOIN pembayaran pb ON pb.id_pembayaran = d.id_pembayaran
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
      WHERE ${sqlWhere}`,
    params
  );
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT d.*, p.nama_usaha, p.id_user, u.nama AS nama_tenant, e.nama_event
       FROM dokumen d
       JOIN pembayaran pb ON pb.id_pembayaran = d.id_pembayaran
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
      WHERE ${sqlWhere}
      ORDER BY d.created_at DESC, d.id_dokumen DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => dokumenPayload(req, row)), page, limit, total, 'Daftar dokumen.');
}

async function listOrDetailDokumen(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) return listDokumen(req, res);

  const row = await dokumenDetail(id);
  if (!row) throw new ApiError(404, 'Dokumen tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  return sendOk(res, dokumenPayload(req, row), 'Detail dokumen.');
}

async function generateDokumen(req, res) {
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Dokumen diterbitkan oleh Tenant pemilik pembayaran.');
  }

  const idPembayaran = toInt(param(req, 'id_pembayaran'));
  if (idPembayaran <= 0) {
    throw new ApiError(422, 'Validasi gagal.', { id_pembayaran: 'Pembayaran wajib dipilih.' });
  }

  const jenis = trimString(param(req, 'jenis', 'ASLI')).toUpperCase();
  if (![...DOKUMEN_JENIS, ...DOKUMEN_JENIS_ALIAS].includes(jenis)) {
    throw new ApiError(422, 'Validasi gagal.', { jenis: 'Jenis dokumen harus ASLI atau TERBIT_ULANG.' });
  }

  const row = await dokumenSource(idPembayaran);
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  if (row.status_pendaftaran !== 'DITERIMA') {
    throw new ApiError(409, 'Pendaftaran belum DITERIMA sehingga dokumen belum dapat diterbitkan.');
  }
  if (row.status !== 'LUNAS') {
    throw new ApiError(409, 'Dokumen hanya dapat diterbitkan setelah pembayaran LUNAS.');
  }

  const existing = await one('SELECT id_dokumen FROM dokumen WHERE id_pembayaran = ? LIMIT 1', [idPembayaran]);
  if (existing) {
    throw new ApiError(409, 'Dokumen untuk pembayaran ini sudah diterbitkan. Gunakan PUT /dokumen/{id} untuk menerbitkan ulang.');
  }

  const nomor = `BZR/${new Date().getFullYear()}/BSI/${String(idPembayaran).padStart(6, '0')}`;
  const filename = `${nomor.replace(/\//g, '-')}.pdf`;
  const relative = await tulisPdfDokumen(row, nomor, filename);
  const hash = dokumenHash(row);

  let newId;
  try {
    newId = await insert(
      `INSERT INTO dokumen (id_pembayaran, jenis, nomor_dokumen, tgl_terbit, file_path, konten_hash)
       VALUES (?, 'ASLI', ?, ?, ?, ?)`,
      [idPembayaran, nomor, todayString(), relative, hash],
      'id_dokumen'
    );
  } catch (error) {
    await deleteUpload(relative);
    throw error;
  }

  return sendCreated(res, dokumenPayload(req, await dokumenDetail(newId)), 'Dokumen gabungan berhasil diterbitkan.');
}

async function uploadBerkasDokumen(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID dokumen wajib disertakan pada URL.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Salinan PDF diunggah oleh Tenant pemilik dokumen.');
  }

  const row = await dokumenDetail(id);
  if (!row) throw new ApiError(404, 'Dokumen tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const uploaded = await uploadFile(req, 'pdf', 'dokumen', ['pdf'], 5, true);
  await deleteUpload(row.file_path ?? null);
  await run('UPDATE dokumen SET file_path = ? WHERE id_dokumen = ?', [uploaded, id]);

  return sendOk(res, dokumenPayload(req, await dokumenDetail(id)), 'Salinan PDF berhasil diunggah ke server.');
}

async function reissueDokumen(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID dokumen wajib disertakan pada URL.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Dokumen diterbitkan ulang oleh Tenant pemilik dokumen.');
  }

  const row = await dokumenDetail(id);
  if (!row) throw new ApiError(404, 'Dokumen tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const source = await dokumenSource(Number(row.id_pembayaran));
  if (!source) throw new ApiError(404, 'Pembayaran dokumen tidak ditemukan.');
  if (source.status !== 'LUNAS') {
    throw new ApiError(409, 'Dokumen hanya dapat diterbitkan ulang setelah pembayaran LUNAS.');
  }

  const hashBaru = dokumenHash(source);
  if (row.konten_hash !== null && row.konten_hash === hashBaru) {
    throw new ApiError(409, 'Data dokumen tidak berubah sehingga tidak perlu diterbitkan ulang.');
  }

  const filename = `${String(row.nomor_dokumen).replace(/\//g, '-')}.pdf`;
  const relative = await tulisPdfDokumen(source, row.nomor_dokumen, filename);
  await run(
    "UPDATE dokumen SET jenis = 'TERBIT_ULANG', tgl_terbit = ?, file_path = ?, konten_hash = ? WHERE id_dokumen = ?",
    [todayString(), relative, hashBaru, id]
  );

  return sendOk(res, dokumenPayload(req, await dokumenDetail(id)), 'Dokumen berhasil diterbitkan ulang tanpa mengganti nomor.');
}

async function deleteDokumen(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID dokumen wajib disertakan pada URL.');

  const row = await dokumenDetail(id);
  if (!row) throw new ApiError(404, 'Dokumen tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  await run('DELETE FROM dokumen WHERE id_dokumen = ?', [id]);
  await deleteUpload(row.file_path ?? null);
  return sendNoContent(res);
}

module.exports = {
  downloadPdfDokumen,
  listDokumen,
  listOrDetailDokumen,
  generateDokumen,
  uploadBerkasDokumen,
  reissueDokumen,
  deleteDokumen,
};
