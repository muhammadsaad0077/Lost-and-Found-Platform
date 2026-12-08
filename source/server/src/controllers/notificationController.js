const Notification = require('../models/Notification');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../utils/AppError');

function present(doc) {
  return {
    id: String(doc._id),
    kind: doc.kind,
    title: doc.title,
    body: doc.body,
    item: doc.item ? String(doc.item) : null,
    readAt: doc.readAt,
    createdAt: doc.createdAt,
  };
}

const list = asyncHandler(async (req, res) => {
  const rows = await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(80);
  const unread = await Notification.countDocuments({ recipient: req.user._id, readAt: null });
  res.json({ notifications: rows.map(present), unread });
});

const markRead = asyncHandler(async (req, res) => {
  const row = await Notification.findOne({ _id: req.params.id, recipient: req.user._id });
  if (!row) throw new AppError('That notice does not exist.', 404);
  if (!row.readAt) {
    row.readAt = new Date();
    await row.save();
  }
  res.json({ notification: present(row) });
});

const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ ok: true });
});

module.exports = { list, markRead, markAllRead };
