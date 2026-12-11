const { AppError } = require('../../utils/AppError');

/**
 * Turns one comparison score into the only outcome the product is allowed to take.
 *
 * score > 8        automatic reunion
 * 5 <= score <= 8  moderator review
 * score < 5        no state change
 */
class MatchPolicy {
  decide(score) {
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      throw new AppError('A comparison score must be a finite number.', 422);
    }
    if (score < 0 || score > 10) {
      throw new AppError('A comparison score must be between 0 and 10.', 422);
    }
    if (score > 8) return 'auto_match';
    if (score >= 5 && score <= 8) return 'review';
    return 'ignore';
  }

  /**
   * Applies the same bands to a whole set of pairs.
   * Automatic reunion happens only when a single pair scores above 8.
   * Two pairs above 8 would name two different objects as the same one,
   * so those pairs wait for a moderator instead.
   *
   * pairs: [{ id, score }]
   */
  decideBatch(pairs) {
    if (!Array.isArray(pairs)) {
      throw new AppError('Comparisons must be a list.', 422);
    }
    const cleaned = pairs.map((pair) => {
      if (!pair || pair.id === undefined || pair.id === null || pair.id === '') {
        throw new AppError('Each comparison needs the report it belongs to.', 422);
      }
      this.decide(pair.score);
      return { id: String(pair.id), score: pair.score };
    });
    if (!cleaned.length) return { action: 'ignore', autoId: null, reviewIds: [] };

    const sorted = [...cleaned].sort((a, b) => b.score - a.score);
    const above = sorted.filter((pair) => pair.score > 8);
    if (above.length === 1) {
      return { action: 'auto_match', autoId: above[0].id, reviewIds: [] };
    }
    if (above.length > 1) {
      return {
        action: 'review',
        autoId: null,
        reviewIds: sorted.filter((pair) => pair.score >= 5).map((pair) => pair.id),
      };
    }
    const reviewIds = sorted.filter((pair) => pair.score >= 5 && pair.score <= 8).map((pair) => pair.id);
    if (reviewIds.length) return { action: 'review', autoId: null, reviewIds };
    return { action: 'ignore', autoId: null, reviewIds: [] };
  }
}

module.exports = { MatchPolicy };
