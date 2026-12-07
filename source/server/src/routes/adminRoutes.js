const express = require('express');
const admin = require('../controllers/adminController');
const { requireUser, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireUser, requireAdmin);
router.get('/stats', admin.stats);
router.get('/reviews', admin.pending);
router.post('/reviews/:id/approve', admin.approve);
router.post('/reviews/:id/reject', admin.reject);
router.post('/matches', admin.manual);
router.post('/items/:id/rematch', admin.rematch);
router.get('/users', admin.users);
router.patch('/users/:id', admin.updateUser);
router.get('/audit', admin.audit);

module.exports = router;
