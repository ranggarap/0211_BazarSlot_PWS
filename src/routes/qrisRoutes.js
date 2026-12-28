const express = require('express');
const ctrl = require('../controllers/qrisController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.getQris);
router.post('/', requireAuth, ctrl.uploadQris);

router.use(createMethodGuard(router));

module.exports = router;
