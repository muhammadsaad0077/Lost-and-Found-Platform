const { logger } = require('../logger');

function notFound(_req, res) {
  res.status(404).json({ message: 'That page or route does not exist.' });
}

function errorHandler(err, req, res, _next) {
  if (err.name === 'ValidationError') {
    const errors = {};
    for (const [key, value] of Object.entries(err.errors || {})) errors[key] = value.message;
    return res.status(422).json({ message: 'Please check the highlighted fields.', errors });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value';
    return res.status(409).json({ message: `That ${field} is already in use.` });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'That link does not point to a valid record.' });
  }
  const status = err.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  if (status >= 500) {
    logger.error('Unhandled failure', { message: err.message, path: req.originalUrl, requestId: req.id, stack: err.stack });
  }
  const body = {
    message: status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Something went wrong on our side. Please try again.'
      : err.message || 'Something went wrong.',
  };
  if (err.errors) body.errors = err.errors;
  if (req.id) body.requestId = req.id;
  return res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
