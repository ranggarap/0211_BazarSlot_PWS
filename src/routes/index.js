const express = require('express');
const { health } = require('../controllers/metaController');
const ApiError = require('../utils/ApiError');

const router = express.Router();

router.get('/health', health);
// Paritas require_method(['GET']): metode lain pada /v1/health ditolak 405.
router.all('/health', (req, res, next) => {
  res.set('Allow', 'GET');
  return next(new ApiError(405, `Metode ${req.method} tidak didukung pada endpoint ini.`));
});

// Setiap modul memiliki router sendiri (Routes) yang sudah dilengkapi
// pemeriksaan metode 405. Daftar mount diekspor agar dapat diuji terhadap OpenAPI.
const mounts = [
  ['/auth', require('./authRoutes')],
  ['/users', require('./userRoutes')],
  ['/events', require('./eventRoutes')],
  ['/lapak', require('./lapakRoutes')],
  ['/pendaftaran', require('./pendaftaranRoutes')],
  ['/pembayaran', require('./pembayaranRoutes')],
  ['/qris', require('./qrisRoutes')],
  ['/produk', require('./produkRoutes')],
  ['/dokumen', require('./dokumenRoutes')],
  ['/dashboard', require('./dashboardRoutes')],
  ['/laporan', require('./laporanRoutes')],
];

for (const [prefix, subRouter] of mounts) {
  router.use(prefix, subRouter);
}

module.exports = router;
module.exports.mounts = mounts;
