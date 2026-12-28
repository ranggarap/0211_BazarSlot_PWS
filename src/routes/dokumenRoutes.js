const express = require('express');
const ctrl = require('../controllers/dokumenController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listDokumen);
router.post('/generate', requireAuth, ctrl.generateDokumen);
router.get('/:id/pdf', requireAuth, ctrl.downloadPdfDokumen);
router.post('/:id/berkas', requireAuth, ctrl.uploadBerkasDokumen);
router.get('/:id', requireAuth, ctrl.listOrDetailDokumen);
router.put('/:id', requireAuth, ctrl.reissueDokumen);
router.delete('/:id', requireAuth, ctrl.deleteDokumen);

router.use(createMethodGuard(router));

module.exports = router;
