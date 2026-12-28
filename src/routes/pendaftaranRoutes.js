const express = require('express');
const ctrl = require('../controllers/pendaftaranController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listPendaftaran);
router.post('/', requireAuth, ctrl.createPendaftaran);
router.get('/:id/dokumen', requireAuth, ctrl.downloadDokumenPendaftaran);
router.patch('/:id/verifikasi', requireAuth, ctrl.verifikasiPendaftaran);
router.get('/:id', requireAuth, ctrl.getPendaftaran);
router.put('/:id', requireAuth, ctrl.updatePendaftaran);
router.delete('/:id', requireAuth, ctrl.deletePendaftaran);

router.use(createMethodGuard(router));

module.exports = router;
