const test = require('node:test');
const assert = require('node:assert/strict');
const { GeminiMatcher } = require('../../source/server/src/services/matching/GeminiMatcher');

const lost = { title: 'Black wallet', description: 'Leather wallet with a tear.', category: 'Wallet or purse' };
const found = { title: 'Black wallet', description: 'Leather wallet with a tear on the steps.', category: 'Wallet or purse' };
const PUBLIC_IMAGE = 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function scoreBody(score, reasoning) {
  return jsonResponse({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ score, confidence: 'high', reasoning }) }] } }],
  });
}

function imageResponse() {
  return {
    ok: true,
    status: 200,
    url: PUBLIC_IMAGE,
    headers: { get: () => 'image/jpeg' },
    arrayBuffer: async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  };
}

test('a public image is sent once, and a private image is left out', async () => {
  const calls = [];
  const matcher = new GeminiMatcher({
    apiKey: 'test-key',
    model: 'gemini-3.5-flash-lite',
    fetchImpl: async (url, options) => {
      if (!String(url).includes(':generateContent')) return imageResponse();
      calls.push({ url: String(url), body: JSON.parse(options.body), key: options.headers['x-goog-api-key'] });
      return scoreBody(9.2, 'Same.');
    },
  });
  const vision = await matcher.compare(lost, found, { imageUrl: PUBLIC_IMAGE });
  assert.equal(vision.imageUsed, true);
  assert.equal(vision.source, 'gemini_vision');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(calls[0].url.includes('test-key'), false);
  assert.equal(calls[0].key, 'test-key');
  const parts = calls[0].body.contents[0].parts;
  assert.equal(parts.filter((part) => part.inlineData).length, 1);
  assert.equal(parts.filter((part) => part.text).length, 1);
  assert.equal(calls[0].body.systemInstruction.parts[0].text.includes('same physical object'), true);

  calls.length = 0;
  const text = await matcher.compare(lost, found, { imageUrl: 'http://localhost:5000/uploads/local.jpg' });
  assert.equal(text.imageUsed, false);
  assert.equal(text.source, 'gemini');
  assert.equal(calls[0].body.contents[0].parts.some((part) => part.inlineData), false);
  assert.equal(calls.length, 1);
});

test('image failure falls back to the written details', async () => {
  let generate = 0;
  const matcher = new GeminiMatcher({
    apiKey: 'test-key',
    fetchImpl: async (url) => {
      if (!String(url).includes(':generateContent')) return imageResponse();
      generate += 1;
      if (generate <= 2) return jsonResponse({ error: { message: 'image rejected' } }, 400);
      return scoreBody(7, 'Possible.');
    },
  });
  const result = await matcher.compare(lost, found, { imageUrl: 'https://cdn.example.com/a.jpg' });
  assert.equal(result.source, 'gemini');
  assert.equal(result.score, 7);
  assert.equal(result.imageUsed, false);
  assert.equal(generate, 3);
});

test('a missing key does not invent a score', async () => {
  const matcher = new GeminiMatcher({ apiKey: '' });
  await assert.rejects(() => matcher.compare(lost, found), /not configured/);
});
