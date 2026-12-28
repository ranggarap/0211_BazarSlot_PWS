// Smoke test dokumentasi OpenAPI/Swagger dan kecocokan rute tanpa database sungguhan.
const assert = require('node:assert/strict');
const test = require('node:test');

process.env.NODE_ENV = 'development';
process.env.JWT_SECRET = 'test-only-secret';

let databaseCalls = 0;
const dbPath = require.resolve('../config/database');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    connectDatabase: async () => { databaseCalls += 1; },
    resetDatabaseState: () => {},
  },
};

const app = require('../src/app');
const v1Router = require('../src/routes');

const PUBLIC_OPERATIONS = new Set([
  'GET /health',
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/refresh',
]);

function actualOperations() {
  const list = [];
  for (const layer of v1Router.stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      if (method === '_all') continue;
      list.push(`${method.toUpperCase()} ${layer.route.path}`);
    }
  }
  for (const [prefix, subRouter] of v1Router.mounts) {
    for (const layer of subRouter.stack) {
      if (!layer.route) continue;
      for (const method of Object.keys(layer.route.methods)) {
        if (method === '_all') continue;
        let full = `${prefix}${layer.route.path}`;
        if (full.length > 1) full = full.replace(/\/+$/, '');
        full = full.replace(/:(\w+)/g, '{$1}');
        list.push(`${method.toUpperCase()} ${full}`);
      }
    }
  }
  return list;
}

function resolvePointer(spec, pointer) {
  const parts = pointer.replace(/^#\//, '').split('/');
  let current = spec;
  for (const part of parts) {
    if (current === null || typeof current !== 'object' || !(part in current)) return undefined;
    current = current[part];
  }
  return current;
}

function checkRefs(spec, value, trail = '#') {
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string') {
    assert.notEqual(resolvePointer(spec, value.$ref), undefined, `Referensi tidak ditemukan: ${value.$ref} (di ${trail})`);
  }
  for (const [key, child] of Object.entries(value)) {
    checkRefs(spec, child, `${trail}/${key}`);
  }
}

test('Swagger UI, OpenAPI, keamanan, dan kecocokan operasi dengan router', async () => {
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}`;

    // 1. Halaman Swagger UI dari CDN
    const docs = await fetch(`${base}/api-docs`);
    assert.equal(docs.status, 200);
    const docsHtml = await docs.text();
    assert.match(docsHtml, /SwaggerUIBundle/);
    assert.match(docsHtml, /\/openapi\.json/);
    assert.match(docsHtml, /swagger-ui-dist/);

    // 2. Dokumen OpenAPI dapat diambil tanpa menyentuh database
    const response = await fetch(`${base}/openapi.json`);
    assert.equal(response.status, 200);
    const spec = await response.json();
    assert.equal(spec.openapi, '3.0.3');
    assert.equal(spec.info.title, 'BazarSlot API');
    assert.equal(spec.servers[0].url, '/v1');
    assert.ok(spec.components.securitySchemes.bearerAuth);
    assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
    assert.equal(databaseCalls, 0);

    // 3. Semua operasi pada router terdokumentasi (dan sebaliknya)
    const documented = Object.entries(spec.paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => `${method.toUpperCase()} ${path}`));
    const actual = actualOperations();
    assert.deepEqual([...documented].sort(), [...actual].sort());
    assert.equal(documented.length, 55, 'Jumlah operasi API harus 55');
    assert.equal(databaseCalls, 0);

    // 4. Aturan keamanan: publik tanpa token, lainnya wajib bearerAuth
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        const key = `${method.toUpperCase()} ${path}`;
        assert.ok(operation.summary, `Ringkasan hilang: ${key}`);
        assert.ok(operation.responses && Object.keys(operation.responses).length > 0, `Respons hilang: ${key}`);
        assert.deepEqual(
          operation.security,
          PUBLIC_OPERATIONS.has(key) ? [] : [{ bearerAuth: [] }],
          `Aturan keamanan salah: ${key}`,
        );
      }
    }

    // 5. Semua $ref dapat diselesaikan
    checkRefs(spec, spec);

    // 6. Rute publik yang tidak memerlukan database
    const root = await fetch(`${base}/`);
    assert.equal(root.status, 200);
    const rootBody = await root.json();
    assert.equal(rootBody.success, true);
    assert.equal(rootBody.message, 'BazarSlot API aktif.');
    assert.equal(rootBody.data.base_url, `${base}/v1`);
    assert.equal(databaseCalls, 0);

    // 7. Endpoint terlindungi tanpa token -> 401 setelah gerbang database
    const protectedRes = await fetch(`${base}/v1/auth/me`);
    assert.equal(protectedRes.status, 401);
    const protectedBody = await protectedRes.json();
    assert.equal(protectedBody.success, false);
    assert.equal(protectedBody.message, 'Token tidak ditemukan. Sertakan header Authorization: Bearer <access_token>.');
    assert.equal(databaseCalls, 1);

    // 8. Validasi input berjalan sebelum query database
    const loginRes = await fetch(`${base}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(loginRes.status, 422);
    const loginBody = await loginRes.json();
    assert.equal(loginBody.message, 'Validasi gagal.');
    assert.ok(loginBody.errors.email);
    assert.ok(loginBody.errors.password);
    assert.equal(databaseCalls, 1);

    // 9. CORS preflight dijawab 204 tanpa database
    const preflight = await fetch(`${base}/v1/events`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
    assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
    assert.equal(databaseCalls, 1);

    // 10. Endpoint tidak dikenal -> 404 JSON
    const missing = await fetch(`${base}/tidak-ada`);
    assert.equal(missing.status, 404);
    const missingBody = await missing.json();
    assert.equal(missingBody.success, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
