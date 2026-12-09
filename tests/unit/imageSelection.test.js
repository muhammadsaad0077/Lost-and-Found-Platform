const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseComparisonImage, isPublicImageUrl } = require('../../source/server/src/services/matching/imageSelection');

test('only one image is chosen, and the new report wins', () => {
  const chosen = chooseComparisonImage(
    { images: [{ url: 'https://cdn.example.com/new.jpg' }, { url: 'https://cdn.example.com/second.jpg' }] },
    { images: [{ url: 'https://cdn.example.com/old.jpg' }] }
  );
  assert.equal(chosen.url, 'https://cdn.example.com/new.jpg');
  assert.equal(chosen.owner, 'new');
});

test('the other report supplies the only image when the new report has none', () => {
  const chosen = chooseComparisonImage({}, { images: [{ url: 'https://cdn.example.com/old.jpg' }] });
  assert.equal(chosen.owner, 'existing');
});

test('only a public https image is offered to Gemini', () => {
  assert.equal(isPublicImageUrl('https://res.cloudinary.com/demo/image/upload/v1/sample.jpg'), true);
  assert.equal(isPublicImageUrl('http://example.com/a.jpg'), false);
  assert.equal(isPublicImageUrl('https://localhost/a.jpg'), false);
  assert.equal(isPublicImageUrl('https://127.0.0.1/a.jpg'), false);
  assert.equal(isPublicImageUrl('https://10.0.0.4/a.jpg'), false);
  assert.equal(isPublicImageUrl('https://user:pass@cdn.example.com/a.jpg'), false);
  assert.equal(isPublicImageUrl('not a url'), false);
});
