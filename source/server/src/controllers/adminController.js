const AuditLog = require('../models/AuditLog');
const Item = require('../models/Item');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../utils/AppError');
const reviews = require('../services/reviewService');
const items = require('../services/itemService');
const { config } = require('../config');
const { cloudinaryConfigured } = require('../services/imageStore');

const stats = asyncHandler(async (_req, res) => {
  const counts = await items.adminStats();
  res.json({
    ...counts,
    integrations: {
      gemini: Boolean(config.geminiApiKey),
      cloudinary: cloudinaryConfigured(),
      email: Boolean(process.env.SMTP_HOST),
    },
  });
});

const pending = asyncHandler(async (_req, res) => {
  res.json({ reviews: await reviews.listPending() });
});

const approve = asyncHandler(async (req, res) => {
  await reviews.approveReview(req.params.id, req.user, req.body && req.body.note);
  res.json({ ok: true });
});

const reject = asyncHandler(async (req, res) => {
  await reviews.rejectReview(req.params.id, req.user, req.body && req.body.note);
  res.json({ ok: true });
});

const manual = asyncHandler(async (req, res) => {
  const body = req.body || {};
  await reviews.manualMatch({
    lostId: body.lostId,
    foundId: body.foundId,
    admin: req.user,
    note: body.note,
  });
  res.status(201).json({ ok: true });
});

const rematch = asyncHandler(async (req, res) => {
  const item = await Item.findById(req.params.id);
  if (!item) throw new AppError('That report does not exist.', 404);
  if (['matched', 'returned', 'closed'].includes(item.status)) {
    throw new AppError('This report is finished, so it will not be compared again.', 409);
  }
  const service = req.app.get('matchingService');
  if (!service) throw new AppError('Matching is not available right now.', 503);
  item.matching = {
    status: 'queued',
    compared: 0,
    total: 0,
    capped: false,
    message: 'A moderator asked for a new comparison.',
    finishedAt: null,
  };
  await item.save();
  service.enqueue(item._id);
  res.json({ ok: true });
});

const users = asyncHandler(async (_req, res) => {
  res.json({ users: await reviews.listUsers() });
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await reviews.updateUser(req.params.id, req.user, req.body || {});
  res.json({
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
    },
  });
});

const audit = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 20;
  const [rows, total] = await Promise.all([
    AuditLog.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('actor', 'name email'),
    AuditLog.countDocuments(),
  ]);
  res.json({
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    total,
    entries: rows.map((row) => ({
      id: String(row._id),
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      detail: row.detail,
      actor: row.actor ? { name: row.actor.name, email: row.actor.email } : null,
      createdAt: row.createdAt,
    })),
  });
});

module.exports = { stats, pending, approve, reject, manual, rematch, users, updateUser, audit };
