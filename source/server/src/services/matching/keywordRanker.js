const STOP = new Set(['the', 'and', 'with', 'from', 'that', 'this', 'item', 'lost', 'found', 'near', 'have', 'has']);

function tokens(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

function same(left, right) {
  const a = String(left || '').trim().toLowerCase();
  const b = String(right || '').trim().toLowerCase();
  return Boolean(a) && a === b;
}

/**
 * Orders candidate reports before they are sent to Gemini.
 * The number it returns is a queue rank, never a reunion score.
 */
function rankScore(anchor, candidate) {
  if (!anchor || !candidate) return 0;
  let score = 0;
  if (same(anchor.category, candidate.category)) score += 4;
  if (same(anchor.color, candidate.color)) score += 2;
  if (same(anchor.brand, candidate.brand)) score += 2;
  const left = new Set(tokens(`${anchor.title} ${anchor.description} ${anchor.distinctiveMarks}`));
  const right = new Set(tokens(`${candidate.title} ${candidate.description} ${candidate.distinctiveMarks}`));
  if (left.size && right.size) {
    let shared = 0;
    for (const word of left) if (right.has(word)) shared += 1;
    const union = left.size + right.size - shared;
    score += 2 * (shared / union);
  }
  return Math.round(score * 100) / 100;
}

function rankCandidates(anchor, candidates) {
  if (!Array.isArray(candidates)) return [];
  return [...candidates].sort((left, right) => rankScore(anchor, right) - rankScore(anchor, left));
}

module.exports = { rankScore, rankCandidates };
