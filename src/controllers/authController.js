const bcrypt = require('bcryptjs');
const ApiError = require('../utils/ApiError');
const { sendOk, sendCreated } = require('../utils/http');
const { hasParam, param, asString, trimString, isValidEmail, byteLength } = require('../utils/request');
const { one, run, insert } = require('../utils/db');
const { issueAccessToken, issueRefreshToken, hashToken } = require('../utils/jwt');
const { publicUser } = require('../middleware/auth');

const PUBLIC_USER_COLUMNS = 'id_user, nama, email, role, no_hp, nama_usaha, status_aktif, created_at';

async function register(req, res) {
  const nama = trimString(param(req, 'nama', ''));
  const email = trimString(param(req, 'email', '')).toLowerCase();
  const password = asString(param(req, 'password', ''));
  const noHp = trimString(param(req, 'no_hp', ''));
  const namaUsaha = trimString(param(req, 'nama_usaha', ''));

  const errors = {};
  if (nama === '') errors.nama = 'Nama wajib diisi.';
  if (email === '' || !isValidEmail(email)) errors.email = 'Format email tidak valid.';
  if (byteLength(password) < 8) errors.password = 'Password minimal 8 karakter.';
  if (noHp === '') errors.no_hp = 'Nomor telepon wajib diisi.';
  if (namaUsaha === '') errors.nama_usaha = 'Nama usaha wajib diisi.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const existing = await one('SELECT id_user FROM users WHERE email = ?', [email]);
  if (existing) {
    throw new ApiError(409, 'Email sudah terdaftar.', { email: 'Email sudah digunakan akun lain.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newId = await insert(
    `INSERT INTO users (nama, email, password_hash, role, no_hp, nama_usaha)
     VALUES (?, ?, ?, 'TENANT', ?, ?)`,
    [nama, email, passwordHash, noHp !== '' ? noHp : null, namaUsaha],
    'id_user'
  );

  const user = await one(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id_user = ?`, [newId]);
  return sendCreated(res, publicUser(user), 'Registrasi berhasil. Silakan login.');
}

async function login(req, res) {
  const email = trimString(param(req, 'email', '')).toLowerCase();
  const password = asString(param(req, 'password', ''));

  const errors = {};
  if (email === '' || !isValidEmail(email)) errors.email = 'Format email tidak valid.';
  if (password === '') errors.password = 'Password wajib diisi.';
  if (Object.keys(errors).length) throw new ApiError(422, 'Validasi gagal.', errors);

  const user = await one('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ApiError(401, 'Email atau password salah.');
  }
  if (Number(user.status_aktif) !== 1) {
    throw new ApiError(403, 'Akun sudah dinonaktifkan. Hubungi Admin.');
  }

  const refreshToken = issueRefreshToken();
  const sessionId = await insert(
    'INSERT INTO refresh_tokens (id_user, token_hash) VALUES (?, ?)',
    [Number(user.id_user), hashToken(refreshToken)],
    'id'
  );
  const accessToken = issueAccessToken(user, sessionId);

  return sendOk(res, {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    berlaku_hingga: 'logout',
    user: publicUser(user),
  }, 'Login berhasil.');
}

async function refresh(req, res) {
  const refreshToken = trimString(param(req, 'refresh_token', ''));
  if (refreshToken === '') {
    throw new ApiError(422, 'Validasi gagal.', { refresh_token: 'Refresh Token wajib dikirim.' });
  }

  const row = await one(
    `SELECT rt.id AS session_id, rt.revoked_at, u.*
       FROM refresh_tokens rt
       JOIN users u ON u.id_user = rt.id_user
      WHERE rt.token_hash = ?`,
    [hashToken(refreshToken)]
  );
  if (!row) throw new ApiError(401, 'Refresh Token tidak valid.');
  if (row.revoked_at !== null) {
    throw new ApiError(401, 'Refresh Token sudah dicabut karena logout. Silakan login kembali.');
  }
  if (Number(row.status_aktif) !== 1) {
    throw new ApiError(403, 'Akun sudah dinonaktifkan.');
  }

  const accessToken = issueAccessToken(row, Number(row.session_id));
  return sendOk(res, {
    access_token: accessToken,
    token_type: 'Bearer',
    berlaku_hingga: 'logout',
    user: publicUser(row),
  }, 'Access Token berhasil diperbarui.');
}

async function logout(req, res) {
  const sid = Number(req.user.sid);
  await run(
    'UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL',
    [sid]
  );
  return sendOk(res, { revoked_session: sid }, 'Logout berhasil. Refresh Token dicabut dan Access Token tidak lagi berlaku.');
}

async function getMe(req, res) {
  return sendOk(res, publicUser(req.user), 'Profil pengguna.');
}

async function updateMe(req, res) {
  const sets = [];
  const params = [];

  if (hasParam(req, 'nama')) {
    const nama = trimString(param(req, 'nama'));
    if (nama === '') throw new ApiError(422, 'Validasi gagal.', { nama: 'Nama tidak boleh kosong.' });
    sets.push('nama = ?');
    params.push(nama);
  }

  if (hasParam(req, 'no_hp')) {
    const noHp = trimString(param(req, 'no_hp'));
    sets.push('no_hp = ?');
    params.push(noHp !== '' ? noHp : null);
  }

  if (hasParam(req, 'nama_usaha')) {
    const namaUsaha = trimString(param(req, 'nama_usaha'));
    if (req.user.role === 'TENANT' && namaUsaha === '') {
      throw new ApiError(422, 'Validasi gagal.', { nama_usaha: 'Nama usaha wajib diisi untuk Tenant.' });
    }
    sets.push('nama_usaha = ?');
    params.push(namaUsaha !== '' ? namaUsaha : null);
  }

  if (hasParam(req, 'password_baru') || hasParam(req, 'password')) {
    const newPassword = hasParam(req, 'password_baru')
      ? asString(param(req, 'password_baru'))
      : asString(param(req, 'password', ''));
    const oldPassword = asString(param(req, 'password_lama', ''));
    if (byteLength(newPassword) < 8) {
      throw new ApiError(422, 'Validasi gagal.', { password_baru: 'Password minimal 8 karakter.' });
    }
    const current = await one('SELECT password_hash FROM users WHERE id_user = ?', [Number(req.user.id_user)]);
    if (!current || !(await bcrypt.compare(oldPassword, current.password_hash))) {
      throw new ApiError(422, 'Validasi gagal.', { password_lama: 'Password lama tidak sesuai.' });
    }
    sets.push('password_hash = ?');
    params.push(await bcrypt.hash(newPassword, 10));
  }

  if (!sets.length) throw new ApiError(422, 'Tidak ada data yang diubah.');

  const userId = Number(req.user.id_user);
  params.push(userId);
  await run(`UPDATE users SET ${sets.join(', ')}, updated_at = NOW() WHERE id_user = ?`, params);

  const fresh = await one(`SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE id_user = ?`, [userId]);
  return sendOk(res, publicUser(fresh), 'Profil berhasil diperbarui.');
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getMe,
  updateMe,
};
