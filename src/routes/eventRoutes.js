const express = require('express');
const ctrl = require('../controllers/eventController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listEvents);
router.post('/', requireAuth, ctrl.createEvent);
router.get('/:id/lapak', requireAuth, ctrl.getEventLapak);
router.patch('/:id/status', requireAuth, ctrl.updateEventStatus);
router.get('/:id', requireAuth, ctrl.getEvent);
router.put('/:id', requireAuth, ctrl.updateEvent);
router.delete('/:id', requireAuth, ctrl.deleteEvent);

router.use(createMethodGuard(router));

module.exports = router;
