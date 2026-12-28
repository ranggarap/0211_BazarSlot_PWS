const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../utils/http');
const {
  hasParam, param, queryParam, trimString, toInt, pagination, pushLike,
} = require('../utils/request');
const { all, one, run, insert } = require('../utils/db');
const { ensureOwnerOrAdmin } = require('../middleware/auth');
const { uploadFile, deleteUpload } = require('../utils/upload');
const { produkPayload } = require('../utils/payloads');

function produkDetail(id) {
  return one(
    `SELECT pr.*, p.id_user, p.nama_usaha, p.status AS status_pendaftaran
       FROM produk pr
       JOIN pendaftaran p ON p.id_pendaftaran = pr.id_pendaftaran
      WHERE pr.id_produk = ?`,
    [id]
  );
}

async function listOrDetailProduk(req, res) {
  const id = toInt(req.params.id, 0);
  if (id > 0) {
    const row = await produkDetail(id);
    if (!row) throw new ApiError(404, 'Produk tidak ditemukan.');
    ensureOwnerOrAdmin(req.user, Number(row.id_user));
    return sendOk(res, produkPayload(req, row), 'Detail produk.');
  }
  return listProduk(req, res);
}

async function listProduk(req, res) {
  const isAdmin = req.user.role === 'ADMIN';
  const where = [];
  const params = [];
  if (!isAdmin) {
    where.push('p.id_user = ?');
    params.push(Number(req.user.id_user));
  }

  const rawPendaftaran = queryParam(req, 'pendaftaran_id');
  if (rawPendaftaran !== null && rawPendaftaran !== '') {
    where.push('pr.id_pendaftaran = ?');
    params.push(toInt(rawPendaftaran));
  }

  const kategori = trimString(queryParam(req, 'kategori', ''));
  if (kategori !== '') {
    where.push('pr.kategori = ?');
    params.push(kategori);
  }

  const rawMin = queryParam(req, 'min_harga');
  if (rawMin !== null && rawMin !== '') {
    where.push('pr.harga >= ?');
    params.push(Math.max(0, toInt(rawMin)));
  }
  const rawMax = queryParam(req, 'max_harga');
  if (rawMax !== null && rawMax !== '') {
    where.push('pr.harga <= ?');
    params.push(Math.max(0, toInt(rawMax)));
  }

  pushLike(['pr.nama_produk', 'pr.kategori'], queryParam(req, 'q'), where, params);

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(
    `SELECT COUNT(*) AS n FROM produk pr
       JOIN pendaftaran p ON p.id_pendaftaran = pr.id_pendaftaran
      WHERE ${sqlWhere}`,
    params
  );
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT pr.*, p.nama_usaha
       FROM produk pr
       JOIN pendaftaran p ON p.id_pendaftaran = pr.id_pendaftaran
      WHERE ${sqlWhere}
      ORDER BY pr.nama_produk ASC, pr.id_produk ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map((row) => produkPayload(req, row)), page, limit, total, 'Daftar produk.');
}

async function createProduk(req, res) {
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Produk ditambahkan oleh akun Tenant, bukan Admin.');
  }

  const idPendaftaran = toInt(param(req, 'id_pendaftaran'));
  const nama = trimString(param(req, 'nama_produk', ''));
  const kategori = trimString(param(req, 'kategori', ''));
  const deskripsi = trimString(param(req, 'deskripsi', ''));
  const harga = toInt(param(req, 'harga', 0));
  const stok = toInt(param(req, 'stok', 0));

  const errors = {};
  if (idPendaftaran <= 0) errors.id_pendaftaran = 'Pendaftaran wajib dipilih.';
  if (nama === '') errors.nama_produk = 'Nama produk wajib diisi.';
  if (kategori === '') errors.kategori = 'Kategori produk wajib diisi.';
  if (harga < 0) errors.harga = 'Harga tidak boleh negatif.';
  if (stok < 0) errors.stok = 'Stok tidak boleh negatif.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const pendaftaran = await one(
    'SELECT id_pendaftaran, id_user, status FROM pendaftaran WHERE id_pendaftaran = ?',
    [idPendaftaran]
  );
  if (!pendaftaran || Number(pendaftaran.id_user) !== Number(req.user.id_user)) {
    throw new ApiError(403, 'Pendaftaran tidak ditemukan atau bukan milik Anda.');
  }
  if (['DITOLAK', 'DIBATALKAN'].includes(pendaftaran.status)) {
    throw new ApiError(409, 'Pendaftaran sudah ditolak/dibatalkan sehingga tidak dapat menambah produk.');
  }

  const gambar = await uploadFile(req, 'gambar', 'produk', ['jpg', 'jpeg', 'png'], 3);
  const newId = await insert(
    `INSERT INTO produk (id_pendaftaran, nama_produk, kategori, deskripsi, harga, stok, gambar)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      idPendaftaran,
      nama,
      kategori !== '' ? kategori : null,
      deskripsi !== '' ? deskripsi : null,
      harga,
      stok,
      gambar,
    ],
    'id_produk'
  );

  return sendCreated(res, produkPayload(req, await produkDetail(newId)), 'Produk berhasil ditambahkan.');
}

async function updateProduk(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID produk wajib disertakan pada URL.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Produk hanya dapat diubah oleh Tenant pemiliknya.');
  }

  const current = await produkDetail(id);
  if (!current) throw new ApiError(404, 'Produk tidak ditemukan.');
  if (Number(current.id_user) !== Number(req.user.id_user)) {
    throw new ApiError(403, 'Akses ditolak. Produk ini milik Tenant lain.');
  }

  const sets = [];
  const params = [];

  if (hasParam(req, 'nama_produk')) {
    const nama = trimString(param(req, 'nama_produk'));
    if (nama === '') {
      throw new ApiError(422, 'Validasi gagal.', { nama_produk: 'Nama produk tidak boleh kosong.' });
    }
    sets.push('nama_produk = ?');
    params.push(nama);
  }

  for (const field of ['kategori', 'deskripsi']) {
    if (hasParam(req, field)) {
      const value = trimString(param(req, field));
      sets.push(`${field} = ?`);
      params.push(value !== '' ? value : null);
    }
  }

  if (hasParam(req, 'harga')) {
    const harga = toInt(param(req, 'harga'));
    if (harga < 0) throw new ApiError(422, 'Validasi gagal.', { harga: 'Harga tidak boleh negatif.' });
    sets.push('harga = ?');
    params.push(harga);
  }

  if (hasParam(req, 'stok')) {
    const stok = toInt(param(req, 'stok'));
    if (stok < 0) throw new ApiError(422, 'Validasi gagal.', { stok: 'Stok tidak boleh negatif.' });
    sets.push('stok = ?');
    params.push(stok);
  }

  const gambar = await uploadFile(req, 'gambar', 'produk', ['jpg', 'jpeg', 'png'], 3);
  if (gambar !== null) {
    await deleteUpload(current.gambar ?? null);
    sets.push('gambar = ?');
    params.push(gambar);
  }

  if (!sets.length) throw new ApiError(422, 'Tidak ada data yang diubah.');

  params.push(id);
  await run(`UPDATE produk SET ${sets.join(', ')} WHERE id_produk = ?`, params);

  return sendOk(res, produkPayload(req, await produkDetail(id)), 'Produk berhasil diperbarui.');
}

async function deleteProduk(req, res) {
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID produk wajib disertakan pada URL.');
  if (req.user.role === 'ADMIN') {
    throw new ApiError(403, 'Produk hanya dapat dihapus oleh Tenant pemiliknya.');
  }

  const current = await produkDetail(id);
  if (!current) throw new ApiError(404, 'Produk tidak ditemukan.');
  if (Number(current.id_user) !== Number(req.user.id_user)) {
    throw new ApiError(403, 'Akses ditolak. Produk ini milik Tenant lain.');
  }

  await run('DELETE FROM produk WHERE id_produk = ?', [id]);
  await deleteUpload(current.gambar ?? null);
  return sendNoContent(res);
}

module.exports = {
  listProduk,
  listOrDetailProduk,
  createProduk,
  updateProduk,
  deleteProduk,
};
