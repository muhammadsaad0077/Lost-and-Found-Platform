process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-value';
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
process.env.GEMINI_API_KEY = '';
process.env.SMTP_HOST = '';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('../../source/server/node_modules/mongoose');
const request = require('supertest');
const bcrypt = require('../../source/server/node_modules/bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../../source/server/src/app');
const { MatchingService } = require('../../source/server/src/services/matching/MatchingService');
const User = require('../../source/server/src/models/User');
const Item = require('../../source/server/src/models/Item');
const MatchReview = require('../../source/server/src/models/MatchReview');
const Notification = require('../../source/server/src/models/Notification');

class ScriptedMatcher {
  constructor() {
    this.calls = [];
    this.scoreFor = () => 1;
    this.fail = false;
  }

  async compare(lost, found, options = {}) {
    this.calls.push({ lost, found, options });
    if (this.fail) throw new Error('comparison service down');
    return {
      score: this.scoreFor(lost, found),
      confidence: 'high',
      sameItemLikely: false,
      matchedAttributes: ['color'],
      conflictingAttributes: [],
      reasoning: 'Scripted comparison.',
      source: 'gemini',
      imageUsed: false,
      imageSkippedReason: '',
    };
  }
}

let mongo;
let matcher;
let service;
let app;

function cookieOf(res) {
  const raw = res.headers['set-cookie'] || [];
  return raw.map((entry) => entry.split(';')[0]).join('; ');
}

function report(overrides = {}) {
  return {
    type: 'lost',
    title: 'Black leather wallet',
    description: 'A folded black leather wallet with a library card and a torn corner.',
    category: 'Wallet or purse',
    color: 'black',
    brand: 'Fossil',
    distinctiveMarks: 'Torn corner',
    location: 'Main library steps',
    eventDate: '2026-11-20',
    privateHint: 'SECRET-HINT',
    ...overrides,
  };
}

async function register(email) {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Test User',
    email,
    password: 'Secret#123',
    phone: '03001234567',
    role: 'admin',
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.role, 'user');
  return cookieOf(res);
}

async function file(cookie, body) {
  const res = await request(app).post('/api/items').set('Cookie', cookie).send(body);
  assert.equal(res.status, 201, res.body.message || 'create failed');
  await service.drain();
  return res.body.item;
}

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test.beforeEach(async () => {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) await collection.deleteMany({});
  matcher = new ScriptedMatcher();
  service = new MatchingService({ matcher, maxComparisons: 10 });
  app = createApp({ matchingService: service });
});

test('signing in, bad passwords, and a public health check', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.db, 'up');
  const cookie = await register('owner@test.dev');
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.equal(me.body.user.email, 'owner@test.dev');
  const bad = await request(app).post('/api/auth/login').send({ email: 'owner@test.dev', password: 'nope' });
  assert.equal(bad.status, 401);
  const duplicate = await request(app).post('/api/auth/register').send({
    name: 'Test User', email: 'owner@test.dev', password: 'Secret#123',
  });
  assert.equal(duplicate.status, 409);
});

test('a single score above 8 marks the lost report found and notifies both people', async () => {
  matcher.scoreFor = () => 9.2;
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  const lost = await file(owner, report({ title: 'Black wallet lost' }));
  const found = await file(finder, report({ type: 'found', title: 'Black wallet found' }));
  const lostDoc = await Item.findById(lost.id);
  const foundDoc = await Item.findById(found.id);
  assert.equal(lostDoc.status, 'matched');
  assert.equal(lostDoc.outcome, 'found');
  assert.equal(foundDoc.status, 'matched');
  assert.equal(foundDoc.matchedWith.toString(), lostDoc._id.toString());
  const kinds = (await Notification.find()).map((note) => note.kind);
  assert.ok(kinds.includes('match_found'));
  assert.ok(kinds.includes('appreciation'));
  assert.equal(JSON.stringify(matcher.calls).includes('SECRET-HINT'), false);
});

test('a score of 8 waits, and a score below 5 changes nothing', async () => {
  matcher.scoreFor = () => 8;
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  const lost = await file(owner, report());
  await file(finder, report({ type: 'found', title: 'Possible wallet' }));
  assert.equal((await Item.findById(lost.id)).status, 'under_review');
  assert.equal(await MatchReview.countDocuments({ decision: 'pending' }), 1);

  await Item.deleteMany({});
  await MatchReview.deleteMany({});
  await Notification.deleteMany({});
  matcher.calls = [];
  matcher.scoreFor = () => 4.99;
  const lostLow = await file(owner, report({ title: 'Different wallet' }));
  const foundLow = await file(finder, report({ type: 'found', title: 'Unrelated bottle', category: 'Other', description: 'A blue bottle with a dent near the base and a sticker.' }));
  assert.equal((await Item.findById(lostLow.id)).status, 'open');
  assert.equal((await Item.findById(foundLow.id)).status, 'unclaimed');
  assert.equal(await MatchReview.countDocuments({ decision: 'pending' }), 0);
});

test('two scores above 8 are not reunited automatically', async () => {
  matcher.scoreFor = () => 9;
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  await file(finder, report({ type: 'found', title: 'Wallet alpha' }));
  await file(finder, report({ type: 'found', title: 'Wallet beta' }));
  const lost = await file(owner, report({ title: 'Wallet missing' }));
  assert.equal((await Item.findById(lost.id)).status, 'under_review');
  assert.equal(await Item.countDocuments({ status: 'matched' }), 0);
  assert.equal(await MatchReview.countDocuments({ decision: 'pending' }), 2);
});

test('one clear score above 8 reunites only that found report', async () => {
  matcher.scoreFor = (_lost, found) => (found.title.includes('Alpha') ? 9.4 : 3);
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  const alpha = await file(finder, report({ type: 'found', title: 'Alpha wallet' }));
  const beta = await file(finder, report({ type: 'found', title: 'Beta bottle', category: 'Other', description: 'A blue metal bottle with a dent and a peeled sticker on it.' }));
  const lost = await file(owner, report({ title: 'Missing wallet' }));
  assert.equal((await Item.findById(lost.id)).status, 'matched');
  assert.equal((await Item.findById(alpha.id)).status, 'matched');
  assert.equal((await Item.findById(beta.id)).status, 'unclaimed');
});

test('a comparison failure leaves every report in its current state', async () => {
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  const lost = await file(owner, report());
  matcher.fail = true;
  const found = await file(finder, report({ type: 'found', title: 'Found wallet' }));
  assert.equal((await Item.findById(lost.id)).status, 'open');
  assert.equal((await Item.findById(found.id)).status, 'unclaimed');
  assert.equal((await Item.findById(found.id)).matching.status, 'failed');
  const note = await Notification.findOne({ kind: 'system', recipient: (await Item.findById(found.id)).reporter });
  assert.ok(note);
});

test('a person is not compared with their own report, and strangers cannot edit it', async () => {
  const owner = await register('owner@test.dev');
  const other = await register('other@test.dev');
  const lost = await file(owner, report());
  const found = await file(owner, report({ type: 'found', title: 'My own find' }));
  assert.equal(matcher.calls.length, 0);
  assert.equal((await Item.findById(lost.id)).status, 'open');
  assert.equal((await Item.findById(found.id)).status, 'unclaimed');
  const edit = await request(app).put(`/api/items/${lost.id}`).set('Cookie', other).send(report({ title: 'Hijacked title' }));
  assert.equal(edit.status, 403);
  const hidden = await request(app).get(`/api/items/${lost.id}`);
  assert.equal(hidden.body.item.privateHint, undefined);
  const seen = await request(app).get(`/api/items/${lost.id}`).set('Cookie', owner);
  assert.equal(seen.body.item.privateHint, 'SECRET-HINT');
  assert.equal(seen.body.item.mine, true);
});

test('invalid reports are refused before they are stored', async () => {
  const owner = await register('owner@test.dev');
  const future = await request(app).post('/api/items').set('Cookie', owner).send(report({ eventDate: '2035-01-01' }));
  assert.equal(future.status, 422);
  const anon = await request(app).post('/api/items').send(report());
  assert.equal(anon.status, 401);
  assert.equal(await Item.countDocuments(), 0);
});

test('a moderator can confirm a waiting score, and a rejected score returns the report to missing', async () => {
  matcher.scoreFor = () => 6.5;
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  await User.create({
    name: 'Moderator',
    email: 'mod@test.dev',
    passwordHash: await bcrypt.hash('Admin#lumen1', 10),
    role: 'admin',
    active: true,
  });
  const login = await request(app).post('/api/auth/login').send({ email: 'mod@test.dev', password: 'Admin#lumen1' });
  const admin = cookieOf(login);
  const lost = await file(owner, report());
  const found = await file(finder, report({ type: 'found', title: 'Possible wallet' }));
  const review = await MatchReview.findOne({ decision: 'pending' });
  const rejected = await request(app).post(`/api/admin/reviews/${review._id}/reject`).set('Cookie', admin).send({ note: 'Not the same wallet.' });
  assert.equal(rejected.status, 200);
  assert.equal((await Item.findById(lost.id)).status, 'open');

  await Item.deleteMany({});
  await MatchReview.deleteMany({});
  await Notification.deleteMany({});
  const againLost = await file(owner, report({ title: 'Second wallet' }));
  const againFound = await file(finder, report({ type: 'found', title: 'Second find' }));
  const pending = await MatchReview.findOne({ lostItem: againLost.id, decision: 'pending' });
  const approved = await request(app).post(`/api/admin/reviews/${pending._id}/approve`).set('Cookie', admin).send({});
  assert.equal(approved.status, 200);
  assert.equal((await Item.findById(againLost.id)).status, 'matched');
  assert.equal((await Item.findById(againFound.id)).status, 'matched');
  const forbidden = await request(app).get('/api/admin/reviews').set('Cookie', owner);
  assert.equal(forbidden.status, 403);
});

test('the first photo on a new report is the only image offered to the model', async () => {
  const owner = await register('owner@test.dev');
  const finder = await register('finder@test.dev');
  await file(owner, report());
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xdb]), Buffer.alloc(24, 1)]);
  const res = await request(app)
    .post('/api/items')
    .set('Cookie', finder)
    .field('type', 'found')
    .field('title', 'Photographed wallet')
    .field('description', 'A black leather wallet with a library card and a torn corner.')
    .field('category', 'Wallet or purse')
    .field('color', 'black')
    .field('brand', 'Fossil')
    .field('distinctiveMarks', 'Torn corner')
    .field('location', 'Library steps')
    .field('eventDate', '2026-11-21')
    .field('privateHint', 'SECRET-HINT')
    .attach('images', jpeg, { filename: 'wallet.jpg', contentType: 'image/jpeg' });
  assert.equal(res.status, 201, res.body.message);
  await service.drain();
  const imageCalls = matcher.calls.filter((call) => call.options.imageUrl);
  assert.equal(imageCalls.length, 1);
  assert.match(imageCalls[0].options.imageUrl, /^\/uploads\/.+\.jpg$/);
});
