const path = require('path');
const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  hasParam, param, queryParam, trimString, toInt, pagination, pushLike,
} = require('../utils/request');
const { all, one, run, insert, transaction } = require('../utils/db');
const { requireAdmin, ensureOwnerOrAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload, mimeFromExtension } = require('../utils/upload');
const { readBuffer } = require('../utils/storage');
const { pendaftaranPayload } = require('../utils/payloads');

const PENDAFTARAN_STATUSES = ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'];

function pendaftaranDetail(id, db = null) {
  return one(
    `SELECT p.*,
            u.nama AS nama_tenant, u.email, u.no_hp,
            e.nama_event, e.tgl_mulai, e.tgl_selesai, e.lokasi,
            l.kode_lapak, l.blok, l.ukuran, l.biaya_sewa,
            (SELECT COUNT(*) FROM produk pr WHERE pr.id_pendaftaran = p.id_pendaftaran) AS jumlah_produk,
            (SELECT pb.id_pembayaran FROM pembayaran pb WHERE pb.id_pendaftaran = p.id_pendaftaran LIMIT 1) AS id_pembayaran,
            (SELECT pb.status FROM pembayaran pb WHERE pb.id_pendaftaran = p.id_pendaftaran LIMIT 1) AS status_pembayaran
       FROM pendaftaran p
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE p.id_pendaftaran = ?`,
    [id],
    db
  );
}

async function listPendaftaran(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) {
    where.push('p.id_user = ?');
    params.push(Number(req.user.id_user));
  }

  const rawEventId = queryParam(req, 'event_id');
  if (rawEventId !== null && rawEventId !== '') {
    where.push('p.id_event = ?');
    params.push(toInt(rawEventId));
  }

  const status = trimString(queryParam(req, 'status', '')).toUpperCase();
  if (status !== '') {
    if (!PENDAFTARAN_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status pendaftaran tidak valid.' });
    }
    where.push('p.status = ?');
    params.push(status);
  }

  pushLike(['p.nama_usaha', 'p.jenis_usaha'], queryParam(req, 'q'), where, params);

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(`SELECT COUNT(*) AS n FROM pendaftaran p WHERE ${sqlWhere}`, params);
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT p.*,
            u.nama AS nama_tenant,
            e.nama_event, e.tgl_mulai, e.tgl_selesai, e.lokasi,
            l.kode_lapak, l.blok, l.biaya_sewa,
            (SELECT pb.status FROM pembayaran pb WHERE pb.id_pendaftaran = p.id_pendaftaran LIMIT 1) AS status_pembayaran
       FROM pendaftaran p
       JOIN users u ON u.id_user = p.id_user
       JOIN events e ON e.id_event = p.id_event
       JOIN lapak l ON l.id_lapak = p.id_lapak
      WHERE ${sqlWhere}
      ORDER BY p.created_at DESC, p.id_pendaftaran DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => pendaftaranPayload(req, row)), page, limit, total, 'Daftar pendaftaran.');
}

async function downloadDokumenPendaftaran(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pendaftaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));

  const relative = row.dokumen ?? null;
  const buffer = relative ? await readBuffer(relative) : null;
  if (!buffer) throw new ApiError(404, 'Dokumen pendukung tidak ditemukan di server.');

  return res.status(200)
    .set('Content-Type', mimeFromExtension(relative))
    .set('Content-Disposition', `inline; filename="${path.basename(relative)}"`)
    .set('Content-Length', String(buffer.length))
    .send(buffer);
}

async function getPendaftaran(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await pendaftaranDetail(id) : null;
  if (!row) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(row.id_user));
  return sendOk(res, pendaftaranPayload(req, row), 'Detail pendaftaran.');
}

async function createPendaftaran(req, res) {
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Pendaftaran dibuat oleh akun Tenant, bukan Admin.');
  }

  const idEvent = toInt(param(req, 'id_event'));
  const idLapak = toInt(param(req, 'id_lapak'));
  const namaUsaha = trimString(param(req, 'nama_usaha', ''));
  const jenisUsaha = trimString(param(req, 'jenis_usaha', ''));

  const errors = {};
  if (idEvent <= 0) errors.id_event = 'Event wajib dipilih.';
  if (idLapak <= 0) errors.id_lapak = 'Lapak wajib dipilih.';
  if (namaUsaha === '') errors.nama_usaha = 'Nama usaha wajib diisi.';
  if (jenisUsaha === '') errors.jenis_usaha = 'Jenis usaha wajib diisi.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const event = await one('SELECT id_event, status FROM events WHERE id_event = ?', [idEvent]);
  if (!event) throw new ApiError(422, 'Validasi gagal.', { id_event: 'Event tidak ditemukan.' });
  if (event.status !== 'PUBLISHED') throw new ApiError(409, 'Event belum dibuka untuk pendaftaran.');

  const lapak = await one('SELECT id_lapak, id_event, status FROM lapak WHERE id_lapak = ?', [idLapak]);
  if (!lapak || Number(lapak.id_event) !== idEvent) {
    throw new ApiError(422, 'Validasi gagal.', { id_lapak: 'Lapak tidak ditemukan pada event tersebut.' });
  }
  if (lapak.status !== 'TERSEDIA') {
    throw new ApiError(409, 'Lapak sudah dipesan atau tidak tersedia.', { id_lapak: 'Pilih lapak lain.' });
  }

  const dokumen = await uploadFile(req, 'dokumen', 'pendaftaran', ['pdf', 'jpg', 'jpeg', 'png'], 5);
  const userId = Number(req.user.id_user);

  let newId;
  try {
    newId = await transaction(async (t) => {
      // Kunci per (pengguna, event) agar dua permintaan bersamaan tidak lolos cek ganda.
      await one('SELECT pg_advisory_xact_lock(101, hashtext(?)) AS locked', [`daftar:${userId}:${idEvent}`], t);

      const dup = await one(
        `SELECT id_pendaftaran FROM pendaftaran
          WHERE id_user = ? AND id_event = ? AND status IN ('MENUNGGU', 'DITERIMA')
          LIMIT 1 FOR UPDATE`,
        [userId, idEvent],
        t
      );
      if (dup) {
        throw new ApiError(409, 'Anda masih memiliki pendaftaran aktif pada event ini.', {
          id_event: 'Selesaikan atau batalkan pendaftaran yang ada terlebih dahulu.',
        });
      }

      const locked = await one('SELECT id_lapak, status FROM lapak WHERE id_lapak = ? FOR UPDATE', [idLapak], t);
      if (!locked || locked.status !== 'TERSEDIA') {
        throw new ApiError(409, 'Lapak sudah dipesan atau tidak tersedia.', { id_lapak: 'Pilih lapak lain.' });
      }

      const deskripsi = trimString(param(req, 'deskripsi', ''));
      const inserted = await insert(
        `INSERT INTO pendaftaran (id_user, id_event, id_lapak, nama_usaha, jenis_usaha, deskripsi, dokumen, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'MENUNGGU')`,
        [userId, idEvent, idLapak, namaUsaha, jenisUsaha, deskripsi !== '' ? deskripsi : null, dokumen],
        'id_pendaftaran',
        t
      );
      await run("UPDATE lapak SET status = 'DIPESAN', updated_at = NOW() WHERE id_lapak = ?", [idLapak], t);
      return inserted;
    });
  } catch (error) {
    await deleteUpload(dokumen);
    throw error;
  }

  const detail = await pendaftaranDetail(newId);
  return sendCreated(res, pendaftaranPayload(req, detail), 'Pendaftaran berhasil dibuat dan menunggu verifikasi Admin.');
}

async function updatePendaftaran(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID pendaftaran wajib disertakan pada URL.');

  const current = await pendaftaranDetail(id);
  if (!current) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Pendaftaran hanya dapat diubah oleh Tenant pemiliknya.');
  }
  ensureOwnerOrAdmin(req.user, Number(current.id_user));
  if (current.status !== 'MENUNGGU') {
    throw new ApiError(409, 'Pendaftaran hanya dapat diubah selama status MENUNGGU.');
  }

  const sets = [];
  const params = [];

  if (hasParam(req, 'deskripsi')) {
    const deskripsi = trimString(param(req, 'deskripsi'));
    sets.push('deskripsi = ?');
    params.push(deskripsi !== '' ? deskripsi : null);
  }

  if (hasParam(req, 'nama_usaha')) {
    const namaUsaha = trimString(param(req, 'nama_usaha'));
    if (namaUsaha === '') {
      throw new ApiError(422, 'Validasi gagal.', { nama_usaha: 'Nama usaha tidak boleh kosong.' });
    }
    sets.push('nama_usaha = ?');
    params.push(namaUsaha);
  }

  if (hasParam(req, 'jenis_usaha')) {
    const jenisUsaha = trimString(param(req, 'jenis_usaha'));
    if (jenisUsaha === '') {
      throw new ApiError(422, 'Validasi gagal.', { jenis_usaha: 'Jenis usaha tidak boleh kosong.' });
    }
    sets.push('jenis_usaha = ?');
    params.push(jenisUsaha);
  }

  let newLapakId = null;
  if (hasParam(req, 'id_lapak')) {
    newLapakId = toInt(param(req, 'id_lapak'));
    if (newLapakId !== Number(current.id_lapak)) {
      const lapak = await one('SELECT id_lapak, id_event, status FROM lapak WHERE id_lapak = ?', [newLapakId]);
      if (!lapak || Number(lapak.id_event) !== Number(current.id_event)) {
        throw new ApiError(422, 'Validasi gagal.', { id_lapak: 'Lapak tidak ditemukan pada event tersebut.' });
      }
      if (lapak.status !== 'TERSEDIA') {
        throw new ApiError(409, 'Lapak sudah dipesan atau tidak tersedia.', { id_lapak: 'Pilih lapak lain.' });
      }
      sets.push('id_lapak = ?');
      params.push(newLapakId);
    }
  }

  const dokumen = await uploadFile(req, 'dokumen', 'pendaftaran', ['pdf', 'jpg', 'jpeg', 'png'], 5);
  if (dokumen !== null) {
    await deleteUpload(current.dokumen ?? null);
    sets.push('dokumen = ?');
    params.push(dokumen);
  }

  if (!sets.length) throw new ApiError(422, 'Tidak ada data yang diubah.');

  await transaction(async (t) => {
    await run(
      `UPDATE pendaftaran SET ${sets.join(', ')}, updated_at = NOW() WHERE id_pendaftaran = ?`,
      [...params, id],
      t
    );
    if (newLapakId !== null) {
      await run("UPDATE lapak SET status = 'TERSEDIA', updated_at = NOW() WHERE id_lapak = ?", [Number(current.id_lapak)], t);
      await run("UPDATE lapak SET status = 'DIPESAN', updated_at = NOW() WHERE id_lapak = ?", [newLapakId], t);
    }
  });

  const fresh = await pendaftaranDetail(id);
  return sendOk(res, pendaftaranPayload(req, fresh), 'Pendaftaran berhasil diperbarui.');
}

async function verifikasiPendaftaran(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'Gunakan PATCH /v1/pendaftaran/{id}/verifikasi.');

  const current = await one('SELECT * FROM pendaftaran WHERE id_pendaftaran = ?', [id]);
  if (!current) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
  if (current.status !== 'MENUNGGU') {
    throw new ApiError(409, 'Pendaftaran ini sudah diverifikasi sebelumnya.');
  }

  const status = trimString(param(req, 'status', '')).toUpperCase();
  if (!['DITERIMA', 'DITOLAK'].includes(status)) {
    throw new ApiError(422, 'Validasi gagal.', { status: 'Status verifikasi harus DITERIMA atau DITOLAK.' });
  }

  const catatan = trimString(param(req, 'catatan_admin', ''));
  if (status === 'DITOLAK' && catatan === '') {
    throw new ApiError(422, 'Validasi gagal.', { catatan_admin: 'Alasan penolakan wajib diisi.' });
  }

  await transaction(async (t) => {
    const locked = await one('SELECT * FROM pendaftaran WHERE id_pendaftaran = ? FOR UPDATE', [id], t);
    if (!locked) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
    if (locked.status !== 'MENUNGGU') {
      throw new ApiError(409, 'Pendaftaran ini sudah diverifikasi sebelumnya.');
    }

    await run(
      'UPDATE pendaftaran SET status = ?, catatan_admin = ?, updated_at = NOW() WHERE id_pendaftaran = ?',
      [status, catatan !== '' ? catatan : null, id],
      t
    );

    if (status === 'DITOLAK') {
      await run("UPDATE lapak SET status = 'TERSEDIA', updated_at = NOW() WHERE id_lapak = ?", [Number(locked.id_lapak)], t);
    } else {
      // Penerimaan otomatis membuat satu pembayaran BELUM_BAYAR.
      const lapak = await one('SELECT biaya_sewa FROM lapak WHERE id_lapak = ?', [Number(locked.id_lapak)], t);
      const jumlah = toInt(lapak ? lapak.biaya_sewa : 0);
      const qris = await one('SELECT kode_qris FROM qris WHERE aktif = 1 ORDER BY id_qris DESC LIMIT 1', [], t);
      const kodeQris = qris ? qris.kode_qris : `QRIS-BZR-${String(id).padStart(6, '0')}`;
      const existing = await one('SELECT id_pembayaran FROM pembayaran WHERE id_pendaftaran = ?', [id], t);
      if (!existing) {
        await insert(
          `INSERT INTO pembayaran (id_pendaftaran, jumlah, kode_qris, status)
           VALUES (?, ?, ?, 'BELUM_BAYAR')`,
          [id, jumlah, kodeQris],
          'id_pembayaran',
          t
        );
      }
    }
  });

  const fresh = await pendaftaranDetail(id);
  return sendOk(res, pendaftaranPayload(req, fresh), `Pendaftaran ${status.toLowerCase()}.`);
}

async function deletePendaftaran(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID pendaftaran wajib disertakan pada URL.');

  const current = await one('SELECT * FROM pendaftaran WHERE id_pendaftaran = ?', [id]);
  if (!current) throw new ApiError(404, 'Pendaftaran tidak ditemukan.');
  ensureOwnerOrAdmin(req.user, Number(current.id_user));
  if (current.status !== 'MENUNGGU') {
    throw new ApiError(409, 'Pendaftaran hanya dapat dibatalkan sebelum diverifikasi Admin.');
  }

  await transaction(async (t) => {
    await run('DELETE FROM pendaftaran WHERE id_pendaftaran = ?', [id], t);
    await run("UPDATE lapak SET status = 'TERSEDIA', updated_at = NOW() WHERE id_lapak = ?", [Number(current.id_lapak)], t);
  });

  await deleteUpload(current.dokumen ?? null);
  return sendNoContent(res);
}

module.exports = {
  listPendaftaran,
  downloadDokumenPendaftaran,
  getPendaftaran,
  createPendaftaran,
  updatePendaftaran,
  verifikasiPendaftaran,
  deletePendaftaran,
};
