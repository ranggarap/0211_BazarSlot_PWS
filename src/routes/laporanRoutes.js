const express = require('express');
const ctrl = require('../controllers/laporanController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/pendaftaran', requireAuth, ctrl.laporanPendaftaran);

router.use(createMethodGuard(router));

module.exports = router;
