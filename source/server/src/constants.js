const CATEGORIES = [
  'Electronics',
  'Wallet or purse',
  'Keys',
  'Bag or luggage',
  'Documents or cards',
  'Clothing',
  'Jewelry or watch',
  'Pet',
  'Books or stationery',
  'Other',
];

const LOST_STATUSES = ['open', 'under_review', 'matched', 'returned', 'closed'];
const FOUND_STATUSES = ['unclaimed', 'matched', 'returned', 'closed'];
const ACTIVE_LOST = ['open', 'under_review'];
const NOTIFICATION_KINDS = [
  'match_found',
  'appreciation',
  'review_pending',
  'review_update',
  'system',
  'returned',
];

const REVIEW_SOURCES = ['gemini', 'gemini_vision', 'groq', 'groq_vision', 'admin', 'recorded'];
const REVIEW_DECISIONS = ['pending', 'auto_matched', 'approved', 'rejected', 'superseded'];

module.exports = {
  CATEGORIES,
  LOST_STATUSES,
  FOUND_STATUSES,
  ACTIVE_LOST,
  NOTIFICATION_KINDS,
  REVIEW_SOURCES,
  REVIEW_DECISIONS,
};
