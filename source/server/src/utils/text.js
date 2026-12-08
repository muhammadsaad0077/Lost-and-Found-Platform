const { AppError } = require('./AppError');

function cleanText(value, { max = 500, min = 0, label = 'This field', allowEmpty = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (allowEmpty) return '';
    throw new AppError(`${label} is required.`, 422);
  }
  if (typeof value !== 'string') {
    throw new AppError(`${label} must be text.`, 422);
  }
  const stripped = value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!stripped && !allowEmpty) {
    throw new AppError(`${label} cannot be empty.`, 422);
  }
  if (stripped.length < min) {
    throw new AppError(`${label} needs at least ${min} characters.`, 422);
  }
  if (stripped.length > max) {
    throw new AppError(`${label} must stay under ${max} characters.`, 422);
  }
  return stripped;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { cleanText, escapeRegex };
