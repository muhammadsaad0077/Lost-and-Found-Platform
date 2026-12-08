const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('../utils/AppError');
const { cleanText } = require('../utils/text');
const { config } = require('../config');
const { recordAudit } = require('./auditService');

function assertPassword(password) {
  const value = String(password || '');
  if (value.length < 8 || value.length > 72) {
    throw new AppError('Use a password between 8 and 72 characters.', 422);
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value)) {
    throw new AppError('Use at least one uppercase letter, one lowercase letter, and one digit.', 422);
  }
  return value;
}

function assertEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 120) {
    throw new AppError('Enter a valid email address.', 422);
  }
  return value;
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
  };
}

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

async function register({ name, email, password, phone }) {
  const cleanName = cleanText(name, { min: 2, max: 80, label: 'Name' });
  const cleanEmail = assertEmail(email);
  const cleanPassword = assertPassword(password);
  const cleanPhone = cleanText(phone || '', { max: 24, label: 'Phone', allowEmpty: true });
  const existing = await User.findOne({ email: cleanEmail });
  if (existing) throw new AppError('That email is already registered. Try signing in.', 409);
  const passwordHash = await bcrypt.hash(cleanPassword, 10);
  const user = await User.create({
    name: cleanName,
    email: cleanEmail,
    passwordHash,
    phone: cleanPhone,
    role: 'user',
    active: true,
  });
  await recordAudit({ actor: user._id, action: 'register', entityType: 'user', entityId: String(user._id) });
  return { user: publicUser(user), token: signToken(user) };
}

async function login({ email, password }) {
  const cleanEmail = assertEmail(email);
  if (!password) throw new AppError('Enter your password.', 422);
  const user = await User.findOne({ email: cleanEmail }).select('+passwordHash');
  if (!user) throw new AppError('That email and password do not match.', 401);
  if (!user.active) throw new AppError('This account has been deactivated. Ask an administrator.', 403);
  const matches = await bcrypt.compare(String(password), user.passwordHash);
  if (!matches) throw new AppError('That email and password do not match.', 401);
  await recordAudit({ actor: user._id, action: 'login', entityType: 'user', entityId: String(user._id) });
  return { user: publicUser(user), token: signToken(user) };
}

async function updateProfile(userId, { name, phone }) {
  if (!userId) throw new AppError('A signed-in user is required.', 401);
  const user = await User.findById(userId);
  if (!user || !user.active) throw new AppError('That account is not available.', 404);
  if (name !== undefined) user.name = cleanText(name, { min: 2, max: 80, label: 'Name' });
  if (phone !== undefined) user.phone = cleanText(phone, { max: 24, label: 'Phone', allowEmpty: true });
  await user.save();
  return publicUser(user);
}

async function changePassword(userId, { currentPassword, nextPassword }) {
  if (!userId) throw new AppError('A signed-in user is required.', 401);
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.active) throw new AppError('That account is not available.', 404);
  if (!currentPassword) throw new AppError('Enter your current password.', 422);
  const matches = await bcrypt.compare(String(currentPassword), user.passwordHash);
  if (!matches) throw new AppError('The current password is not correct.', 401);
  user.passwordHash = await bcrypt.hash(assertPassword(nextPassword), 10);
  await user.save();
  await recordAudit({ actor: user._id, action: 'password_change', entityType: 'user', entityId: String(user._id) });
  return { ok: true };
}

module.exports = {
  register,
  login,
  updateProfile,
  changePassword,
  publicUser,
  signToken,
  assertPassword,
  assertEmail,
};
