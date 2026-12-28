const express = require('express');
const ctrl = require('../controllers/dashboardController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/summary', requireAuth, ctrl.summary);

router.use(createMethodGuard(router));

module.exports = router;
