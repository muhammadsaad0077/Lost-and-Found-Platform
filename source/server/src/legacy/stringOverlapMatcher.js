/**
 * Frozen prototype matcher, kept for characterization tests.
 * It used to decide lumens by itself. It must not be called from the live path.
 * Known defect, locked by tests: identical titles return 10 even when the categories conflict.
 */
var lastScore = 0;

function doMatch(lost, found) {
  if (!lost || !found) {
    lastScore = 0;
    return 0;
  }
  if (lost.title && found.title && String(lost.title).toLowerCase() == String(found.title).toLowerCase()) {
    lastScore = 10;
    return 10;
  }
  var blob1 = ((lost.title || '') + ' ' + (lost.description || '') + ' ' + (lost.color || '') + ' ' + (lost.brand || '')).toLowerCase();
  var blob2 = ((found.title || '') + ' ' + (found.description || '') + ' ' + (found.color || '') + ' ' + (found.brand || '')).toLowerCase();
  var words1 = blob1.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; });
  var words2 = blob2.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2; });
  var s = 0;
  if (lost.category && found.category && String(lost.category).toLowerCase() == String(found.category).toLowerCase()) {
    s = s + 3;
  } else {
    if (lost.category && found.category) {
      s = s + 0;
    }
  }
  var shared = 0;
  for (var i = 0; i < words1.length; i++) {
    if (words2.indexOf(words1[i]) !== -1) shared = shared + 1;
  }
  var denom = words1.length + words2.length;
  if (denom > 0) {
    s = s + Math.round((shared / denom) * 7);
  }
  if (lost.color && found.color && String(lost.color).toLowerCase() == String(found.color).toLowerCase()) {
    s = s + 1;
  }
  if (s > 10) s = 10;
  if (s < 0) s = 0;
  lastScore = s;
  return s;
}

function getLastScore() {
  return lastScore;
}

module.exports = { doMatch, getLastScore };
