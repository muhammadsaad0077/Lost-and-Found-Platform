const express = require('express');
const items = require('../controllers/itemController');
const { requireUser, optionalUser } = require('../middleware/auth');
const { uploadItemPhotos } = require('../middleware/upload');

const router = express.Router();

router.get('/', optionalUser, items.list);
router.get('/mine', requireUser, items.mine);
router.get('/:id', optionalUser, items.detail);
router.post('/', requireUser, uploadItemPhotos, items.create);
router.put('/:id', requireUser, uploadItemPhotos, items.update);
router.delete('/:id', requireUser, items.remove);
router.post('/:id/close', requireUser, items.close);
router.post('/:id/returned', requireUser, items.returned);

module.exports = router;
