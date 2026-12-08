const SYSTEM_PROMPT = `You are the matching analyst for lumen, a lost-and-found service.
Your only job is to decide whether a LOST report and a FOUND report describe the same physical object.

Compare the written details of both reports. When a single image is included, use it as supporting evidence of color, shape, and distinctive marks. If no image is included, decide from the text alone. Never assume an image you were not given. Never ask for another image.

Scoring rubric. Return a number from 0 to 10, with at most one decimal place:
- 9.0 to 10: the same object. Several specific attributes agree, and nothing important conflicts.
- Above 8.0 and below 9.0: a very strong match. Only trivial wording differences remain.
- 5.0 to 8.0 inclusive: a possible match. Some attributes agree, but a person should confirm it.
- 0 to 4.9: not a match, or only the broad category is similar.

Hard caps:
- If the categories clearly differ, and no unique identifier matches (a serial, an engraving, unusual damage, or a name printed on the object), the score must be 4.0 or lower.
- If the colors clearly conflict, and the image does not resolve that conflict, the score must be 3.0 or lower.
- Place and date can support a match. They cannot raise a score above 8.0 by themselves.
- A missing field is unknown. It is not a contradiction.
- Similar stories are not evidence. The same object is evidence.

Return only a JSON object with these keys and no markdown:
- score: number
- confidence: "low", "medium", or "high"
- sameItemLikely: boolean, true only when the score is above 8
- matchedAttributes: array of short strings
- conflictingAttributes: array of short strings
- reasoning: one paragraph of at most 80 words, with no markdown

Do not wrap the JSON in backticks. Do not add any sentence before or after the JSON.`;

function formatItem(item) {
  const date = item.eventDate ? new Date(item.eventDate) : null;
  const dateText = date && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, 10)
    : 'not provided';
  return [
    `Title: ${shown(item.title)}`,
    `Category: ${shown(item.category)}`,
    `Color: ${shown(item.color, 'not provided')}`,
    `Brand: ${shown(item.brand, 'not provided')}`,
    `Distinctive marks: ${shown(item.distinctiveMarks, 'not provided')}`,
    `Place: ${shown(item.location)}`,
    `Date: ${dateText}`,
    `Description: ${shown(item.description)}`,
  ].join('\n');
}

function shown(value, fallback = 'not provided') {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text || fallback;
}

function buildUserPrompt(lost, found) {
  return [
    'Compare these two reports and return the JSON object.',
    '',
    'LOST REPORT',
    formatItem(lost || {}),
    '',
    'FOUND REPORT',
    formatItem(found || {}),
    '',
    'Return the JSON object now.',
  ].join('\n');
}

module.exports = { SYSTEM_PROMPT, buildUserPrompt, formatItem };
