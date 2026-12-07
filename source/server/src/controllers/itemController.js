const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../utils/AppError');
const items = require('../services/itemService');

function matchingOf(req) {
  const service = req.app.get('matchingService');
  if (!service) throw new AppError('Matching is not available right now.', 503);
  return service;
}

const create = asyncHandler(async (req, res) => {
  const type = req.body && req.body.type;
  const item = await items.createItem({ type, body: req.body || {}, files: req.files || [], user: req.user });
  matchingOf(req).enqueue(item._id);
  const fresh = await items.getDetail(item._id, req.user);
  res.status(201).json({ item: fresh });
});

const list = asyncHandler(async (req, res) => {
  const result = await items.listItems(req.query || {});
  res.json({
    ...result,
    items: result.items.map((item) => items.serializeItem(item, req.user)),
  });
});

const mine = asyncHandler(async (req, res) => {
  const Item = require('../models/Item');
  const rows = await Item.find({ reporter: req.user._id }).sort({ createdAt: -1 }).populate('reporter', 'name');
  res.json({ items: rows.map((item) => items.serializeItem(item, req.user)) });
});

const detail = asyncHandler(async (req, res) => {
  const item = await items.getDetail(req.params.id, req.user);
  res.json({ item });
});

const update = asyncHandler(async (req, res) => {
  const { item, rematch } = await items.updateItem(req.params.id, req.body || {}, req.files || [], req.user);
  if (rematch) matchingOf(req).enqueue(item._id);
  const fresh = await items.getDetail(item._id, req.user);
  res.json({ item: fresh });
});

const remove = asyncHandler(async (req, res) => {
  await items.deleteItem(req.params.id, req.user);
  res.json({ ok: true });
});

const close = asyncHandler(async (req, res) => {
  const item = await items.closeItem(req.params.id, req.user, req.body && req.body.note);
  res.json({ item: items.serializeItem(item, req.user) });
});

const returned = asyncHandler(async (req, res) => {
  const item = await items.markReturned(req.params.id, req.user, req.body && req.body.note);
  const fresh = await items.getDetail(item._id, req.user);
  res.json({ item: fresh });
});

module.exports = { create, list, mine, detail, update, remove, close, returned };
