const MatchReview = require('../models/MatchReview');
const Item = require('../models/Item');
const User = require('../models/User');
const { AppError } = require('../utils/AppError');
const { cleanText } = require('../utils/text');
const { commitMatch, safeNotify } = require('./matching/commitMatch');
const { recordAudit } = require('./auditService');

async function listPending() {
  const rows = await MatchReview.find({ decision: 'pending' })
    .sort({ score: -1, createdAt: -1 })
    .populate({
      path: 'lostItem',
      select: 'title description category color brand distinctiveMarks location eventDate images status type',
    })
    .populate({
      path: 'foundItem',
      select: 'title description category color brand distinctiveMarks location eventDate images status type',
    });
  return rows.map((row) => ({
    id: String(row._id),
    score: row.score,
    confidence: row.confidence,
    reasoning: row.reasoning,
    matchedAttributes: row.matchedAttributes,
    conflictingAttributes: row.conflictingAttributes,
    source: row.source,
    imageUsed: row.imageUsed,
    imageSkippedReason: row.imageSkippedReason,
    createdAt: row.createdAt,
    lost: row.lostItem,
    found: row.foundItem,
  }));
}

async function approveReview(reviewId, admin, note) {
  if (!admin || admin.role !== 'admin') throw new AppError('Only a moderator can confirm a match.', 403);
  const review = await MatchReview.findById(reviewId);
  if (!review || review.decision !== 'pending') throw new AppError('That suggestion is no longer waiting.', 409);
  const result = await commitMatch({
    lostId: review.lostItem,
    foundId: review.foundItem,
    score: review.score,
    source: 'admin',
    actorId: admin._id,
    note: note ? cleanText(note, { max: 500, label: 'Note', allowEmpty: true }) : 'Confirmed by a moderator.',
    analysis: {
      confidence: review.confidence,
      reasoning: review.reasoning,
      matchedAttributes: review.matchedAttributes,
      conflictingAttributes: review.conflictingAttributes,
    },
    imageUsed: review.imageUsed,
    imageSkippedReason: review.imageSkippedReason,
  });
  review.decision = 'superseded';
  review.note = 'Replaced by the confirmed reunion record.';
  review.decidedAt = new Date();
  review.decidedBy = admin._id;
  await review.save();
  return result;
}

async function rejectReview(reviewId, admin, note) {
  if (!admin || admin.role !== 'admin') throw new AppError('Only a moderator can reject a match.', 403);
  const review = await MatchReview.findById(reviewId);
  if (!review || review.decision !== 'pending') throw new AppError('That suggestion is no longer waiting.', 409);
  review.decision = 'rejected';
  review.decidedBy = admin._id;
  review.decidedAt = new Date();
  review.note = note ? cleanText(note, { max: 500, label: 'Note', allowEmpty: true }) : '';
  await review.save();
  const remaining = await MatchReview.countDocuments({ lostItem: review.lostItem, decision: 'pending' });
  const lost = await Item.findById(review.lostItem);
  if (lost && lost.status === 'under_review' && remaining === 0) {
    lost.status = 'open';
    lost.matching.message = 'The suggestion was rejected. The report is missing again.';
    await lost.save();
  }
  if (lost) {
    await safeNotify({
      recipient: lost.reporter,
      kind: 'review_update',
      title: 'A possible match was not confirmed',
      body: remaining === 0
        ? `"${lost.title}" is still missing. The suggestion was not confirmed, so the report was left open.`
        : `"${lost.title}" still has another suggestion waiting for a moderator.`,
      item: lost._id,
    });
  }
  await recordAudit({
    actor: admin._id,
    action: 'reject_review',
    entityType: 'review',
    entityId: String(review._id),
    detail: { remaining },
  });
  return review;
}

async function manualMatch({ lostId, foundId, admin, note }) {
  if (!admin || admin.role !== 'admin') throw new AppError('Only a moderator can link reports by hand.', 403);
  return commitMatch({
    lostId,
    foundId,
    score: null,
    source: 'admin',
    actorId: admin._id,
    note: note ? cleanText(note, { max: 500, label: 'Note', allowEmpty: true }) : 'Linked by a moderator.',
  });
}

async function listUsers() {
  const users = await User.find().sort({ createdAt: -1 }).select('name email phone role active createdAt');
  return users.map((user) => ({
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  }));
}

async function updateUser(userId, admin, changes) {
  if (!admin || admin.role !== 'admin') throw new AppError('Only a moderator can change accounts.', 403);
  if (!changes || typeof changes !== 'object') throw new AppError('No account changes were sent.', 422);
  const user = await User.findById(userId);
  if (!user) throw new AppError('That account does not exist.', 404);
  if (String(user._id) === String(admin._id) && (changes.active === false || (changes.role && changes.role !== 'admin'))) {
    throw new AppError('You cannot remove your own moderator access.', 409);
  }
  if (changes.role !== undefined) {
    if (!['user', 'admin'].includes(changes.role)) throw new AppError('Role must be user or admin.', 422);
    user.role = changes.role;
  }
  if (changes.active !== undefined) {
    if (typeof changes.active !== 'boolean') throw new AppError('Active must be true or false.', 422);
    user.active = changes.active;
  }
  await user.save();
  await recordAudit({
    actor: admin._id,
    action: 'update_user',
    entityType: 'user',
    entityId: String(user._id),
    detail: { role: user.role, active: user.active },
  });
  return user;
}

module.exports = {
  listPending,
  approveReview,
  rejectReview,
  manualMatch,
  listUsers,
  updateUser,
};
