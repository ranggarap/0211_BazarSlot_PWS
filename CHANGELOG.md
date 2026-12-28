# Changelog — BazarSlot API (0211_BazarSlot_PWS)

Semua perubahan penting pada backend BazarSlot API dicatat di berkas ini.

## [v3.0] — 28 Desember 2026 (Migrasi Node.js + Express + PostgreSQL)

### Diubah
- Migrasi penuh backend dari PHP 8 native + MySQL (`0211_API_BazarSlot`) ke **Node.js + Express 5 + PostgreSQL + Sequelize 6**.
- Struktur baru: `config/`, `models/` (9 model), `migrations/` (4 migrasi), `seeders/`, `scripts/`, `src/{routes,controllers,middleware,utils}/`.
- Akses data memakai Sequelize/pg dengan transaksi, `pg_advisory_xact_lock`, dan `FOR UPDATE` untuk penguncian lapak saat pendaftaran/pembayaran.
- Hash password memakai `bcryptjs`; JWT memakai `jsonwebtoken` (HS256, klaim `iss/sub/role/sid/typ/iat/jti`, tanpa `exp`); `JWT_SECRET` wajib di production.
- Driver penyimpanan berkas dapat dipilih lewat `STORAGE_DRIVER=local|supabase`.
- `GET /v1/health` melaporkan `node` dan `runtime: "nodejs"` (menggantikan `php`).

### Ditambahkan
- Seluruh 55 operasi API (parity penuh dengan v2.1): Auth (6), Users (3), Events (7), Lapak (7), Pendaftaran (7), Pembayaran (8), QRIS (2), Produk (5), Dokumen (7), Dashboard (1), Laporan (1), Health (1).
- Swagger UI di `/api-docs` dan dokumen OpenAPI 3.0.3 di `/openapi.json` (`scripts/openapi-definition.js`, `npm run openapi:generate`).
- Middleware terpusat: `cors`, `parseBody` (JSON/urlencoded/multipart memory), `methodOverride`, `methodGuard` (405 + `Allow`), `auth`, `errorHandler`.
- Pengujian: `tests/unit.test.js` (17 uji unit), `tests/swagger.test.js` (kontrak OpenAPI & rute), `tests/test_api.mjs` (150 pemeriksaan e2e).
- Siap-deploy Vercel Serverless (`vercel.json`, `api/index.js`) + Supabase (database & Storage), panduan lengkap di README.
- Endpoint root `/` menyertakan `documentation` dan `openapi`.
- Koleksi Postman diperbarui ke base URL `http://localhost:3000/v1` (63 request).

### Dihapus
- Berkas PHP/MySQL lama (`v1/`, `helpers.php`, `index.php`, `koneks.php`, `sql/`, `.htaccess`). Direktori `uploads/`, `docs/`, dan `tests/` tetap dipertahankan.

### Verifikasi
- `npm test`: seluruh uji unit dan kontrak OpenAPI lulus.
- `npm run test:e2e`: **TOTAL 150, PASS 150, FAIL 0**.

## [v2.1] — 3 Desember 2026 (SRS BazarSlot v2.1)

### Ditambahkan
- Tabel `qris` dan endpoint `GET/POST /v1/qris` untuk mengelola gambar QRIS aktif (REQ-48); tagihan baru menyalin kode QRIS aktif.
- Kolom `pembayaran.verified_at` untuk mencatat waktu verifikasi pembayaran.
- Kolom `pendaftaran.deskripsi` untuk catatan/kebutuhan tenant pada formulir pendaftaran.
- Helper `pastikan_kolom()` agar database lama otomatis mendapatkan kolom baru tanpa impor ulang.
- Koleksi Postman `docs/BazarSlot_API.postman_collection.json` (63 request).
- Suite uji end-to-end `tests/test_api.mjs` (150 pemeriksaan).

### Diubah
- Respons error dan validasi diseragamkan (`{success, message, errors}`).
- Aturan status: verifikasi `LUNAS` → lapak `DIBAYAR`; `DITOLAK` → lapak tetap `DIPESAN`; terbit ulang dokumen tanpa perubahan data → 409.
- Pencabutan sesi otomatis saat peran/status pengguna berubah atau akun dinonaktifkan.

## [v2.0] — 26 November 2026 (SRS BazarSlot v2.0)

### Ditambahkan
- Skema 9 tabel (`users`, `refresh_tokens`, `events`, `lapak`, `pendaftaran`, `pembayaran`, `produk`, `dokumen`, `qris`) beserta relasi foreign key.
- Endpoint REST v1 untuk autentikasi JWT + refresh token, event, lapak (grid per blok), pendaftaran, pembayaran QRIS, produk, dokumen PDF gabungan, dashboard, laporan, dan kelola akun.
- Penyimpanan berkas unggahan di `uploads/` serta unduhan bukti pembayaran dan PDF dokumen.

## [v1.0] — 20 November 2026

### Ditambahkan
- Kerangka awal backend PHP native + `mysqli` (`koneks.php`, `helpers.php`, `index.php`, routing `.htaccess`).
