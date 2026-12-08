const fs = require('fs');
const path = require('path');
const winston = require('winston');

const logDir = path.join(__dirname, '..', 'logs');
if (process.env.NODE_ENV !== 'test') {
  fs.mkdirSync(logDir, { recursive: true });
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({ silent: process.env.NODE_ENV === 'test' }),
  ],
});

if (process.env.NODE_ENV !== 'test') {
  logger.add(new winston.transports.File({ filename: path.join(logDir, 'app.log'), maxsize: 1_000_000, maxFiles: 3 }));
}

module.exports = { logger };
