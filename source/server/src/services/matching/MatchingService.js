const Item = require('../../models/Item');
const MatchReview = require('../../models/MatchReview');
const { AppError } = require('../../utils/AppError');
const { logger } = require('../../logger');
const { config } = require('../../config');
const { MatchPolicy } = require('./MatchPolicy');
const { GeminiMatcher } = require('./GeminiMatcher');
const { rankCandidates } = require('./keywordRanker');
const { chooseComparisonImage } = require('./imageSelection');
const { commitMatch, safeNotify, listAdmins } = require('./commitMatch');
const { notificationService } = require('../notificationService');
const { recordAudit } = require('../auditService');

function shareableReport(doc) {
  const report = doc.toObject();
  delete report.privateHint;
  delete report.reporter;
  delete report.handoverNote;
  return report;
}

class MatchingService {
  constructor({ matcher, policy, maxComparisons } = {}) {
    this.matcher = matcher || new GeminiMatcher();
    this.policy = policy || new MatchPolicy();
    this.maxComparisons = maxComparisons || config.maxComparisons || 30;
    this.tail = Promise.resolve();
  }

  enqueue(itemId) {
    const job = this.runForItem(itemId).catch((error) => {
      logger.error('A matching run failed.', { itemId: String(itemId), message: error.message });
    });
    this.tail = Promise.allSettled([this.tail, job]).then(() => undefined);
    return job;
  }

  async drain() {
    await this.tail;
  }

  async runForItem(itemId) {
    if (!itemId) throw new AppError('A report id is required before matching can start.', 422);
    const anchor = await Item.findById(itemId);
    if (!anchor) return { skipped: true, reason: 'missing' };
    if (!this.canCompare(anchor)) return { skipped: true, reason: 'inactive' };

    await this.mark(anchor, {
      status: 'running',
      compared: 0,
      message: 'Comparing this report with the ones already filed.',
    });

    const oppositeType = anchor.type === 'lost' ? 'found' : 'lost';
    const statusFilter = oppositeType === 'lost' ? ['open', 'under_review'] : ['unclaimed'];
    const pool = await Item.find({
      type: oppositeType,
      status: { $in: statusFilter },
      reporter: { $ne: anchor.reporter },
      _id: { $ne: anchor._id },
    });
    const ranked = rankCandidates(anchor, pool).slice(0, this.maxComparisons);
    const capped = pool.length > ranked.length;
    const scored = [];
    const failures = [];

    for (const other of ranked) {
      const lost = anchor.type === 'lost' ? anchor : other;
      const found = anchor.type === 'found' ? anchor : other;
      const image = chooseComparisonImage(anchor.toObject(), other.toObject());
      try {
        const analysis = await this.matcher.compare(shareableReport(lost), shareableReport(found), { imageUrl: image.url });
        if (!analysis || typeof analysis.score !== 'number') {
          throw new AppError('The comparison service returned no score.', 502);
        }
        scored.push({ other, analysis, image });
      } catch (error) {
        failures.push({ id: String(other._id), message: error.message });
        logger.warn('One pair could not be scored. That pair was skipped.', { message: error.message });
      }
    }

    if (!scored.length) {
      await this.mark(anchor, {
        status: failures.length ? 'failed' : 'completed',
        compared: 0,
        total: ranked.length,
        capped,
        message: failures.length
          ? 'The comparison service did not return a score. This report was left unchanged.'
          : 'There is nothing to compare yet. This report was left unchanged.',
        finishedAt: new Date(),
      });
      if (failures.length) {
        await safeNotify({
          recipient: anchor.reporter,
          kind: 'system',
          title: 'Automatic matching is waiting',
          body: 'We saved your report, but the comparison service did not return a score. Nothing about it was changed. An administrator can run the comparison again.',
          item: anchor._id,
        });
      }
      await recordAudit({
        actor: anchor.reporter,
        action: failures.length ? 'match_failed' : 'match_empty',
        entityType: 'item',
        entityId: String(anchor._id),
        detail: { failures: failures.length, pool: pool.length },
      });
      return { action: 'unchanged', failures };
    }

    const decision = this.policy.decideBatch(
      scored.map((entry) => ({ id: String(entry.other._id), score: entry.analysis.score }))
    );
    await this.apply(anchor, scored, decision, { capped, failures });
    return { action: decision.action, failures };
  }

  canCompare(item) {
    if (['matched', 'returned', 'closed'].includes(item.status)) return false;
    if (item.type === 'found') return item.status === 'unclaimed';
    return item.status === 'open' || item.status === 'under_review';
  }

  async mark(item, matching) {
    const next = {
      status: matching.status || item.matching?.status || 'idle',
      compared: matching.compared ?? item.matching?.compared ?? 0,
      total: matching.total ?? item.matching?.total ?? 0,
      capped: matching.capped ?? item.matching?.capped ?? false,
      message: matching.message ?? item.matching?.message ?? '',
      finishedAt: matching.finishedAt === undefined ? item.matching?.finishedAt || null : matching.finishedAt,
    };
    await Item.updateOne({ _id: item._id }, { $set: { matching: next } });
    notificationService.emitItem(item.reporter, item._id, next);
  }

  async apply(anchor, scored, decision, meta) {
    const byId = new Map(scored.map((entry) => [String(entry.other._id), entry]));
    if (decision.action === 'auto_match') {
      const chosen = byId.get(decision.autoId);
      if (!chosen) throw new AppError('The winning comparison could not be loaded.', 500);
      const lostId = anchor.type === 'lost' ? anchor._id : chosen.other._id;
      const foundId = anchor.type === 'found' ? anchor._id : chosen.other._id;
      try {
        await commitMatch({
          lostId,
          foundId,
          score: chosen.analysis.score,
          source: chosen.analysis.source || 'gemini',
          analysis: chosen.analysis,
          imageUsed: chosen.analysis.imageUsed,
          imageSkippedReason: chosen.analysis.imageSkippedReason,
          note: 'Automatic reunion because a single score was above 8.',
        });
      } catch (error) {
        logger.warn('Automatic reunion was refused. The reports were left for review when the score still qualifies.', {
          message: error.message,
        });
        if (chosen.analysis.score > 8) {
          await this.openReviews(anchor, [chosen], meta);
          return;
        }
      }
      await this.mark(anchor, {
        status: 'completed',
        compared: scored.length,
        total: scored.length,
        capped: meta.capped,
        message: 'A single strong match reunited this report.',
        finishedAt: new Date(),
      });
      return;
    }

    if (decision.action === 'review') {
      const chosen = decision.reviewIds.map((id) => byId.get(id)).filter(Boolean);
      await this.openReviews(anchor, chosen, meta);
      return;
    }

    await this.mark(anchor, {
      status: 'completed',
      compared: scored.length,
      total: scored.length,
      capped: meta.capped,
      message: 'No score was high enough to change this report.',
      finishedAt: new Date(),
    });
    await safeNotify({
      recipient: anchor.reporter,
      kind: 'system',
      title: 'Your report is filed',
      body: `We compared "${anchor.title}" with existing reports. Nothing scored 5 or higher, so its state was left unchanged. It will be compared again when a new report arrives.`,
      item: anchor._id,
    });
  }

  async openReviews(anchor, entries, meta) {
    const lostIds = new Set();
    for (const entry of entries) {
      const lost = anchor.type === 'lost' ? anchor : entry.other;
      const found = anchor.type === 'found' ? anchor : entry.other;
      const freshLost = await Item.findById(lost._id);
      const freshFound = await Item.findById(found._id);
      if (!freshLost || !freshFound) continue;
      if (!['open', 'under_review'].includes(freshLost.status)) continue;
      if (freshFound.status !== 'unclaimed') continue;
      await MatchReview.findOneAndUpdate(
        { lostItem: freshLost._id, foundItem: freshFound._id, decision: 'pending' },
        {
          $set: {
            score: entry.analysis.score,
            confidence: entry.analysis.confidence || 'medium',
            reasoning: entry.analysis.reasoning || '',
            matchedAttributes: entry.analysis.matchedAttributes || [],
            conflictingAttributes: entry.analysis.conflictingAttributes || [],
            source: entry.analysis.source || 'gemini',
            imageUsed: Boolean(entry.analysis.imageUsed),
            imageSkippedReason: entry.analysis.imageSkippedReason || '',
          },
          $setOnInsert: {
            decision: 'pending',
            lostItem: freshLost._id,
            foundItem: freshFound._id,
          },
        },
        { upsert: true, new: true }
      );
      if (freshLost.status === 'open') {
        await Item.updateOne(
          { _id: freshLost._id, status: 'open' },
          { $set: { status: 'under_review' } }
        );
      }
      lostIds.add(String(freshLost._id));
    }

    const top = [...entries].sort((a, b) => b.analysis.score - a.analysis.score)[0];
    for (const lostId of lostIds) {
      const lost = await Item.findById(lostId);
      if (!lost) continue;
      await safeNotify({
        recipient: lost.reporter,
        kind: 'review_update',
        title: 'A possible match is being reviewed',
        body: `Someone reported an item that may be your "${lost.title}". The strongest score was ${top.analysis.score.toFixed(1)} out of 10. A moderator will confirm it before any contact details are shared.`,
        item: lost._id,
      });
    }
    const admins = await listAdmins();
    for (const admin of admins) {
      await safeNotify({
        recipient: admin._id,
        kind: 'review_pending',
        title: 'A possible match needs a decision',
        body: `"${anchor.title}" produced ${entries.length} comparison${entries.length === 1 ? '' : 's'} between 5 and 10 that ${entries.some((entry) => entry.analysis.score > 8) ? 'were too close to reunite automatically' : 'need a moderator'}.`,
        item: anchor._id,
      });
    }
    if (anchor.type === 'found') {
      await safeNotify({
        recipient: anchor.reporter,
        kind: 'system',
        title: 'Thank you, a moderator is checking',
        body: `Your found report "${anchor.title}" looks similar to a missing item. A moderator will decide before we tell the owner it was found.`,
        item: anchor._id,
      });
    }
    await this.mark(anchor, {
      status: 'completed',
      compared: entries.length,
      total: entries.length,
      capped: Boolean(meta.capped),
      message: 'Possible matches were sent to a moderator. Contact details stay hidden until then.',
      finishedAt: new Date(),
    });
    await recordAudit({
      actor: anchor.reporter,
      action: 'sent_to_review',
      entityType: 'item',
      entityId: String(anchor._id),
      detail: { reviews: entries.length, top: top ? top.analysis.score : null },
    });
  }
}

function createDefaultMatchingService() {
  return new MatchingService();
}

module.exports = { MatchingService, createDefaultMatchingService };
