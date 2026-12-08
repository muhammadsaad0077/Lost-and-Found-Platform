const { AppError } = require('../../utils/AppError');

function parseMatcherResponse(raw) {
  if (raw == null || typeof raw !== 'string' || !raw.trim()) {
    throw new AppError('The comparison service returned an empty response.', 502);
  }
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new AppError('The comparison service did not return JSON.', 502);
  }
  let data;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch (_error) {
    throw new AppError('The comparison JSON could not be read.', 502);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('The comparison JSON had an unexpected shape.', 502);
  }
  const numeric = Number(data.score);
  if (!Number.isFinite(numeric)) {
    throw new AppError('The comparison JSON did not include a score.', 502);
  }
  const clamped = Math.min(10, Math.max(0, numeric));
  const score = Math.round(clamped * 100) / 100;
  const confidence = ['low', 'medium', 'high'].includes(data.confidence) ? data.confidence : 'low';
  const list = (value) => (Array.isArray(value) ? value.map((entry) => String(entry).slice(0, 80)).slice(0, 12) : []);
  return {
    score,
    confidence,
    sameItemLikely: Boolean(data.sameItemLikely),
    matchedAttributes: list(data.matchedAttributes),
    conflictingAttributes: list(data.conflictingAttributes),
    reasoning: String(data.reasoning || '').replace(/\s+/g, ' ').trim().slice(0, 800),
  };
}

module.exports = { parseMatcherResponse };
