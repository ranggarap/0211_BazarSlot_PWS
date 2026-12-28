/**
 * Reset database lokal: kosongkan schema public lalu jalankan seluruh migrasi
 * dan seeder. Hanya untuk pengembangan/pengujian — JANGAN dipakai di production
 * (akan menghapus seluruh data).
 *
 * Pemakaian:  npm run db:reset
 */
const { execSync } = require('child_process');
const path = require('path');

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.FORCE_RESET !== '1') {
    console.error('Menolak reset database saat NODE_ENV=production. Set FORCE_RESET=1 bila benar-benar yakin.');
    process.exit(1);
  }

  const db = require('../models');
  const sequelize = db.sequelize;

  console.log('Mengosongkan schema public...');
  await sequelize.query('DROP SCHEMA IF EXISTS public CASCADE');
  await sequelize.query('CREATE SCHEMA public');
  await sequelize.close();

  const cwd = path.resolve(__dirname, '..');
  const cli = path.join(cwd, 'node_modules', 'sequelize-cli', 'lib', 'sequelize');

  console.log('Menjalankan migrasi...');
  execSync(`"${process.execPath}" "${cli}" db:migrate`, { cwd, stdio: 'inherit', env: process.env });

  console.log('Menjalankan seeder...');
  execSync(`"${process.execPath}" "${cli}" db:seed:all`, { cwd, stdio: 'inherit', env: process.env });

  console.log('Database berhasil di-reset (migrasi + seed).');
}

main().catch((error) => {
  console.error('Reset database gagal:', error.message);
  process.exit(1);
});
