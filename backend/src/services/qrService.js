import crypto from 'crypto';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { emitEvent } from './socketService.js';

export const SESSION_TTL_HOURS = Number(process.env.QR_SESSION_TTL_HOURS || 8);
const QR_TOKEN_TTL_DAYS = Number(process.env.QR_TOKEN_TTL_DAYS || 0); // 0 = tokens never expire (until revoked)

export const generateQrToken = () => crypto.randomBytes(16).toString('hex');

/** Server-side QR validation: unknown / revoked / expired are reported separately for friendly error screens. */
export const resolveQrToken = async (token) => {
  if (!token || typeof token !== 'string' || token.length > 100) return { status: 'invalid' };
  const table = await Table.findOne({ activeQrToken: token });
  if (table) {
    if (QR_TOKEN_TTL_DAYS > 0 && table.qrTokenIssuedAt &&
        Date.now() - new Date(table.qrTokenIssuedAt).getTime() > QR_TOKEN_TTL_DAYS * 86400000) {
      return { status: 'expired', table };
    }
    return { status: 'ok', table };
  }
  const revoked = await Table.findOne({ revokedQrTokens: token });
  return revoked ? { status: 'revoked' } : { status: 'invalid' };
};

export const qrErrorResponse = (res, status) => {
  const map = {
    invalid: [404, 'INVALID_QR', 'This QR code is not valid. Please ask a team member for help.'],
    revoked: [410, 'REVOKED_QR', 'This QR code has been replaced. Please scan the new code on your table.'],
    expired: [410, 'EXPIRED_QR', 'This QR code has expired. Please ask a team member for a fresh one.']
  };
  const [code, errorCode, message] = map[status] || map.invalid;
  return res.status(code).json({ success: false, errorCode, message });
};

const sessionIsStale = (session) =>
  session.status === 'closed' || session.status === 'settled' || session.status === 'expired' ||
  Date.now() - new Date(session.openedAt).getTime() > SESSION_TTL_HOURS * 3600000;

/** Returns the table's live session, expiring old ones and opening a new one when needed. */
export const getOrCreateSession = async (table, createdBy = 'QR_GUEST') => {
  if (table.currentSessionId) {
    const existing = await TableSession.findById(table.currentSessionId);
    if (existing && !sessionIsStale(existing)) return existing;
    if (existing && existing.status !== 'closed' && existing.status !== 'settled') {
      existing.status = 'expired';
      existing.closedAt = new Date();
      existing.closeReason = 'Session time limit reached';
      await existing.save();
    }
  }
  const session = await TableSession.create({
    tableId: table._id,
    sessionToken: crypto.randomBytes(16).toString('hex'),
    status: 'active',
    openedAt: new Date(),
    createdBy
  });
  table.currentSessionId = session._id;
  table.status = 'occupied';
  await table.save();
  emitEvent('all', 'table:status', { tableId: table._id, status: table.status, tableName: table.tableName });
  return session;
};

/** Validates a guest's session token against the table. Prevents reading another table's data. */
export const validateGuestSession = async (table, sessionToken) => {
  if (!sessionToken) return { ok: false, code: 'SESSION_REQUIRED', message: 'Session token required' };
  const session = await TableSession.findOne({ sessionToken, tableId: table._id });
  if (!session) return { ok: false, code: 'SESSION_INVALID', message: 'Session not found for this table' };
  if (sessionIsStale(session)) return { ok: false, code: 'SESSION_EXPIRED', message: 'This table session has ended. Please scan the QR code again to start a new one.', session };
  return { ok: true, session };
};
