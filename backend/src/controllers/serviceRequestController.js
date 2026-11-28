import { ServiceRequest } from '../models/ServiceRequest.js';
import { Table } from '../models/Table.js';
import { TableSession } from '../models/TableSession.js';
import { emitEvent } from '../services/socketService.js';
import { resolveQrToken, qrErrorResponse, validateGuestSession } from '../services/qrService.js';

export const createServiceRequest = async (req, res) => {
  try {
    const { qrToken, sessionToken, requestType, note } = req.body;
    if (!qrToken || !requestType) {
      return res.status(400).json({ success: false, message: 'Missing table token or request type' });
    }

    const TYPES = ['need_waiter', 'request_bill', 'need_water', 'need_cutlery', 'other'];
    if (!TYPES.includes(requestType)) return res.status(400).json({ success: false, message: 'Unknown request type' });

    const resolved = await resolveQrToken(qrToken);
    if (resolved.status !== 'ok') return qrErrorResponse(res, resolved.status);
    const table = resolved.table;

    const check = await validateGuestSession(table, sessionToken);
    if (!check.ok) return res.status(410).json({ success: false, errorCode: check.code, message: check.message });
    const session = check.session;
    if (requestType === 'request_bill' && session.status === 'active') {
      session.status = 'bill_requested';
      await session.save();
    }

    // Cooldown check: prevent duplicate active request of same type
    const existing = await ServiceRequest.findOne({
      tableId: table._id,
      tableSessionId: session._id,
      requestType,
      status: { $in: ['new', 'accepted', 'in_progress'] }
    });

    if (existing) {
      return res.json({
        success: true,
        message: 'A request for this is already active and assigned.',
        request: existing
      });
    }

    const request = await ServiceRequest.create({
      tableId: table._id,
      tableSessionId: session?._id,
      requestType,
      note: String(note || '').slice(0, 200),
      status: 'new'
    });

    // Alert waiter & manager
    const payload = {
      id: request._id,
      tableId: table._id,
      tableName: table.tableName,
      area: table.area,
      requestType,
      note,
      createdAt: request.createdAt,
      status: request.status
    };

    emitEvent('role:waiter', 'service-request:new', payload);
    emitEvent('role:manager', 'service-request:new', payload);

    if (requestType === 'request_bill') {
      emitEvent('role:cashier', 'service-request:new', payload);
    }

    return res.status(201).json({ success: true, request: payload });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getServiceRequests = async (req, res) => {
  try {
    const { status, waiterId } = req.query;
    const filter = {};
    if (status) {
      filter.status = status;
    } else {
      filter.status = { $in: ['new', 'accepted', 'in_progress'] };
    }
    if (waiterId) filter.assignedWaiterId = waiterId;

    const requests = await ServiceRequest.find(filter)
      .populate('tableId', 'tableName area')
      .populate('assignedWaiterId', 'name phone')
      .sort({ createdAt: -1 });

    return res.json({ success: true, requests });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updateServiceRequestStatus = async (req, res) => {
  try {
    const { status, cancelledReason } = req.body;
    if (!['accepted', 'in_progress', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const request = await ServiceRequest.findById(req.params.id).populate('tableId', 'tableName activeQrToken');
    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });

    request.status = status;
    if (req.user) {
      request.assignedWaiterId = req.user._id;
    }
    if (status === 'completed') {
      request.completedAt = new Date();
    }
    if (status === 'cancelled' && cancelledReason) {
      request.cancelledReason = cancelledReason;
    }

    await request.save();

    // Broadcast update to table QR and staff
    emitEvent('role:waiter', 'service-request:updated', request);
    emitEvent('role:manager', 'service-request:updated', request);
    if (request.tableId?.activeQrToken) {
      emitEvent(`table:${request.tableId.activeQrToken}`, 'service-request:updated', request);
    }

    return res.json({ success: true, request });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
