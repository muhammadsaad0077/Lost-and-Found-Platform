const Item = require('../models/Item');
const MatchReview = require('../models/MatchReview');
const User = require('../models/User');
const { CATEGORIES } = require('../constants');
const { AppError } = require('../utils/AppError');
const { cleanText, escapeRegex } = require('../utils/text');
const { saveAll, removeImages } = require('./imageStore');
const { recordAudit } = require('./auditService');
const { notificationService } = require('./notificationService');

function validateItemPayload(body, type, { partial = false } = {}) {
  if (!body || typeof body !== 'object') throw new AppError('The report details were missing.', 422);
  if (type !== 'lost' && type !== 'found') throw new AppError('Choose whether this was lost or found.', 422);
  const errors = {};
  const read = (field, options, required) => {
    if (partial && body[field] === undefined) return undefined;
    try {
      return cleanText(body[field], options);
    } catch (error) {
      if (required || body[field]) errors[field] = error.message;
      return undefined;
    }
  };

  const title = read('title', { min: 3, max: 80, label: 'Title' }, true);
  const description = read('description', { min: 20, max: 2000, label: 'Description' }, true);
  let category;
  if (!partial || body.category !== undefined) {
    category = cleanText(body.category || '', { max: 40, label: 'Category', allowEmpty: true });
    if (!CATEGORIES.includes(category)) errors.category = 'Choose a category from the list.';
  }
  const color = body.color === undefined && partial
    ? undefined
    : cleanText(body.color || '', { max: 40, label: 'Color', allowEmpty: true });
  const brand = body.brand === undefined && partial
    ? undefined
    : cleanText(body.brand || '', { max: 60, label: 'Brand', allowEmpty: true });
  const distinctiveMarks = body.distinctiveMarks === undefined && partial
    ? undefined
    : cleanText(body.distinctiveMarks || '', { max: 300, label: 'Distinctive marks', allowEmpty: true });
  const location = read('location', { min: 2, max: 140, label: 'Place' }, true);
  const privateHint = body.privateHint === undefined && partial
    ? undefined
    : cleanText(body.privateHint || '', { max: 300, label: 'Private hint', allowEmpty: true });

  let eventDate;
  if (!partial || body.eventDate !== undefined) {
    const raw = body.eventDate ? new Date(body.eventDate) : null;
    if (!raw || Number.isNaN(raw.getTime())) {
      errors.eventDate = 'Choose the date this happened.';
    } else {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const oldest = new Date();
      oldest.setFullYear(oldest.getFullYear() - 5);
      if (raw > today) errors.eventDate = 'The date cannot be in the future.';
      else if (raw < oldest) errors.eventDate = 'Choose a date within the last five years.';
      else eventDate = raw;
    }
  }

  if (Object.keys(errors).length) {
    throw new AppError('Please check the highlighted fields.', 422, errors);
  }
  const payload = {};
  if (title !== undefined) payload.title = title;
  if (description !== undefined) payload.description = description;
  if (category !== undefined) payload.category = category;
  if (color !== undefined) payload.color = color;
  if (brand !== undefined) payload.brand = brand;
  if (distinctiveMarks !== undefined) payload.distinctiveMarks = distinctiveMarks;
  if (location !== undefined) payload.location = location;
  if (privateHint !== undefined) payload.privateHint = privateHint;
  if (eventDate !== undefined) payload.eventDate = eventDate;
  return payload;
}

async function assertNotDuplicate(userId, type, title) {
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const existing = await Item.findOne({
    reporter: userId,
    type,
    title: new RegExp(`^${escapeRegex(title)}$`, 'i'),
    createdAt: { $gte: since },
    status: { $nin: ['closed'] },
  });
  if (existing) {
    throw new AppError('You already filed a very similar report in the last 12 hours. Open that one instead of posting a duplicate.', 409);
  }
}

function isOwner(item, user) {
  return user && String(item.reporter?._id || item.reporter) === String(user._id);
}

function canSeePrivate(item, user) {
  return Boolean(user) && (user.role === 'admin' || isOwner(item, user));
}

function person(user, { contact = false } = {}) {
  if (!user) return null;
  const base = { id: String(user._id || user), name: user.name || 'Member' };
  if (contact) {
    base.email = user.email || '';
    base.phone = user.phone || '';
  }
  return base;
}

function serializeItem(item, viewer, { contact = false } = {}) {
  const reporter = item.reporter && item.reporter.name ? item.reporter : null;
  const showPrivate = canSeePrivate(item, viewer);
  return {
    id: String(item._id),
    type: item.type,
    title: item.title,
    description: item.description,
    category: item.category,
    color: item.color || '',
    brand: item.brand || '',
    distinctiveMarks: item.distinctiveMarks || '',
    location: item.location,
    eventDate: item.eventDate,
    privateHint: showPrivate ? item.privateHint || '' : undefined,
    images: (item.images || []).map((image) => ({ url: image.url })),
    status: item.status,
    outcome: item.outcome || '',
    reporter: person(reporter || { _id: item.reporter }, { contact: contact && (showPrivate || viewer?.role === 'admin') }),
    matchedWith: item.matchedWith ? String(item.matchedWith._id || item.matchedWith) : null,
    matchScore: item.matchScore,
    matchedAt: item.matchedAt,
    handoverNote: item.handoverNote || '',
    matching: item.matching || { status: 'idle', compared: 0, total: 0, message: '' },
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    mine: isOwner(item, viewer),
  };
}

async function createItem({ type, body, files, user }) {
  if (!user || !user._id) throw new AppError('Sign in before filing a report.', 401);
  if (!user.active && user.active !== undefined) throw new AppError('This account cannot file reports.', 403);
  const input = validateItemPayload(body, type);
  await assertNotDuplicate(user._id, type, input.title);
  const images = await saveAll(files);
  const item = await Item.create({
    ...input,
    type,
    images,
    reporter: user._id,
    status: type === 'lost' ? 'open' : 'unclaimed',
    matching: { status: 'queued', compared: 0, total: 0, capped: false, message: 'Waiting to compare this report.', finishedAt: null },
  });
  await recordAudit({ actor: user._id, action: 'create_item', entityType: 'item', entityId: String(item._id), detail: { type } });
  return item;
}

function materialChange(before, after, imagesChanged) {
  const fields = ['title', 'description', 'category', 'color', 'brand', 'distinctiveMarks', 'location'];
  if (imagesChanged) return true;
  for (const field of fields) {
    if (after[field] !== undefined && String(before[field] || '') !== String(after[field] || '')) return true;
  }
  if (after.eventDate && new Date(before.eventDate).toISOString().slice(0, 10) !== new Date(after.eventDate).toISOString().slice(0, 10)) {
    return true;
  }
  return false;
}

async function updateItem(id, body, files, user) {
  const item = await Item.findById(id);
  if (!item) throw new AppError('That report does not exist.', 404);
  if (!isOwner(item, user) && user.role !== 'admin') throw new AppError('You can only edit your own reports.', 403);
  if (['matched', 'returned', 'closed'].includes(item.status)) {
    throw new AppError('This report can no longer be edited.', 409);
  }
  const next = validateItemPayload({ ...item.toObject(), ...body, eventDate: body.eventDate || item.eventDate }, item.type);
  let imagesChanged = false;
  if (files && files.length) {
    const saved = await saveAll(files);
    await removeImages(item.images);
    item.images = saved;
    imagesChanged = true;
  }
  const rematch = materialChange(item, next, imagesChanged);
  item.set(next);
  if (rematch) {
    await MatchReview.updateMany(
      { decision: 'pending', $or: [{ lostItem: item._id }, { foundItem: item._id }] },
      { $set: { decision: 'superseded', decidedAt: new Date(), note: 'The report was edited, so this suggestion was withdrawn.' } }
    );
    if (item.type === 'lost' && item.status === 'under_review') item.status = 'open';
    item.matching = { status: 'queued', compared: 0, total: 0, capped: false, message: 'Waiting to compare the updated report.', finishedAt: null };
  }
  await item.save();
  await recordAudit({ actor: user._id, action: 'update_item', entityType: 'item', entityId: String(item._id), detail: { rematch } });
  return { item, rematch };
}

async function deleteItem(id, user) {
  const item = await Item.findById(id);
  if (!item) throw new AppError('That report does not exist.', 404);
  if (!isOwner(item, user) && user.role !== 'admin') throw new AppError('You can only remove your own reports.', 403);
  if (['matched', 'returned'].includes(item.status)) {
    throw new AppError('A reunited report stays on record. Mark it returned instead of deleting it.', 409);
  }
  await MatchReview.updateMany(
    { decision: 'pending', $or: [{ lostItem: item._id }, { foundItem: item._id }] },
    { $set: { decision: 'superseded', decidedAt: new Date(), note: 'The report was removed.' } }
  );
  await removeImages(item.images);
  await item.deleteOne();
  await recordAudit({ actor: user._id, action: 'delete_item', entityType: 'item', entityId: String(id) });
}

async function closeItem(id, user, note) {
  const item = await Item.findById(id);
  if (!item) throw new AppError('That report does not exist.', 404);
  if (!isOwner(item, user) && user.role !== 'admin') throw new AppError('You can only close your own reports.', 403);
  if (!['open', 'under_review', 'unclaimed'].includes(item.status)) {
    throw new AppError('A matched report is finished by marking it returned.', 409);
  }
  item.status = 'closed';
  item.matching = { ...item.matching.toObject(), status: 'completed', message: 'The owner closed this report.', finishedAt: new Date() };
  if (note) item.handoverNote = cleanText(note, { max: 400, label: 'Note', allowEmpty: true });
  await item.save();
  await MatchReview.updateMany(
    { decision: 'pending', $or: [{ lostItem: item._id }, { foundItem: item._id }] },
    { $set: { decision: 'superseded', decidedAt: new Date(), note: 'The report was closed.' } }
  );
  await recordAudit({ actor: user._id, action: 'close_item', entityType: 'item', entityId: String(item._id) });
  return item;
}

async function markReturned(id, user, note) {
  const item = await Item.findById(id);
  if (!item) throw new AppError('That report does not exist.', 404);
  if (item.status === 'returned') throw new AppError('This reunion is already marked as returned.', 409);
  if (item.status !== 'matched' || !item.matchedWith) {
    throw new AppError('Only a confirmed match can be marked as returned.', 409);
  }
  const other = await Item.findById(item.matchedWith);
  if (!other) throw new AppError('The other report in this match is missing.', 404);
  const allowed = user.role === 'admin' || isOwner(item, user) || isOwner(other, user);
  if (!allowed) throw new AppError('Only the people in this match can confirm the handover.', 403);
  const handoverNote = note ? cleanText(note, { max: 400, label: 'Note', allowEmpty: true }) : item.handoverNote;
  const now = new Date();
  for (const current of [item, other]) {
    current.status = 'returned';
    current.outcome = 'returned';
    current.handoverNote = handoverNote || '';
    current.matching = { ...current.matching.toObject(), status: 'completed', message: 'The item was marked as returned.', finishedAt: now };
    await current.save();
  }
  const counterpart = isOwner(item, user) ? other : item;
  await notificationService.notify({
    recipient: counterpart.reporter,
    kind: 'returned',
    title: 'The handover was confirmed',
    body: `"${item.title}" was marked as returned. Thank you for closing the loop.`,
    item: counterpart._id,
  });
  await recordAudit({ actor: user._id, action: 'mark_returned', entityType: 'item', entityId: String(item._id) });
  return item;
}

async function listItems({ type, status, category, q, page = 1, limit = 9 }) {
  const query = {};
  if (type) {
    if (!['lost', 'found'].includes(type)) throw new AppError('Filter type must be lost or found.', 422);
    query.type = type;
  }
  if (status) query.status = String(status).slice(0, 40);
  if (category) {
    if (!CATEGORIES.includes(category)) throw new AppError('That category is not in the list.', 422);
    query.category = category;
  }
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(30, Math.max(1, Number(limit) || 9));
  if (q) {
    const text = cleanText(q, { max: 80, label: 'Search' });
    const pattern = new RegExp(escapeRegex(text), 'i');
    query.$or = [
      { title: pattern },
      { description: pattern },
      { location: pattern },
      { brand: pattern },
      { distinctiveMarks: pattern },
    ];
  }
  const total = await Item.countDocuments(query);
  const items = await Item.find(query)
    .sort({ createdAt: -1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .populate('reporter', 'name');
  return { items, page: safePage, pages: Math.max(1, Math.ceil(total / safeLimit)), total };
}

async function getDetail(id, viewer) {
  const item = await Item.findById(id).populate('reporter', 'name email phone');
  if (!item) throw new AppError('That report does not exist.', 404);
  let counterpart = null;
  let contact = false;
  if (item.matchedWith && ['matched', 'returned'].includes(item.status)) {
    const other = await Item.findById(item.matchedWith).populate('reporter', 'name email phone');
    const party = viewer && (viewer.role === 'admin' || isOwner(item, viewer) || (other && isOwner(other, viewer)));
    contact = Boolean(party);
    if (other) {
      counterpart = serializeItem(other, viewer, { contact: party });
      if (!party && counterpart.reporter) {
        counterpart.reporter = { id: counterpart.reporter.id, name: counterpart.reporter.name };
      }
    }
  }
  const showSuggestions = viewer && (viewer.role === 'admin' || isOwner(item, viewer) || (counterpart && contact));
  let suggestions = [];
  if (showSuggestions) {
    const rows = await MatchReview.find({
      decision: 'pending',
      $or: [{ lostItem: item._id }, { foundItem: item._id }],
    }).sort({ score: -1 });
    suggestions = await Promise.all(rows.map(async (row) => {
      const otherId = String(row.lostItem) === String(item._id) ? row.foundItem : row.lostItem;
      const other = await Item.findById(otherId).populate('reporter', 'name');
      return {
        id: String(row._id),
        score: row.score,
        confidence: row.confidence,
        reasoning: row.reasoning,
        matchedAttributes: row.matchedAttributes,
        conflictingAttributes: row.conflictingAttributes,
        source: row.source,
        imageUsed: row.imageUsed,
        other: other ? serializeItem(other, viewer) : null,
      };
    }));
  }
  const showContact = Boolean(viewer) && (viewer.role === 'admin' || contact || isOwner(item, viewer));
  const payload = serializeItem(item, viewer, { contact: showContact });
  payload.counterpart = counterpart;
  payload.suggestions = suggestions;
  return payload;
}

async function publicStats() {
  const [openLost, unclaimedFound, reunited] = await Promise.all([
    Item.countDocuments({ type: 'lost', status: { $in: ['open', 'under_review'] } }),
    Item.countDocuments({ type: 'found', status: 'unclaimed' }),
    Item.countDocuments({ outcome: { $in: ['found', 'returned'] }, type: 'lost' }),
  ]);
  return { openLost, unclaimedFound, reunited };
}

async function adminStats() {
  const [users, pendingReviews, openLost, underReview, unclaimedFound, matched, returned] = await Promise.all([
    User.countDocuments(),
    MatchReview.countDocuments({ decision: 'pending' }),
    Item.countDocuments({ type: 'lost', status: 'open' }),
    Item.countDocuments({ status: 'under_review' }),
    Item.countDocuments({ type: 'found', status: 'unclaimed' }),
    Item.countDocuments({ status: 'matched' }),
    Item.countDocuments({ status: 'returned' }),
  ]);
  return { users, pendingReviews, openLost, underReview, unclaimedFound, matched, returned };
}

module.exports = {
  validateItemPayload,
  createItem,
  updateItem,
  deleteItem,
  closeItem,
  markReturned,
  listItems,
  getDetail,
  serializeItem,
  publicStats,
  adminStats,
};
