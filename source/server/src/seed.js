const path = require('path');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const mongoose = require('mongoose');
const { connectDb } = require('./db');
const { config } = require('./config');
const User = require('./models/User');
const Item = require('./models/Item');
const MatchReview = require('./models/MatchReview');
const Notification = require('./models/Notification');

const DEMO_USERS = [
  { name: 'Demo Admin', email: 'admin@lumen.test', password: 'Admin#lumen1', role: 'admin', phone: '03001234567' },
  { name: 'Demo Owner', email: 'owner@lumen.test', password: 'Member#lumen1', role: 'user', phone: '03007654321' },
  { name: 'Demo Finder', email: 'finder@lumen.test', password: 'Member#lumen1', role: 'user', phone: '03001112233' },
  { name: 'Demo Guest', email: 'guest@lumen.test', password: 'Member#lumen1', role: 'user', phone: '' },
];

async function seed() {
  await connectDb(config.mongoUri);
  const samplePath = path.join(__dirname, '..', '..', '..', 'database', 'sample-data.json');
  const sample = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
  const users = {};
  for (const entry of DEMO_USERS) {
    let user = await User.findOne({ email: entry.email }).select('+passwordHash');
    if (!user) {
      user = await User.create({
        name: entry.name,
        email: entry.email,
        passwordHash: await bcrypt.hash(entry.password, 10),
        phone: entry.phone,
        role: entry.role,
        active: true,
      });
      console.log(`Created ${entry.email}`);
    } else {
      console.log(`Kept ${entry.email}`);
    }
    users[entry.email] = user;
  }

  const items = {};
  for (const entry of sample.items) {
    let item = await Item.findOne({ seedKey: entry.seedKey });
    if (!item) {
      const reporter = users[entry.reporter];
      if (!reporter) throw new Error(`Sample data names an unknown reporter: ${entry.reporter}`);
      item = await Item.create({
        ...entry,
        reporter: reporter._id,
        eventDate: new Date(entry.eventDate),
        matching: {
          status: entry.status === 'under_review' ? 'completed' : 'idle',
          compared: entry.status === 'under_review' ? 1 : 0,
          total: entry.status === 'under_review' ? 1 : 0,
          capped: false,
          message: entry.status === 'under_review'
            ? 'A sample suggestion is waiting for a moderator.'
            : 'Sample report. Compare it again after a Gemini key is added.',
          finishedAt: entry.status === 'under_review' ? new Date() : null,
        },
      });
      console.log(`Created report ${entry.seedKey}`);
    }
    items[entry.seedKey] = item;
  }

  for (const entry of sample.reviews || []) {
    const lost = items[entry.lostSeed];
    const found = items[entry.foundSeed];
    if (!lost || !found) continue;
    const existing = await MatchReview.findOne({ lostItem: lost._id, foundItem: found._id, decision: 'pending' });
    if (!existing) {
      await MatchReview.create({
        lostItem: lost._id,
        foundItem: found._id,
        score: entry.score,
        confidence: entry.confidence || 'medium',
        reasoning: entry.reasoning,
        matchedAttributes: entry.matchedAttributes || [],
        conflictingAttributes: entry.conflictingAttributes || [],
        decision: 'pending',
        source: 'recorded',
        imageUsed: false,
        note: 'Loaded with the sample data so the review queue can be shown without calling Gemini.',
      });
      const already = await Notification.findOne({ recipient: lost.reporter, item: lost._id, kind: 'review_update' });
      if (!already) {
        await Notification.create({
          recipient: lost.reporter,
          kind: 'review_update',
          title: 'A possible match is being reviewed',
          body: `A sample suggestion for "${lost.title}" scored ${Number(entry.score).toFixed(1)} out of 10. A moderator still needs to confirm it.`,
          item: lost._id,
        });
      }
      console.log(`Created review ${entry.lostSeed} / ${entry.foundSeed}`);
    }
  }

  await mongoose.disconnect();
  console.log('Sample data is ready.');
}

if (require.main === module) {
  seed().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { seed, DEMO_USERS };
