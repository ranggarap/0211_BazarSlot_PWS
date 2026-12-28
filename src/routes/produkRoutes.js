const express = require('express');
const ctrl = require('../controllers/produkController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listProduk);
router.post('/', requireAuth, ctrl.createProduk);
router.get('/:id', requireAuth, ctrl.listOrDetailProduk);
router.put('/:id', requireAuth, ctrl.updateProduk);
router.delete('/:id', requireAuth, ctrl.deleteProduk);

router.use(createMethodGuard(router));

module.exports = router;
