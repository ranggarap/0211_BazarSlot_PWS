'use strict';

const bcrypt = require('bcryptjs');

/**
 * Data awal BazarSlot (setara sql/seed.sql versi PHP):
 * - Akun demo: admin@bazarslot.id / Admin#12345 dan tenant@bazarslot.id / Tenant#12345
 * - 2 event (1 PUBLISHED, 1 DRAFT) dan 15 lapak (A01-A05, B01-B05, C01-C05)
 */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();

    await queryInterface.bulkInsert('users', [
      {
        nama: 'Admin BazarSlot',
        email: 'admin@bazarslot.id',
        password_hash: bcrypt.hashSync('Admin#12345', 10),
        role: 'ADMIN',
        no_hp: '081200000001',
        nama_usaha: null,
        status_aktif: 1,
        created_at: now,
        updated_at: now,
      },
      {
        nama: 'Tenant Bazar',
        email: 'tenant@bazarslot.id',
        password_hash: bcrypt.hashSync('Tenant#12345', 10),
        role: 'TENANT',
        no_hp: '081200000002',
        nama_usaha: 'Dapur Bazar',
        status_aktif: 1,
        created_at: now,
        updated_at: now,
      },
    ]);

    await queryInterface.bulkInsert('events', [
      {
        nama_event: 'Bazar UMKM Kampus 2026',
        deskripsi: 'Bazar produk UMKM mahasiswa dan warga sekitar kampus.',
        tgl_mulai: '2026-12-10',
        tgl_selesai: '2026-12-12',
        lokasi: 'Gedung A Universitas Muhammadiyah Yogyakarta',
        kuota: 40,
        biaya_sewa: 150000,
        status: 'PUBLISHED',
        created_at: now,
        updated_at: now,
      },
      {
        nama_event: 'Pasar Kreatif Mahasiswa',
        deskripsi: 'Pasar kreatif untuk produk kerajinan dan kuliner mahasiswa.',
        tgl_mulai: '2027-01-15',
        tgl_selesai: '2027-01-17',
        lokasi: 'Lapangan B Universitas Muhammadiyah Yogyakarta',
        kuota: 30,
        biaya_sewa: 100000,
        status: 'DRAFT',
        created_at: now,
        updated_at: now,
      },
    ]);

    const lapak = [
      ['A01', 'A', '3x3 m', 150000, 'Meja, kursi, listrik'],
      ['A02', 'A', '3x3 m', 150000, 'Meja, kursi, listrik'],
      ['A03', 'A', '3x3 m', 150000, 'Meja, kursi, listrik'],
      ['A04', 'A', '3x3 m', 150000, 'Meja, kursi, listrik'],
      ['A05', 'A', '3x3 m', 150000, 'Meja, kursi, listrik'],
      ['B01', 'B', '2x3 m', 150000, 'Meja, kursi'],
      ['B02', 'B', '2x3 m', 150000, 'Meja, kursi'],
      ['B03', 'B', '2x3 m', 150000, 'Meja, kursi'],
      ['B04', 'B', '2x3 m', 150000, 'Meja, kursi'],
      ['B05', 'B', '2x3 m', 150000, 'Meja, kursi'],
      ['C01', 'C', '3x3 m', 100000, 'Tenda, meja, kursi'],
      ['C02', 'C', '3x3 m', 100000, 'Tenda, meja, kursi'],
      ['C03', 'C', '3x3 m', 100000, 'Tenda, meja, kursi'],
      ['C04', 'C', '3x3 m', 100000, 'Tenda, meja, kursi'],
      ['C05', 'C', '3x3 m', 100000, 'Tenda, meja, kursi'],
    ].map(([kode, blok, ukuran, biaya, fasilitas], index) => ({
      id_event: index < 10 ? 1 : 2,
      kode_lapak: kode,
      blok,
      ukuran,
      biaya_sewa: biaya,
      fasilitas,
      status: 'TERSEDIA',
      created_at: now,
      updated_at: now,
    }));

    await queryInterface.bulkInsert('lapak', lapak);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('lapak', null, {});
    await queryInterface.bulkDelete('events', null, {});
    await queryInterface.bulkDelete('users', null, {});
  },
};
