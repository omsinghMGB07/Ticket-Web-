import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Comment from '../models/Comment.js';
import Ticket from '../models/Ticket.js';
import { emitTicketEvent, TICKET_EVENTS } from '../services/eventService.js';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parses bounded pagination parameters (`page >= 1`, `1 <= limit <= 100`).
 */
export function parsePagination(query) {
  const page = Math.max(Number.parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(Number.parseInt(query.limit, 10) || 10, 1), 100);
  return { page, limit };
}

/**
 * Builds a MongoDB filter object from status, priority, and regex-safe search params.
 */
export function buildTicketFilter(query, baseFilter = {}) {
  const filter = { ...baseFilter };

  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;
  if (query.search) {
    const escapedSearch = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { subject: { $regex: escapedSearch, $options: 'i' } },
      { description: { $regex: escapedSearch, $options: 'i' } }
    ];
  }

  return filter;
}

/**
 * Fetches a ticket by ID and enforces ownership for non-admin users.
 * Throws a 400, 404, or 403 HTTP error when invalid, missing, or unauthorized.
 */
export async function findAccessibleTicket(ticketId, user) {
  if (!mongoose.isValidObjectId(ticketId)) {
    const error = new Error('Invalid ticketId.');
    error.statusCode = 400;
    throw error;
  }

  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    const error = new Error('Ticket not found.');
    error.statusCode = 404;
    throw error;
  }

  if (user.role !== 'admin' && String(ticket.createdBy) !== String(user._id)) {
    const error = new Error('You do not have permission to access this ticket.');
    error.statusCode = 403;
    throw error;
  }

  return ticket;
}

/**
 * Creates a new support ticket for the authenticated user and emits `ticket.created`.
 */
export async function createTicket(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Request body must be a JSON object.' });
    }

    const { subject, description, category } = req.body;
    const ticket = await Ticket.create({
      subject,
      description,
      category,
      createdBy: req.user._id
    });

    emitTicketEvent({
      actorId: req.user._id,
      ticketId: ticket._id,
      action: TICKET_EVENTS.TICKET_CREATED,
      description: `Ticket created: "${ticket.subject}"`,
      details: { subject: ticket.subject, category: ticket.category, priority: ticket.priority }
    });

    return res.status(201).json({ ticket });
  } catch (error) {
    return next(error);
  }
}

/**
 * Lists tickets with search, status/priority filtering, and pagination.
 * Non-admin users only see tickets they created.
 */
export async function listTickets(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const baseFilter = req.user.role === 'admin' ? {} : { createdBy: req.user._id };
    const filter = buildTicketFilter(req.query, baseFilter);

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
 * Normalizes MongoDB count/aggregate results into explicit dashboard KPI metrics.
 */
export function summarizeTicketStats(total, byStatusAgg = [], byPriorityAgg = []) {
  const byStatus = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
  for (const item of byStatusAgg) {
    if (item?._id in byStatus) byStatus[item._id] = item.count;
  }

  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
  for (const item of byPriorityAgg) {
    if (item?._id in byPriority) byPriority[item._id] = item.count;
  }

  return {
    totalTickets: total,
    activeTickets: byStatus.open + byStatus.in_progress,
    openTickets: byStatus.open,
    inProgressTickets: byStatus.in_progress,
    resolvedTickets: byStatus.resolved,
    closedTickets: byStatus.closed,
    highPriorityTickets: byPriority.high,
    urgentPriorityTickets: byPriority.urgent,
    byStatus,
    byPriority
  };
}

/**
 * Returns dashboard summary counts scoped to the current user's tickets (or all tickets for admins).
 */
export async function getUserTicketStats(req, res, next) {
  try {
    const matchFilter = req.user.role === 'admin' ? {} : { createdBy: req.user._id };

    const [total, byStatusAgg, byPriorityAgg] = await Promise.all([
      Ticket.countDocuments(matchFilter),
      Ticket.aggregate([
        { $match: matchFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Ticket.aggregate([
        { $match: matchFilter },
        { $group: { _id: '$priority', count: { $sum: 1 } } }
      ])
    ]);

    return res.json(summarizeTicketStats(total, byStatusAgg, byPriorityAgg));
  } catch (error) {
    return next(error);
  }
}

/**
 * Retrieves a single ticket if accessible to the requesting user.
 */
export async function getTicket(req, res, next) {
  try {
    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);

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
 * Updates editable ticket fields (`subject`, `description`, `category`) and emits `ticket.updated`.
 * Non-admin users cannot edit tickets once resolved or closed.
 */
export async function updateTicket(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ message: 'Request body must be a JSON object.' });
    }

    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);

    if (req.user.role !== 'admin' && (ticket.status === 'resolved' || ticket.status === 'closed')) {
      return res.status(409).json({ message: 'Resolved or closed tickets cannot be edited.' });
    }

    const allowedFields = ['subject', 'description', 'category'];
    const changes = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) changes[field] = req.body[field];
    }

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ message: 'Provide at least one editable ticket field.' });
    }

    const before = Object.fromEntries(
      Object.keys(changes).map((field) => [field, ticket[field]])
    );
    Object.assign(ticket, changes);
    await ticket.save();

    emitTicketEvent({
      actorId: req.user._id,
      ticketId: ticket._id,
      action: TICKET_EVENTS.TICKET_UPDATED,
      description: `Ticket updated (${Object.keys(changes).join(', ')}).`,
      details: { before, after: changes }
    });

    return res.json({ ticket });
  } catch (error) {
    return next(error);
  }
}

/**
 * Deletes an open ticket and its comments while preserving the `ticket.deleted` audit log.
 */
export async function deleteTicket(req, res, next) {
  try {
    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);
    if (ticket.status !== 'open') {
      return res.status(409).json({ message: 'Only open tickets can be deleted.' });
    }

    // Emit deletion event so the audit trail retains ticket context before removing the ticket.
    emitTicketEvent({
      actorId: req.user._id,
      ticketId: ticket._id,
      action: TICKET_EVENTS.TICKET_DELETED,
      description: `Ticket deleted: "${ticket.subject}"`,
      details: { subject: ticket.subject }
    });
    await Comment.deleteMany({ ticket: ticket._id });
    await ticket.deleteOne();

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

/**
 * Lists chronological activity logs for an accessible ticket.
 */
export async function getTicketActivity(req, res, next) {
  try {
    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);

    const activities = await ActivityLog.find({ ticket: ticket._id })
      .populate('actor', 'name role')
      .sort({ createdAt: -1 });

    return res.json({ activities });
  } catch (error) {
    return next(error);
  }
}
