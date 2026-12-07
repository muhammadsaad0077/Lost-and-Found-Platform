const mongoose = require('mongoose');
const { NOTIFICATION_KINDS } = require('../constants');

const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: NOTIFICATION_KINDS, required: true },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, required: true, maxlength: 1000 },
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
    readAt: { type: Date, default: null },
    emailDelivered: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
