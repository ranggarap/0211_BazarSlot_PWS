'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('pendaftaran', {
      id_pendaftaran: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_user: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id_user' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      id_event: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'events', key: 'id_event' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      id_lapak: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'lapak', key: 'id_lapak' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      nama_usaha: { type: Sequelize.STRING(150), allowNull: false },
      jenis_usaha: { type: Sequelize.STRING(100), allowNull: false },
      deskripsi: { type: Sequelize.TEXT, allowNull: true },
      dokumen: { type: Sequelize.STRING(255), allowNull: true },
      status: { type: Sequelize.STRING(15), allowNull: false, defaultValue: 'MENUNGGU' },
      catatan_admin: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE pendaftaran ADD CONSTRAINT chk_pendaftaran_status CHECK (status IN ('MENUNGGU', 'DITERIMA', 'DITOLAK', 'DIBATALKAN'))"
    );
    await queryInterface.addIndex('pendaftaran', ['id_user'], { name: 'idx_pendaftaran_user' });
    await queryInterface.addIndex('pendaftaran', ['id_event'], { name: 'idx_pendaftaran_event' });
    await queryInterface.addIndex('pendaftaran', ['status'], { name: 'idx_pendaftaran_status' });

    await queryInterface.createTable('pembayaran', {
      id_pembayaran: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_pendaftaran: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: 'pendaftaran', key: 'id_pendaftaran' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      jumlah: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0 },
      kode_qris: { type: Sequelize.STRING(255), allowNull: true },
      bukti_bayar: { type: Sequelize.STRING(255), allowNull: true },
      tgl_bayar: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.STRING(25), allowNull: false, defaultValue: 'BELUM_BAYAR' },
      verified_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id_user' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      verified_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE pembayaran ADD CONSTRAINT chk_pembayaran_status CHECK (status IN ('BELUM_BAYAR', 'MENUNGGU_VERIFIKASI', 'LUNAS', 'DITOLAK'))"
    );
    await queryInterface.addIndex('pembayaran', ['status'], { name: 'idx_pembayaran_status' });

    await queryInterface.createTable('produk', {
      id_produk: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_pendaftaran: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'pendaftaran', key: 'id_pendaftaran' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      nama_produk: { type: Sequelize.STRING(150), allowNull: false },
      kategori: { type: Sequelize.STRING(60), allowNull: true },
      deskripsi: { type: Sequelize.TEXT, allowNull: true },
      harga: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0 },
      stok: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      gambar: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('produk', ['id_pendaftaran'], { name: 'idx_produk_pendaftaran' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('produk');
    await queryInterface.dropTable('pembayaran');
    await queryInterface.dropTable('pendaftaran');
  },
};
