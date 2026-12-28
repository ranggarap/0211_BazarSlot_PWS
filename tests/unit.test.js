// Uji unit tanpa database: utilitas, JWT, PDF, penyimpanan, error handler, dan 405.
const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');

const request = require('../src/utils/request');
const jwtUtil = require('../src/utils/jwt');
const { pdfEscape, pdfFromLines } = require('../src/utils/pdf');
const storage = require('../src/utils/storage');
const { detectMime } = require('../src/utils/upload');
const { normalizeRow, eventPayload, qrisPayload, formatDateTime } = require('../src/utils/payloads');
const { sendOk, sendCreated, sendList, sendNoContent } = require('../src/utils/http');
const ApiError = require('../src/utils/ApiError');
const { errorHandler } = require('../src/middleware/errorHandler');
const { createMethodGuard } = require('../src/middleware/methodGuard');
const methodOverride = require('../src/middleware/methodOverride');

function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,
    status(code) { this.statusCode = code; return this; },
    set(key, value) { this.headers[key] = value; return this; },
    json(payload) { this.body = payload; return this; },
    end(payload) { this.ended = true; this.body = payload; return this; },
  };
  return res;
}

/* ---------------------------------------------------------------- request.js */

test('toInt meniru cast (int) PHP', () => {
  assert.equal(request.toInt('42'), 42);
  assert.equal(request.toInt('12abc'), 12);
  assert.equal(request.toInt('3.9'), 3);
  assert.equal(request.toInt(3.9), 3);
  assert.equal(request.toInt(''), 0);
  assert.equal(request.toInt(null), 0);
  assert.equal(request.toInt(undefined, 7), 7);
  assert.equal(request.toInt('abc'), 0);
  assert.equal(request.toInt(true), 1);
  assert.equal(request.toInt('-5'), -5);
});

test('validDate ketat terhadap format dan tanggal kalender', () => {
  assert.equal(request.validDate('2024-02-29'), true);
  assert.equal(request.validDate('2023-02-29'), false);
  assert.equal(request.validDate('2027-03-01'), true);
  assert.equal(request.validDate('2027-13-01'), false);
  assert.equal(request.validDate('2027-3-1'), false);
  assert.equal(request.validDate(''), false);
  assert.equal(request.validDate(null), false);
  assert.equal(request.validDate('2027-04-31'), false);
});

test('pagination: default 20, batas bawah 1, batas atas 100', () => {
  assert.deepEqual(request.pagination({ query: {} }), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(request.pagination({ query: { page: '3', limit: '10' } }), { page: 3, limit: 10, offset: 20 });
  assert.deepEqual(request.pagination({ query: { page: '0', limit: '0' } }), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(request.pagination({ query: { page: '-4', limit: '500' } }), { page: 1, limit: 100, offset: 0 });
  assert.deepEqual(request.pagination({ query: { page: 'abc', limit: 'xyz' } }), { page: 1, limit: 20, offset: 0 });
});

test('param & hasParam: body diutamakan daripada query', () => {
  const req = { body: { nama: 'dari body', kosong: '' }, query: { nama: 'dari query', lain: 'q', kosong: 'q' } };
  assert.equal(request.param(req, 'nama'), 'dari body');
  assert.equal(request.param(req, 'lain'), 'q');
  assert.equal(request.param(req, 'kosong'), '');
  assert.equal(request.hasParam(req, 'kosong'), true);
  assert.equal(request.hasParam(req, 'tidak_ada'), false);
  assert.equal(request.param(req, 'tidak_ada', 'default'), 'default');
});

test('pushLike meng-escape % _ dan backslash serta memakai ILIKE', () => {
  const where = [];
  const params = [];
  request.pushLike(['nama', 'email'], ' 50%_a\\b ', where, params);
  assert.equal(where.length, 1);
  assert.match(where[0], /nama ILIKE \? OR email ILIKE \?/);
  assert.deepEqual(params, ['%50\\%\\_a\\\\b%', '%50\\%\\_a\\\\b%']);

  const whereKosong = [];
  const paramsKosong = [];
  request.pushLike(['nama'], '   ', whereKosong, paramsKosong);
  assert.equal(whereKosong.length, 0);
  assert.equal(paramsKosong.length, 0);
});

test('format angka & tanggal', () => {
  assert.equal(request.numberFormatId(150000), '150.000');
  assert.equal(request.numberFormatId(1234567), '1.234.567');
  assert.equal(request.numberFormatId(0), '0');
  assert.equal(request.numberFormatId(-2500), '-2.500');
  assert.equal(request.numberFormatId('9000'), '9.000');
  assert.equal(request.isValidEmail('admin@bazarslot.id'), true);
  assert.equal(request.isValidEmail('bukan-email'), false);
  assert.equal(request.isValidEmail('a@b'), false);
  assert.equal(request.byteLength('é'), 2);
  assert.match(request.todayString(new Date(2027, 2, 5)), /^2027-03-05$/);
  assert.equal(request.dateTimePrint(new Date(2027, 2, 5, 9, 4)), '05-03-2027 09:04');
  assert.equal(request.isoLocal(new Date(2027, 2, 5, 9, 4, 7)).startsWith('2027-03-05T09:04:07'), true);
});

/* ---------------------------------------------------------------- JWT */

test('JWT access token: klaim lengkap, tanpa exp, terdeteksi bila diubah', () => {
  process.env.JWT_SECRET = 'unit-test-secret';
  const token = jwtUtil.issueAccessToken({ id_user: 7, role: 'TENANT' }, 12);
  const payload = jwtUtil.verifyAccessToken(token);
  assert.equal(payload.iss, 'bazarslot-api');
  assert.equal(payload.sub, 7);
  assert.equal(payload.sid, 12);
  assert.equal(payload.role, 'TENANT');
  assert.equal(payload.typ, 'access');
  assert.match(payload.jti, /^[0-9a-f]{16}$/);
  assert.equal(typeof payload.iat, 'number');
  assert.equal(payload.exp, undefined, 'Access token tidak boleh memiliki klaim exp');
  assert.equal(jwtUtil.verifyAccessToken(`${token}x`), null);
  assert.equal(jwtUtil.verifyAccessToken(''), null);
  assert.equal(jwtUtil.verifyAccessToken('bukan.token.jwt'), null);
});

test('refresh token: 64 hex acak dan hash SHA-256 konsisten', () => {
  const a = jwtUtil.issueRefreshToken();
  const b = jwtUtil.issueRefreshToken();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  assert.match(jwtUtil.hashToken(a), /^[0-9a-f]{64}$/);
  assert.equal(jwtUtil.hashToken(a), jwtUtil.hashToken(a));
  assert.notEqual(jwtUtil.hashToken(a), jwtUtil.hashToken(b));
});

/* ---------------------------------------------------------------- PDF */

test('pdfEscape menyanitasi karakter khusus dan non-ASCII', () => {
  assert.equal(pdfEscape('Harga (Rp) \\ diskon'), 'Harga \\(Rp\\) \\\\ diskon');
  assert.equal(pdfEscape('Café – “Spesial”'), 'Cafe - "Spesial"');
  assert.equal(pdfEscape('日本語'), '???');
});

test('pdfFromLines menghasilkan PDF 1.4 yang valid secara struktur', () => {
  const buffer = pdfFromLines(['BUKTI PEMBAYARAN & SURAT IZIN BERJUALAN', 'Baris (kedua)']);
  const text = buffer.toString('latin1');
  assert.ok(buffer.subarray(0, 8).equals(Buffer.from('%PDF-1.4')));
  assert.match(text, /\/MediaBox \[0 0 595 842\]/);
  assert.match(text, /\/BaseFont \/Helvetica/);
  assert.ok(text.includes('(BUKTI PEMBAYARAN & SURAT IZIN BERJUALAN) Tj'));
  assert.ok(text.includes('(Baris \\(kedua\\)) Tj'));
  assert.ok(text.includes('xref'));
  assert.ok(text.includes('trailer'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
  // Posisi xref harus menunjuk ke kata "xref" pada berkas.
  const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(text)[1]);
  assert.equal(text.slice(startxref, startxref + 4), 'xref');
});

/* ---------------------------------------------------------------- Storage & payload */

test('fileUrl memakai PUBLIC_BASE_URL atau host request', () => {
  const previous = process.env.PUBLIC_BASE_URL;
  try {
    process.env.STORAGE_DRIVER = 'local';
    delete process.env.PUBLIC_BASE_URL;
    const req = { protocol: 'http', get: (name) => (name === 'host' ? 'localhost:3000' : undefined) };
    assert.equal(storage.fileUrl(req, 'qris/a b.png'), 'http://localhost:3000/uploads/qris/a b.png');
    assert.equal(storage.fileUrl(req, null), null);

    process.env.PUBLIC_BASE_URL = 'https://api.contoh.id/';
    assert.equal(storage.fileUrl(req, 'qris/a.png'), 'https://api.contoh.id/uploads/qris/a.png');
    assert.equal(storage.baseUrl(req), 'https://api.contoh.id');
    assert.equal(storage.normalizeRelative('\\qris\\a.png'), 'qris/a.png');
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_BASE_URL;
    else process.env.PUBLIC_BASE_URL = previous;
  }
});

test('detectMime mengenali magic bytes PNG, JPEG, PDF', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  const pdf = Buffer.from('%PDF-1.4\n...');
  assert.equal(detectMime(png), 'image/png');
  assert.equal(detectMime(jpg), 'image/jpeg');
  assert.equal(detectMime(pdf), 'application/pdf');
  assert.equal(detectMime(Buffer.from('teks biasa')), 'application/octet-stream');
  assert.equal(detectMime(Buffer.alloc(0)), 'application/octet-stream');
});

test('payload menormalkan Date dan tipe angka serta membentuk URL berkas', () => {
  const req = { protocol: 'http', get: () => 'localhost:3000' };
  const date = new Date(2027, 0, 2, 3, 4, 5);
  assert.equal(formatDateTime(date), '2027-01-02 03:04:05');
  assert.equal(normalizeRow({ a: date, b: null }).a, '2027-01-02 03:04:05');

  const event = eventPayload(req, {
    id_event: '3', kuota: '12', biaya_sewa: '50000', banner: 'banner/x.png',
    jumlah_lapak: '4', jumlah_lapak_tersedia: '2', created_at: date,
  });
  assert.equal(event.id_event, 3);
  assert.equal(event.kuota, 12);
  assert.equal(event.biaya_sewa, 50000);
  assert.equal(event.jumlah_lapak, 4);
  assert.equal(event.jumlah_lapak_tersedia, 2);
  assert.equal(event.banner_url, 'http://localhost:3000/uploads/banner/x.png');
  assert.equal(event.created_at, '2027-01-02 03:04:05');

  const qris = qrisPayload(req, { id_qris: '1', kode_qris: 'QRIS-X', gambar: null, aktif: '1', created_at: null });
  assert.equal(qris.id_qris, 1);
  assert.equal(qris.aktif, 1);
  assert.equal(qris.gambar_url, null);
});

/* ---------------------------------------------------------------- Envelope, error, 405 */

test('amplop respons JSON seragam', () => {
  let res = fakeRes();
  sendOk(res, { a: 1 }, 'Pesan.');
  assert.deepEqual(res.body, { success: true, message: 'Pesan.', data: { a: 1 } });
  assert.equal(res.statusCode, 200);

  res = fakeRes();
  sendOk(res, null, 'Tanpa data.');
  assert.deepEqual(res.body, { success: true, message: 'Tanpa data.' });

  res = fakeRes();
  sendCreated(res, { id: 1 }, 'Dibuat.');
  assert.equal(res.statusCode, 201);

  res = fakeRes();
  sendList(res, [{ id: 1 }], 2, 20, 41, 'Daftar.');
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.meta, { page: 2, limit: 20, total: 41, total_pages: 3 });

  res = fakeRes();
  sendNoContent(res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.body, undefined);
});

test('errorHandler memetakan ApiError, duplikat, dan error tak terduga', () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    let res = fakeRes();
    errorHandler(new ApiError(422, 'Validasi gagal.', { nama: 'Wajib diisi.' }), {}, res, () => {});
    assert.equal(res.statusCode, 422);
    assert.deepEqual(res.body, { success: false, message: 'Validasi gagal.', errors: { nama: 'Wajib diisi.' } });

    res = fakeRes();
    errorHandler({ name: 'SequelizeUniqueConstraintError' }, {}, res, () => {});
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.message, 'Data sudah ada (duplikat). Periksa kembali nilai unik yang dikirim.');

    res = fakeRes();
    errorHandler({ name: 'Error', parent: { code: '23505' } }, {}, res, () => {});
    assert.equal(res.statusCode, 409);

    res = fakeRes();
    errorHandler({ name: 'SequelizeConnectionRefusedError', message: 'ECONNREFUSED' }, {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.match(res.body.message, /Koneksi database gagal/);

    res = fakeRes();
    errorHandler(new Error('rahasia internal'), {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, 'Terjadi kesalahan pada server.');
    assert.equal(res.body.errors, undefined);
  } finally {
    console.error = originalError;
  }
});

test('methodOverride hanya berlaku untuk POST', () => {
  const req = { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: { _method: 'put' }, query: {} };
  let called = false;
  methodOverride(req, {}, () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.method, 'PUT');

  const reqHeader = { method: 'POST', headers: { 'x-http-method-override': 'DELETE' }, body: {}, query: {} };
  methodOverride(reqHeader, {}, () => {});
  assert.equal(reqHeader.method, 'DELETE');

  const reqGet = { method: 'GET', headers: { 'x-http-method-override': 'DELETE' }, body: {}, query: { _method: 'PUT' } };
  methodOverride(reqGet, {}, () => {});
  assert.equal(reqGet.method, 'GET');

  const reqJson = { method: 'POST', headers: { 'content-type': 'application/json' }, body: { _method: 'PUT' }, query: {} };
  methodOverride(reqJson, {}, () => {});
  assert.equal(reqJson.method, 'POST', 'Body JSON tidak memicu override (paritas perilaku PHP)');
});

test('metode tidak didukung menghasilkan 405 + header Allow', async () => {
  const router = express.Router();
  router.get('/items/:id', (req, res) => res.json({ ok: true }));
  router.post('/items', (req, res) => res.json({ ok: true }));
  router.use(createMethodGuard(router));
  router.use((error, req, res, next) => errorHandler(error, req, res, next));

  const mini = express();
  mini.use(router);
  mini.use((req, res) => res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan.' }));

  const server = mini.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;

    const allowed = await fetch(`${base}/items/5`);
    assert.equal(allowed.status, 200);

    const notAllowed = await fetch(`${base}/items/5`, { method: 'DELETE' });
    assert.equal(notAllowed.status, 405);
    assert.equal(notAllowed.headers.get('allow'), 'GET');
    const body = await notAllowed.json();
    assert.equal(body.message, 'Metode DELETE tidak didukung pada endpoint ini.');

    const notAllowed2 = await fetch(`${base}/items`, { method: 'PUT' });
    assert.equal(notAllowed2.status, 405);
    assert.equal(notAllowed2.headers.get('allow'), 'POST');

    const unknown = await fetch(`${base}/tidak-dikenal`);
    assert.equal(unknown.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
