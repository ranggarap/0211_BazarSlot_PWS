const path = require('path');
const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  hasParam, param, queryParam, trimString, toInt, pagination, pushLike,
  todayString, numberFormatId,
} = require('../utils/request');
const { all, one, run, insert, transaction } = require('../utils/db');
const { requireAdmin, ensureOwnerOrAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload, mimeFromExtension } = require('../utils/upload');
const { readBuffer, fileUrl } = require('../utils/storage');
const { pembayaranPayload } = require('../utils/payloads');

const PEMBAYARAN_STATUSES = ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'];

function pembayaranDetail(id, db = null) {
  return one(
    `SELECT pb.*, p.id_user, p.nama_usaha, p.jenis_usaha, p.id_event, p.id_lapak,
            u.nama AS nama_tenant, e.nama_event, l.kode_lapak,
            (SELECT d.id_dokumen FROM dokumen d WHERE d.id_pembayaran = pb.id_pembayaran LIMIT 1) AS id_dokumen
       FROM pembayaran pb
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE pb.id_pembayaran = ?`,
    [id],
    db
  );
}

async function listPembayaran(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) {
    where.push('p.id_user = ?');
    params.push(Number(req.user.id_user));
  }

  const rawPendaftaranId = queryParam(req, 'pendaftaran_id');
  if (rawPendaftaranId !== null && rawPendaftaranId !== '') {
    where.push('pb.id_pendaftaran = ?');
    params.push(toInt(rawPendaftaranId));
  }

  const status = trimString(queryParam(req, 'status', '')).toUpperCase();
  if (status !== '') {
    if (!PEMBAYARAN_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status pembayaran tidak valid.' });
    }
    where.push('pb.status = ?');
    params.push(status);
  }

  pushLike(['p.nama_usaha', 'u.nama'], queryParam(req, 'q'), where, params);

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(
    `SELECT COUNT(*) AS n FROM pembayaran pb
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
      WHERE ${sqlWhere}`,
    params
  );
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT pb.*, p.nama_usaha, p.id_user, u.nama AS nama_tenant, e.nama_event, l.kode_lapak
       FROM pembayaran pb
       JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE ${sqlWhere}
      ORDER BY pb.created_at DESC, pb.id_pembayaran DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => pembayaranPayload(req, row)), page, limit, total, 'Daftar pembayaran.');
}

async function getPembayaran(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  return sendOk(res, pembayaranPayload(req, row), 'Detail pembayaran.');
}

async function downloadBukti(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const relative = row.bukti_bayar ?? null;
  const buffer = relative ? await readBuffer(relative) : null;
  if (!buffer) throw new ApiError(404, 'Bukti pembayaran belum diunggah atau tidak ditemukan.');

  return res.status(200)
    .set('Content-Type', mimeFromExtension(relative))
    .set('Content-Disposition', `inline; filename="${path.basename(relative)}"`)
    .set('Content-Length', String(buffer.length))
    .send(buffer);
}

async function getQrisPembayaran(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const instruksi = [
    'Buka aplikasi pembayaran (mobile banking / e-wallet) yang mendukung QRIS.',
    `Pindai kode QRIS atau masukkan kode ${row.kode_qris ?? '-'} secara manual.`,
    `Bayar sesuai nominal Rp ${numberFormatId(row.jumlah)}.`,
    'Unggah bukti pembayaran melalui menu Pembayaran agar diverifikasi Admin.',
  ];
  const qrisAktif = await one('SELECT gambar FROM qris WHERE aktif = 1 ORDER BY id_qris DESC LIMIT 1');
  const gambarUrl = qrisAktif ? fileUrl(req, qrisAktif.gambar) : null;

  return sendOk(res, {
    id_pembayaran: Number(row.id_pembayaran),
    jumlah: Number(row.jumlah),
    kode_qris: row.kode_qris,
    status: row.status,
    instruksi,
    gambar_url: gambarUrl,
    qris_gambar_url: gambarUrl,
  }, 'Data QRIS pembayaran.');
}

async function uploadBukti(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Bukti pembayaran hanya dapat diunggah oleh Tenant pemilik tagihan.');
  }
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  if (row.status === 'LUNAS') {
    throw new ApiError(409, 'Pembayaran sudah LUNAS dan tidak dapat diubah.');
  }

  const bukti = await uploadFile(req, 'bukti', 'bukti', ['pdf', 'jpg', 'jpeg', 'png'], 5, true);
  await deleteUpload(row.bukti_bayar ?? null);
  await run(
    `UPDATE pembayaran
        SET bukti_bayar = ?, tgl_bayar = ?, status = 'MENUNGGU_VERIFIKASI', updated_at = NOW()
      WHERE id_pembayaran = ?`,
    [bukti, todayString(), id]
  );

  return sendOk(res, pembayaranPayload(req, await pembayaranDetail(id)), 'Bukti pembayaran berhasil diunggah dan menunggu verifikasi Admin.');
}

async function createPembayaran(req, res) {
  requireAdmin(req.user);

  const idPendaftaran = toInt(param(req, 'id_pendaftaran'));
  if (idPendaftaran <= 0) {
    throw new ApiError(422, 'Validasi gagal.', { id_pendaftaran: 'Pendaftaran wajib dipilih.' });
  }

  const pendaftaran = await one(
    `SELECT p.*, l.biaya_sewa
       FROM pendaftaran p
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE p.id_pendaftaran = ?`,
    [idPendaftaran]
  );
  if (!pendaftaran) {
    throw new ApiError(422, 'Validasi gagal.', { id_pendaftaran: 'Pendaftaran tidak ditemukan.' });
  }
  if (pendaftaran.status !== 'DITERIMA') {
    throw new ApiError(409, 'Pembayaran hanya dapat dibuat untuk pendaftaran yang sudah DITERIMA.');
  }

  const existing = await one('SELECT id_pembayaran FROM pembayaran WHERE id_pendaftaran = ?', [idPendaftaran]);
  if (existing) {
    throw new ApiError(409, 'Pembayaran untuk pendaftaran ini sudah ada.', {
      id_pendaftaran: 'Gunakan data pembayaran yang sudah dibuat.',
    });
  }

  const jumlah = hasParam(req, 'jumlah') ? toInt(param(req, 'jumlah')) : toInt(pendaftaran.biaya_sewa);
  if (jumlah <= 0) {
    throw new ApiError(422, 'Validasi gagal.', { jumlah: 'Jumlah pembayaran harus lebih dari 0.' });
  }

  let kodeQris = trimString(param(req, 'kode_qris', ''));
  if (kodeQris === '') {
    const qrisAktif = await one('SELECT kode_qris FROM qris WHERE aktif = 1 ORDER BY id_qris DESC LIMIT 1');
    kodeQris = qrisAktif ? qrisAktif.kode_qris : `QRIS-BZR-${String(idPendaftaran).padStart(6, '0')}`;
  }

  const newId = await insert(
    `INSERT INTO pembayaran (id_pendaftaran, jumlah, kode_qris, status)
     VALUES (?, ?, ?, 'BELUM_BAYAR')`,
    [idPendaftaran, jumlah, kodeQris],
    'id_pembayaran'
  );

  return sendCreated(res, pembayaranPayload(req, await pembayaranDetail(newId)), 'Catatan pembayaran berhasil dibuat.');
}

async function verifikasiPembayaran(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'Gunakan PATCH /v1/pembayaran/{id}/verifikasi.');

  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  if (row.status !== 'MENUNGGU_VERIFIKASI') {
    if (['LUNAS', 'DITOLAK'].includes(row.status)) {
      throw new ApiError(409, 'Pembayaran ini sudah diverifikasi sebelumnya.');
    }
    throw new ApiError(409, 'Pembayaran belum memiliki bukti yang menunggu verifikasi.');
  }

  const status = trimString(param(req, 'status', '')).toUpperCase();
  if (!['LUNAS', 'DITOLAK'].includes(status)) {
    throw new ApiError(422, 'Validasi gagal.', { status: 'Status verifikasi harus LUNAS atau DITOLAK.' });
  }

  await transaction(async (t) => {
    const locked = await one(
      `SELECT pb.id_pembayaran, pb.status, p.id_lapak
         FROM pembayaran pb
         JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
        WHERE pb.id_pembayaran = ? FOR UPDATE`,
      [id],
      t
    );
    if (!locked) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
    if (locked.status !== 'MENUNGGU_VERIFIKASI') {
      throw new ApiError(409, 'Pembayaran ini sudah diverifikasi sebelumnya.');
    }

    await run(
      `UPDATE pembayaran
          SET status = ?, verified_by = ?, verified_at = NOW(), updated_at = NOW()
        WHERE id_pembayaran = ?`,
      [status, Number(req.user.id_user), id],
      t
    );
    if (status === 'LUNAS') {
      await run("UPDATE lapak SET status = 'DIBAYAR', updated_at = NOW() WHERE id_lapak = ?", [Number(locked.id_lapak)], t);
    }
  });

  return sendOk(res, pembayaranPayload(req, await pembayaranDetail(id)), `Pembayaran diverifikasi sebagai ${status}.`);
}

async function deletePembayaran(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID pembayaran wajib disertakan pada URL.');

  const row = id > 0 ? await pembayaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pembayaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  if (row.status === 'LUNAS') throw new ApiError(409, 'Pembayaran LUNAS tidak dapat dibatalkan.');

  const dokumenFiles = await all('SELECT file_path FROM dokumen WHERE id_pembayaran = ?', [id]);
  if (dokumenFiles.length) {
    throw new ApiError(409, 'Pembayaran yang sudah memiliki dokumen tidak dapat dihapus.');
  }

  await run('DELETE FROM pembayaran WHERE id_pembayaran = ?', [id]);
  await deleteUpload(row.bukti_bayar ?? null);
  for (const dokumen of dokumenFiles) {
    await deleteUpload(dokumen.file_path);
  }
  return sendNoContent(res);
}

module.exports = {
  listPembayaran,
  getPembayaran,
  downloadBukti,
  getQrisPembayaran,
  uploadBukti,
  createPembayaran,
  verifikasiPembayaran,
  deletePembayaran,
};
