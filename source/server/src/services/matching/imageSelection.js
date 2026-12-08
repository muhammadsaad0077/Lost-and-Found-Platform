function firstImageUrl(item) {
  const images = item && Array.isArray(item.images) ? item.images : [];
  const first = images.find((image) => image && image.url);
  return first ? String(first.url) : '';
}

/**
 * The model receives at most one image: the new report's first photo.
 * If the new report has none, the other report's first photo is used.
 */
function chooseComparisonImage(newItem, otherItem) {
  const own = firstImageUrl(newItem);
  if (own) return { url: own, owner: 'new' };
  const other = firstImageUrl(otherItem);
  if (other) return { url: other, owner: 'existing' };
  return { url: '', owner: 'none' };
}

function isPublicImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_error) {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.localhost')) return false;
  if (host === '127.0.0.1' || host === '0.0.0.0' || host === '::1') return false;
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return false;
  return true;
}

module.exports = { chooseComparisonImage, firstImageUrl, isPublicImageUrl };
