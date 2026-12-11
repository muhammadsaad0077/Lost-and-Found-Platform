const Item = require('../../models/Item');
const MatchReview = require('../../models/MatchReview');
const User = require('../../models/User');
const { AppError } = require('../../utils/AppError');
const { notificationService } = require('../notificationService');
const { recordAudit } = require('../auditService');
const { logger } = require('../../logger');

function lumenCopy({ score, lostTitle, foundTitle, byAdmin }) {
  const scoreText = typeof score === 'number'
    ? ` The comparison score was ${score.toFixed(1)} out of 10.`
    : ' A moderator confirmed the match.';
  const who = byAdmin ? ' A moderator confirmed it.' : '';
  return {
    ownerTitle: 'Your lost item has been found',
    ownerBody: `A found report matches "${lostTitle}".${scoreText}${who} Open the report to see who has it and arrange the handover.`,
    finderTitle: 'Thank you — your find has an owner',
    finderBody: `Thank you for reporting what you found. Your report "${foundTitle}" has been linked to a missing item.${scoreText} The owner has been told.`,
  };
}

async function commitMatch({ lostId, foundId, score, source, actorId, note, imageUsed = false, imageSkippedReason = '', analysis = {} }) {
  if (!lostId || !foundId) throw new AppError('A reunion needs both a lost report and a found report.', 422);
  if (String(lostId) === String(foundId)) throw new AppError('A report cannot be matched with itself.', 422);

  const lostBefore = await Item.findById(lostId);
  const foundBefore = await Item.findById(foundId);
  if (!lostBefore || lostBefore.type !== 'lost') throw new AppError('The missing report could not be found.', 404);
  if (!foundBefore || foundBefore.type !== 'found') throw new AppError('The found report could not be found.', 404);
  if (String(lostBefore.reporter) === String(foundBefore.reporter)) {
    throw new AppError('A person cannot be matched with their own report.', 409);
  }
  if (!['open', 'under_review'].includes(lostBefore.status)) {
    throw new AppError('That missing report is no longer open for a match.', 409);
  }
  if (foundBefore.status !== 'unclaimed') {
    throw new AppError('That found report was just linked to someone else.', 409);
  }

  const previousStatus = lostBefore.status;
  const lost = await Item.findOneAndUpdate(
    { _id: lostId, type: 'lost', status: { $in: ['open', 'under_review'] } },
    {
      $set: {
        status: 'matched',
        outcome: 'found',
        matchedWith: foundId,
        matchScore: typeof score === 'number' ? score : null,
        matchedAt: new Date(),
        'matching.status': 'completed',
        'matching.message': 'This report was reunited with a found item.',
        'matching.finishedAt': new Date(),
      },
    },
    { new: true }
  );
  if (!lost) throw new AppError('That missing report is no longer open for a match.', 409);

  const found = await Item.findOneAndUpdate(
    { _id: foundId, type: 'found', status: 'unclaimed' },
    {
      $set: {
        status: 'matched',
        outcome: 'found',
        matchedWith: lostId,
        matchScore: typeof score === 'number' ? score : null,
        matchedAt: new Date(),
        'matching.status': 'completed',
        'matching.message': 'This report was reunited with a missing item.',
        'matching.finishedAt': new Date(),
      },
    },
    { new: true }
  );

  if (!found) {
    await Item.updateOne(
      { _id: lostId },
      {
        $set: {
          status: previousStatus,
          outcome: '',
          matchedWith: null,
          matchScore: null,
          matchedAt: null,
        },
      }
    );
    throw new AppError('That found report was just linked to someone else. The missing report was left unchanged.', 409);
  }

  const decision = source === 'admin' ? 'approved' : 'auto_matched';
  const review = await MatchReview.create({
    lostItem: lostId,
    foundItem: foundId,
    score: typeof score === 'number' ? score : null,
    confidence: analysis.confidence || (source === 'admin' ? '' : 'medium'),
    reasoning: analysis.reasoning || note || '',
    matchedAttributes: analysis.matchedAttributes || [],
    conflictingAttributes: analysis.conflictingAttributes || [],
    decision,
    source: source || 'gemini',
    imageUsed: Boolean(imageUsed),
    imageSkippedReason: imageSkippedReason || '',
    decidedBy: actorId || null,
    decidedAt: new Date(),
    note: note || '',
  });

  await MatchReview.updateMany(
    {
      decision: 'pending',
      _id: { $ne: review._id },
      $or: [{ lostItem: lostId }, { foundItem: foundId }],
    },
    {
      $set: {
        decision: 'superseded',
        decidedAt: new Date(),
        note: 'A reunion was confirmed for one of these reports.',
      },
    }
  );

  const copy = lumenCopy({
    score: typeof score === 'number' ? score : null,
    lostTitle: lost.title,
    foundTitle: found.title,
    byAdmin: source === 'admin',
  });
  await safeNotify({
    recipient: lost.reporter,
    kind: 'match_found',
    title: copy.ownerTitle,
    body: copy.ownerBody,
    item: lost._id,
  });
  await safeNotify({
    recipient: found.reporter,
    kind: 'appreciation',
    title: copy.finderTitle,
    body: copy.finderBody,
    item: found._id,
  });
  await recordAudit({
    actor: actorId || null,
    action: decision,
    entityType: 'item',
    entityId: String(lost._id),
    detail: { foundId: String(found._id), score: score ?? null, source },
  });
  return { lost, found, review };
}

async function safeNotify(input) {
  try {
    await notificationService.notify(input);
  } catch (error) {
    logger.error('A reunion notice could not be saved.', { message: error.message, kind: input.kind });
  }
}

async function listAdmins() {
  return User.find({ role: 'admin', active: true }).select('_id');
}

module.exports = { commitMatch, lumenCopy, safeNotify, listAdmins };
