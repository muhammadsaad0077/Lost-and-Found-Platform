const express = require('express');
const notes = require('../controllers/notificationController');
const { requireUser } = require('../middleware/auth');

const router = express.Router();

router.use(requireUser);
router.get('/', notes.list);
router.post('/read-all', notes.markAllRead);
router.post('/:id/read', notes.markRead);

module.exports = router;
