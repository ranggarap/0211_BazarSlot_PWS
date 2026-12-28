const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  hasParam, param, queryParam, asString, trimString, toInt, validDate, pagination, pushLike,
} = require('../utils/request');
const { all, one, run, insert, transaction } = require('../utils/db');
const { requireAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload } = require('../utils/upload');
const { eventPayload, lapakPayload } = require('../utils/payloads');

const EVENT_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED'];

function eventDetail(id, db = null) {
  return one(
    `SELECT e.*,
            (SELECT COUNT(*) FROM lapak l WHERE l.id_event = e.id_event) AS jumlah_lapak,
            (SELECT COUNT(*) FROM lapak l WHERE l.id_event = e.id_event AND l.status = 'TERSEDIA') AS jumlah_lapak_tersedia
       FROM events e
      WHERE e.id_event = ?`,
    [id],
    db
  );
}

async function listEvents(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];

  if (!isAdmin) {
    where.push(`(e.status = 'PUBLISHED' OR EXISTS (
      SELECT 1 FROM pendaftaran p WHERE p.id_event = e.id_event AND p.id_user = ?
    ))`);
    params.push(Number(req.user.id_user));
  }

  const status = trimString(queryParam(req, 'status', '')).toUpperCase();
  if (status !== '') {
    if (!EVENT_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status harus DRAFT, PUBLISHED, atau CLOSED.' });
    }
    if (!isAdmin && status !== 'PUBLISHED') {
      throw new ApiError(403, 'Tenant hanya dapat melihat event berstatus PUBLISHED.');
    }
    where.push('e.status = ?');
    params.push(status);
  }

  const tanggal = trimString(queryParam(req, 'tanggal', ''));
  if (tanggal !== '') {
    if (!validDate(tanggal)) {
      throw new ApiError(422, 'Validasi gagal.', { tanggal: 'Format tanggal harus YYYY-MM-DD.' });
    }
    where.push('e.tgl_mulai <= ? AND e.tgl_selesai >= ?');
    params.push(tanggal, tanggal);
  }

  pushLike(['e.nama_event', 'e.lokasi'], queryParam(req, 'q'), where, params);

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(`SELECT COUNT(*) AS n FROM events e WHERE ${sqlWhere}`, params);
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT e.*,
            (SELECT COUNT(*) FROM lapak l WHERE l.id_event = e.id_event) AS jumlah_lapak,
            (SELECT COUNT(*) FROM lapak l WHERE l.id_event = e.id_event AND l.status = 'TERSEDIA') AS jumlah_lapak_tersedia
       FROM events e
      WHERE ${sqlWhere}
      ORDER BY e.tgl_mulai DESC, e.id_event DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => eventPayload(req, row)), page, limit, total, 'Daftar event.');
}

async function getEvent(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await eventDetail(id) : null;
  if (!row) throw new ApiError(404, 'Event tidak ditemukan.');

  if (req.user.role !== 'ADMIN' && row.status !== 'PUBLISHED') {
    // Tenant tetap dapat melihat event yang pernah didaftarinya.
    const pernah = await one(
      'SELECT id_pendaftaran FROM pendaftaran WHERE id_event = ? AND id_user = ? LIMIT 1',
      [id, Number(req.user.id_user)]
    );
    if (!pernah) throw new ApiError(404, 'Event tidak ditemukan.');
  }

  return sendOk(res, eventPayload(req, row), 'Detail event.');
}

async function getEventLapak(req, res) {
  const id = toInt(req.params.id, 0);
  const event = id > 0 ? await one('SELECT id_event, status FROM events WHERE id_event = ?', [id]) : null;
  if (!event || (req.user.role !== 'ADMIN' && event.status !== 'PUBLISHED')) {
    throw new ApiError(404, 'Event tidak ditemukan.');
  }
  const rows = await all(
    'SELECT * FROM lapak WHERE id_event = ? ORDER BY blok ASC, kode_lapak ASC',
    [id]
  );
  return sendOk(res, rows.map((row) => lapakPayload(req, row)), 'Daftar lapak pada event.');
}

async function createEvent(req, res) {
  requireAdmin(req.user);

  const nama = trimString(param(req, 'nama_event', ''));
  const deskripsi = trimString(param(req, 'deskripsi', ''));
  const mulai = asString(param(req, 'tgl_mulai', ''));
  const selesai = asString(param(req, 'tgl_selesai', ''));
  const lokasi = trimString(param(req, 'lokasi', ''));
  const kuota = toInt(param(req, 'kuota', 0));
  const biaya = toInt(param(req, 'biaya_sewa', 0));
  const status = trimString(param(req, 'status', 'DRAFT')).toUpperCase();

  const errors = {};
  if (nama === '') errors.nama_event = 'Nama event wajib diisi.';
  if (!validDate(mulai)) errors.tgl_mulai = 'Format tanggal mulai harus YYYY-MM-DD.';
  if (!validDate(selesai)) errors.tgl_selesai = 'Format tanggal selesai harus YYYY-MM-DD.';
  if (validDate(mulai) && validDate(selesai) && selesai < mulai) {
    errors.tgl_selesai = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
  }
  if (lokasi === '') errors.lokasi = 'Lokasi wajib diisi.';
  if (kuota < 1) errors.kuota = 'Kuota minimal 1 lapak.';
  if (biaya < 0) errors.biaya_sewa = 'Biaya sewa tidak boleh negatif.';
  if (!EVENT_STATUSES.includes(status)) errors.status = 'Status harus DRAFT, PUBLISHED, atau CLOSED.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const banner = await uploadFile(req, 'banner', 'banner', ['jpg', 'jpeg', 'png'], 5);
  const newId = await insert(
    `INSERT INTO events (nama_event, deskripsi, tgl_mulai, tgl_selesai, lokasi, kuota, biaya_sewa, status, banner)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [nama, deskripsi !== '' ? deskripsi : null, mulai, selesai, lokasi, kuota, biaya, status, banner],
    'id_event'
  );

  return sendCreated(res, eventPayload(req, await eventDetail(newId)), 'Event berhasil dibuat.');
}

async function countActivePendaftaran(eventId) {
  const row = await one(
    "SELECT COUNT(*) AS n FROM pendaftaran WHERE id_event = ? AND status IN ('MENUNGGU', 'DITERIMA')",
    [eventId]
  );
  return Number(row ? row.n : 0);
}

async function updateEvent(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID event wajib disertakan pada URL.');

  const current = await eventDetail(id);
  if (!current) throw new ApiError(404, 'Event tidak ditemukan.');

  const sets = [];
  const params = [];

  if (hasParam(req, 'nama_event')) {
    const nama = trimString(param(req, 'nama_event'));
    if (nama === '') throw new ApiError(422, 'Validasi gagal.', { nama_event: 'Nama event tidak boleh kosong.' });
    sets.push('nama_event = ?');
    params.push(nama);
  }

  if (hasParam(req, 'deskripsi')) {
    const deskripsi = trimString(param(req, 'deskripsi'));
    sets.push('deskripsi = ?');
    params.push(deskripsi !== '' ? deskripsi : null);
  }

  const mulai = hasParam(req, 'tgl_mulai') ? asString(param(req, 'tgl_mulai')) : current.tgl_mulai;
  const selesai = hasParam(req, 'tgl_selesai') ? asString(param(req, 'tgl_selesai')) : current.tgl_selesai;
  if (!validDate(mulai) || !validDate(selesai)) {
    throw new ApiError(422, 'Validasi gagal.', { tgl_mulai: 'Format tanggal harus YYYY-MM-DD.' });
  }
  if (selesai < mulai) {
    throw new ApiError(422, 'Validasi gagal.', { tgl_selesai: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
  }
  if (hasParam(req, 'tgl_mulai')) {
    sets.push('tgl_mulai = ?');
    params.push(mulai);
  }
  if (hasParam(req, 'tgl_selesai')) {
    sets.push('tgl_selesai = ?');
    params.push(selesai);
  }

  if (hasParam(req, 'lokasi')) {
    const lokasi = trimString(param(req, 'lokasi'));
    if (lokasi === '') throw new ApiError(422, 'Validasi gagal.', { lokasi: 'Lokasi tidak boleh kosong.' });
    sets.push('lokasi = ?');
    params.push(lokasi);
  }

  if (hasParam(req, 'kuota')) {
    const kuota = toInt(param(req, 'kuota'));
    if (kuota < 1) throw new ApiError(422, 'Validasi gagal.', { kuota: 'Kuota minimal 1 lapak.' });
    const lapakRow = await one('SELECT COUNT(*) AS n FROM lapak WHERE id_event = ?', [id]);
    const jumlahLapak = Number(lapakRow ? lapakRow.n : 0);
    if (kuota < jumlahLapak) {
      throw new ApiError(422, 'Validasi gagal.', {
        kuota: `Kuota tidak boleh kurang dari jumlah lapak yang sudah ada (${jumlahLapak}).`,
      });
    }
    sets.push('kuota = ?');
    params.push(kuota);
  }

  if (hasParam(req, 'biaya_sewa')) {
    const biaya = toInt(param(req, 'biaya_sewa'));
    if (biaya < 0) throw new ApiError(422, 'Validasi gagal.', { biaya_sewa: 'Biaya sewa tidak boleh negatif.' });
    sets.push('biaya_sewa = ?');
    params.push(biaya);
  }

  if (hasParam(req, 'status')) {
    const status = trimString(param(req, 'status')).toUpperCase();
    if (!EVENT_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status harus DRAFT, PUBLISHED, atau CLOSED.' });
    }
    if (status === 'DRAFT' && (await countActivePendaftaran(id)) > 0) {
      throw new ApiError(409, 'Status DRAFT tidak dapat dipilih karena masih ada pendaftaran aktif.');
    }
    sets.push('status = ?');
    params.push(status);
  }

  const banner = await uploadFile(req, 'banner', 'banner', ['jpg', 'jpeg', 'png'], 5);
  if (banner !== null) {
    await deleteUpload(current.banner ?? null);
    sets.push('banner = ?');
    params.push(banner);
  }

  if (!sets.length) throw new ApiError(422, 'Tidak ada data yang diubah.');

  params.push(id);
  await run(`UPDATE events SET ${sets.join(', ')}, updated_at = NOW() WHERE id_event = ?`, params);

  return sendOk(res, eventPayload(req, await eventDetail(id)), 'Event berhasil diperbarui.');
}

async function updateEventStatus(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'Gunakan PATCH /v1/events/{id}/status.');

  const current = await one('SELECT id_event FROM events WHERE id_event = ?', [id]);
  if (!current) throw new ApiError(404, 'Event tidak ditemukan.');

  const status = trimString(param(req, 'status', '')).toUpperCase();
  if (!EVENT_STATUSES.includes(status)) {
    throw new ApiError(422, 'Validasi gagal.', { status: 'Status harus DRAFT, PUBLISHED, atau CLOSED.' });
  }
  if (status === 'DRAFT' && (await countActivePendaftaran(id)) > 0) {
    throw new ApiError(409, 'Status DRAFT tidak dapat dipilih karena masih ada pendaftaran aktif.');
  }

  await run('UPDATE events SET status = ?, updated_at = NOW() WHERE id_event = ?', [status, id]);
  return sendOk(res, eventPayload(req, await eventDetail(id)), `Status event diperbarui menjadi ${status}.`);
}

async function deleteEvent(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID event wajib disertakan pada URL.');

  const current = await one('SELECT id_event, banner FROM events WHERE id_event = ?', [id]);
  if (!current) throw new ApiError(404, 'Event tidak ditemukan.');

  const active = await countActivePendaftaran(id);
  if (active > 0) {
    throw new ApiError(409, `Event tidak dapat dihapus karena masih memiliki ${active} pendaftaran aktif.`);
  }

  await transaction(async (t) => {
    await run(
      `DELETE FROM dokumen
        WHERE id_pembayaran IN (
          SELECT pb.id_pembayaran
            FROM pembayaran pb
            JOIN pendaftaran p ON p.id_pendaftaran = pb.id_pendaftaran
           WHERE p.id_event = ? AND p.status NOT IN ('MENUNGGU', 'DITERIMA')
        )`,
      [id],
      t
    );
    await run(
      "DELETE FROM pendaftaran WHERE id_event = ? AND status NOT IN ('MENUNGGU', 'DITERIMA')",
      [id],
      t
    );
    await run('DELETE FROM events WHERE id_event = ?', [id], t);
  });

  await deleteUpload(current.banner ?? null);
  return sendNoContent(res);
}

module.exports = {
  listEvents,
  getEvent,
  getEventLapak,
  createEvent,
  updateEvent,
  updateEventStatus,
  deleteEvent,
};
