# Penjelasan Singkat ERD & Use Case — BazarSlot API

Dokumen ini menjelaskan secara ringkas diagram [ERD](erd.png) dan [Use Case](usecase.png) BazarSlot.

---

## 1. ERD (Entity Relationship Diagram)

![ERD BazarSlot](erd.png)

ERD BazarSlot terdiri dari **9 tabel** yang saling berelasi untuk mengelola alur event bazar, pendaftaran lapak oleh Tenant, pembayaran QRIS, hingga penerbitan dokumen izin.

### Daftar entitas

| Tabel | Fungsi |
| --- | --- |
| `users` | Akun pengguna dengan peran **ADMIN** atau **TENANT** (nama, email, password hash, no HP, nama usaha, status aktif). |
| `refresh_tokens` | Sesi login aktif pengguna (hash token SHA-256, waktu dicabut). |
| `events` | Data event bazar (nama, deskripsi, tanggal, lokasi, kuota, biaya sewa, status `DRAFT/PUBLISHED/CLOSED`, banner). |
| `lapak` | Lapak/stan pada sebuah event (kode unik per event, blok, ukuran, biaya, fasilitas, status `TERSEDIA/DIPESAN/DIBAYAR/NONAKTIF`, gambar). |
| `pendaftaran` | Pengajuan lapak oleh Tenant (nama usaha, jenis usaha, dokumen pendukung, status `MENUNGGU/DITERIMA/DITOLAK/DIBATALKAN`, catatan admin). |
| `pembayaran` | Tagihan pembayaran satu pendaftaran (jumlah, kode QRIS, bukti bayar, tanggal bayar, status `BELUM_BAYAR/MENUNGGU_VERIFIKASI/LUNAS/DITOLAK`, admin verifikator). |
| `produk` | Produk usaha Tenant pada pendaftarannya (nama, kategori, harga, stok, gambar). |
| `dokumen` | Dokumen PDF gabungan bukti pembayaran & surat izin berjualan (nomor unik `BZR/<tahun>/BSI/<id 6 digit>`, hash konten SHA-256, jenis `ASLI/TERBIT_ULANG`). |
| `qris` | Gambar QRIS aktif yang diunggah Admin untuk pembayaran. |

### Relasi kunci

- `users` → `refresh_tokens` : satu pengguna memiliki banyak sesi login.
- `users` → `pendaftaran` : satu Tenant mengajukan banyak pendaftaran.
- `events` → `lapak` : satu event memiliki banyak lapak.
- `events` → `pendaftaran` : satu event menerima banyak pendaftaran.
- `lapak` → `pendaftaran` : satu lapak dapat dipesan (satu pendaftaran mengacu satu lapak).
- `pendaftaran` → `pembayaran` : **satu pendaftaran menghasilkan satu tagihan** (relasi one-to-one).
- `pendaftaran` → `produk` : satu pendaftaran menawarkan banyak produk.
- `pembayaran` → `dokumen` : **satu pembayaran menerbitkan satu dokumen** (one-to-one).
- `users` → `pembayaran` (via `verified_by`) : Admin memverifikasi banyak pembayaran.
- `users` → `qris` (via `updated_by`) : Admin mengunggah/mengubah QRIS.

### Alur bisnis utama (hubungan antartabel)

1. **Admin** membuat `events` dan `lapak` di dalamnya.
2. **Tenant** mengajukan `pendaftaran` untuk lapak yang tersedia → status lapak menjadi `DIPESAN`.
3. **Admin** memverifikasi pendaftaran (`DITERIMA`) → otomatis dibuat baris `pembayaran` berstatus `BELUM_BAYAR`.
4. **Tenant** mengunggah bukti bayar → status `MENUNGGU_VERIFIKASI`.
5. **Admin** memverifikasi pembayaran (`LUNAS`) → status lapak menjadi `DIBAYAR`.
6. **Tenant** menerbitkan `dokumen` PDF (bukti pembayaran + surat izin) dengan nomor unik.
7. **Tenant** dapat menambah `produk` yang dijual selama pendaftarannya aktif.

---

## 2. Use Case Diagram

![Use Case BazarSlot](usecase.png)

Use Case menggambarkan **3 aktor** yang berinteraksi dengan sistem BazarSlot API dan fitur yang bisa diakses masing-masing.

### Aktor

| Aktor | Deskripsi |
| --- | --- |
| **Pengunjung / Publik** | Belum login; hanya bisa registrasi, login, cek health API, dan melihat dokumentasi. |
| **Tenant** | Pengguna terdaftar (role `TENANT`) yang mendaftarkan lapak usaha. |
| **Admin** | Pengelola sistem (role `ADMIN`) yang mengelola event, lapak, pengguna, verifikasi, dan laporan. |

### Kelompok fitur

**a. Autentikasi (semua aktor)**
- Registrasi akun Tenant, Login (Access + Refresh Token), Refresh / Logout.
- Lihat & ubah profil sendiri.

**b. Tanpa Login (Pengunjung)**
- Cek kesehatan API `/v1/health`.
- Melihat Swagger UI & OpenAPI.

**c. Fitur Tenant**
- Melihat & mencari event `PUBLISHED`.
- Melihat daftar lapak & peta per blok.
- Mengajukan pendaftaran lapak + dokumen pendukung.
- Mengubah / membatalkan pendaftaran selama status `MENUNGGU`.
- Melihat & mengunggah bukti pembayaran, melihat QRIS, mengunduh bukti.
- Mengelola produk usaha.
- Menerbitkan, mengunduh, dan menerbitkan ulang dokumen.
- Melihat dashboard Tenant.

**d. Fitur Admin**
- Mengelola pengguna (ubah role/status, nonaktifkan).
- Mengelola event & status (`DRAFT`, `PUBLISHED`, `CLOSED`).
- Mengelola lapak & status.
- Memverifikasi pendaftaran (`DITERIMA` / `DITOLAK`).
- Mengelola tagihan & memverifikasi pembayaran (`LUNAS` / `DITOLAK`).
- Mengelola gambar QRIS aktif.
- Mengunduh dokumen, bukti, & dokumen pendukung.
- Melihat dashboard Admin.
- Mencetak laporan pendaftaran format JSON/PDF.

### Ringkasan alur

```text
Pengunjung → registrasi/login → Tenant mengajukan pendaftaran lapak
Admin → verifikasi pendaftaran → tagihan otomatis
Tenant → unggah bukti bayar → Admin verifikasi LUNAS → lapak DIBAYAR
Tenant → terbitkan dokumen izin → selesai
```
