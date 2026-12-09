const test = require('node:test');
const assert = require('node:assert/strict');
const { buildUserPrompt, SYSTEM_PROMPT } = require('../../source/server/src/services/matching/prompts');

const lost = {
  title: 'Black wallet',
  category: 'Wallet or purse',
  color: 'black',
  brand: 'Fossil',
  distinctiveMarks: 'Torn corner',
  location: 'Library',
  eventDate: '2026-11-20',
  description: 'A black leather wallet with a torn corner.',
  privateHint: 'SECRET-HINT',
  email: 'owner@lumen.test',
};

test('the prompt carries both reports and never the private hint or email', () => {
  const prompt = buildUserPrompt(lost, { ...lost, title: 'Found wallet', privateHint: 'OTHER-SECRET' });
  assert.match(prompt, /LOST REPORT/);
  assert.match(prompt, /FOUND REPORT/);
  assert.match(prompt, /Black wallet/);
  assert.match(prompt, /Found wallet/);
  assert.equal(prompt.includes('SECRET-HINT'), false);
  assert.equal(prompt.includes('OTHER-SECRET'), false);
  assert.equal(prompt.includes('owner@lumen.test'), false);
  assert.match(SYSTEM_PROMPT, /above 8/);
  assert.match(SYSTEM_PROMPT, /single image/);
});
