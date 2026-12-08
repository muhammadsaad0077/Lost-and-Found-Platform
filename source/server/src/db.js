const mongoose = require('mongoose');
const { logger } = require('./logger');

async function connectDb(uri) {
  if (!uri || typeof uri !== 'string') {
    throw new Error('A MongoDB connection string is required.');
  }
  mongoose.set('strictQuery', true);
  let lastError;
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    try {
      await mongoose.connect(uri);
      logger.info('Connected to MongoDB.');
      return mongoose.connection;
    } catch (error) {
      lastError = error;
      logger.warn('MongoDB is not ready yet. Retrying.', { attempt, message: error.message });
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  throw lastError;
}

module.exports = { connectDb };
