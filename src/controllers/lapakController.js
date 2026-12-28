const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  hasParam, param, queryParam, asString, trimString, toInt, pagination, pushLike,
} = require('../utils/request');
const { all, one, run, insert } = require('../utils/db');
const { requireAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload } = require('../utils/upload');
const { lapakPayload } = require('../utils/payloads');

const LAPAK_STATUSES = ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'];

function lapakDetail(id) {
  return one(
    `SELECT l.*, e.nama_event, e.status AS status_event
       FROM lapak l
       JOIN events e ON e.id_event = l.id_event
      WHERE l.id_lapak = ?`,
    [id]
  );
}

async function countActivePendaftaranForLapak(lapakId) {
  const row = await one(
    "SELECT COUNT(*) AS n FROM pendaftaran WHERE id_lapak = ? AND status IN ('MENUNGGU', 'DITERIMA')",
    [lapakId]
  );
  return Number(row ? row.n : 0);
}

async function petaLapak(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) where.push("e.status = 'PUBLISHED'");

  const rawEventId = queryParam(req, 'event_id');
  const eventId = rawEventId !== null && rawEventId !== '' ? toInt(rawEventId) : 0;
  if (eventId > 0) {
    where.push('l.id_event = ?');
    params.push(eventId);
  }

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const rows = await all(
    `SELECT l.id_lapak, l.kode_lapak, l.blok, l.status, l.biaya_sewa, l.ukuran
       FROM lapak l
       JOIN events e ON e.id_event = l.id_event
      WHERE ${sqlWhere}
      ORDER BY l.blok ASC, l.kode_lapak ASC`,
    params
  );

  const grouped = new Map();
  for (const row of rows) {
    const blok = row.blok !== null && row.blok !== '' ? row.blok : '-';
    if (!grouped.has(blok)) grouped.set(blok, []);
    grouped.get(blok).push({
      id_lapak: Number(row.id_lapak),
      kode_lapak: row.kode_lapak,
      ukuran: row.ukuran,
      status: row.status,
      biaya_sewa: Number(row.biaya_sewa),
    });
  }

  const peta = [];
  for (const [blok, items] of grouped.entries()) {
    peta.push({
      blok,
      kode_lapak: items.map((item) => item.kode_lapak),
      jumlah: items.length,
      lapak: items,
    });
  }

  return sendOk(res, {
    event_id: eventId > 0 ? eventId : null,
    peta,
  }, 'Pemetaan lokasi lapak per blok.');
}

async function listLapak(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) where.push("e.status = 'PUBLISHED'");

  const rawEventId = queryParam(req, 'event_id');
  if (rawEventId !== null && rawEventId !== '') {
    where.push('l.id_event = ?');
    params.push(toInt(rawEventId));
  }

  const status = trimString(queryParam(req, 'status', '')).toUpperCase();
  if (status !== '') {
    if (!LAPAK_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status lapak tidak valid.' });
    }
    where.push('l.status = ?');
    params.push(status);
  }

  const blok = trimString(queryParam(req, 'blok', ''));
  if (blok !== '') {
    where.push('l.blok = ?');
    params.push(blok);
  }

  pushLike(['l.kode_lapak', 'l.fasilitas'], queryParam(req, 'q'), where, params);

  const rawMin = queryParam(req, 'min_biaya');
  if (rawMin !== null && rawMin !== '') {
    where.push('l.biaya_sewa >= ?');
    params.push(Math.max(0, toInt(rawMin)));
  }
  const rawMax = queryParam(req, 'max_biaya');
  if (rawMax !== null && rawMax !== '') {
    where.push('l.biaya_sewa <= ?');
    params.push(Math.max(0, toInt(rawMax)));
  }

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(
    `SELECT COUNT(*) AS n FROM lapak l JOIN events e ON e.id_event = l.id_event WHERE ${sqlWhere}`,
    params
  );
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT l.*, e.nama_event
       FROM lapak l
       JOIN events e ON e.id_event = l.id_event
      WHERE ${sqlWhere}
      ORDER BY e.nama_event ASC, l.blok ASC, l.kode_lapak ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => lapakPayload(req, row)), page, limit, total, 'Daftar lapak.');
}

async function getLapak(req, res) {
  const id = toInt(req.params.id, 0);
  const row = id > 0 ? await lapakDetail(id) : null;
  if (!row || (req.user.role !== 'ADMIN' && row.status_event !== 'PUBLISHED')) {
    throw new ApiError(404, 'Lapak tidak ditemukan.');
  }
  return sendOk(res, lapakPayload(req, row), 'Detail lapak.');
}

async function createLapak(req, res) {
  requireAdmin(req.user);

  const idEvent = toInt(param(req, 'id_event'));
  const kode = trimString(param(req, 'kode_lapak', '')).toUpperCase();
  const blok = trimString(param(req, 'blok', ''));
  const ukuran = trimString(param(req, 'ukuran', ''));
  const biaya = toInt(param(req, 'biaya_sewa', 0));
  const fasilitas = trimString(param(req, 'fasilitas', ''));
  const status = trimString(param(req, 'status', 'TERSEDIA')).toUpperCase();

  const errors = {};
  if (idEvent <= 0) errors.id_event = 'Event wajib dipilih.';
  if (kode === '') errors.kode_lapak = 'Kode lapak wajib diisi.';
  if (blok === '') errors.blok = 'Blok wajib diisi (misal A, B, C).';
  if (ukuran === '') errors.ukuran = 'Ukuran lapak wajib diisi (misal 3x3 m).';
  if (biaya < 0) errors.biaya_sewa = 'Biaya sewa tidak boleh negatif.';
  if (!LAPAK_STATUSES.includes(status)) errors.status = 'Status lapak tidak valid.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const event = await one('SELECT id_event, kuota FROM events WHERE id_event = ?', [idEvent]);
  if (!event) throw new ApiError(422, 'Validasi gagal.', { id_event: 'Event tidak ditemukan.' });

  const countRow = await one('SELECT COUNT(*) AS n FROM lapak WHERE id_event = ?', [idEvent]);
  if (Number(countRow ? countRow.n : 0) >= Number(event.kuota)) {
    throw new ApiError(409, `Kuota event sudah penuh (${Number(event.kuota)} lapak).`, {
      id_event: 'Tambah kuota event terlebih dahulu.',
    });
  }

  const duplicate = await one(
    'SELECT id_lapak FROM lapak WHERE id_event = ? AND kode_lapak = ?',
    [idEvent, kode]
  );
  if (duplicate) {
    throw new ApiError(409, 'Kode lapak sudah dipakai pada event ini.', { kode_lapak: 'Gunakan kode lain.' });
  }

  const gambar = await uploadFile(req, 'gambar', 'lapak', ['jpg', 'jpeg', 'png'], 5);
  const newId = await insert(
    `INSERT INTO lapak (id_event, kode_lapak, blok, ukuran, biaya_sewa, fasilitas, status, gambar)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [idEvent, kode, blok, ukuran !== '' ? ukuran : null, biaya, fasilitas !== '' ? fasilitas : null, status, gambar],
    'id_lapak'
  );

  return sendCreated(res, lapakPayload(req, await lapakDetail(newId)), 'Lapak berhasil dibuat.');
}

async function updateLapak(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID lapak wajib disertakan pada URL.');

  const current = await lapakDetail(id);
  if (!current) throw new ApiError(404, 'Lapak tidak ditemukan.');

  const sets = [];
  const params = [];

  if (hasParam(req, 'id_event')) {
    const idEvent = toInt(param(req, 'id_event'));
    const event = await one('SELECT id_event FROM events WHERE id_event = ?', [idEvent]);
    if (!event) throw new ApiError(422, 'Validasi gagal.', { id_event: 'Event tidak ditemukan.' });
    sets.push('id_event = ?');
    params.push(idEvent);
  }

  if (hasParam(req, 'kode_lapak')) {
    const kode = trimString(param(req, 'kode_lapak')).toUpperCase();
    if (kode === '') throw new ApiError(422, 'Validasi gagal.', { kode_lapak: 'Kode lapak tidak boleh kosong.' });
    const idEventCheck = hasParam(req, 'id_event') ? toInt(param(req, 'id_event')) : Number(current.id_event);
    const duplicate = await one(
      'SELECT id_lapak FROM lapak WHERE id_event = ? AND kode_lapak = ? AND id_lapak <> ?',
      [idEventCheck, kode, id]
    );
    if (duplicate) {
      throw new ApiError(409, 'Kode lapak sudah dipakai pada event ini.', { kode_lapak: 'Gunakan kode lain.' });
    }
    sets.push('kode_lapak = ?');
    params.push(kode);
  }

  for (const field of ['blok', 'ukuran', 'fasilitas']) {
    if (hasParam(req, field)) {
      const value = trimString(param(req, field));
      if (field === 'blok' && value === '') {
        throw new ApiError(422, 'Validasi gagal.', { blok: 'Blok tidak boleh kosong.' });
      }
      sets.push(`${field} = ?`);
      params.push(value !== '' ? value : null);
    }
  }

  if (hasParam(req, 'biaya_sewa')) {
    const biaya = toInt(param(req, 'biaya_sewa'));
    if (biaya < 0) throw new ApiError(422, 'Validasi gagal.', { biaya_sewa: 'Biaya sewa tidak boleh negatif.' });
    if (current.status !== 'TERSEDIA' && biaya !== Number(current.biaya_sewa)) {
      throw new ApiError(409, 'Biaya lapak yang sudah dipesan atau dibayar tidak dapat diubah.', {
        biaya_sewa: 'Biaya hanya dapat diubah saat lapak TERSEDIA.',
      });
    }
    sets.push('biaya_sewa = ?');
    params.push(biaya);
  }

  if (hasParam(req, 'status')) {
    const status = trimString(param(req, 'status')).toUpperCase();
    if (!LAPAK_STATUSES.includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status: 'Status lapak tidak valid.' });
    }
    if (current.status !== 'TERSEDIA' && status === 'TERSEDIA'
      && (await countActivePendaftaranForLapak(id)) > 0) {
      throw new ApiError(409, 'Status lapak tidak dapat dikembalikan ke TERSEDIA karena masih ada pendaftaran aktif.');
    }
    sets.push('status = ?');
    params.push(status);
  }

  const gambar = await uploadFile(req, 'gambar', 'lapak', ['jpg', 'jpeg', 'png'], 5);
  if (gambar !== null) {
    await deleteUpload(current.gambar ?? null);
    sets.push('gambar = ?');
    params.push(gambar);
  }

  if (!sets.length) throw new ApiError(422, 'Tidak ada data yang diubah.');

  params.push(id);
  await run(`UPDATE lapak SET ${sets.join(', ')}, updated_at = NOW() WHERE id_lapak = ?`, params);

  return sendOk(res, lapakPayload(req, await lapakDetail(id)), 'Lapak berhasil diperbarui.');
}

async function updateLapakStatus(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'Gunakan PATCH /v1/lapak/{id}/status.');

  const current = await one('SELECT id_lapak FROM lapak WHERE id_lapak = ?', [id]);
  if (!current) throw new ApiError(404, 'Lapak tidak ditemukan.');

  const status = trimString(param(req, 'status', '')).toUpperCase();
  if (!['TERSEDIA', 'DIPESAN'].includes(status)) {
    throw new ApiError(422, 'Validasi gagal.', {
      status: 'Admin hanya dapat menandai lapak TERSEDIA atau DIPESAN secara manual.',
    });
  }

  if ((await countActivePendaftaranForLapak(id)) > 0) {
    throw new ApiError(409, 'Status lapak mengikuti pendaftaran aktif dan tidak dapat diubah manual.');
  }

  await run('UPDATE lapak SET status = ?, updated_at = NOW() WHERE id_lapak = ?', [status, id]);
  return sendOk(res, lapakPayload(req, await lapakDetail(id)), `Status lapak diperbarui menjadi ${status}.`);
}

async function deleteLapak(req, res) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID lapak wajib disertakan pada URL.');

  const current = await one('SELECT id_lapak, status, gambar FROM lapak WHERE id_lapak = ?', [id]);
  if (!current) throw new ApiError(404, 'Lapak tidak ditemukan.');
  if (['DIPESAN', 'DIBAYAR'].includes(current.status)) {
    throw new ApiError(409, 'Lapak tidak dapat dihapus karena sudah dipesan atau dibayar.');
  }

  const usedRow = await one('SELECT COUNT(*) AS n FROM pendaftaran WHERE id_lapak = ?', [id]);
  if (Number(usedRow ? usedRow.n : 0) > 0) {
    throw new ApiError(409, 'Lapak tidak dapat dihapus karena memiliki riwayat pendaftaran.');
  }

  await run('DELETE FROM lapak WHERE id_lapak = ?', [id]);
  await deleteUpload(current.gambar ?? null);
  return sendNoContent(res);
}

module.exports = {
  petaLapak,
  listLapak,
  getLapak,
  createLapak,
  updateLapak,
  updateLapakStatus,
  deleteLapak,
  LAPAK_STATUSES,
};
