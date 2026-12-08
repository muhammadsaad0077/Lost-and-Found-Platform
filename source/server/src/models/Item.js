const mongoose = require('mongoose');
const { CATEGORIES, LOST_STATUSES, FOUND_STATUSES } = require('../constants');

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    storage: { type: String, enum: ['cloudinary', 'local'], required: true },
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['lost', 'found'], required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, maxlength: 2000 },
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    color: { type: String, default: '', maxlength: 40 },
    brand: { type: String, default: '', maxlength: 60 },
    distinctiveMarks: { type: String, default: '', maxlength: 300 },
    location: { type: String, required: true, maxlength: 140 },
    eventDate: { type: Date, required: true },
    privateHint: { type: String, default: '', maxlength: 300 },
    images: { type: [imageSchema], default: [] },
    status: { type: String, required: true, index: true },
    outcome: { type: String, enum: ['', 'found', 'returned'], default: '' },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    matchedWith: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
    matchScore: { type: Number, default: null },
    matchedAt: { type: Date, default: null },
    handoverNote: { type: String, default: '', maxlength: 400 },
    seedKey: { type: String, unique: true, sparse: true },
    matching: {
      status: { type: String, enum: ['idle', 'queued', 'running', 'completed', 'failed'], default: 'idle' },
      compared: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      capped: { type: Boolean, default: false },
      message: { type: String, default: '' },
      finishedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

itemSchema.index({ title: 'text', description: 'text', distinctiveMarks: 'text', brand: 'text', location: 'text' });

itemSchema.pre('validate', function checkStatus() {
  const allowed = this.type === 'lost' ? LOST_STATUSES : FOUND_STATUSES;
  if (!allowed.includes(this.status)) {
    this.invalidate('status', `Status "${this.status}" is not valid for a ${this.type} report.`);
  }
});

module.exports = mongoose.model('Item', itemSchema);
