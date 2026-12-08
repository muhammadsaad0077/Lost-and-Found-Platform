const express = require('express');
const { CATEGORIES } = require('../constants');
const { config } = require('../config');
const { publicStats } = require('../services/itemService');
const { cloudinaryConfigured } = require('../services/imageStore');
const mongoose = require('mongoose');

const router = express.Router();

router.get('/health', (_req, res) => {
  const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.status(db === 'up' ? 200 : 503).json({
    ok: db === 'up',
    db,
    geminiConfigured: Boolean(config.geminiApiKey),
    cloudinaryConfigured: cloudinaryConfigured(),
    emailConfigured: Boolean(process.env.SMTP_HOST),
  });
});

router.get('/categories', (_req, res) => {
  res.json({ categories: CATEGORIES });
});

router.get('/stats', async (_req, res, next) => {
  try {
    res.json(await publicStats());
  } catch (error) {
    next(error);
  }
});

module.exports = router;
