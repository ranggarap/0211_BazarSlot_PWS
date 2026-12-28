const express = require('express');
const ctrl = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { createMethodGuard } = require('../middleware/methodGuard');

const router = express.Router();

router.get('/', requireAuth, ctrl.listUsers);
router.patch('/:id', requireAuth, ctrl.updateUser);
router.delete('/:id', requireAuth, ctrl.deactivateUser);

router.use(createMethodGuard(router));

module.exports = router;
