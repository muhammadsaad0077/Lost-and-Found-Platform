const { AppError } = require('../utils/AppError');
const { logger } = require('../logger');

async function deliverEmail({ to, subject, text }) {
  if (!to || typeof to !== 'string' || !to.includes('@')) {
    throw new AppError('Email needs a real recipient.', 422);
  }
  if (!subject || !text) {
    throw new AppError('Email needs a subject and a body.', 422);
  }
  if (!process.env.SMTP_HOST) {
    return { sent: false, reason: 'not_configured' };
  }
  let nodemailer;
  try {
    nodemailer = require('nodemailer');
  } catch (error) {
    logger.error('The email package is not installed.', { message: error.message });
    return { sent: false, reason: 'missing_package' };
  }
  try {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
        : undefined,
    });
    await transport.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
    });
    return { sent: true };
  } catch (error) {
    logger.error('Email delivery failed. The in-app notice is still saved.', { message: error.message });
    return { sent: false, reason: 'send_failed' };
  }
}

module.exports = { deliverEmail };
