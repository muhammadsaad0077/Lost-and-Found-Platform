const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMatcherResponse } = require('../../source/server/src/services/matching/responseParser');

test('plain JSON, fenced JSON, and a score written as text are accepted', () => {
  const plain = parseMatcherResponse('{"score":9,"confidence":"high","sameItemLikely":true,"matchedAttributes":["color"],"conflictingAttributes":[],"reasoning":"Same wallet."}');
  assert.equal(plain.score, 9);
  const fenced = parseMatcherResponse('```json\n{"score":"6.5","confidence":"nope","reasoning":"Maybe."}\n```');
  assert.equal(fenced.score, 6.5);
  assert.equal(fenced.confidence, 'low');
});

test('scores outside the range are pulled back into 0 to 10', () => {
  assert.equal(parseMatcherResponse('{"score":14}').score, 10);
  assert.equal(parseMatcherResponse('note {"score":-3} thanks').score, 0);
});

test('an empty or scoreless response is refused', () => {
  assert.throws(() => parseMatcherResponse(''), /empty/);
  assert.throws(() => parseMatcherResponse('no json here'), /not return JSON/);
  assert.throws(() => parseMatcherResponse('{"reasoning":"missing"}'), /did not include a score/);
});
