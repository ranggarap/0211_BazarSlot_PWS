# 0211_BazarSlot_PWS — BazarSlot API

Backend REST API **BazarSlot** (aplikasi pengelolaan event bazar, lapak, pendaftaran Tenant, pembayaran QRIS, produk, dokumen surat izin, dashboard, dan laporan). Proyek ini merupakan **migrasi penuh** dari backend PHP 8 native + MySQL (`0211_API_BazarSlot`, SRS v2.1) ke **Node.js + Express.js + PostgreSQL + Sequelize** untuk memenuhi ketentuan tugas Web Service.

Seluruh 55 operasi API, 63 request Postman, dan 150 pemeriksaan end-to-end dari versi PHP dipertahankan (parity penuh) sehingga aplikasi Android BazarSlot tetap kompatibel, dengan penyesuaian yang dijelaskan pada bagian [Catatan migrasi & paritas](#14-catatan-migrasi--paritas).

| Tautan | Alamat |
| --- | --- |
| Repositori GitHub | `https://github.com/ranggarap/0211_BazarSlot_PWS` |
| Aplikasi Vercel | `https://bazarslot-kfq6trapl-fadhilahrangga26-6117.vercel.app` *(deployed & ready)* |
| Swagger UI | `/api-docs` — lokal: `http://localhost:3000/api-docs` |
| OpenAPI JSON | `/openapi.json` — lokal: `http://localhost:3000/openapi.json` |
| ERD | [Bagian 4 README](#4-erd-entity-relationship-diagram) (Mermaid) · [`docs/erd.png`](docs/erd.png) |
| Use Case | [Bagian 5 README](#5-use-case-diagram) (Mermaid) · [`docs/usecase.png`](docs/usecase.png) |
| Penjelasan ERD & Use Case | [`docs/PENJELASAN_ERD_USECASE.md`](docs/PENJELASAN_ERD_USECASE.md) |
| Koleksi Postman | [`docs/BazarSlot_API.postman_collection.json`](docs/BazarSlot_API.postman_collection.json) |

> Catatan penamaan repositori: ketentuan tugas memakai pola `4NIMBelakang_NamaProject_PWS`. Folder ini bernama `0211_BazarSlot_PWS`; bila dosen mensyaratkan format berkas tugas, ganti nama repositori di GitHub tanpa mengubah kode.

---

## 1. Ringkasan migrasi

| Aspek | Sebelumnya (PHP) | Sekarang (Node.js) |
| --- | --- | --- |
| Bahasa & framework | PHP 8 native + `mysqli`, routing `.htaccess` | Node.js 20+ + Express 5 |
| Basis data | MySQL/MariaDB (XAMPP) | PostgreSQL 14+ (lokal / Supabase) |
| Akses data | Query SQL manual (`db_one`, `db_all`, `db_run`) | Sequelize ORM + migrasi `sequelize-cli` + seeder |
| Autentikasi | JWT HS256 buatan sendiri, refresh token di tabel | `jsonwebtoken` HS256, bcrypt (`bcryptjs`), refresh token SHA-256 |
| Upload berkas | `move_uploaded_file` ke `uploads/` | `multer` (memory storage) + validasi ukuran/ekstensi/magic bytes + driver `local` / `supabase` |
| PDF | Generator PDF manual | Generator PDF manual (`src/utils/pdf.js`) — format sama |
| Error handling | `fail()` + `try/catch` global | `ApiError` + middleware `errorHandler` terpusat |
| Dokumentasi | README + Postman | Swagger UI `/api-docs` + OpenAPI 3.0.3 + Postman |
| Deployment | XAMPP (Apache + MySQL) | Lokal (`node index.js`) atau Vercel Serverless + Supabase |
| Kesetaraan perilaku | Acuan v2.1 | 55 operasi, 63 request Postman, 150/150 cek e2e lulus |

---

## 2. Fitur utama

- **Autentikasi & sesi**: registrasi Tenant, login, refresh Access Token, logout (mencabut sesi), profil sendiri (`GET/PUT /auth/me`).
- **Keamanan**: password di-hash bcrypt; Access Token JWT HS256 berisi klaim `iss, sub, role, sid, typ, iat, jti` (tanpa `exp`, berlaku sampai logout); Refresh Token acak 64 heksadesimal disimpan sebagai hash SHA-256 di `refresh_tokens`; pencabutan sesi otomatis saat role/status akun berubah; pembatasan akses berbasis peran (**Admin** / **Tenant**) dan kepemilikan data.
- **Manajemen pengguna (Admin)**: daftar + pencarian, ubah role/status, nonaktifkan akun.
- **Event bazar**: CRUD + pencarian, filter status/tanggal, pagination, ubah status (`DRAFT`, `PUBLISHED`, `CLOSED`), daftar lapak per event, banner.
- **Lapak**: CRUD + pencarian, filter event/status/blok/rentang biaya, pemetaan lapak per blok (`GET /lapak/peta`), ubah status manual (`TERSEDIA`, `DIPESAN`, `DIBAYAR`, `NONAKTIF`), foto denah.
- **Pendaftaran Tenant**: daftar + pencarian, ajukan pendaftaran (lapak terkunci dalam transaksi), ubah selama `MENUNGGU` (termasuk pindah lapak), batalkan, verifikasi Admin (`DITERIMA` / `DITOLAK` + catatan), unduh dokumen pendukung.
- **Pembayaran QRIS**: tagihan otomatis dibuat saat pendaftaran `DITERIMA`, daftar + pencarian, detail, hapus (belum `LUNAS`), data QRIS + instruksi, unggah bukti bayar, verifikasi Admin (`LUNAS` → lapak `DIBAYAR`), unduh bukti.
- **QRIS**: kelola gambar QRIS aktif (Admin).
- **Produk Tenant**: CRUD + pencarian, filter pendaftaran/kategori/rentang harga, gambar produk (maks 3 MB).
- **Dokumen**: terbitkan dokumen gabungan otomatis (bukti pembayaran & surat izin berjualan) dalam PDF bernomor `BZR/<tahun>/BSI/<id_pembayaran 6 digit>`, unduh PDF, unggah salinan PDF dari aplikasi, terbit ulang tanpa ganti nomor (deteksi perubahan data via SHA-256), hapus.
- **Dashboard**: ringkasan berbeda untuk Admin dan Tenant.
- **Laporan pendaftaran (Admin)**: format JSON (envelope) dan PDF (`attachment`, maksimal 30 baris pertama), filter periode/status/event.
- **Dokumentasi & kualitas**: Swagger UI, OpenAPI 3.0.3 (55 operasi), Postman, uji unit + kontrak OpenAPI + 150 cek e2e, CORS, method override (`_method` / `X-HTTP-Method-Override`), respons 405 dengan header `Allow`, validasi input rinci 422.

---

## 3. Teknologi & arsitektur

**Stack:** Node.js (>= 20), Express 5, PostgreSQL, Sequelize 6 + `sequelize-cli`, `pg`, `jsonwebtoken`, `bcryptjs`, `multer`, `dotenv`, `node:test` (bawaan Node), Swagger UI dari CDN.

**Pola arsitektur:** `Routes → Middleware → Controller → Model/Query → Database` dengan pemisahan utilitas.

```text
Permintaan HTTP
   │
   ├─ CORS (OPTIONS → 204)
   ├─ parseBody (JSON / urlencoded / multipart memory / raw JSON)
   ├─ methodOverride (POST + _method atau X-HTTP-Method-Override)
   ├─ Swagger (/api-docs, /openapi.json) & root (/)
   ├─ static /uploads
   ├─ /v1 → gerbang koneksi database (kecuali /v1/health)
   │        └─ Router modul → requireAuth / requireAdmin / kepemilikan
   │                          → validasi → controller → query Sequelize/pg
   ├─ 404 (Endpoint tidak ditemukan.)
   └─ errorHandler (ApiError / duplikat 409 / koneksi DB 500 / fallback 500)
```

### Struktur folder

```text
0211_BazarSlot_PWS/
├─ api/index.js                    # Titik masuk Vercel Serverless (meneruskan ke Express)
├─ index.js                        # Entry lokal (app.listen) + ekspor app
├─ vercel.json                     # Rewrite seluruh path ke /api
├─ .env.example                    # Contoh konfigurasi environment
├─ .sequelizerc                    # Lokasi config, migrations, seeders, models
├─ config/
│  ├─ config.js                    # Konfigurasi Sequelize (DATABASE_URL atau DB_*)
│  └─ database.js                  # Koneksi lazy sekali buka
├─ models/                         # 9 model Sequelize + asosiasi (index.js)
│  ├─ user.js  refreshToken.js  event.js  lapak.js  pendaftaran.js
│  └─ pembayaran.js  produk.js  dokumen.js  qris.js
├─ migrations/                     # 4 migrasi pembuatan 9 tabel + constraint + index
├─ seeders/                        # Data demo (akun, 2 event, 15 lapak)
├─ scripts/
│  ├─ reset-db.js                  # npm run db:reset (drop schema → migrate → seed)
│  ├─ openapi-definition.js        # Definisi OpenAPI 3.0.3 (sumber dokumentasi)
│  └─ generate-openapi.js          # npm run openapi:generate → docs/openapi.json
├─ docs/
│  ├─ swagger.js                   # Router Swagger UI (/api-docs) & /openapi.json
│  ├─ openapi.json                 # Dokumen OpenAPI hasil generate
│  └─ BazarSlot_API.postman_collection.json   # Koleksi Postman (63 request)
├─ src/
│  ├─ app.js                       # Rakit middleware, rute, error handler
│  ├─ routes/                      # Router per modul + methodGuard 405
│  ├─ controllers/                 # Logika bisnis & validasi tiap modul
│  ├─ middleware/
│  │  ├─ cors.js  parseBody.js  methodOverride.js  methodGuard.js
│  │  ├─ auth.js                   # requireAuth, requireAdmin, ensureOwnerOrAdmin
│  │  └─ errorHandler.js           # 404 & pemetaan error terpusat
│  └─ utils/
│     ├─ ApiError.js  http.js      # Error kelas & amplop respons seragam
│     ├─ request.js                # param, toInt, validDate, pagination, pushLike, dll.
│     ├─ jwt.js                    # Access/Refresh Token
│     ├─ db.js  payloads.js        # Query helper & pembentuk payload + URL berkas
│     ├─ storage.js  upload.js     # Driver local/supabase & validasi unggahan
│     └─ pdf.js                    # Generator PDF 1.4 sederhana
├─ uploads/                        # Berkas unggahan lokal (hanya .gitkeep yang dilacak)
└─ tests/
   ├─ unit.test.js                 # Uji unit utilitas, JWT, PDF, error, 405
   ├─ swagger.test.js              # Uji OpenAPI/Swagger & kecocokan rute
   └─ test_api.mjs                 # Uji end-to-end (150 pemeriksaan)
```

---

## 4. ERD (Entity Relationship Diagram)

![ERD BazarSlot](docs/erd.png)

*Diagram PNG: [`docs/erd.png`](docs/erd.png) — sumber Mermaid di bawah. Penjelasan singkat: [`docs/PENJELASAN_ERD_USECASE.md`](docs/PENJELASAN_ERD_USECASE.md#1-erd-entity-relationship-diagram).*

Sembilan entitas berelasi (satu arah many-to-one / one-to-one):

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "memiliki sesi"
    users ||--o{ pendaftaran : "mengajukan (id_user)"
    users ||--o{ pembayaran : "memverifikasi (verified_by)"
    users ||--o{ qris : "mengunggah (updated_by)"
    events ||--o{ lapak : "memiliki (id_event)"
    events ||--o{ pendaftaran : "menerima (id_event)"
    lapak ||--o{ pendaftaran : "dipesan (id_lapak)"
    pendaftaran ||--o| pembayaran : "menghasilkan (id_pendaftaran)"
    pendaftaran ||--o{ produk : "menawarkan (id_pendaftaran)"
    pembayaran ||--o| dokumen : "menerbitkan (id_pembayaran)"

    users {
        int id_user PK
        varchar nama
        varchar email UK
        varchar password_hash
        varchar role "ADMIN | TENANT"
        varchar no_hp
        varchar nama_usaha
        smallint status_aktif "1 aktif | 0 nonaktif"
        datetime created_at
        datetime updated_at
    }
    refresh_tokens {
        int id PK
        int id_user FK
        char token_hash UK "SHA-256"
        datetime revoked_at "null bila aktif"
        datetime created_at
    }
    events {
        int id_event PK
        varchar nama_event
        text deskripsi
        date tgl_mulai
        date tgl_selesai
        varchar lokasi
        int kuota
        bigint biaya_sewa
        varchar status "DRAFT | PUBLISHED | CLOSED"
        varchar banner
        datetime created_at
        datetime updated_at
    }
    lapak {
        int id_lapak PK
        int id_event FK
        varchar kode_lapak "unik per event"
        varchar blok
        varchar ukuran
        bigint biaya_sewa
        varchar fasilitas
        varchar status "TERSEDIA | DIPESAN | DIBAYAR | NONAKTIF"
        varchar gambar
        datetime created_at
        datetime updated_at
    }
    pendaftaran {
        int id_pendaftaran PK
        int id_user FK
        int id_event FK
        int id_lapak FK
        varchar nama_usaha
        varchar jenis_usaha
        text deskripsi
        varchar dokumen
        varchar status "MENUNGGU | DITERIMA | DITOLAK | DIBATALKAN"
        text catatan_admin
        datetime created_at
        datetime updated_at
    }
    pembayaran {
        int id_pembayaran PK
        int id_pendaftaran FK "unik"
        bigint jumlah
        varchar kode_qris
        varchar bukti_bayar
        date tgl_bayar
        varchar status "BELUM_BAYAR | MENUNGGU_VERIFIKASI | LUNAS | DITOLAK"
        int verified_by FK
        datetime verified_at
        datetime created_at
        datetime updated_at
    }
    produk {
        int id_produk PK
        int id_pendaftaran FK
        varchar nama_produk
        varchar kategori
        text deskripsi
        bigint harga
        int stok
        varchar gambar
        datetime created_at
        datetime updated_at
    }
    dokumen {
        int id_dokumen PK
        int id_pembayaran FK "unik"
        varchar jenis "ASLI | TERBIT_ULANG"
        varchar nomor_dokumen UK
        date tgl_terbit
        varchar file_path
        char konten_hash "SHA-256 isi data"
        datetime created_at
    }
    qris {
        int id_qris PK
        varchar kode_qris
        varchar gambar
        smallint aktif "1 aktif | 0 nonaktif"
        int updated_by FK
        datetime created_at
        datetime updated_at
    }
```

**Aturan relasi penting**

- `refresh_tokens.id_user → users.id_user` (CASCADE); token dicabut dengan mengisi `revoked_at`.
- `lapak.id_event → events.id_event` (CASCADE), unik `(id_event, kode_lapak)`.
- `pendaftaran` mengacu ke `users`, `events`, `lapak`; `events` & `lapak` memakai `RESTRICT` agar riwayat tidak terhapus.
- `pembayaran.id_pendaftaran` unik (satu pendaftaran satu tagihan); `verified_by → users` (SET NULL).
- `produk.id_pendaftaran` (CASCADE).
- `dokumen.id_pembayaran` unik (satu pembayaran satu dokumen, `RESTRICT`); `nomor_dokumen` unik.
- `qris.updated_by → users` (SET NULL).

---

## 5. Use Case Diagram

![Use Case BazarSlot](docs/usecase.png)

*Diagram PNG: [`docs/usecase.png`](docs/usecase.png) — sumber Mermaid di bawah. Penjelasan singkat: [`docs/PENJELASAN_ERD_USECASE.md`](docs/PENJELASAN_ERD_USECASE.md#2-use-case-diagram).*

```mermaid
flowchart LR
    Pengunjung(["Pengunjung / Publik"])
    Tenant(["Tenant"])
    Admin(["Admin"])

    subgraph Auth["Autentikasi"]
        UC1(["Registrasi akun Tenant"])
        UC2(["Login (Access + Refresh Token)"])
        UC3(["Refresh / Logout"])
        UC4(["Lihat & ubah profil sendiri"])
    end

    subgraph Publik["Tanpa Login"]
        UC5(["Cek kesehatan API /v1/health"])
        UC6(["Melihat Swagger UI & OpenAPI"])
    end

    subgraph TenantUC["Fitur Tenant"]
        UC10(["Melihat & mencari event PUBLISHED"])
        UC11(["Melihat daftar lapak & peta per blok"])
        UC12(["Mengajukan pendaftaran lapak + dokumen"])
        UC13(["Mengubah / membatalkan pendaftaran MENUNGGU"])
        UC14(["Melihat & mengunggah bukti pembayaran"])
        UC15(["Melihat QRIS & mengunduh bukti"])
        UC16(["Mengelola produk usaha"])
        UC17(["Menerbitkan, mengunduh, menerbitkan ulang dokumen"])
        UC18(["Melihat dashboard Tenant"])
    end

    subgraph AdminUC["Fitur Admin"]
        UC20(["Mengelola pengguna"])
        UC21(["Mengelola event & status"])
        UC22(["Mengelola lapak & status"])
        UC23(["Memverifikasi pendaftaran"])
        UC24(["Mengelola tagihan & memverifikasi pembayaran"])
        UC25(["Mengelola gambar QRIS aktif"])
        UC26(["Mengunduh dokumen, bukti, & dokumen pendukung"])
        UC27(["Melihat dashboard Admin"])
        UC28(["Mencetak laporan pendaftaran JSON/PDF"])
    end

    Pengunjung --> UC1
    Pengunjung --> UC2
    Pengunjung --> UC5
    Pengunjung --> UC6

    Tenant --> UC3
    Tenant --> UC4
    Tenant --> UC10
    Tenant --> UC11
    Tenant --> UC12
    Tenant --> UC13
    Tenant --> UC14
    Tenant --> UC15
    Tenant --> UC16
    Tenant --> UC17
    Tenant --> UC18

    Admin --> UC3
    Admin --> UC4
    Admin --> UC20
    Admin --> UC21
    Admin --> UC22
    Admin --> UC23
    Admin --> UC24
    Admin --> UC25
    Admin --> UC26
    Admin --> UC27
    Admin --> UC28
```

---

## 6. Instalasi & menjalankan lokal

**Prasyarat:** Node.js >= 20 (diuji Node 24.9.0) dan PostgreSQL >= 14 (diuji PostgreSQL 18). Tidak memerlukan XAMPP/MySQL.

1. **Ambil kode & pasang dependensi**

   ```bash
   git clone https://github.com/<username>/0211_BazarSlot_PWS.git
   cd 0211_BazarSlot_PWS
   npm install
   ```

2. **Siapkan database PostgreSQL** (buat database kosong bernama `bazarslot`):

   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -U postgres -h localhost -p 5432 bazarslot
   ```

   Atau buat database melalui pgAdmin / panel SQL Supabase.

3. **Salin dan isi `.env`**

   ```powershell
   Copy-Item .env.example .env
   ```

   Minimal isi `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, dan `JWT_SECRET` (ganti dengan string acak panjang). Untuk Supabase, cukup isi `DATABASE_URL` (lihat [bagian 12](#12-deployment-vercel--supabase)).

4. **Jalankan migrasi & data demo**

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

   Untuk mengulang dari kondisi bersih (menghapus seluruh tabel lalu migrasi + seed):

   ```bash
   npm run db:reset
   ```

5. **Jalankan server**

   ```bash
   npm start
   # atau mode auto-reload saat pengembangan
   npm run dev
   ```

   Server berjalan di `http://localhost:3000` (ubah `PORT` di `.env` bila perlu).

6. **Periksa layanan**

   - Info API: `http://localhost:3000/`
   - Health check: `http://localhost:3000/v1/health` — `data.database` harus `"ok"`
   - Swagger UI: `http://localhost:3000/api-docs`
   - OpenAPI JSON: `http://localhost:3000/openapi.json`
   - Berkas unggahan lokal: `http://localhost:3000/uploads/<path>`

---

## 7. Konfigurasi environment

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `NODE_ENV` | Tidak | `development` | `development`, `test`, atau `production`. |
| `PORT` | Tidak | `3000` | Port server lokal (diabaikan Vercel). |
| `DATABASE_URL` | Alternatif | — | Connection string PostgreSQL, mis. `postgresql://user:pass@host:5432/bazarslot`. Diprioritaskan di atas `DB_*`. `POSTGRES_URL` juga dikenali. SSL otomatis untuk host non-lokal. |
| `DB_HOST` | Ya* | `localhost` | Host PostgreSQL lokal. |
| `DB_PORT` | Tidak | `5432` | Port PostgreSQL. |
| `DB_NAME` | Tidak | `bazarslot` | Nama database. |
| `DB_USER` | Tidak | `postgres` | Pengguna database. |
| `DB_PASS` | Ya* | kosong | Password database. |
| `DB_SSL` | Tidak | `false` | `true` memaksa SSL (mis. penyedia Postgres yang mewajibkan SSL). |
| `JWT_SECRET` | **Ya** | fallback khusus development | Kunci penandatangan JWT HS256. Wajib diisi string acak panjang. Bila kosong saat `NODE_ENV=production`, penerbitan/verifikasi token gagal dengan pesan `JWT_SECRET wajib diatur di environment production.` |
| `PUBLIC_BASE_URL` | Tidak | otomatis dari host request | URL publik API untuk membentuk `*_url` berkas, mis. `https://nama.vercel.app`. Disarankan diisi saat production. |
| `STORAGE_DRIVER` | Tidak | `local` | `local` (folder `uploads/`) atau `supabase` (Supabase Storage). Wajib `supabase` di Vercel. |
| `SUPABASE_URL` | Bila supabase | — | URL proyek Supabase, mis. `https://xxxx.supabase.co`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Bila supabase | — | Service role key (hanya di server, jangan pernah diekspos ke klien). |
| `SUPABASE_BUCKET` | Tidak | `bazarslot` | Nama bucket penyimpanan (buat bucket public). |

\* `DB_HOST`/`DB_PASS` dipakai bila `DATABASE_URL` tidak diisi.

---

## 8. Akun demo & data seed

| Peran | Email | Password |
| --- | --- | --- |
| Admin | `admin@bazarslot.id` | `Admin#12345` |
| Tenant | `tenant@bazarslot.id` | `Tenant#12345` |

Data awal: 2 pengguna, 2 event (`Bazar UMKM Kampus 2026` status `PUBLISHED`, `Pasar Kreatif Mahasiswa` status `DRAFT`), dan 15 lapak (`A01–A05`, `B01–B05` pada event 1; `C01–C05` pada event 2) semuanya `TERSEDIA`.

---

## 9. Autentikasi & otorisasi

1. **Login** (`POST /v1/auth/login`) mengembalikan `access_token`, `refresh_token`, `token_type: "Bearer"`, `berlaku_hingga: "logout"`, dan `user`.
2. **Access Token** adalah JWT HS256 dengan klaim `iss: "bazarslot-api"`, `sub` (ID pengguna), `role`, `sid` (ID baris `refresh_tokens`), `typ: "access"`, `iat`, `jti`. **Tanpa `exp`** — berlaku sampai logout (atau sesi dicabut). Setiap request terproteksi mengirim `Authorization: Bearer <access_token>`.
3. **Refresh Token** adalah string acak 64 heksadesimal; yang disimpan di database hanya hash SHA-256 (`refresh_tokens.token_hash`). `POST /v1/auth/refresh` menerbitkan Access Token baru untuk sesi yang sama; refresh token yang sudah dicabut ditolak 401.
4. **Logout** (`POST /v1/auth/logout`) mengisi `revoked_at` pada sesi milik Access Token yang dipakai. Setelah itu Access Token maupun Refresh Token sesi tersebut tidak berlaku.
5. **Pencabutan otomatis**: mengubah `role`/`status_aktif` pengguna (Admin) atau menonaktifkan akun mencabut seluruh sesi pengguna tersebut. Akun nonaktif ditolak 403 saat login/refresh.
6. **Otorisasi**: `requireAuth` memeriksa token, sesi, pengguna, dan status aktif. `requireAdmin` menolak selain Admin dengan 403 `Akses ditolak. Endpoint ini hanya untuk Admin.` `ensureOwnerOrAdmin` menolak akses data milik pengguna lain dengan 403 `Akses ditolak. Anda tidak berhak mengakses data milik pengguna lain.`

**Contoh login**

```bash
curl -X POST http://localhost:3000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@bazarslot.id","password":"Admin#12345"}'
```

```json
{
  "success": true,
  "message": "Login berhasil.",
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "9f2c...64-hex...",
    "token_type": "Bearer",
    "berlaku_hingga": "logout",
    "user": { "id": 1, "nama": "Admin BazarSlot", "email": "admin@bazarslot.id", "role": "ADMIN" }
  }
}
```

**Matriks peran ringkas**

| Modul | Publik | Tenant | Admin |
| --- | --- | --- | --- |
| Auth register/login/refresh | ✅ | — | — |
| Auth logout/me | — | ✅ (milik sendiri) | ✅ |
| Users | — | ❌ 403 | ✅ |
| Events | — | Baca event `PUBLISHED` / yang diikuti & lapaknya | ✅ CRUD + status |
| Lapak | — | Baca lapak event `PUBLISHED` & peta | ✅ CRUD + status |
| Pendaftaran | — | Ajukan, lihat/ubah/batalkan miliknya, unduh dokumen | ✅ Lihat semua, verifikasi, unduh dokumen, batalkan |
| Pembayaran | — | Lihat miliknya, QRIS, unggah & unduh bukti | ✅ Lihat semua, buat, verifikasi, hapus, unduh berkas |
| QRIS | — | ❌ 403 | ✅ Lihat & unggah |
| Produk | — | CRUD milik pendaftarannya | Baca (tanpa hak ubah produk Tenant) |
| Dokumen | — | Terbitkan, lihat, unduh, unggah salinan, terbit ulang, hapus miliknya | Lihat semua, unduh, hapus |
| Dashboard | — | Ringkasan Tenant | Ringkasan Admin |
| Laporan | — | ❌ 403 | ✅ JSON/PDF |

---

## 10. Format respons, status code, & validasi

**Amplop sukses**

```json
{ "success": true, "message": "Pesan operasi.", "data": { } }
```

**Amplop daftar (pagination)**

```json
{
  "success": true,
  "message": "Daftar lapak.",
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 15, "total_pages": 1 }
}
```

Pagination: `page` minimal 1 (default 1); `limit` default 20, nilai `< 1` menjadi 20, `> 100` menjadi 100.

**Amplop gagal**

```json
{ "success": false, "message": "Validasi gagal.", "errors": { "email": "Format email tidak valid." } }
```

| Kode | Kapan terjadi |
| --- | --- |
| `200` | Berhasil (GET/PUT/PATCH/POST tertentu, login, refresh, logout, unggah QRIS/bukti/salinan PDF). |
| `201` | Data baru berhasil dibuat (register, event, lapak, pendaftaran, pembayaran, produk, generate dokumen). |
| `204` | Berhasil tanpa isi (DELETE). |
| `400` | ID tidak disertakan pada URL, method override tidak valid, body JSON rusak (`Body permintaan harus berupa JSON yang valid.`). |
| `401` | Token tidak ada/tidak valid, sesi tidak ditemukan atau sudah logout, kredensial login salah, refresh token tidak valid/dicabut. |
| `403` | Bukan Admin, bukan pemilik data, akun nonaktif, Tenant mengakses event non-`PUBLISHED`, atau aksi khusus peran lainnya. |
| `404` | Data atau endpoint tidak ditemukan (`Endpoint tidak ditemukan.` untuk rute tak dikenal). |
| `405` | Metode HTTP tidak didukung; respons menyertakan header `Allow` dan pesan `Metode <METHOD> tidak didukung pada endpoint ini.` |
| `409` | Konflik aturan bisnis (duplikat email/kode lapak, lapak sudah dipesan, kuota terlampaui, status tidak valid, pendaftaran aktif ganda, pembayaran sudah `LUNAS`, dokumen tidak berubah saat terbit ulang, Admin mengubah akun sendiri, dll.). |
| `422` | Validasi input gagal; `errors` berisi pesan per field. |
| `500` | Kesalahan server. Kegagalan koneksi database memakai pesan `Koneksi database gagal...` dan detail hanya di log server. |

**Validasi & normalisasi umum**

- `param` membaca `body` (form/JSON) lebih dulu, lalu `query`. Angka dikonversi ala `(int)` PHP; tanggal divalidasi ketat `YYYY-MM-DD` (tanggal kalender harus ada).
- Pencarian `q` tidak peka huruf besar/kecil (PostgreSQL `ILIKE`) dan meng-escape karakter `%`, `_`, `\`.
- **Method override**: hanya untuk `POST` dengan `_method=PUT|PATCH|DELETE` pada body form-urlencoded/multipart atau header `X-HTTP-Method-Override`. Body JSON tidak memicu override (paritas PHP).
- **CORS**: `Access-Control-Allow-Origin: *`, metode `GET, POST, PUT, PATCH, DELETE, OPTIONS`, header `Content-Type, Authorization, X-HTTP-Method-Override`; preflight `OPTIONS` dijawab `204`.
- Detail aturan tiap endpoint ada di [OpenAPI](docs/openapi.json) dan pesan validasi pada controller.

**Aturan unggah berkas** (nama berkas `Ymd-His_<12 hex>.<ext>`, disimpan di `<subdir>/<berkas>`):

| Jenis | Field | Folder | Format | Maks |
| --- | --- | --- | --- | --- |
| Banner event | `banner` | `banner/` | jpg, jpeg, png | 5 MB |
| Gambar lapak | `gambar` | `lapak/` | jpg, jpeg, png | 5 MB |
| Dokumen pendukung pendaftaran | `dokumen` | `pendaftaran/` | pdf, jpg, jpeg, png | 5 MB |
| Bukti pembayaran | `bukti` | `bukti/` | pdf, jpg, jpeg, png | 5 MB |
| Gambar produk | `gambar` | `produk/` | jpg, jpeg, png | 3 MB |
| Gambar QRIS | `gambar` | `qris/` | jpg, jpeg, png | 5 MB |
| Salinan PDF dokumen | `pdf` | `dokumen/` | pdf | 5 MB |

Validasi mencakup ukuran (`Ukuran berkas maksimal <n> MB.`), ekstensi (`Format berkas harus <daftar>.`), dan magic bytes isi berkas (`Isi berkas tidak sesuai dengan format <ext>.`); semuanya menghasilkan `422 Validasi gagal.` Berkas lama dihapus saat diganti.

---

## 11. Daftar endpoint (55 operasi) & contoh

Base URL lokal: `http://localhost:3000/v1`. Semua endpoint terproteksi memerlukan header `Authorization: Bearer <access_token>`. Selain `POST /auth/register`, endpoint multipart juga menerima `POST` dengan `_method=PUT|PATCH|DELETE`.

### Health & Info

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/` *(di luar /v1)* | Publik | Informasi API, daftar endpoint, tautan dokumentasi. |
| GET | `/v1/health` | Publik | Status layanan; `data.database` = `"ok"` / `"gagal"`. Properti `node`, `runtime`. |

### Auth

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| POST | `/v1/auth/register` | Publik | Registrasi akun Tenant (`nama, email, password >= 8, no_hp, nama_usaha`). 201. |
| POST | `/v1/auth/login` | Publik | Login; menghasilkan Access + Refresh Token. |
| POST | `/v1/auth/refresh` | Publik | Perbarui Access Token dengan `refresh_token`. |
| POST | `/v1/auth/logout` | Login | Cabut sesi Access Token yang dipakai. |
| GET | `/v1/auth/me` | Login | Profil pengguna yang login. |
| PUT | `/v1/auth/me` | Login | Ubah profil / password sendiri (opsional `password_lama` + `password_baru`). |

### Users (Admin)

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/users` | Admin | Daftar pengguna; filter `q`, `role`, pagination. |
| PATCH | `/v1/users/{id}` | Admin | Ubah `role` / `status_aktif`; mencabut seluruh sesi pengguna. |
| DELETE | `/v1/users/{id}` | Admin | Nonaktifkan pengguna (`status_aktif = 0`) + cabut sesi. 204. |

### Events

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/events` | Login | Daftar + cari event; filter `status`, `tanggal`; pagination. Tenant dibatasi event `PUBLISHED` / yang pernah diikuti. |
| POST | `/v1/events` | Admin | Buat event (multipart/JSON, banner opsional). 201. |
| GET | `/v1/events/{id}` | Login | Detail event (+ jumlah lapak & lapak tersedia). |
| PUT | `/v1/events/{id}` | Admin | Ubah event secara parsial (multipart/JSON, banner pengganti). |
| DELETE | `/v1/events/{id}` | Admin | Hapus event (409 bila ada pendaftaran aktif). 204. |
| PATCH | `/v1/events/{id}/status` | Admin | Ubah status `DRAFT` / `PUBLISHED` / `CLOSED`. |
| GET | `/v1/events/{id}/lapak` | Login | Daftar lapak pada event (diurutkan blok & kode). |

### Lapak

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/lapak/peta` | Login | Pemetaan lapak per blok; filter `event_id`. |
| GET | `/v1/lapak` | Login | Daftar + cari lapak; filter `event_id`, `status`, `blok`, `min_biaya`, `max_biaya`; pagination. |
| POST | `/v1/lapak` | Admin | Tambah lapak (multipart/JSON, gambar opsional). 201. |
| GET | `/v1/lapak/{id}` | Login | Detail lapak. |
| PUT | `/v1/lapak/{id}` | Admin | Ubah lapak (parsial; biaya tidak dapat diubah saat lapak tidak `TERSEDIA`). |
| DELETE | `/v1/lapak/{id}` | Admin | Hapus lapak (409 bila dipesan/dibayar/ada riwayat). 204. |
| PATCH | `/v1/lapak/{id}/status` | Admin | Tandai manual `TERSEDIA` / `DIPESAN` (409 bila ada pendaftaran aktif). |

### Pendaftaran

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/pendaftaran` | Login | Daftar + cari (`q`, `event_id`, `status`); Tenant hanya miliknya; pagination. |
| POST | `/v1/pendaftaran` | Tenant | Ajukan pendaftaran lapak (multipart, dokumen opsional). 201; lapak menjadi `DIPESAN`. |
| GET | `/v1/pendaftaran/{id}` | Pemilik/Admin | Detail pendaftaran (+ produk, pembayaran). |
| PUT | `/v1/pendaftaran/{id}` | Tenant pemilik | Ubah selama `MENUNGGU`, termasuk pindah lapak. |
| DELETE | `/v1/pendaftaran/{id}` | Pemilik/Admin | Batalkan pendaftaran `MENUNGGU`; lapak kembali `TERSEDIA`. 204. |
| PATCH | `/v1/pendaftaran/{id}/verifikasi` | Admin | `DITERIMA` (membuat tagihan `BELUM_BAYAR`) atau `DITOLAK` (wajib `catatan_admin`). |
| GET | `/v1/pendaftaran/{id}/dokumen` | Pemilik/Admin | Unduh dokumen pendukung (inline). |

### Pembayaran & QRIS

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/pembayaran` | Login | Daftar + cari (`q`, `pendaftaran_id`, `status`); Tenant hanya miliknya; pagination. |
| POST | `/v1/pembayaran` | Admin | Buat tagihan manual untuk pendaftaran `DITERIMA` yang belum ditagih. 201. |
| GET | `/v1/pembayaran/{id}` | Pemilik/Admin | Detail pembayaran. |
| DELETE | `/v1/pembayaran/{id}` | Pemilik/Admin | Hapus tagihan yang belum `LUNAS` dan belum berdokumen. 204. |
| GET | `/v1/pembayaran/{id}/qris` | Pemilik/Admin | Nominal, kode QRIS, 4 langkah instruksi, `gambar_url` QRIS aktif. |
| GET | `/v1/pembayaran/{id}/bukti` | Pemilik/Admin | Unduh berkas bukti (inline). |
| POST | `/v1/pembayaran/{id}/bukti` | Tenant pemilik | Unggah/ganti bukti (`bukti`); status → `MENUNGGU_VERIFIKASI`. |
| PATCH | `/v1/pembayaran/{id}/verifikasi` | Admin | `LUNAS` (lapak → `DIBAYAR`, `tgl_bayar` & `verified_at` diisi) atau `DITOLAK`. |
| GET | `/v1/qris` | Admin | QRIS aktif terbaru (atau data `null`, `aktif: 0`). |
| POST | `/v1/qris` | Admin | Unggah/ganti gambar QRIS aktif (multipart `gambar`, `kode_qris`). |

### Produk

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/produk` | Login | Daftar + cari; filter `pendaftaran_id`, `kategori`, `min_harga`, `max_harga`; pagination. Tenant hanya produk pendaftarannya. |
| POST | `/v1/produk` | Tenant | Tambah produk (multipart/JSON, gambar maks 3 MB). 201. |
| GET | `/v1/produk/{id}` | Pemilik/Admin | Detail produk. |
| PUT | `/v1/produk/{id}` | Tenant pemilik | Ubah produk & stok (parsial, gambar pengganti). |
| DELETE | `/v1/produk/{id}` | Tenant pemilik | Hapus produk. 204. |

### Dokumen

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/dokumen` | Login | Daftar + cari (`q`, `jenis`, `tanggal`); Tenant hanya miliknya; pagination. |
| POST | `/v1/dokumen/generate` | Tenant | Terbitkan dokumen gabungan PDF untuk pembayaran `LUNAS` (pendaftaran `DITERIMA`). 201. Nomor `BZR/<tahun>/BSI/<id 6 digit>`. |
| GET | `/v1/dokumen/{id}` | Pemilik/Admin | Detail dokumen. |
| PUT | `/v1/dokumen/{id}` | Tenant pemilik | Terbitkan ulang PDF tanpa ganti nomor; 409 bila data tidak berubah; `jenis` → `TERBIT_ULANG`. |
| DELETE | `/v1/dokumen/{id}` | Pemilik/Admin | Hapus dokumen + berkas PDF. 204. |
| GET | `/v1/dokumen/{id}/pdf` | Pemilik/Admin | Unduh berkas PDF dokumen (inline). |
| POST | `/v1/dokumen/{id}/berkas` | Tenant pemilik | Unggah salinan PDF dari aplikasi (`pdf`, maks 5 MB), menggantikan berkas lama. |

### Dashboard & Laporan

| Metode | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/v1/dashboard/summary` | Login | Ringkasan Admin (event, lapak, pendaftaran, pembayaran, pendapatan, pengguna, produk, dokumen, 5 pendaftaran terbaru) atau Tenant (pendaftaran, pembayaran, produk, dokumen miliknya, event & lapak tersedia). |
| GET | `/v1/laporan/pendaftaran` | Admin | Filter `from`, `to`, `status`, `event_id`, `format=json|pdf`. `json` → envelope (`periode`, `ringkasan`, `items`); `pdf` → berkas `application/pdf` dengan `Content-Disposition: attachment; filename="laporan-pendaftaran-<Ymd-His>.pdf"` (maks 30 baris + catatan sisa). |

**Contoh: membuat event (Admin, multipart)**

```bash
curl -X POST http://localhost:3000/v1/events \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "nama_event=Bazar Akhir Tahun" \
  -F "tgl_mulai=2027-12-20" \
  -F "tgl_selesai=2027-12-22" \
  -F "lokasi=Gedung Serbaguna" \
  -F "kuota=20" \
  -F "biaya_sewa=120000" \
  -F "status=PUBLISHED" \
  -F "banner=@banner.png"
```

**Contoh: pencarian & pagination**

```bash
curl "http://localhost:3000/v1/lapak?event_id=1&status=TERSEDIA&q=A0&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"
```

**Contoh: verifikasi pembayaran (Admin)**

```bash
curl -X PATCH http://localhost:3000/v1/pembayaran/1/verifikasi \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"LUNAS"}'
```

**Contoh: method override dari aplikasi Android (multipart POST → PUT)**

```bash
curl -X POST http://localhost:3000/v1/produk/1 \
  -H "Authorization: Bearer $TENANT_TOKEN" \
  -F "_method=PUT" \
  -F "harga=25000" \
  -F "stok=40" \
  -F "gambar=@produk.png"
```

### Fitur CRUDS + Search (ketentuan minimal 4 entitas, ≥ 5 fitur)

| Entitas | Create | Read (list/detail) | Update | Delete | Search (`q` / filter) |
| --- | --- | --- | --- | --- | --- |
| Events | `POST /events` | `GET /events`, `GET /events/{id}` | `PUT /events/{id}`, `PATCH /events/{id}/status` | `DELETE /events/{id}` | `q`, `status`, `tanggal` |
| Lapak | `POST /lapak` | `GET /lapak`, `GET /lapak/{id}`, `GET /lapak/peta` | `PUT /lapak/{id}`, `PATCH /lapak/{id}/status` | `DELETE /lapak/{id}` | `q`, `event_id`, `status`, `blok`, `min_biaya`, `max_biaya` |
| Pendaftaran | `POST /pendaftaran` | `GET /pendaftaran`, `GET /pendaftaran/{id}` | `PUT /pendaftaran/{id}`, `PATCH /pendaftaran/{id}/verifikasi` | `DELETE /pendaftaran/{id}` | `q`, `event_id`, `status` |
| Pembayaran | `POST /pembayaran` | `GET /pembayaran`, `GET /pembayaran/{id}` | `POST /pembayaran/{id}/bukti`, `PATCH /pembayaran/{id}/verifikasi` | `DELETE /pembayaran/{id}` | `q`, `pendaftaran_id`, `status` |
| Produk | `POST /produk` | `GET /produk`, `GET /produk/{id}` | `PUT /produk/{id}` | `DELETE /produk/{id}` | `q`, `pendaftaran_id`, `kategori`, `min_harga`, `max_harga` |
| Dokumen | `POST /dokumen/generate`, `POST /dokumen/{id}/berkas` | `GET /dokumen`, `GET /dokumen/{id}`, `GET /dokumen/{id}/pdf` | `PUT /dokumen/{id}` | `DELETE /dokumen/{id}` | `q`, `jenis`, `tanggal` |
| Users | `POST /auth/register` | `GET /users`, `GET /auth/me` | `PATCH /users/{id}`, `PUT /auth/me` | `DELETE /users/{id}` | `q`, `role` |

---

## 12. Deployment Vercel + Supabase

Aplikasi sudah **siap-deploy**: `vercel.json` mengarahkan semua path ke `api/index.js` (Express diekspor sebagai serverless function), `src/app.js` membuka koneksi database secara *lazy* per instance, dan driver penyimpanan Supabase tersedia. Langkah deploy:

1. **Buat proyek Supabase** (region terdekat, mis. Singapore). Di **Project Settings → Database**, salin connection string (mode *Session pooler* atau *Transaction pooler* dengan port `6543`). Buat bucket Storage bernama `bazarslot` dan atur sebagai **Public bucket**.
2. **Jalankan migrasi & seed ke database Supabase** dari komputer lokal dengan `.env` sementara (`DATABASE_URL=...`):

   ```bash
   npm run db:migrate
   npm run db:seed        # opsional: data demo
   ```

   Untuk production, seeder boleh dilewati dan akun Admin dibuat manual; data demo hanya untuk presentasi.
3. **Buat repositori GitHub** baru (mis. `0211_BazarSlot_PWS`), lalu:

   ```bash
   git remote add origin https://github.com/<username>/0211_BazarSlot_PWS.git
   git push -u origin main
   ```

4. **Impor repositori di Vercel** (Framework Preset: *Other*, Build Command & Output kosong, Root Directory `.`). Tambahkan **Environment Variables** untuk Production/Preview/Development:

   | Key | Nilai |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | connection string PostgreSQL Supabase |
   | `JWT_SECRET` | string acak panjang (baru, berbeda dari lokal) |
   | `PUBLIC_BASE_URL` | `https://<nama-project>.vercel.app` |
   | `STORAGE_DRIVER` | `supabase` |
   | `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key proyek |
   | `SUPABASE_BUCKET` | `bazarslot` |

5. **Deploy** lalu verifikasi `https://<nama-project>.vercel.app/v1/health` (`database: "ok"`), `/api-docs`, dan lakukan uji unggah QRIS/bukti untuk memastikan berkas tampil via URL Supabase Storage.
6. **Catatan serverless**: filesystem Vercel bersifat sementara/read-only, sehingga `STORAGE_DRIVER=supabase` wajib agar berkas unggahan tidak hilang. Gunakan connection string *pooler* Supabase untuk menghindari batas koneksi. Jika memakai Postgres lokal/selain Supabase, pastikan SSL sesuai (`DB_SSL` atau host non-lokal otomatis SSL).

Setelah deploy, perbarui tautan Vercel di bagian atas README dan `base_url` koleksi Postman bila perlu.

---

## 13. Pengujian

| Perintah | Cakupan |
| --- | --- |
| `npm test` | Uji unit (`tests/unit.test.js`: utilitas request, JWT, refresh token, PDF, storage, payload, amplop respons, error handler, method override, 405) dan uji kontrak OpenAPI/Swagger (`tests/swagger.test.js`: Swagger UI, 55 operasi OpenAPI cocok dengan router, aturan keamanan, `$ref`, root, 401, validasi 422, CORS preflight, 404). Tidak memerlukan database. |
| `npm run test:e2e` | Uji end-to-end `tests/test_api.mjs`: **150 pemeriksaan** terhadap server yang berjalan (auth, RBAC, event, lapak, pendaftaran, pembayaran, QRIS, produk, dokumen, dashboard, laporan, unggahan). Server harus aktif di `http://localhost:3000`; ubah target dengan `$env:BAZARSLOT_BASE_URL`. |
| Postman | Impor `docs/BazarSlot_API.postman_collection.json` (63 request). Jalankan **Login Admin** dan **Login Tenant** untuk mengisi token, lalu pilih request. Variabel `base_url` default `http://localhost:3000/v1`. |

Urutan uji e2e yang disarankan:

```bash
npm run db:reset        # kembalikan database ke data demo
npm start               # terminal 1
npm run test:e2e        # terminal 2 → TOTAL: 150  PASS: 150  FAIL: 0
```

Uji e2e mengubah data (membuat pengguna/event/lapak, mengunggah berkas, menghapus data); jalankan `npm run db:reset` sebelum mengulang.

---

## 14. Catatan migrasi & paritas

Hal-hal yang sengaja dipertahankan agar aplikasi Android dan koleksi Postman tetap berjalan tanpa perubahan:

- **Bentuk respons** `{success, message, data, meta}` dan `{success, message, errors}`; pesan error/validasi berbahasa Indonesia.
- **Autentikasi** tanpa `exp` pada Access Token, klaim `sid` mengacu ke `refresh_tokens`, Refresh Token 64 hex di-hash SHA-256, logout mencabut sesi.
- **Audit & aturan status** sama dengan PHP: `PUBLISHED` → pendaftaran → `DIPESAN`; verifikasi `DITERIMA` membuat pembayaran `BELUM_BAYAR`; `DITOLAK`/`DIBATALKAN` mengembalikan lapak `TERSEDIA`; `LUNAS` → lapak `DIBAYAR`; `DITOLAK` pembayaran → lapak tetap `DIPESAN`; terbit ulang tanpa perubahan data → 409.
- **Pagination** (`page`, `limit`), **pencarian** case-insensitive dengan escape wildcard, **method override** khusus POST, **CORS**, **405 + Allow**.
- **PDF** dokumen memiliki judul `BUKTI PEMBAYARAN & SURAT IZIN BERJUALAN`, nomor `BZR/<tahun>/BSI/<id 6 digit>`, 29 baris teks PDF, hash SHA-256 dari 14 field; laporan PDF dikirim sebagai `attachment` (bukan envelope) dan dibatasi 30 baris.
- **Nama berkas & folder unggahan** sama (`banner/`, `lapak/`, `pendaftaran/`, `bukti/`, `produk/`, `dokumen/`, `qris/`), format nama `Ymd-His_<12 hex>`.
- **`GET /v1/health`**: properti `php` diganti `node` (versi Node.js) + `runtime: "nodejs"`; selebihnya sama.
- **Perbedaan implementasi yang wajar**: MySQL → PostgreSQL (constraint `CHECK`, `ILIKE`, `DATE()`), query helper Sequelize/pg, penanganan konkurensi pendaftaran memakai transaksi + `pg_advisory_xact_lock` + `FOR UPDATE`, dan beberapa respons sukses menyertakan tautan dokumentasi (`documentation`, `openapi`) pada halaman root.

---

## 15. Progres pengembangan (mingguan)

| Minggu / Tanggal | Milestone | Ringkasan |
| --- | --- | --- |
| 20 Nov 2026 | **v1.0 — Fondasi PHP** | Backend PHP native + `mysqli` (`koneks.php`, `helpers.php`, `index.php`, routing `.htaccess`). |
| 26 Nov 2026 | **v2.0 — Skema & fitur inti** | Skema 9 tabel MySQL, endpoint auth/event/lapak/pendaftaran/pembayaran/produk/dokumen/dashboard/laporan. |
| 3 Des 2026 | **v2.1 — Penyempurnaan** | Tabel & endpoint QRIS, `verified_at`, `deskripsi` pendaftaran, Postman (63 request), uji e2e (150 pemeriksaan). |
| 28 Des 2026 | **Migrasi Node.js + Express + PostgreSQL** | Inisialisasi proyek Node.js; konfigurasi Sequelize; 9 model + 4 migrasi + seeder; utilitas, middleware, controller, route untuk seluruh modul; Swagger/OpenAPI 3.0.3 (55 operasi); uji unit + kontrak + e2e (150/150 lulus); siap deploy Vercel + Supabase; README & CHANGELOG diperbarui. |

Kemajuan pada repositori dicatat lewat commit bertahap per modul (lihat `git log --oneline`), sehingga riwayat pekerjaan dapat ditelusuri.

---

## 16. Kesesuaian dengan ketentuan tugas

| Ketentuan | Implementasi |
| --- | --- |
| Node.js + Express.js | `index.js`, `src/app.js`, Express 5. |
| PostgreSQL + Sequelize | `config/`, `models/` (9 model), `migrations/` (4 berkas), `seeders/`. |
| JWT + bcrypt + middleware | `src/utils/jwt.js`, `bcryptjs`, `src/middleware/auth.js`. |
| Arsitektur Model/Controller/Routes/Middleware | Folder `models/`, `src/controllers/`, `src/routes/`, `src/middleware/`, `src/utils/`. |
| Validasi input | Validasi per field di controller; error 422 dengan `errors`. |
| HTTP status code & error handling | 200/201/204/400/401/403/404/405/409/422/500; `ApiError`, `errorHandler`, 404 & 405 terpusat. |
| Environment variable | `dotenv`, `.env.example`, `config/config.js`, kredensial tidak di-hardcode. |
| Swagger/OpenAPI | `docs/swagger.js` (`/api-docs`), `docs/openapi.json`, `scripts/openapi-definition.js` (55 operasi). |
| ≥ 4 entitas berelasi | 9 tabel dengan foreign key & constraint (ERD bagian 4). |
| ≥ 5 fitur CRUDS + Search | Events, Lapak, Pendaftaran, Pembayaran, Produk, Dokumen, Users (tabel CRUDS bagian 11). |
| Auth register/login/access/refresh | 6 endpoint Auth; token akses & refresh; logout & pencabutan sesi. |
| Authorization role | Admin/Tenant + kepemilikan data; diuji di e2e. |
| File upload | `multer` memory + validasi ukuran/ekstensi/magic bytes; driver local & Supabase Storage. |
| PDF | Generator PDF dokumen & laporan; unduhan inline/attachment. |
| Siap deploy Vercel + Supabase | `vercel.json`, `api/index.js`, driver `supabase`, `.env.example`, panduan bagian 12. |
| Repositori & commit bertahap | `git init` repo baru, commit per modul, riwayat terpisah dari repo PHP. |
| Progress mingguan | Tabel bagian 15 + `CHANGELOG.md`. |
| Link GitHub/Vercel/ERD/Use Case | Tabel tautan di bagian atas; ERD & Use Case Mermaid. |
| README menjelaskan progress, fitur, penggunaan API | README ini + `docs/openapi.json` + Postman. |
| Demo API & wawancara | Swagger UI, Postman, `npm test`, `npm run test:e2e`, akun & data demo. |

---

## 17. Kredit & lisensi

- Proyek asal (PHP, SRS BazarSlot v2.1): `0211_API_BazarSlot` oleh Rangga — https://github.com/ranggarap/0211_API_BazarSlot
- Proyek ini adalah port Node.js/Express/PostgreSQL untuk tugas **Web Service (PWS)**; lisensi ISC (lihat `package.json`).
