import mongoose from 'mongoose';

const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const ACTIVITY_ACTIONS = [
  'TICKET_CREATED',
  'TICKET_UPDATED',
  'STATUS_CHANGED',
  'COMMENT_ADDED',
  'TICKET_RESOLVED',
  'TICKET_DELETED'
];
const USER_ROLES = ['user', 'admin'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sendBadRequest(res, message) {
  return res.status(400).json({ message });
}

/**
 * Validates that a route parameter is a syntactically valid MongoDB ObjectId.
 */
export function validateObjectIdParam(paramName = 'ticketId') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.isValidObjectId(value)) {
      return sendBadRequest(res, `Invalid ${paramName}.`);
    }
    return next();
  };
}

/**
 * Validates query parameters for ticket listing (`status`, `priority`, `page`, `limit`).
 */
export function validateTicketQuery(req, res, next) {
  const { status, priority, search, page, limit } = req.query;

  if (status !== undefined && status !== '' && !TICKET_STATUSES.includes(status)) {
    return sendBadRequest(res, `Status filter must be one of: ${TICKET_STATUSES.join(', ')}.`);
  }
  if (priority !== undefined && priority !== '' && !TICKET_PRIORITIES.includes(priority)) {
    return sendBadRequest(res, `Priority filter must be one of: ${TICKET_PRIORITIES.join(', ')}.`);
  }
  if (search !== undefined && (typeof search !== 'string' || search.length > 200)) {
    return sendBadRequest(res, 'Search query must be a string up to 200 characters.');
  }
  if (page !== undefined && (!/^\d+$/.test(String(page)) || Number.parseInt(page, 10) < 1)) {
    return sendBadRequest(res, 'Page must be a positive integer.');
  }
  if (
    limit !== undefined
    && (!/^\d+$/.test(String(limit)) || Number.parseInt(limit, 10) < 1 || Number.parseInt(limit, 10) > 100)
  ) {
    return sendBadRequest(res, 'Limit must be an integer between 1 and 100.');
  }

  return next();
}

/**
 * Validates query parameters for `GET /api/admin/activity` to prevent operator injection.
 */
export function validateActivityQuery(req, res, next) {
  const { action, ticketId, page, limit } = req.query;

  if (action !== undefined && action !== '' && !ACTIVITY_ACTIONS.includes(action)) {
    return sendBadRequest(res, `Action filter must be one of: ${ACTIVITY_ACTIONS.join(', ')}.`);
  }
  if (ticketId !== undefined && ticketId !== '' && !mongoose.isValidObjectId(ticketId)) {
    return sendBadRequest(res, 'Invalid ticket ID filter.');
  }
  if (page !== undefined && (!/^\d+$/.test(String(page)) || Number.parseInt(page, 10) < 1)) {
    return sendBadRequest(res, 'Page must be a positive integer.');
  }
  if (
    limit !== undefined
    && (!/^\d+$/.test(String(limit)) || Number.parseInt(limit, 10) < 1 || Number.parseInt(limit, 10) > 100)
  ) {
    return sendBadRequest(res, 'Limit must be an integer between 1 and 100.');
  }

  return next();
}

/**
 * Validates query parameters for `GET /api/admin/users`.
 */
export function validateUserListQuery(req, res, next) {
  const { role } = req.query;
  if (role !== undefined && role !== '' && !USER_ROLES.includes(role)) {
    return sendBadRequest(res, `Role filter must be one of: ${USER_ROLES.join(', ')}.`);
  }
  return next();
}

function validateTicketFields(body, { requireAll }) {
  const { subject, description, category } = body;

  if (requireAll || subject !== undefined) {
    if (typeof subject !== 'string' || subject.trim().length < 3 || subject.trim().length > 160) {
      return 'Subject must be between 3 and 160 characters.';
    }
  }

  if (requireAll || description !== undefined) {
    if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 10000) {
      return 'Description must be between 5 and 10000 characters.';
    }
  }

  if (category !== undefined) {
    if (typeof category !== 'string' || category.trim().length === 0 || category.trim().length > 80) {
      return 'Category must be a non-empty string up to 80 characters.';
    }
  }

  return null;
}

/**
 * Validates request body for `POST /api/tickets`.
 */
export function validateCreateTicket(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }

  const error = validateTicketFields(req.body, { requireAll: true });
  if (error) return sendBadRequest(res, error);

  req.body = {
    subject: req.body.subject.trim(),
    description: req.body.description.trim(),
    ...(req.body.category !== undefined ? { category: req.body.category.trim() } : {})
  };
  return next();
}

/**
 * Validates request body for `PUT / PATCH /api/tickets/:ticketId`.
 */
export function validateUpdateTicket(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }

  const hasEditableField = ['subject', 'description', 'category'].some(
    (field) => req.body[field] !== undefined
  );
  if (!hasEditableField) {
    return sendBadRequest(res, 'Provide at least one editable ticket field (subject, description, or category).');
  }

  const error = validateTicketFields(req.body, { requireAll: false });
  if (error) return sendBadRequest(res, error);

  req.body = {
    ...(req.body.subject !== undefined ? { subject: req.body.subject.trim() } : {}),
    ...(req.body.description !== undefined ? { description: req.body.description.trim() } : {}),
    ...(req.body.category !== undefined ? { category: req.body.category.trim() } : {})
  };
  return next();
}

/**
 * Validates request body for `PATCH /api/admin/tickets/:ticketId/status`.
 */
export function validateAdminStatusUpdate(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }
  if (!TICKET_STATUSES.includes(req.body.status)) {
    return sendBadRequest(res, `Status must be one of: ${TICKET_STATUSES.join(', ')}.`);
  }
  return next();
}

/**
 * Validates request body for `PATCH /api/admin/tickets/:ticketId/priority`.
 */
export function validateAdminPriorityUpdate(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }
  if (!TICKET_PRIORITIES.includes(req.body.priority)) {
    return sendBadRequest(res, `Priority must be one of: ${TICKET_PRIORITIES.join(', ')}.`);
  }
  return next();
}

/**
 * Validates request body for `PATCH /api/admin/tickets/:ticketId`.
 */
export function validateAdminTicketUpdate(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }

  const { status, priority, assignedTo } = req.body;
  if (status === undefined && priority === undefined && assignedTo === undefined) {
    return sendBadRequest(res, 'Provide a status, priority, or assignee to update.');
  }
  if (status !== undefined && !TICKET_STATUSES.includes(status)) {
    return sendBadRequest(res, `Status must be one of: ${TICKET_STATUSES.join(', ')}.`);
  }
  if (priority !== undefined && !TICKET_PRIORITIES.includes(priority)) {
    return sendBadRequest(res, `Priority must be one of: ${TICKET_PRIORITIES.join(', ')}.`);
  }
  if (assignedTo !== undefined && assignedTo !== null && assignedTo !== '' && !mongoose.isValidObjectId(assignedTo)) {
    return sendBadRequest(res, 'Invalid assignee ID.');
  }

  return next();
}

/**
 * Validates request body for `POST /api/tickets/:ticketId/comments`.
 */
export function validateCommentBody(req, res, next) {
  if (!isPlainObject(req.body)) {
    return sendBadRequest(res, 'Request body must be a JSON object.');
  }
  if (typeof req.body.body !== 'string' || req.body.body.trim().length === 0 || req.body.body.trim().length > 5000) {
    return sendBadRequest(res, 'Comment body must be between 1 and 5000 characters.');
  }
  req.body.body = req.body.body.trim();
  return next();
}
