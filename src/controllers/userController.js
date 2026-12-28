const ApiError = require('../utils/ApiError');
const { sendOk, sendList, sendNoContent } = require('../utils/http');
const { hasParam, param, queryParam, asString, trimString, toInt, pagination, pushLike } = require('../utils/request');
const { all, one, run, transaction } = require('../utils/db');
const { requireAdmin, publicUser } = require('../middleware/auth');

const USER_COLUMNS = 'id_user, nama, email, role, no_hp, nama_usaha, status_aktif, created_at';

async function listUsers(req, res) {
  requireAdmin(req.user);

  const where = [];
  const params = [];
  pushLike(['nama', 'email', 'nama_usaha', 'no_hp'], queryParam(req, 'q'), where, params);

  const role = trimString(queryParam(req, 'role', '')).toUpperCase();
  if (role !== '') {
    if (!['ADMIN', 'TENANT'].includes(role)) {
      throw new ApiError(422, 'Validasi gagal.', { role: 'Role harus ADMIN atau TENANT.' });
    }
    where.push('role = ?');
    params.push(role);
  }

  const sqlWhere = where.length ? where.join(' AND ') : '1=1';
  const { page, limit, offset } = pagination(req);

  const countRow = await one(`SELECT COUNT(*) AS n FROM users WHERE ${sqlWhere}`, params);
  const total = Number(countRow ? countRow.n : 0);
  const rows = await all(
    `SELECT ${USER_COLUMNS}
       FROM users WHERE ${sqlWhere}
      ORDER BY nama ASC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return sendList(res, rows.map(publicUser), page, limit, total, 'Daftar pengguna.');
}

async function resolveTarget(req) {
  requireAdmin(req.user);
  const id = toInt(req.params.id, 0);
  if (id <= 0) throw new ApiError(400, 'ID pengguna wajib disertakan pada URL.');
  if (id === Number(req.user.id_user)) {
    throw new ApiError(409, 'Admin tidak dapat mengubah atau menonaktifkan akunnya sendiri.');
  }
  const target = await one(`SELECT ${USER_COLUMNS} FROM users WHERE id_user = ?`, [id]);
  if (!target) throw new ApiError(404, 'Pengguna tidak ditemukan.');
  return { id, target };
}

async function updateUser(req, res) {
  const { id } = await resolveTarget(req);

  const sets = [];
  const params = [];
  let changed = false;

  if (hasParam(req, 'role')) {
    const role = trimString(param(req, 'role')).toUpperCase();
    if (!['ADMIN', 'TENANT'].includes(role)) {
      throw new ApiError(422, 'Validasi gagal.', { role: 'Role harus ADMIN atau TENANT.' });
    }
    sets.push('role = ?');
    params.push(role);
    changed = true;
  }

  if (hasParam(req, 'status_aktif')) {
    const status = toInt(param(req, 'status_aktif'));
    if (![0, 1].includes(status)) {
      throw new ApiError(422, 'Validasi gagal.', { status_aktif: 'Status aktif harus 1 atau 0.' });
    }
    sets.push('status_aktif = ?');
    params.push(status);
    changed = true;
  }

  if (!changed) throw new ApiError(422, 'Tidak ada data yang diubah.');

  await transaction(async (t) => {
    await run(`UPDATE users SET ${sets.join(', ')}, updated_at = NOW() WHERE id_user = ?`, [...params, id], t);
    // Perubahan peran atau status mencabut seluruh sesi akun tersebut.
    await run(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_user = ? AND revoked_at IS NULL',
      [id],
      t
    );
  });

  const fresh = await one(`SELECT ${USER_COLUMNS} FROM users WHERE id_user = ?`, [id]);
  return sendOk(res, publicUser(fresh), 'Akun berhasil diperbarui. Sesi akun tersebut telah dicabut.');
}

async function deactivateUser(req, res) {
  const { id } = await resolveTarget(req);

  await transaction(async (t) => {
    await run('UPDATE users SET status_aktif = 0, updated_at = NOW() WHERE id_user = ?', [id], t);
    await run(
      'UPDATE refresh_tokens SET revoked_at = NOW() WHERE id_user = ? AND revoked_at IS NULL',
      [id],
      t
    );
  });

  return sendNoContent(res);
}

module.exports = {
  listUsers,
  updateUser,
  deactivateUser,
};
