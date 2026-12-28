const express = require('express');
const ctrl = require('../controllers/pembayaranController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listPembayaran);
router.post('/', requireAuth, ctrl.createPembayaran);
router.get('/:id/qris', requireAuth, ctrl.getQrisPembayaran);
router.get('/:id/bukti', requireAuth, ctrl.downloadBukti);
router.post('/:id/bukti', requireAuth, ctrl.uploadBukti);
router.patch('/:id/verifikasi', requireAuth, ctrl.verifikasiPembayaran);
router.get('/:id', requireAuth, ctrl.getPembayaran);
router.delete('/:id', requireAuth, ctrl.deletePembayaran);

router.use(createMethodGuard(router));

module.exports = router;
