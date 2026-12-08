const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { createApp } = require('./app');
const { connectDb } = require('./db');
const { config, assertProductionConfig } = require('./config');
const { logger } = require('./logger');
const { notificationService } = require('./services/notificationService');
const { tokenFrom } = require('./middleware/auth');

function attachSocket(server) {
  const io = new Server(server, {
    cors: { origin: config.clientOrigin, credentials: true },
  });
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token
      ? socket.handshake.auth.token
      : tokenFrom({ headers: socket.handshake.headers, cookies: {} });
    if (!token) {
      next(new Error('unauthorized'));
      return;
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      socket.userId = payload.sub;
      next();
    } catch (_error) {
      next(new Error('unauthorized'));
    }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
  });
  notificationService.attachIo(io);
  return io;
}

async function start() {
  assertProductionConfig();
  await connectDb(config.mongoUri);
  const app = createApp();
  const server = http.createServer(app);
  attachSocket(server);
  server.listen(config.port, () => {
    logger.info(`lumen API listening on port ${config.port}.`);
  });

  function shutdown() {
    server.close(() => process.exit(0));
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('unhandledRejection', (error) => {
    logger.error('Unhandled rejection', { message: error && error.message ? error.message : String(error) });
  });
}

if (require.main === module) {
  start().catch((error) => {
    logger.error('The server could not start.', { message: error.message });
    process.exit(1);
  });
}

module.exports = { start, attachSocket };
