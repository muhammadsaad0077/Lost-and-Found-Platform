const test = require('node:test');
const assert = require('node:assert/strict');
const { MatchPolicy } = require('../../source/server/src/services/matching/MatchPolicy');

const policy = new MatchPolicy();

test('a score above 8 reunites, 5 to 8 waits, and below 5 changes nothing', () => {
  assert.equal(policy.decide(8.01), 'auto_match');
  assert.equal(policy.decide(10), 'auto_match');
  assert.equal(policy.decide(8), 'review');
  assert.equal(policy.decide(5), 'review');
  assert.equal(policy.decide(4.99), 'ignore');
  assert.equal(policy.decide(0), 'ignore');
});

test('a score outside 0 to 10 is refused', () => {
  assert.throws(() => policy.decide(10.01), /between 0 and 10/);
  assert.throws(() => policy.decide(Number.NaN), /finite number/);
  assert.throws(() => policy.decide('9'), /finite number/);
});

test('two scores above 8 wait for a moderator instead of reuniting both', () => {
  const decision = policy.decideBatch([
    { id: 'a', score: 9.4 },
    { id: 'b', score: 8.2 },
  ]);
  assert.equal(decision.action, 'review');
  assert.deepEqual(decision.reviewIds.sort(), ['a', 'b']);
});

test('a single score above 8 reunites only that pair', () => {
  const decision = policy.decideBatch([
    { id: 'strong', score: 9.1 },
    { id: 'weak', score: 4 },
    { id: 'possible', score: 6 },
  ]);
  assert.equal(decision.action, 'auto_match');
  assert.equal(decision.autoId, 'strong');
  assert.deepEqual(decision.reviewIds, []);
});

test('an exact 8 stays in review, and an empty list changes nothing', () => {
  assert.equal(policy.decideBatch([{ id: 'a', score: 8 }, { id: 'b', score: 5 }]).action, 'review');
  assert.deepEqual(policy.decideBatch([]), { action: 'ignore', autoId: null, reviewIds: [] });
});
