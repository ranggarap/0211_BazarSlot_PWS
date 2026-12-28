'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('events', {
      id_event: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      nama_event: { type: Sequelize.STRING(150), allowNull: false },
      deskripsi: { type: Sequelize.TEXT, allowNull: true },
      tgl_mulai: { type: Sequelize.DATEONLY, allowNull: false },
      tgl_selesai: { type: Sequelize.DATEONLY, allowNull: false },
      lokasi: { type: Sequelize.STRING(200), allowNull: false },
      kuota: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      biaya_sewa: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0 },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'DRAFT' },
      banner: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE events ADD CONSTRAINT chk_events_status CHECK (status IN ('DRAFT', 'PUBLISHED', 'CLOSED'))"
    );
    await queryInterface.addIndex('events', ['status'], { name: 'idx_events_status' });
    await queryInterface.addIndex('events', ['tgl_mulai'], { name: 'idx_events_tanggal' });

    await queryInterface.createTable('lapak', {
      id_lapak: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_event: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'events', key: 'id_event' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      kode_lapak: { type: Sequelize.STRING(20), allowNull: false },
      blok: { type: Sequelize.STRING(10), allowNull: true },
      ukuran: { type: Sequelize.STRING(30), allowNull: true },
      biaya_sewa: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0 },
      fasilitas: { type: Sequelize.STRING(255), allowNull: true },
      status: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'TERSEDIA' },
      gambar: { type: Sequelize.STRING(255), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE lapak ADD CONSTRAINT chk_lapak_status CHECK (status IN ('TERSEDIA', 'DIPESAN', 'DIBAYAR', 'NONAKTIF'))"
    );
    await queryInterface.addIndex('lapak', ['id_event', 'kode_lapak'], {
      name: 'uq_lapak_event_kode',
      unique: true,
    });
    await queryInterface.addIndex('lapak', ['status'], { name: 'idx_lapak_status' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('lapak');
    await queryInterface.dropTable('events');
  },
};
