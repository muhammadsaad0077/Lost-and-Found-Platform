const mongoose = require('mongoose');
const { REVIEW_DECISIONS, REVIEW_SOURCES } = require('../constants');

const reviewSchema = new mongoose.Schema(
  {
    lostItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    foundItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    score: { type: Number, default: null },
    confidence: { type: String, enum: ['low', 'medium', 'high', ''], default: '' },
    reasoning: { type: String, default: '', maxlength: 1200 },
    matchedAttributes: { type: [String], default: [] },
    conflictingAttributes: { type: [String], default: [] },
    decision: { type: String, enum: REVIEW_DECISIONS, required: true, index: true },
    source: { type: String, enum: REVIEW_SOURCES, required: true },
    imageUsed: { type: Boolean, default: false },
    imageSkippedReason: { type: String, default: '' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    note: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

reviewSchema.index({ lostItem: 1, foundItem: 1, decision: 1 });

module.exports = mongoose.model('MatchReview', reviewSchema);
