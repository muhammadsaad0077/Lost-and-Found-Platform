const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { config } = require('../config');
const { AppError } = require('../utils/AppError');

function readCookie(header, name) {
  const parts = String(header || '').split(';');
  for (const part of parts) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function tokenFrom(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies.token) return req.cookies.token;
  return readCookie(req.headers.cookie, 'token');
}

async function optionalUser(req, _res, next) {
  const token = tokenFrom(req);
  if (!token) {
    next();
    return;
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.sub);
    if (user && user.active) req.user = user;
  } catch (_error) {
    // A bad cookie should not block a public page.
  }
  next();
}
async function requireUser(req, _res, next) {
  try {
    const token = tokenFrom(req);
    if (!token) throw new AppError('Sign in to continue.', 401);
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch (_error) {
      throw new AppError('Your session has ended. Sign in again.', 401);
    }
    const user = await User.findById(payload.sub);
    if (!user || !user.active) throw new AppError('This account is not available.', 401);
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    next(new AppError('That page is for moderators.', 403));
    return;
  }
  next();
}

module.exports = { requireUser, requireAdmin, optionalUser, tokenFrom };
