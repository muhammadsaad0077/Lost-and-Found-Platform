const multer = require('multer');
const { AppError } = require('../utils/AppError');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter(_req, file, cb) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(new AppError('Photos must be JPEG, PNG, or WebP files.', 422));
      return;
    }
    cb(null, true);
  },
});

const itemPhotos = upload.array('images', 3);

function uploadItemPhotos(req, res, next) {
  itemPhotos(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof AppError) {
      next(error);
      return;
    }
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(new AppError('Each photo must be 5 MB or smaller.', 422));
      return;
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      next(new AppError('Please attach at most 3 photos.', 422));
      return;
    }
    next(new AppError('The photos could not be uploaded.', 400));
  });
}

module.exports = { uploadItemPhotos };
