'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('users', {
      id_user: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      nama: { type: Sequelize.STRING(100), allowNull: false },
      email: { type: Sequelize.STRING(150), allowNull: false, unique: true },
      password_hash: { type: Sequelize.STRING(255), allowNull: false },
      role: { type: Sequelize.STRING(10), allowNull: false, defaultValue: 'TENANT' },
      no_hp: { type: Sequelize.STRING(20), allowNull: true },
      nama_usaha: { type: Sequelize.STRING(150), allowNull: true },
      status_aktif: { type: Sequelize.SMALLINT, allowNull: false, defaultValue: 1 },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.sequelize.query(
      "ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'TENANT'))"
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE users ADD CONSTRAINT chk_users_status CHECK (status_aktif IN (0, 1))'
    );
    await queryInterface.addIndex('users', ['role'], { name: 'idx_users_role' });

    await queryInterface.createTable('refresh_tokens', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      id_user: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id_user' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      revoked_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('refresh_tokens', ['id_user'], { name: 'idx_refresh_user' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('refresh_tokens');
    await queryInterface.dropTable('users');
  },
};
