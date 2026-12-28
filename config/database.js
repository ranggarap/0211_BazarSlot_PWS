const db = require('../models');

let ready = false;
let pending = null;

/**
 * Membuka koneksi database sekali saja (lazy) dan menyimpan hasilnya.
 * Aman untuk serverless: tidak memanggil sync({ alter: true }) saat request;
 * perubahan skema dikelola lewat migrasi sequelize-cli.
 */
async function connectDatabase() {
  if (ready) return;
  if (!pending) {
    pending = (async () => {
      await db.sequelize.authenticate();
      console.log('Database connected successfully');
      ready = true;
    })().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

function resetDatabaseState() {
  ready = false;
  pending = null;
}

module.exports = { connectDatabase, resetDatabaseState };
