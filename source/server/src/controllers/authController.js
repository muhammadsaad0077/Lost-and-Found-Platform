const { asyncHandler } = require('../utils/asyncHandler');
const { config } = require('../config');
const auth = require('../services/authService');

function setAuthCookie(res, token) {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

const register = asyncHandler(async (req, res) => {
  const result = await auth.register(req.body || {});
  setAuthCookie(res, result.token);
  res.status(201).json({ user: result.user });
});

const login = asyncHandler(async (req, res) => {
  const result = await auth.login(req.body || {});
  setAuthCookie(res, result.token);
  res.json({ user: result.user });
});

const logout = asyncHandler(async (_req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: auth.publicUser(req.user) });
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await auth.updateProfile(req.user._id, req.body || {});
  res.json({ user });
});

const changePassword = asyncHandler(async (req, res) => {
  await auth.changePassword(req.user._id, req.body || {});
  res.json({ ok: true });
});

module.exports = { register, login, logout, me, updateProfile, changePassword };
