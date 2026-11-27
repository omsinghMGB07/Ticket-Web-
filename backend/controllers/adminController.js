import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';
import { emitTicketEvent, TICKET_EVENTS } from '../services/eventService.js';
import { buildTicketFilter, parsePagination, summarizeTicketStats } from './ticketController.js';

/**
 * Lists all tickets across all users with search, status/priority filtering, and pagination.
 */
export async function listAllTickets(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const filter = buildTicketFilter(req.query);

    const [tickets, total] = await Promise.all([
      Ticket.find(filter)
        .populate('createdBy', 'name email')
        .populate('assignedTo', 'name email')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Ticket.countDocuments(filter)
    ]);

    return res.json({
      tickets,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Retrieves any individual ticket by ID for admin inspection.
 */
export async function getTicketAsAdmin(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

    await ticket.populate([
      { path: 'createdBy', select: 'name email' },
      { path: 'assignedTo', select: 'name email' }
    ]);
    return res.json({ ticket });
  } catch (error) {
    return next(error);
  }
}

/**
 * Shared helper that applies validated admin updates, manages `resolvedAt`,
 * persists ActivityLog entries, and emits workflow events.
 */
async function applyAdminTicketChanges(ticket, changes, actorId) {
  const previousStatus = ticket.status;
  const previousValues = {
    status: ticket.status,
    priority: ticket.priority,
    assignedTo: ticket.assignedTo
  };

  Object.assign(ticket, changes);
  // Track resolution timestamp when transitioning into `resolved`, and clear it if reopened.
  ticket.resolvedAt = ticket.status === 'resolved'
    ? (previousStatus === 'resolved' ? ticket.resolvedAt : new Date())
    : null;
  await ticket.save();

  const statusChanged = previousStatus !== ticket.status;
  const action = statusChanged
    ? TICKET_EVENTS.STATUS_CHANGED
    : TICKET_EVENTS.TICKET_UPDATED;
  const description = statusChanged
    ? `Ticket status changed from "${previousStatus}" to "${ticket.status}".`
    : `Ticket updated by admin (${Object.keys(changes).join(', ')}).`;
  const details = {
    before: previousValues,
    after: {
      status: ticket.status,
      priority: ticket.priority,
      assignedTo: ticket.assignedTo
    }
  };

  emitTicketEvent({
    actorId,
    ticketId: ticket._id,
    action,
    description,
    details
  });

  if (previousStatus !== 'resolved' && ticket.status === 'resolved') {
    emitTicketEvent({
      actorId,
      ticketId: ticket._id,
      action: TICKET_EVENTS.TICKET_RESOLVED,
      description: `Ticket resolved: "${ticket.subject}"`,
      details: { resolvedAt: ticket.resolvedAt }
    });
  }

  await ticket.populate([
    { path: 'createdBy', select: 'name email' },
    { path: 'assignedTo', select: 'name email' }
  ]);
  return ticket;
}

/**
 * Updates ticket status (`PATCH /api/admin/tickets/:ticketId/status`).
 */
export async function updateTicketStatusAsAdmin(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

    const updated = await applyAdminTicketChanges(ticket, { status: req.body.status }, req.user._id);
    return res.json({ ticket: updated });
  } catch (error) {
    return next(error);
  }
}

/**
 * Updates ticket priority (`PATCH /api/admin/tickets/:ticketId/priority`).
 */
export async function updateTicketPriorityAsAdmin(req, res, next) {
  try {
    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

    const updated = await applyAdminTicketChanges(ticket, { priority: req.body.priority }, req.user._id);
    return res.json({ ticket: updated });
  } catch (error) {
    return next(error);
  }
}

/**
 * Updates ticket status, priority, or assignee together (`PATCH /api/admin/tickets/:ticketId`).
 */
export async function updateTicketAsAdmin(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.ticketId)) {
      return res.status(400).json({ message: 'Invalid ticket ID.' });
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ message: 'Request body must be a JSON object.' });
    }

    const ticket = await Ticket.findById(req.params.ticketId);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

    const { status, priority, assignedTo } = req.body;
    const changes = {};
    if (status !== undefined) changes.status = status;
    if (priority !== undefined) changes.priority = priority;

    if (assignedTo !== undefined) {
      if (assignedTo === null || assignedTo === '') {
        changes.assignedTo = null;
      } else {
        if (!mongoose.isValidObjectId(assignedTo)) {
          return res.status(400).json({ message: 'Invalid assignee ID.' });
        }
        const assignee = await User.findById(assignedTo).select('_id');
        if (!assignee) return res.status(400).json({ message: 'Assignee does not exist.' });
        changes.assignedTo = assignee._id;
      }
    }

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ message: 'Provide a status, priority, or assignee to update.' });
    }

    const updated = await applyAdminTicketChanges(ticket, changes, req.user._id);
    return res.json({ ticket: updated });
  } catch (error) {
    return next(error);
  }
}

/**
 * Returns global ticket metrics grouped by status and priority for the admin dashboard.
 */
export async function getDashboardStats(req, res, next) {
  try {
    const [total, byStatusAgg, byPriorityAgg] = await Promise.all([
      Ticket.countDocuments(),
      Ticket.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Ticket.aggregate([{ $group: { _id: '$priority', count: { $sum: 1 } } }])
    ]);

    return res.json(summarizeTicketStats(total, byStatusAgg, byPriorityAgg));
  } catch (error) {
    return next(error);
  }
}

/**
 * Lists paginated system-wide activity logs for auditing and workflow visibility.
 */
export async function listActivityLogs(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const filter = {};

    if (req.query.action) filter.action = req.query.action;
    if (req.query.ticketId) {
      if (!mongoose.isValidObjectId(req.query.ticketId)) {
        return res.status(400).json({ message: 'Invalid ticket ID filter.' });
      }
      filter.ticket = req.query.ticketId;
    }

    const [activities, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('actor', 'name email role')
        .populate('ticket', 'subject status priority')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ActivityLog.countDocuments(filter)
    ]);

    return res.json({
      activities,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Lists registered users (without password hashes) so admins can assign tickets.
 */
export async function listUsers(req, res, next) {
  try {
    const filter = {};
    if (req.query.role) filter.role = req.query.role;

    const users = await User.find(filter)
      .select('_id name email role createdAt')
      .sort({ name: 1 });

    return res.json({ users });
  } catch (error) {
    return next(error);
  }
}
