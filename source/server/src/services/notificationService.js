const Notification = require('../models/Notification');
const User = require('../models/User');
const { NOTIFICATION_KINDS } = require('../constants');
const { AppError } = require('../utils/AppError');
const { logger } = require('../logger');
const { deliverEmail } = require('./emailService');

class NotificationService {
  constructor() {
    this.io = null;
  }

  attachIo(io) {
    this.io = io || null;
  }

  async notify({ recipient, kind, title, body, item }) {
    if (!recipient) throw new AppError('A notification needs a recipient.', 422);
    if (!NOTIFICATION_KINDS.includes(kind)) throw new AppError('That notification type is not recognised.', 422);
    const safeTitle = String(title || '').trim();
    const safeBody = String(body || '').trim();
    if (safeTitle.length < 3 || safeTitle.length > 140) {
      throw new AppError('A notification title must be between 3 and 140 characters.', 422);
    }
    if (safeBody.length < 3 || safeBody.length > 1000) {
      throw new AppError('A notification body must be between 3 and 1000 characters.', 422);
    }
    const doc = await Notification.create({
      recipient,
      kind,
      title: safeTitle,
      body: safeBody,
      item: item || null,
    });
    const payload = {
      id: String(doc._id),
      kind: doc.kind,
      title: doc.title,
      body: doc.body,
      item: doc.item ? String(doc.item) : null,
      createdAt: doc.createdAt,
      readAt: null,
    };
    try {
      this.io?.to(`user:${String(recipient)}`).emit('notification', payload);
    } catch (error) {
      logger.warn('Live notification could not be pushed. It is still saved.', { message: error.message });
    }
    try {
      const user = await User.findById(recipient).select('email');
      if (user && user.email) {
        const mailed = await deliverEmail({ to: user.email, subject: safeTitle, text: safeBody });
        if (mailed.sent) {
          doc.emailDelivered = true;
          await doc.save();
        }
      }
    } catch (error) {
      logger.error('The email channel failed after the notice was saved.', { message: error.message });
    }
    return doc;
  }

  emitItem(userId, itemId, matching) {
    try {
      this.io?.to(`user:${String(userId)}`).emit('item:matching', {
        itemId: String(itemId),
        matching,
      });
    } catch (error) {
      logger.warn('Matching progress could not be pushed.', { message: error.message });
    }
  }
}

const notificationService = new NotificationService();

module.exports = { notificationService, NotificationService };
