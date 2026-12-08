const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const { config } = require('./config');
const { logger } = require('./logger');
const { uploadsRoot } = require('./services/imageStore');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { createDefaultMatchingService } = require('./services/matching/MatchingService');

function sanitize(value) {
  if (!value || typeof value !== 'object') return;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) delete value[key];
    else sanitize(value[key]);
  }
}

function createApp(deps = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.set('matchingService', deps.matchingService || createDefaultMatchingService());

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use((req, _res, next) => {
    sanitize(req.body);
    sanitize(req.params);
    sanitize(req.query);
    next();
  });
  app.use((req, res, next) => {
    req.id = crypto.randomBytes(4).toString('hex');
    res.setHeader('X-Request-Id', req.id);
    const started = Date.now();
    res.on('finish', () => {
      logger.info('request', {
        id: req.id,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        ms: Date.now() - started,
      });
    });
    next();
  });

  app.use('/uploads', express.static(uploadsRoot, { index: false }));
  app.use('/api', require('./routes/metaRoutes'));
  app.use('/api/auth', require('./routes/authRoutes'));
  app.use('/api/items', require('./routes/itemRoutes'));
  app.use('/api/notifications', require('./routes/notificationRoutes'));
  app.use('/api/admin', require('./routes/adminRoutes'));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
