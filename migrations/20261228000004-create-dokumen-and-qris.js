'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('dokumen', {
      id_dokumen: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_pembayaran: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: 'pembayaran', key: 'id_pembayaran' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      jenis: { type: Sequelize.STRING(15), allowNull: false, defaultValue: 'ASLI' },
      nomor_dokumen: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      tgl_terbit: { type: Sequelize.DATEONLY, allowNull: false },
      file_path: { type: Sequelize.STRING(255), allowNull: false },
      konten_hash: { type: Sequelize.CHAR(64), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE dokumen ADD CONSTRAINT chk_dokumen_jenis CHECK (jenis IN ('ASLI', 'TERBIT_ULANG'))"
    );
    await queryInterface.addIndex('dokumen', ['id_pembayaran'], { name: 'idx_dokumen_pembayaran' });

    await queryInterface.createTable('qris', {
      id_qris: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      kode_qris: { type: Sequelize.STRING(100), allowNull: false },
      gambar: { type: Sequelize.STRING(255), allowNull: false },
      aktif: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 1 },
      updated_by: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'users', key: 'id_user' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE qris ADD CONSTRAINT chk_qris_aktif CHECK (aktif IN (0, 1))'
    );
    await queryInterface.addIndex('qris', ['aktif'], { name: 'idx_qris_aktif' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('qris');
    await queryInterface.dropTable('dokumen');
  },
};
