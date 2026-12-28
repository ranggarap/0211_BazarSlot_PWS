/**
 * Definisi OpenAPI 3.0.3 untuk BazarSlot API.
 * Dipakai oleh scripts/generate-openapi.js untuk menghasilkan docs/openapi.json.
 *
 * Daftar operasi di bawah sengaja dibuat manual agar deskripsi, parameter,
 * dan contoh request/response tetap akurat dan mudah dibaca di Swagger UI.
 */

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const jsonContent = (schema) => ({ 'application/json': { schema } });
const binaryContent = { 'application/pdf': { schema: { type: 'string', format: 'binary' } } };

const str = (description, extra = {}) => ({ type: 'string', ...(description ? { description } : {}), ...extra });
const int = (description, extra = {}) => ({ type: 'integer', ...(description ? { description } : {}), ...extra });
const bool = (description) => ({ type: 'boolean', ...(description ? { description } : {}) });
const binary = (description) => ({ type: 'string', format: 'binary', ...(description ? { description } : {}) });
const arrOf = (schema, description) => ({ type: 'array', items: schema, ...(description ? { description } : {}) });

const BASE_PROPS = {
  success: bool('Selalu true untuk respons sukses.'),
  message: str('Pesan hasil operasi.'),
};

const ERROR_RESPONSES = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  405: 'MethodNotAllowed',
  409: 'Conflict',
  422: 'ValidationError',
};

const paths = {};

function add(method, path, options) {
  const {
    tag, summary, description, isPublic = false, parameters = [], body,
    status = 200, data, list = false, pdf = false, binaryAlso = false,
    errors = [], successDescription,
  } = options;

  const responses = {};

  if (status === 204) {
    responses['204'] = { description: 'Berhasil. Tidak ada isi respons (No Content).' };
  } else {
    const description = successDescription || (list ? 'Daftar data dengan metadata pagination.' : 'Operasi berhasil.');
    if (pdf) {
      responses[String(status)] = { description, content: binaryContent };
    } else if (binaryAlso) {
      responses[String(status)] = {
        description,
        content: { ...jsonContent(ref('LaporanPendaftaran')), ...binaryContent },
      };
    } else if (list) {
      responses[String(status)] = {
        description,
        content: jsonContent({
          allOf: [
            ref('ListResponse'),
            { type: 'object', properties: { data: arrOf(data) } },
          ],
        }),
      };
    } else {
      const props = {};
      if (data) props.data = data;
      const schema = Object.keys(props).length
        ? { allOf: [ref('SuccessResponse'), { type: 'object', properties: props }] }
        : ref('SuccessResponse');
      responses[String(status)] = { description, content: jsonContent(schema) };
    }
  }

  for (const code of [...new Set(errors)].sort((a, b) => a - b)) {
    const name = ERROR_RESPONSES[code];
    if (name) responses[String(code)] = { $ref: `#/components/responses/${name}` };
  }

  const operation = {
    tags: [tag],
    summary,
    ...(description ? { description } : {}),
    security: isPublic ? [] : [{ bearerAuth: [] }],
    ...(parameters.length ? { parameters } : {}),
    ...(body ? { requestBody: body } : {}),
    responses,
  };

  if (!paths[path]) paths[path] = {};
  paths[path][method.toLowerCase()] = operation;
}

const pathId = (description = 'ID numerik pada URL.') => ({
  name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 }, description,
});
const queryParam = (name, description, schema = { type: 'string' }) => ({
  name, in: 'query', required: false, schema, description,
});
const pageParams = () => [
  queryParam('page', 'Halaman data (mulai 1, default 1).', { type: 'integer', minimum: 1, default: 1 }),
  queryParam('limit', 'Jumlah baris per halaman (default 20, maksimal 100).', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
];
const jsonBody = (properties, required = []) => ({
  required: required.length > 0,
  content: jsonContent({ type: 'object', properties, ...(required.length ? { required } : {}) }),
});
const multipartBody = (properties, required = []) => ({
  required: required.length > 0,
  content: {
    'multipart/form-data': {
      schema: { type: 'object', properties, ...(required.length ? { required } : {}) },
    },
  },
});

/* ================================================================ Skema */

const schemas = {
  SuccessResponse: {
    type: 'object',
    properties: { ...BASE_PROPS, data: { description: 'Muatan data (bentuk mengikuti endpoint).' } },
    required: ['success', 'message'],
  },
  ListResponse: {
    type: 'object',
    properties: {
      ...BASE_PROPS,
      data: { type: 'array', items: {} },
      meta: ref('ListMeta'),
    },
    required: ['success', 'message', 'data', 'meta'],
  },
  ListMeta: {
    type: 'object',
    properties: {
      page: int('Halaman aktif.'),
      limit: int('Jumlah baris per halaman.'),
      total: int('Total baris yang cocok dengan filter.'),
      total_pages: int('Jumlah halaman.'),
    },
    required: ['page', 'limit', 'total', 'total_pages'],
  },
  ErrorResponse: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      message: str('Pesan kesalahan.'),
      errors: {
        type: 'object',
        additionalProperties: { type: 'string' },
        description: 'Rincian kesalahan validasi per field (bila ada).',
      },
    },
    required: ['success', 'message'],
  },
  HealthInfo: {
    type: 'object',
    properties: {
      name: str('Nama aplikasi.', { example: 'BazarSlot API' }),
      version: str('Versi API.', { example: 'v1' }),
      node: str('Versi runtime Node.js.', { example: 'v24.9.0' }),
      runtime: str('Runtime yang dipakai.', { example: 'nodejs' }),
      database: str('Status koneksi database.', { enum: ['ok', 'gagal'] }),
      time: str('Waktu server (ISO 8601).', { format: 'date-time' }),
    },
  },
  User: {
    type: 'object',
    properties: {
      id: int('ID pengguna.'),
      nama: str('Nama lengkap.'),
      email: str('Alamat email.', { format: 'email' }),
      role: str('Peran pengguna.', { enum: ['ADMIN', 'TENANT'] }),
      no_hp: str('Nomor telepon.', { nullable: true }),
      nama_usaha: str('Nama usaha (untuk Tenant).', { nullable: true }),
      status_aktif: int('Status akun: 1 aktif, 0 nonaktif.', { enum: [0, 1] }),
      created_at: str('Waktu pembuatan akun.', { nullable: true }),
    },
  },
  AuthResponse: {
    type: 'object',
    properties: {
      access_token: str('Access Token JWT (HS256) tanpa masa kedaluwarsa; berlaku sampai logout.'),
      refresh_token: str('Refresh Token 64 karakter heksadesimal (hanya saat login).'),
      token_type: str('Selalu "Bearer".', { example: 'Bearer' }),
      berlaku_hingga: str('Selalu "logout".', { example: 'logout' }),
      user: ref('User'),
    },
  },
  RefreshResponse: {
    type: 'object',
    properties: {
      access_token: str('Access Token JWT baru untuk sesi yang sama.'),
      token_type: str('Selalu "Bearer".', { example: 'Bearer' }),
      berlaku_hingga: str('Selalu "logout".', { example: 'logout' }),
      user: ref('User'),
    },
  },
  LogoutResponse: {
    type: 'object',
    properties: { revoked_session: int('ID sesi (baris refresh_tokens) yang dicabut.') },
  },
  Event: {
    type: 'object',
    properties: {
      id_event: int(),
      nama_event: str(),
      deskripsi: str(undefined, { nullable: true }),
      tgl_mulai: str(undefined, { format: 'date', example: '2027-03-01' }),
      tgl_selesai: str(undefined, { format: 'date', example: '2027-03-03' }),
      lokasi: str(),
      kuota: int(),
      biaya_sewa: int(),
      status: str(undefined, { enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] }),
      banner: str('Path relatif berkas banner.', { nullable: true }),
      banner_url: str('URL publik banner.', { nullable: true }),
      jumlah_lapak: int('Jumlah lapak pada event (muncul pada detail/daftar).'),
      jumlah_lapak_tersedia: int('Jumlah lapak berstatus TERSEDIA (muncul pada detail/daftar).'),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
    },
  },
  Lapak: {
    type: 'object',
    properties: {
      id_lapak: int(),
      id_event: int(),
      kode_lapak: str(),
      blok: str(),
      ukuran: str(undefined, { nullable: true }),
      biaya_sewa: int(),
      fasilitas: str(undefined, { nullable: true }),
      status: str(undefined, { enum: ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'] }),
      gambar: str(undefined, { nullable: true }),
      gambar_url: str(undefined, { nullable: true }),
      nama_event: str('Nama event (pada daftar/detail).'),
      status_event: str('Status event (pada detail).'),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
    },
  },
  PetaLapak: {
    type: 'object',
    properties: {
      event_id: int('Filter event yang dipakai.', { nullable: true }),
      peta: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            blok: str(),
            kode_lapak: arrOf({ type: 'string' }),
            jumlah: int(),
            lapak: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id_lapak: int(),
                  kode_lapak: str(),
                  ukuran: str(undefined, { nullable: true }),
                  status: str(),
                  biaya_sewa: int(),
                },
              },
            },
          },
        },
      },
    },
  },
  Pendaftaran: {
    type: 'object',
    properties: {
      id_pendaftaran: int(),
      id_user: int(),
      id_event: int(),
      id_lapak: int(),
      nama_usaha: str(),
      jenis_usaha: str(),
      deskripsi: str(undefined, { nullable: true }),
      dokumen: str('Path relatif dokumen pendukung.', { nullable: true }),
      dokumen_url: str(undefined, { nullable: true }),
      status: str(undefined, { enum: ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'] }),
      catatan_admin: str(undefined, { nullable: true }),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
      nama_tenant: str('Nama pengguna Tenant (pada daftar/detail).'),
      email: str('Email Tenant (pada detail).'),
      no_hp: str('Nomor telepon Tenant (pada detail).', { nullable: true }),
      nama_event: str(),
      tgl_mulai: str(undefined, { format: 'date' }),
      tgl_selesai: str(undefined, { format: 'date' }),
      lokasi: str(),
      kode_lapak: str(),
      blok: str(),
      ukuran: str(undefined, { nullable: true }),
      biaya_sewa: int(),
      jumlah_produk: int('Jumlah produk pada pendaftaran (detail).'),
      id_pembayaran: int('ID pembayaran terkait (detail).', { nullable: true }),
      status_pembayaran: str('Status pembayaran terkait.', { nullable: true, enum: ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK', null] }),
    },
  },
  Pembayaran: {
    type: 'object',
    properties: {
      id_pembayaran: int(),
      id_pendaftaran: int(),
      jumlah: int(),
      kode_qris: str(),
      status: str(undefined, { enum: ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'] }),
      bukti_bayar: str(undefined, { nullable: true }),
      bukti_bayar_url: str(undefined, { nullable: true }),
      tgl_bayar: str(undefined, { format: 'date', nullable: true }),
      verified_by: int(undefined, { nullable: true }),
      verified_at: str(undefined, { nullable: true }),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
      id_user: int(),
      nama_usaha: str(),
      jenis_usaha: str(),
      id_event: int(),
      id_lapak: int(),
      nama_tenant: str(),
      nama_event: str(),
      kode_lapak: str(),
      id_dokumen: int(undefined, { nullable: true }),
    },
  },
  QrisPembayaran: {
    type: 'object',
    properties: {
      id_pembayaran: int(),
      jumlah: int(),
      kode_qris: str(),
      status: str(),
      instruksi: arrOf({ type: 'string' }, 'Empat langkah pembayaran QRIS.'),
      gambar_url: str('URL gambar QRIS aktif terbaru.', { nullable: true }),
      qris_gambar_url: str('Sama dengan gambar_url (alias).', { nullable: true }),
    },
  },
  Qris: {
    type: 'object',
    properties: {
      id_qris: int(undefined, { nullable: true }),
      kode_qris: str(undefined, { nullable: true }),
      gambar: str(undefined, { nullable: true }),
      gambar_url: str(undefined, { nullable: true }),
      aktif: int(undefined, { enum: [0, 1] }),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
    },
  },
  Produk: {
    type: 'object',
    properties: {
      id_produk: int(),
      id_pendaftaran: int(),
      nama_produk: str(),
      kategori: str(undefined, { nullable: true }),
      deskripsi: str(undefined, { nullable: true }),
      harga: int(),
      stok: int(),
      gambar: str(undefined, { nullable: true }),
      gambar_url: str(undefined, { nullable: true }),
      created_at: str(undefined, { nullable: true }),
      updated_at: str(undefined, { nullable: true }),
      id_user: int(),
      nama_usaha: str(),
      status_pendaftaran: str(undefined, { enum: ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'] }),
    },
  },
  Dokumen: {
    type: 'object',
    properties: {
      id_dokumen: int(),
      id_pembayaran: int(),
      jenis: str(undefined, { enum: ['ASLI', 'TERBIT_ULANG'] }),
      nomor_dokumen: str(undefined, { example: 'BZR/2026/BSI/000001' }),
      tgl_terbit: str(undefined, { format: 'date' }),
      file_path: str(),
      file_url: str(undefined, { nullable: true }),
      konten_hash: str('SHA-256 isi dokumen.', { nullable: true }),
      created_at: str(undefined, { nullable: true }),
      status_pembayaran: str(),
      jumlah: int(),
      kode_qris: str(),
      tgl_bayar: str(undefined, { nullable: true }),
      verified_at: str(undefined, { nullable: true }),
      id_user: int(),
      nama_usaha: str(),
      jenis_usaha: str(),
      nama_tenant: str(),
      nama_event: str(),
      tgl_mulai: str(undefined, { format: 'date' }),
      tgl_selesai: str(undefined, { format: 'date' }),
      lokasi: str(),
      kode_lapak: str(),
      blok: str(undefined, { nullable: true }),
    },
  },
  DashboardSummary: {
    type: 'object',
    description: 'Ringkasan dashboard; bentuk berbeda untuk Admin dan Tenant (lihat properti role).',
    properties: {
      role: str(undefined, { enum: ['ADMIN', 'TENANT'] }),
      events: { type: 'object', description: 'Hanya Admin.', properties: { total: int(), per_status: { type: 'object' } } },
      lapak: { type: 'object', description: 'Admin: total & per_status. Tenant: tidak ada (pakai lapak_tersedia).', properties: { total: int(), per_status: { type: 'object' } } },
      pendaftaran: { type: 'object', properties: { total: int(), per_status: { type: 'object' } } },
      pembayaran: { type: 'object', description: 'Admin memakai total_pendapatan, Tenant memakai total_dibayar.' },
      pengguna: { type: 'object', description: 'Hanya Admin.', properties: { total: int(), tenant: int(), admin: int() } },
      produk: { type: 'object', properties: { total: int() } },
      dokumen: { type: 'object', properties: { total: int() } },
      event_tersedia: int('Jumlah event PUBLISHED (Tenant).'),
      lapak_tersedia: int('Jumlah lapak TERSEDIA pada event PUBLISHED (Tenant).'),
      pendaftaran_terbaru: arrOf({ type: 'object' }, 'Lima pendaftaran terbaru.'),
    },
  },
  LaporanPendaftaran: {
    type: 'object',
    properties: {
      periode: {
        type: 'object',
        properties: {
          from: str(undefined, { nullable: true }),
          to: str(undefined, { nullable: true }),
        },
      },
      ringkasan: {
        type: 'object',
        properties: {
          total: int(),
          per_status: {
            type: 'object',
            properties: {
              MENUNGGU: int(), DITERIMA: int(), DITOLAK: int(), DIBATALKAN: int(),
            },
          },
          total_biaya_sewa: int(),
        },
      },
      items: arrOf({
        type: 'object',
        properties: {
          id_pendaftaran: int(),
          nama_usaha: str(),
          jenis_usaha: str(),
          status: str(),
          created_at: str(undefined, { nullable: true }),
          nama_tenant: str(),
          email: str(),
          no_hp: str(undefined, { nullable: true }),
          nama_event: str(),
          tgl_mulai: str(undefined, { format: 'date' }),
          tgl_selesai: str(undefined, { format: 'date' }),
          kode_lapak: str(),
          blok: str(undefined, { nullable: true }),
          biaya_sewa: int(),
          status_pembayaran: str(undefined, { nullable: true }),
        },
      }),
    },
  },
};

const responses = {
  BadRequest: {
    description: 'Permintaan tidak valid (mis. ID tidak disertakan atau body JSON tidak valid).',
    content: jsonContent(ref('ErrorResponse')),
  },
  Unauthorized: {
    description: 'Token tidak ada, tidak valid, sesi berakhir, atau kredensial salah.',
    content: jsonContent(ref('ErrorResponse')),
  },
  Forbidden: {
    description: 'Akses ditolak karena peran tidak sesuai atau bukan pemilik data.',
    content: jsonContent(ref('ErrorResponse')),
  },
  NotFound: {
    description: 'Data atau endpoint tidak ditemukan.',
    content: jsonContent(ref('ErrorResponse')),
  },
  MethodNotAllowed: {
    description: 'Metode HTTP tidak didukung untuk endpoint ini (header Allow berisi metode yang tersedia).',
    headers: { Allow: { description: 'Daftar metode yang didukung.', schema: { type: 'string' } } },
    content: jsonContent(ref('ErrorResponse')),
  },
  Conflict: {
    description: 'Konflik aturan bisnis atau data duplikat.',
    content: jsonContent(ref('ErrorResponse')),
  },
  ValidationError: {
    description: 'Validasi input gagal; rincian ada pada properti errors.',
    content: jsonContent(ref('ErrorResponse')),
  },
};

/* ================================================================ Operasi */

/* ---------------------------------------------------------------- Health */
add('GET', '/health', {
  tag: 'Health', isPublic: true,
  summary: 'Cek status API dan koneksi database',
  description: 'Mengembalikan status layanan. Properti database bernilai "ok" atau "gagal" tanpa menggagalkan permintaan.',
  data: ref('HealthInfo'),
  successDescription: 'BazarSlot API berjalan.',
  errors: [405],
});

/* ---------------------------------------------------------------- Auth */
add('POST', '/auth/register', {
  tag: 'Auth', isPublic: true,
  summary: 'Registrasi akun Tenant baru',
  description: 'Membuat akun dengan role TENANT. Email disimpan dalam huruf kecil dan harus unik.',
  body: jsonBody({
    nama: str('Nama lengkap.', { example: 'Budi Santoso' }),
    email: str('Email unik.', { format: 'email', example: 'budi@contoh.id' }),
    password: str('Minimal 8 karakter.', { example: 'Rahasia#123' }),
    no_hp: str('Nomor telepon.', { example: '081234567890' }),
    nama_usaha: str('Nama usaha.', { example: 'Kopi Budi' }),
  }, ['nama', 'email', 'password', 'no_hp', 'nama_usaha']),
  status: 201, data: ref('User'),
  successDescription: 'Registrasi berhasil. Silakan login.',
  errors: [400, 409, 422],
});

add('POST', '/auth/login', {
  tag: 'Auth', isPublic: true,
  summary: 'Login dan memperoleh Access/Refresh Token',
  description: 'Mengembalikan Access Token JWT (HS256, tanpa exp, berlaku sampai logout), Refresh Token acak 64 heksadesimal, dan profil pengguna.',
  body: jsonBody({
    email: str('Email terdaftar.', { format: 'email', example: 'admin@bazarslot.id' }),
    password: str('Password akun.', { example: 'Admin#12345' }),
  }, ['email', 'password']),
  data: ref('AuthResponse'),
  successDescription: 'Login berhasil.',
  errors: [400, 401, 403, 422],
});

add('POST', '/auth/refresh', {
  tag: 'Auth', isPublic: true,
  summary: 'Perbarui Access Token dengan Refresh Token',
  description: 'Access Token baru diterbitkan untuk sesi yang sama tanpa mengganti Refresh Token. Refresh Token yang sudah dicabut (logout) ditolak 401.',
  body: jsonBody({ refresh_token: str('Refresh Token hasil login.') }, ['refresh_token']),
  data: ref('RefreshResponse'),
  successDescription: 'Access Token berhasil diperbarui.',
  errors: [400, 401, 403, 422],
});

add('POST', '/auth/logout', {
  tag: 'Auth', summary: 'Logout dan mencabut sesi',
  description: 'Mencabut Refresh Token pada sesi Access Token yang dipakai. Setelah logout, Access Token dan Refresh Token sesi tersebut tidak berlaku lagi.',
  data: ref('LogoutResponse'),
  successDescription: 'Logout berhasil. Refresh Token dicabut dan Access Token tidak lagi berlaku.',
  errors: [400, 401, 405],
});

add('GET', '/auth/me', {
  tag: 'Auth', summary: 'Profil pengguna yang sedang login',
  data: ref('User'), successDescription: 'Profil pengguna.', errors: [401, 405],
});

add('PUT', '/auth/me', {
  tag: 'Auth', summary: 'Perbarui profil atau password sendiri',
  description: 'Semua field opsional. Jika mengubah password, kirim password_lama dan password_baru (minimal 8 karakter). Tenant wajib memiliki nama_usaha tidak kosong.',
  body: jsonBody({
    nama: str('Nama baru.'),
    no_hp: str('Nomor telepon baru (string kosong menjadi null).'),
    nama_usaha: str('Nama usaha baru (wajib untuk Tenant).'),
    password_lama: str('Password saat ini (wajib bila mengganti password).'),
    password_baru: str('Password baru minimal 8 karakter.'),
    password: str('Alias password_baru.'),
  }),
  data: ref('User'), successDescription: 'Profil berhasil diperbarui.', errors: [400, 401, 422],
});

/* ---------------------------------------------------------------- Users */
add('GET', '/users', {
  tag: 'Users', summary: 'Daftar pengguna (Admin)',
  parameters: [
    queryParam('q', 'Cari pada nama, email, nama_usaha, atau no_hp (tidak peka huruf besar/kecil).'),
    queryParam('role', 'Filter role: ADMIN atau TENANT.', { type: 'string', enum: ['ADMIN', 'TENANT'] }),
    ...pageParams(),
  ],
  list: true, data: ref('User'), successDescription: 'Daftar pengguna.',
  errors: [400, 401, 403, 405, 422],
});

add('PATCH', '/users/{id}', {
  tag: 'Users', summary: 'Ubah role atau status aktif pengguna (Admin)',
  description: 'Perubahan role/status mencabut seluruh sesi pengguna tersebut. Admin tidak dapat mengubah akunnya sendiri (409).',
  parameters: [pathId('ID pengguna.')],
  body: jsonBody({
    role: str('ADMIN atau TENANT.', { enum: ['ADMIN', 'TENANT'] }),
    status_aktif: int('1 aktif, 0 nonaktif.', { enum: [0, 1] }),
  }),
  data: ref('User'), successDescription: 'Akun berhasil diperbarui. Sesi akun tersebut telah dicabut.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('DELETE', '/users/{id}', {
  tag: 'Users', summary: 'Menonaktifkan pengguna (Admin)',
  description: 'Mengatur status_aktif = 0 dan mencabut seluruh sesi pengguna. Admin tidak dapat menonaktifkan akunnya sendiri (409).',
  parameters: [pathId('ID pengguna.')],
  status: 204, errors: [400, 401, 403, 404, 405, 409],
});

/* ---------------------------------------------------------------- Events */
add('GET', '/events', {
  tag: 'Events', summary: 'Daftar event',
  description: 'Tenant hanya melihat event PUBLISHED atau event tempat ia pernah mendaftar. Admin melihat semua event.',
  parameters: [
    queryParam('status', 'Filter status: DRAFT, PUBLISHED, atau CLOSED (Tenant selain PUBLISHED ditolak 403).', { type: 'string', enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] }),
    queryParam('tanggal', 'Filter event yang berlangsung pada tanggal YYYY-MM-DD.', { type: 'string', format: 'date' }),
    queryParam('q', 'Cari pada nama_event atau lokasi.'),
    ...pageParams(),
  ],
  list: true, data: ref('Event'), successDescription: 'Daftar event.',
  errors: [400, 401, 403, 405, 422],
});

add('POST', '/events', {
  tag: 'Events', summary: 'Buat event baru (Admin, multipart)',
  description: 'Menerima multipart/form-data atau JSON. Banner opsional (jpg/jpeg/png, maks 5 MB).',
  body: multipartBody({
    nama_event: str('Nama event.'),
    deskripsi: str('Deskripsi event.'),
    tgl_mulai: str('Tanggal mulai YYYY-MM-DD.', { format: 'date' }),
    tgl_selesai: str('Tanggal selesai YYYY-MM-DD (tidak boleh sebelum tgl_mulai).', { format: 'date' }),
    lokasi: str('Lokasi event.'),
    kuota: int('Kuota lapak minimal 1.'),
    biaya_sewa: int('Biaya sewa standar (default 0, tidak boleh negatif).'),
    status: str('Status awal (default DRAFT).', { enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] }),
    banner: binary('Berkas banner jpg/jpeg/png maksimal 5 MB.'),
  }, ['nama_event', 'tgl_mulai', 'tgl_selesai', 'lokasi', 'kuota']),
  status: 201, data: ref('Event'), successDescription: 'Event berhasil dibuat.',
  errors: [400, 401, 403, 405, 422],
});

add('GET', '/events/{id}', {
  tag: 'Events', summary: 'Detail event',
  description: 'Tenant hanya dapat membuka event PUBLISHED atau event yang pernah ia daftari.',
  parameters: [pathId('ID event.')],
  data: ref('Event'), successDescription: 'Detail event.', errors: [401, 404, 405],
});

add('PUT', '/events/{id}', {
  tag: 'Events', summary: 'Perbarui event (Admin, multipart)',
  description: 'Pembaruan parsial. Semua field opsional; banner baru menggantikan banner lama. Kuota tidak boleh kurang dari jumlah lapak yang sudah ada. Status DRAFT ditolak 409 bila masih ada pendaftaran aktif.',
  parameters: [pathId('ID event.')],
  body: multipartBody({
    nama_event: str(),
    deskripsi: str(),
    tgl_mulai: str(undefined, { format: 'date' }),
    tgl_selesai: str(undefined, { format: 'date' }),
    lokasi: str(),
    kuota: int(),
    biaya_sewa: int(),
    status: str(undefined, { enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] }),
    banner: binary('Banner baru jpg/jpeg/png maksimal 5 MB.'),
  }),
  data: ref('Event'), successDescription: 'Event berhasil diperbarui.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('DELETE', '/events/{id}', {
  tag: 'Events', summary: 'Hapus event (Admin)',
  description: 'Ditolak 409 bila masih ada pendaftaran aktif (MENUNGGU/DITERIMA). Pendaftaran non-aktif dan dokumennya ikut dihapus; lapak terhapus lewat cascade.',
  parameters: [pathId('ID event.')],
  status: 204, errors: [400, 401, 403, 404, 405, 409],
});

add('PATCH', '/events/{id}/status', {
  tag: 'Events', summary: 'Ubah status event (Admin)',
  parameters: [pathId('ID event.')],
  body: jsonBody({ status: str('Status baru.', { enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] }) }, ['status']),
  data: ref('Event'), successDescription: 'Status event diperbarui menjadi <STATUS>.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('GET', '/events/{id}/lapak', {
  tag: 'Events', summary: 'Daftar lapak pada sebuah event',
  description: 'Diurutkan berdasarkan blok lalu kode lapak. Tenant hanya dapat melihat lapak event PUBLISHED.',
  parameters: [pathId('ID event.')],
  data: arrOf(ref('Lapak')), successDescription: 'Daftar lapak pada event.',
  errors: [401, 404, 405],
});

/* ---------------------------------------------------------------- Lapak */
add('GET', '/lapak/peta', {
  tag: 'Lapak', summary: 'Pemetaan lapak per blok',
  description: 'Mengelompokkan lapak berdasarkan blok untuk ditampilkan sebagai peta lokasi. Tenant hanya melihat lapak pada event PUBLISHED.',
  parameters: [queryParam('event_id', 'Filter satu event (opsional).', { type: 'integer' })],
  data: ref('PetaLapak'), successDescription: 'Pemetaan lokasi lapak per blok.',
  errors: [401, 405],
});

add('GET', '/lapak', {
  tag: 'Lapak', summary: 'Daftar lapak',
  parameters: [
    queryParam('event_id', 'Filter event.', { type: 'integer' }),
    queryParam('status', 'Filter status lapak.', { type: 'string', enum: ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'] }),
    queryParam('blok', 'Filter blok persis.'),
    queryParam('q', 'Cari pada kode_lapak atau fasilitas.'),
    queryParam('min_biaya', 'Biaya sewa minimum.', { type: 'integer', minimum: 0 }),
    queryParam('max_biaya', 'Biaya sewa maksimum.', { type: 'integer', minimum: 0 }),
    ...pageParams(),
  ],
  list: true, data: ref('Lapak'), successDescription: 'Daftar lapak.',
  errors: [400, 401, 405, 422],
});

add('POST', '/lapak', {
  tag: 'Lapak', summary: 'Buat lapak baru (Admin, multipart)',
  description: 'Jumlah lapak tidak boleh melebihi kuota event; kode lapak unik per event. Gambar opsional jpg/jpeg/png maks 5 MB.',
  body: multipartBody({
    id_event: int('ID event pemilik lapak.'),
    kode_lapak: str('Kode lapak (otomatis huruf besar).'),
    blok: str('Blok lokasi (mis. A, B, C).'),
    ukuran: str('Ukuran lapak (mis. 3x3 m).'),
    biaya_sewa: int('Biaya sewa (default 0).'),
    fasilitas: str('Fasilitas lapak.'),
    status: str('Status awal (default TERSEDIA).', { enum: ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'] }),
    gambar: binary('Foto lapak jpg/jpeg/png maksimal 5 MB.'),
  }, ['id_event', 'kode_lapak', 'blok', 'ukuran']),
  status: 201, data: ref('Lapak'), successDescription: 'Lapak berhasil dibuat.',
  errors: [400, 401, 403, 405, 409, 422],
});

add('GET', '/lapak/{id}', {
  tag: 'Lapak', summary: 'Detail lapak',
  parameters: [pathId('ID lapak.')],
  data: ref('Lapak'), successDescription: 'Detail lapak.', errors: [401, 404, 405],
});

add('PUT', '/lapak/{id}', {
  tag: 'Lapak', summary: 'Perbarui lapak (Admin, multipart)',
  description: 'Pembaruan parsial. Biaya sewa tidak dapat diubah saat lapak tidak TERSEDIA; status TERSEDIA ditolak 409 bila masih ada pendaftaran aktif.',
  parameters: [pathId('ID lapak.')],
  body: multipartBody({
    id_event: int(),
    kode_lapak: str(),
    blok: str(),
    ukuran: str(),
    biaya_sewa: int(),
    fasilitas: str(),
    status: str(undefined, { enum: ['TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'] }),
    gambar: binary('Foto lapak baru jpg/jpeg/png maksimal 5 MB.'),
  }),
  data: ref('Lapak'), successDescription: 'Lapak berhasil diperbarui.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('DELETE', '/lapak/{id}', {
  tag: 'Lapak', summary: 'Hapus lapak (Admin)',
  description: 'Ditolak 409 bila lapak DIPESAN/DIBAYAR atau memiliki riwayat pendaftaran.',
  parameters: [pathId('ID lapak.')],
  status: 204, errors: [400, 401, 403, 404, 405, 409],
});

add('PATCH', '/lapak/{id}/status', {
  tag: 'Lapak', summary: 'Tandai status lapak secara manual (Admin)',
  description: 'Hanya TERSEDIA atau DIPESAN yang dapat ditandai manual. Ditolak 409 bila ada pendaftaran aktif.',
  parameters: [pathId('ID lapak.')],
  body: jsonBody({ status: str('TERSEDIA atau DIPESAN.', { enum: ['TERSEDIA', 'DIPESAN'] }) }, ['status']),
  data: ref('Lapak'), successDescription: 'Status lapak diperbarui menjadi <STATUS>.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

/* ---------------------------------------------------------------- Pendaftaran */
add('GET', '/pendaftaran', {
  tag: 'Pendaftaran', summary: 'Daftar pendaftaran',
  description: 'Tenant hanya melihat pendaftaran miliknya; Admin melihat semua.',
  parameters: [
    queryParam('event_id', 'Filter event.', { type: 'integer' }),
    queryParam('status', 'Filter status pendaftaran.', { type: 'string', enum: ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'] }),
    queryParam('q', 'Cari pada nama_usaha atau jenis_usaha.'),
    ...pageParams(),
  ],
  list: true, data: ref('Pendaftaran'), successDescription: 'Daftar pendaftaran.',
  errors: [400, 401, 405, 422],
});

add('POST', '/pendaftaran', {
  tag: 'Pendaftaran', summary: 'Daftarkan lapak pada event (Tenant, multipart)',
  description: 'Hanya akun Tenant. Event harus PUBLISHED dan lapak TERSEDIA. Satu Tenant hanya boleh memiliki satu pendaftaran aktif (MENUNGGU/DITERIMA) per event. Status lapak berubah menjadi DIPESAN. Dokumen pendukung opsional (pdf/jpg/jpeg/png maks 5 MB).',
  body: multipartBody({
    id_event: int(),
    id_lapak: int(),
    nama_usaha: str(),
    jenis_usaha: str(),
    deskripsi: str(),
    dokumen: binary('Dokumen pendukung pdf/jpg/jpeg/png maksimal 5 MB.'),
  }, ['id_event', 'id_lapak', 'nama_usaha', 'jenis_usaha']),
  status: 201, data: ref('Pendaftaran'),
  successDescription: 'Pendaftaran berhasil dibuat dan menunggu verifikasi Admin.',
  errors: [400, 401, 403, 405, 409, 422],
});

add('GET', '/pendaftaran/{id}', {
  tag: 'Pendaftaran', summary: 'Detail pendaftaran',
  parameters: [pathId('ID pendaftaran.')],
  data: ref('Pendaftaran'), successDescription: 'Detail pendaftaran.',
  errors: [401, 403, 404, 405],
});

add('PUT', '/pendaftaran/{id}', {
  tag: 'Pendaftaran', summary: 'Ubah pendaftaran selama MENUNGGU (Tenant pemilik, multipart)',
  description: 'Dapat mengganti lapak ke lapak TERSEDIA lain pada event yang sama; lapak lama kembali TERSEDIA. Dokumen baru menggantikan dokumen lama.',
  parameters: [pathId('ID pendaftaran.')],
  body: multipartBody({
    deskripsi: str(),
    nama_usaha: str(),
    jenis_usaha: str(),
    id_lapak: int(),
    dokumen: binary('Dokumen pendukung baru pdf/jpg/jpeg/png maksimal 5 MB.'),
  }),
  data: ref('Pendaftaran'), successDescription: 'Pendaftaran berhasil diperbarui.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('DELETE', '/pendaftaran/{id}', {
  tag: 'Pendaftaran', summary: 'Batalkan pendaftaran berstatus MENUNGGU',
  description: 'Dapat dilakukan Tenant pemilik atau Admin. Lapak dikembalikan menjadi TERSEDIA dan dokumen pendukung dihapus.',
  parameters: [pathId('ID pendaftaran.')],
  status: 204, errors: [400, 401, 403, 404, 405, 409],
});

add('GET', '/pendaftaran/{id}/dokumen', {
  tag: 'Pendaftaran', summary: 'Unduh dokumen pendukung pendaftaran',
  parameters: [pathId('ID pendaftaran.')],
  pdf: true, successDescription: 'Berkas dokumen pendukung (inline).',
  errors: [401, 403, 404, 405],
});

add('PATCH', '/pendaftaran/{id}/verifikasi', {
  tag: 'Pendaftaran', summary: 'Verifikasi pendaftaran (Admin)',
  description: 'DITERIMA otomatis membuat catatan pembayaran BELUM_BAYAR (sekali saja). DITOLAK wajib catatan_admin dan mengembalikan lapak menjadi TERSEDIA.',
  parameters: [pathId('ID pendaftaran.')],
  body: jsonBody({
    status: str('DITERIMA atau DITOLAK.', { enum: ['DITERIMA', 'DITOLAK'] }),
    catatan_admin: str('Catatan Admin; wajib bila DITOLAK.'),
  }, ['status']),
  data: ref('Pendaftaran'), successDescription: 'Pendaftaran <diterima|ditolak>.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

/* ---------------------------------------------------------------- Pembayaran */
add('GET', '/pembayaran', {
  tag: 'Pembayaran', summary: 'Daftar pembayaran',
  parameters: [
    queryParam('pendaftaran_id', 'Filter pendaftaran.', { type: 'integer' }),
    queryParam('status', 'Filter status pembayaran.', { type: 'string', enum: ['BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'] }),
    queryParam('q', 'Cari pada nama_usaha atau nama Tenant.'),
    ...pageParams(),
  ],
  list: true, data: ref('Pembayaran'), successDescription: 'Daftar pembayaran.',
  errors: [400, 401, 405, 422],
});

add('POST', '/pembayaran', {
  tag: 'Pembayaran', summary: 'Buat catatan pembayaran manual (Admin)',
  description: 'Hanya untuk pendaftaran berstatus DITERIMA yang belum memiliki pembayaran. Jumlah default mengikuti biaya sewa lapak.',
  body: jsonBody({
    id_pendaftaran: int(),
    jumlah: int('Default biaya sewa lapak; harus lebih dari 0.'),
    kode_qris: str('Default kode QRIS aktif terakhir atau QRIS-BZR-<id 6 digit>.'),
  }, ['id_pendaftaran']),
  status: 201, data: ref('Pembayaran'), successDescription: 'Catatan pembayaran berhasil dibuat.',
  errors: [400, 401, 403, 405, 409, 422],
});

add('GET', '/pembayaran/{id}', {
  tag: 'Pembayaran', summary: 'Detail pembayaran',
  parameters: [pathId('ID pembayaran.')],
  data: ref('Pembayaran'), successDescription: 'Detail pembayaran.',
  errors: [401, 403, 404, 405],
});

add('DELETE', '/pembayaran/{id}', {
  tag: 'Pembayaran', summary: 'Hapus pembayaran yang belum LUNAS',
  description: 'Ditolak 409 bila LUNAS atau sudah memiliki dokumen.',
  parameters: [pathId('ID pembayaran.')],
  status: 204, errors: [400, 401, 403, 404, 405, 409],
});

add('GET', '/pembayaran/{id}/qris', {
  tag: 'Pembayaran', summary: 'Data QRIS dan instruksi pembayaran',
  description: 'Berisi nominal, kode QRIS, empat langkah instruksi, serta URL gambar QRIS aktif terbaru.',
  parameters: [pathId('ID pembayaran.')],
  data: ref('QrisPembayaran'), successDescription: 'Data QRIS pembayaran.',
  errors: [401, 403, 404, 405],
});

add('GET', '/pembayaran/{id}/bukti', {
  tag: 'Pembayaran', summary: 'Unduh bukti pembayaran',
  parameters: [pathId('ID pembayaran.')],
  pdf: true, successDescription: 'Berkas bukti pembayaran (inline).',
  errors: [401, 403, 404, 405],
});

add('POST', '/pembayaran/{id}/bukti', {
  tag: 'Pembayaran', summary: 'Unggah bukti pembayaran (Tenant pemilik, multipart)',
  description: 'Bukti wajib pdf/jpg/jpeg/png maks 5 MB. Status berubah menjadi MENUNGGU_VERIFIKASI; bukti lama diganti.',
  parameters: [pathId('ID pembayaran.')],
  body: multipartBody({
    bukti: binary('Berkas bukti pdf/jpg/jpeg/png maksimal 5 MB.'),
  }, ['bukti']),
  data: ref('Pembayaran'),
  successDescription: 'Bukti pembayaran berhasil diunggah dan menunggu verifikasi Admin.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('PATCH', '/pembayaran/{id}/verifikasi', {
  tag: 'Pembayaran', summary: 'Verifikasi bukti pembayaran (Admin)',
  description: 'Hanya untuk status MENUNGGU_VERIFIKASI. LUNAS mengubah lapak menjadi DIBAYAR.',
  parameters: [pathId('ID pembayaran.')],
  body: jsonBody({ status: str('LUNAS atau DITOLAK.', { enum: ['LUNAS', 'DITOLAK'] }) }, ['status']),
  data: ref('Pembayaran'), successDescription: 'Pembayaran diverifikasi sebagai <STATUS>.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

/* ---------------------------------------------------------------- QRIS */
add('GET', '/qris', {
  tag: 'QRIS', summary: 'QRIS aktif terbaru (Admin)',
  description: 'Bila belum ada QRIS aktif, mengembalikan data bernilai null dengan aktif 0.',
  data: ref('Qris'), successDescription: 'QRIS aktif. / Belum ada gambar QRIS aktif.',
  errors: [401, 403, 405],
});

add('POST', '/qris', {
  tag: 'QRIS', summary: 'Unggah/ganti gambar QRIS aktif (Admin, multipart)',
  description: 'QRIS lama dinonaktifkan lalu baris baru disimpan dengan aktif = 1. Gambar wajib jpg/jpeg/png maks 5 MB.',
  body: multipartBody({
    kode_qris: str('Kode QRIS (default QRIS-BAZARSLOT, maks 100 karakter).'),
    gambar: binary('Gambar QRIS jpg/jpeg/png maksimal 5 MB.'),
  }, ['gambar']),
  data: ref('Qris'), successDescription: 'QRIS aktif berhasil diperbarui.',
  errors: [400, 401, 403, 405, 422],
});

/* ---------------------------------------------------------------- Produk */
add('GET', '/produk', {
  tag: 'Produk', summary: 'Daftar produk',
  parameters: [
    queryParam('pendaftaran_id', 'Filter pendaftaran.', { type: 'integer' }),
    queryParam('kategori', 'Filter kategori persis.'),
    queryParam('min_harga', 'Harga minimum.', { type: 'integer', minimum: 0 }),
    queryParam('max_harga', 'Harga maksimum.', { type: 'integer', minimum: 0 }),
    queryParam('q', 'Cari pada nama_produk atau kategori.'),
    ...pageParams(),
  ],
  list: true, data: ref('Produk'), successDescription: 'Daftar produk.',
  errors: [400, 401, 405, 422],
});

add('POST', '/produk', {
  tag: 'Produk', summary: 'Tambah produk (Tenant, multipart)',
  description: 'Hanya untuk pendaftaran milik Tenant yang tidak berstatus DITOLAK/DIBATALKAN. Gambar opsional jpg/jpeg/png maks 3 MB.',
  body: multipartBody({
    id_pendaftaran: int(),
    nama_produk: str(),
    kategori: str(),
    deskripsi: str(),
    harga: int('Default 0, tidak boleh negatif.'),
    stok: int('Default 0, tidak boleh negatif.'),
    gambar: binary('Gambar produk jpg/jpeg/png maksimal 3 MB.'),
  }, ['id_pendaftaran', 'nama_produk', 'kategori']),
  status: 201, data: ref('Produk'), successDescription: 'Produk berhasil ditambahkan.',
  errors: [400, 401, 403, 405, 409, 422],
});

add('GET', '/produk/{id}', {
  tag: 'Produk', summary: 'Detail produk',
  parameters: [pathId('ID produk.')],
  data: ref('Produk'), successDescription: 'Detail produk.',
  errors: [401, 403, 404, 405],
});

add('PUT', '/produk/{id}', {
  tag: 'Produk', summary: 'Ubah produk dan stok (Tenant pemilik, multipart)',
  parameters: [pathId('ID produk.')],
  body: multipartBody({
    nama_produk: str(),
    kategori: str(),
    deskripsi: str(),
    harga: int(),
    stok: int(),
    gambar: binary('Gambar produk baru jpg/jpeg/png maksimal 3 MB.'),
  }),
  data: ref('Produk'), successDescription: 'Produk berhasil diperbarui.',
  errors: [400, 401, 403, 404, 405, 422],
});

add('DELETE', '/produk/{id}', {
  tag: 'Produk', summary: 'Hapus produk (Tenant pemilik)',
  parameters: [pathId('ID produk.')],
  status: 204, errors: [400, 401, 403, 404, 405],
});

/* ---------------------------------------------------------------- Dokumen */
add('GET', '/dokumen', {
  tag: 'Dokumen', summary: 'Daftar dokumen',
  parameters: [
    queryParam('jenis', 'ASLI, TERBIT_ULANG, atau alias BUKTI_PEMBAYARAN/SURAT_IZIN (dianggap ASLI).', { type: 'string', enum: ['ASLI', 'TERBIT_ULANG', 'BUKTI_PEMBAYARAN', 'SURAT_IZIN'] }),
    queryParam('tanggal', 'Filter tanggal terbit YYYY-MM-DD.', { type: 'string', format: 'date' }),
    queryParam('q', 'Cari pada nomor_dokumen, nama_usaha, atau nama Tenant.'),
    ...pageParams(),
  ],
  list: true, data: ref('Dokumen'), successDescription: 'Daftar dokumen.',
  errors: [400, 401, 405, 422],
});

add('POST', '/dokumen/generate', {
  tag: 'Dokumen', summary: 'Terbitkan dokumen gabungan PDF (Tenant)',
  description: 'Hanya untuk pembayaran LUNAS dengan pendaftaran DITERIMA dan belum memiliki dokumen. Nomor dokumen: BZR/<tahun>/BSI/<id_pembayaran 6 digit>.',
  body: jsonBody({
    id_pembayaran: int(),
    jenis: str('Default ASLI.', { enum: ['ASLI', 'TERBIT_ULANG', 'BUKTI_PEMBAYARAN', 'SURAT_IZIN'] }),
  }, ['id_pembayaran']),
  status: 201, data: ref('Dokumen'), successDescription: 'Dokumen gabungan berhasil diterbitkan.',
  errors: [400, 401, 403, 404, 405, 409, 422],
});

add('GET', '/dokumen/{id}', {
  tag: 'Dokumen', summary: 'Detail dokumen',
  parameters: [pathId('ID dokumen.')],
  data: ref('Dokumen'), successDescription: 'Detail dokumen.',
  errors: [401, 403, 404, 405],
});

add('PUT', '/dokumen/{id}', {
  tag: 'Dokumen', summary: 'Terbitkan ulang dokumen tanpa mengganti nomor (Tenant pemilik)',
  description: 'Menulis ulang PDF dengan data terbaru lalu menandai jenis TERBIT_ULANG. Ditolak 409 bila data sumber tidak berubah.',
  parameters: [pathId('ID dokumen.')],
  data: ref('Dokumen'), successDescription: 'Dokumen berhasil diterbitkan ulang tanpa mengganti nomor.',
  errors: [400, 401, 403, 404, 405, 409],
});

add('DELETE', '/dokumen/{id}', {
  tag: 'Dokumen', summary: 'Hapus dokumen beserta berkas PDF-nya',
  parameters: [pathId('ID dokumen.')],
  status: 204, errors: [400, 401, 403, 404, 405],
});

add('GET', '/dokumen/{id}/pdf', {
  tag: 'Dokumen', summary: 'Unduh berkas PDF dokumen',
  parameters: [pathId('ID dokumen.')],
  pdf: true, successDescription: 'Berkas PDF dokumen (inline).',
  errors: [401, 403, 404, 405],
});

add('POST', '/dokumen/{id}/berkas', {
  tag: 'Dokumen', summary: 'Unggah salinan PDF dokumen dari aplikasi (Tenant pemilik, multipart)',
  description: 'Berkas wajib berupa PDF maks 5 MB dan menggantikan berkas sebelumnya.',
  parameters: [pathId('ID dokumen.')],
  body: multipartBody({
    pdf: binary('Salinan PDF maksimal 5 MB.'),
  }, ['pdf']),
  data: ref('Dokumen'), successDescription: 'Salinan PDF berhasil diunggah ke server.',
  errors: [400, 401, 403, 404, 405, 422],
});

/* ---------------------------------------------------------------- Dashboard */
add('GET', '/dashboard/summary', {
  tag: 'Dashboard', summary: 'Ringkasan dashboard sesuai peran',
  description: 'Admin menerima ringkasan seluruh sistem; Tenant menerima ringkasan data miliknya, jumlah event PUBLISHED, dan lapak TERSEDIA.',
  data: ref('DashboardSummary'), successDescription: 'Ringkasan dashboard Admin. / Ringkasan dashboard Tenant.',
  errors: [401, 405],
});

/* ---------------------------------------------------------------- Laporan */
add('GET', '/laporan/pendaftaran', {
  tag: 'Laporan', summary: 'Laporan pendaftaran (Admin)',
  description: 'Format json mengembalikan envelope JSON berisi periode, ringkasan, dan items. Format pdf mengembalikan berkas PDF (bukan envelope) dengan maksimal 30 baris pertama.',
  parameters: [
    queryParam('from', 'Tanggal awal YYYY-MM-DD.', { type: 'string', format: 'date' }),
    queryParam('to', 'Tanggal akhir YYYY-MM-DD (tidak boleh sebelum from).', { type: 'string', format: 'date' }),
    queryParam('status', 'Filter status pendaftaran.', { type: 'string', enum: ['MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'] }),
    queryParam('event_id', 'Filter event.', { type: 'integer' }),
    queryParam('format', 'json (default) atau pdf.', { type: 'string', enum: ['json', 'pdf'], default: 'json' }),
  ],
  binaryAlso: true, successDescription: 'Laporan pendaftaran (JSON) atau berkas PDF laporan.',
  errors: [400, 401, 403, 405, 422],
});

/* ================================================================ Spesifikasi */

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'BazarSlot API',
    version: '1.0.0',
    description: [
      'REST API BazarSlot untuk pengelolaan event bazar, lapak, pendaftaran Tenant,',
      'pembayaran QRIS, produk, dokumen surat izin, dashboard, dan laporan.',
      '',
      'Dibangun dengan Node.js, Express.js, PostgreSQL, Sequelize, JWT, dan bcrypt.',
      '',
      '### Autentikasi',
      '1. Panggil `POST /auth/login` (akun demo: `admin@bazarslot.id` / `Admin#12345`, `tenant@bazarslot.id` / `Tenant#12345`).',
      '2. Salin `access_token`, klik **Authorize** di Swagger UI, lalu tempelkan token tersebut.',
      '3. Access Token berlaku sampai logout (tanpa klaim `exp`); gunakan `POST /auth/refresh` untuk memperbarui.',
      '',
      '### Format Respons',
      '- Sukses: `{ "success": true, "message": "...", "data": ... }`',
      '- Daftar: `{ "success": true, "message": "...", "data": [...], "meta": { "page", "limit", "total", "total_pages" } }`',
      '- Gagal: `{ "success": false, "message": "...", "errors"?: { "field": "pesan" } }`',
      '',
      '### Catatan Multipart & Method Override',
      'Endpoint bertanda multipart menerima `multipart/form-data`. Aplikasi Android dapat mengirim `POST`',
      'dengan field `_method=PUT` atau header `X-HTTP-Method-Override: PUT` untuk mengubah data.',
    ].join('\n'),
  },
  servers: [
    { url: '/v1', description: 'Server API versi 1 (relatif terhadap host yang menjalankan aplikasi).' },
    { url: 'http://localhost:3000/v1', description: 'Server pengembangan lokal.' },
  ],
  tags: [
    { name: 'Health', description: 'Status layanan.' },
    { name: 'Auth', description: 'Registrasi, login, refresh, logout, profil.' },
    { name: 'Users', description: 'Manajemen pengguna (Admin).' },
    { name: 'Events', description: 'Event bazar.' },
    { name: 'Lapak', description: 'Lapak pada event.' },
    { name: 'Pendaftaran', description: 'Pendaftaran Tenant dan verifikasinya.' },
    { name: 'Pembayaran', description: 'Tagihan, bukti bayar, QRIS, verifikasi.' },
    { name: 'QRIS', description: 'Gambar QRIS aktif.' },
    { name: 'Produk', description: 'Produk Tenant.' },
    { name: 'Dokumen', description: 'Bukti pembayaran & surat izin berjualan (PDF).' },
    { name: 'Dashboard', description: 'Ringkasan dashboard.' },
    { name: 'Laporan', description: 'Laporan pendaftaran (JSON/PDF).' },
  ],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Masukkan Access Token JWT hasil login (tanpa kata "Bearer").',
      },
    },
    schemas,
    responses,
  },
};

module.exports = { buildSpec: () => spec };
