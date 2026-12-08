const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { config } = require('../config');
const { AppError } = require('../utils/AppError');
const { logger } = require('../logger');

const uploadsRoot = config.uploadsDir || path.join(__dirname, '..', '..', 'uploads');

function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

function sniff(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return '.png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

function assertImageFile(file) {
  if (!file || !file.buffer) throw new AppError('One of the photos could not be read.', 422);
  if (file.size > 5 * 1024 * 1024) throw new AppError('Each photo must be 5 MB or smaller.', 422);
  const ext = sniff(file.buffer);
  if (!ext) throw new AppError('Photos must be JPEG, PNG, or WebP files.', 422);
  return ext;
}

function cloudinaryClient() {
  const cloudinary = require('cloudinary').v2;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  return cloudinary;
}

async function saveLocal(file, ext) {
  fs.mkdirSync(uploadsRoot, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  await fs.promises.writeFile(path.join(uploadsRoot, filename), file.buffer);
  return { url: `/uploads/${filename}`, publicId: filename, storage: 'local' };
}

async function saveCloudinary(file) {
  const cloudinary = require('cloudinary').v2;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  const uploaded = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: config.cloudinary.folder,
        resource_type: 'image',
        transformation: [{ width: 1600, crop: 'limit', quality: 'auto', fetch_format: 'jpg' }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(file.buffer);
  });
  return { url: uploaded.secure_url, publicId: uploaded.public_id, storage: 'cloudinary' };
}

async function saveAll(files) {
  const list = Array.isArray(files) ? files : [];
  if (list.length > 3) throw new AppError('Please attach at most 3 photos.', 422);
  const saved = [];
  for (const file of list) {
    const ext = assertImageFile(file);
    if (cloudinaryConfigured()) {
      try {
        saved.push(await saveCloudinary(file));
        continue;
      } catch (error) {
        logger.error('Cloudinary rejected a photo. Saving it on this server instead.', { message: error.message });
      }
    }
    saved.push(await saveLocal(file, ext));
  }
  return saved;
}

async function removeImages(images) {
  const list = Array.isArray(images) ? images : [];
  for (const image of list) {
    try {
      if (image.storage === 'cloudinary' && image.publicId && cloudinaryConfigured()) {
        await cloudinaryClient().uploader.destroy(image.publicId);
      } else if (image.storage === 'local' && image.publicId) {
        const target = path.join(uploadsRoot, path.basename(image.publicId));
        await fs.promises.unlink(target).catch(() => {});
      }
    } catch (error) {
      logger.warn('A stored photo could not be deleted.', { message: error.message });
    }
  }
}

module.exports = { saveAll, removeImages, sniff, uploadsRoot, cloudinaryConfigured };
