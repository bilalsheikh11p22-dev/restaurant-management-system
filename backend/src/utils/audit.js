import { AuditLog } from '../models/AuditLog.js';
import { clientIp } from './security.js';

/** Fire-and-forget audit trail writer. Never throws into business logic. */
export const logAudit = async ({ req, user, action, entityType, entityId, details, severity = 'info' }) => {
  try {
    const actor = user || req?.user;
    await AuditLog.create({
      action,
      entityType,
      entityId: entityId ? String(entityId) : undefined,
      actorId: actor?._id,
      actorName: actor?.name || 'SYSTEM',
      actorRole: actor?.role || 'system',
      ip: req ? clientIp(req) : undefined,
      details,
      severity
    });
  } catch (err) {
    console.error('Audit log write failed:', err.message);
  }
};
