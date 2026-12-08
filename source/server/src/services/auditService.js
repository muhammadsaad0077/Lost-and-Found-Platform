const AuditLog = require('../models/AuditLog');
const { logger } = require('../logger');

async function recordAudit({ actor, action, entityType, entityId, detail }) {
  if (!action || !entityType) return null;
  try {
    return await AuditLog.create({
      actor: actor || null,
      action: String(action).slice(0, 80),
      entityType: String(entityType).slice(0, 40),
      entityId: entityId ? String(entityId) : '',
      detail: detail && typeof detail === 'object' ? detail : {},
    });
  } catch (error) {
    logger.error('Audit record failed.', { message: error.message, action });
    return null;
  }
}

module.exports = { recordAudit };
