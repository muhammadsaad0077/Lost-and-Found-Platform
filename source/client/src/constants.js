export const CATEGORIES = [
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

export function formatDate(value) {
  if (!value) return 'Date not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not set';
  return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function statusLabel(item) {
  if (!item) return '';
  if (item.type === 'lost' && item.status === 'matched') return 'Found';
  if (item.type === 'found' && item.status === 'matched') return 'Matched with owner';
  const labels = {
    open: 'Still missing',
    under_review: 'With a moderator',
    unclaimed: 'Waiting for the owner',
    returned: 'Returned',
    closed: 'Closed',
  };
  return labels[item.status] || item.status;
}

export function statusTone(item) {
  if (!item) return 'neutral';
  if (item.status === 'matched' || item.status === 'returned') return 'good';
  if (item.status === 'under_review') return 'warn';
  if (item.status === 'closed') return 'neutral';
  return 'alert';
}
