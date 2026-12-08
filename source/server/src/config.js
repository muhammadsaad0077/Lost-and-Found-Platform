require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/lumen',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  jwtExpiresIn: '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'lumen/items',
  },
  maxComparisons: Number(process.env.MAX_COMPARISONS || 30),
  uploadsDir: process.env.UPLOADS_DIR || '',
};

function assertProductionConfig() {
  if (config.env !== 'production') return;
  if (!process.env.JWT_SECRET || config.jwtSecret === 'dev-only-change-me') {
    throw new Error('JWT_SECRET must be set to a long random value before production starts.');
  }
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI must be set before production starts.');
  }
}

module.exports = { config, assertProductionConfig };
