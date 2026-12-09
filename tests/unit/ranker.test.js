const test = require('node:test');
const assert = require('node:assert/strict');
const { rankScore, rankCandidates } = require('../../source/server/src/services/matching/keywordRanker');
const { doMatch } = require('../../source/server/src/legacy/stringOverlapMatcher');

const anchor = {
  title: 'Black leather wallet',
  description: 'Folded wallet with a library card',
  category: 'Wallet or purse',
  color: 'black',
  brand: 'Fossil',
  distinctiveMarks: 'torn corner',
};

test('the refactored ranker prefers the same category and is not a lumen score', () => {
  const close = rankScore(anchor, { ...anchor, title: 'Black wallet' });
  const far = rankScore(anchor, { ...anchor, category: 'Pet', title: 'Black wallet', color: 'green', brand: '' });
  assert.ok(close > far);
  assert.ok(close <= 10);
  const ranked = rankCandidates(anchor, [
    { title: 'Green leash', category: 'Pet', description: 'For a dog', color: 'green', brand: '', distinctiveMarks: '' },
    { ...anchor },
  ]);
  assert.equal(ranked[0].category, 'Wallet or purse');
});

test('the frozen legacy matcher still returns 10 for identical titles even when categories disagree', () => {
  const score = doMatch(
    { title: 'Blue bottle', category: 'Other', description: 'metal', color: 'blue', brand: '' },
    { title: 'Blue bottle', category: 'Pet', description: 'different words entirely', color: 'red', brand: '' }
  );
  assert.equal(score, 10);
  assert.equal(doMatch(null, {}), 0);
});

test('the live matcher does not import the legacy module', () => {
  const fs = require('fs');
  const source = fs.readFileSync(require.resolve('../../source/server/src/services/matching/MatchingService'), 'utf8');
  assert.equal(source.includes('stringOverlapMatcher'), false);
  assert.equal(source.includes('doMatch'), false);
});
