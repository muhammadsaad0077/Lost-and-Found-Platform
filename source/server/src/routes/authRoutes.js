const express = require('express');
const rateLimit = require('express-rate-limit');
const auth = require('../controllers/authController');
const { requireUser } = require('../middleware/auth');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { message: 'Too many attempts. Wait a few minutes and try again.' },
});

router.post('/register', authLimiter, auth.register);
router.post('/login', authLimiter, auth.login);
router.post('/logout', auth.logout);
router.get('/me', requireUser, auth.me);
router.put('/profile', requireUser, auth.updateProfile);
router.put('/password', requireUser, auth.changePassword);

module.exports = router;
