const express = require('express');
const ctrl = require('../controllers/lapakController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/peta', requireAuth, ctrl.petaLapak);
router.get('/', requireAuth, ctrl.listLapak);
router.post('/', requireAuth, ctrl.createLapak);
router.patch('/:id/status', requireAuth, ctrl.updateLapakStatus);
router.get('/:id', requireAuth, ctrl.getLapak);
router.put('/:id', requireAuth, ctrl.updateLapak);
router.delete('/:id', requireAuth, ctrl.deleteLapak);

router.use(createMethodGuard(router));

module.exports = router;
