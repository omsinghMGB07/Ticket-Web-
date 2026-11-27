import { EventEmitter } from 'node:events';
import ActivityLog from '../models/ActivityLog.js';

const eventBus = new EventEmitter();
eventBus.setMaxListeners(20);

const pendingEventTasks = new Set();
let defaultSubscribersRegistered = false;

/**
 * Canonical domain events emitted across the ticket lifecycle.
 */
export const TICKET_EVENTS = Object.freeze({
  TICKET_CREATED: 'TICKET_CREATED',
  TICKET_UPDATED: 'TICKET_UPDATED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  COMMENT_ADDED: 'COMMENT_ADDED',
  TICKET_RESOLVED: 'TICKET_RESOLVED',
  TICKET_DELETED: 'TICKET_DELETED'
});

/**
 * Builds a concise human-readable description when callers omit an explicit one.
 */
function buildDefaultDescription(action, details = {}) {
  switch (action) {
    case TICKET_EVENTS.TICKET_CREATED:
      return details.subject
        ? `Ticket created: "${details.subject}"`
        : 'Ticket created.';
    case TICKET_EVENTS.TICKET_UPDATED: {
      const updatedFields = details.after ? Object.keys(details.after).join(', ') : '';
      return updatedFields
        ? `Ticket updated (${updatedFields}).`
        : 'Ticket details updated.';
    }
    case TICKET_EVENTS.STATUS_CHANGED: {
      const from = details.before?.status;
      const to = details.after?.status;
      return from && to
        ? `Ticket status changed from "${from}" to "${to}".`
        : 'Ticket status changed.';
    }
    case TICKET_EVENTS.COMMENT_ADDED:
      return 'New comment added to ticket.';
    case TICKET_EVENTS.TICKET_RESOLVED:
      return 'Ticket marked as resolved.';
    case TICKET_EVENTS.TICKET_DELETED:
      return details.subject
        ? `Ticket deleted: "${details.subject}"`
        : 'Ticket deleted.';
    default:
      return `Ticket event recorded: ${action}`;
  }
}

/**
 * Tracks an async listener task and ensures errors are caught cleanly
 * without crashing the process or blocking HTTP responses.
 */
function trackAsyncTask(promise, contextLabel) {
  const safeTask = Promise.resolve(promise)
    .catch((error) => {
      console.error(`[EventService] Async error in ${contextLabel}:`, error);
    })
    .finally(() => {
      pendingEventTasks.delete(safeTask);
    });

  pendingEventTasks.add(safeTask);
}

/**
 * Core activity-logging listener executed asynchronously when any ticket event fires.
 */
async function persistActivityLogListener(payload) {
  await ActivityLog.create({
    actor: payload.actorId,
    ticket: payload.ticketId,
    action: payload.action,
    description: payload.description,
    details: payload.details
  });

  if (process.env.NODE_ENV !== 'test') {
    console.info(
      `[WorkflowEvent] ${payload.action} ticket=${payload.ticketId} actor=${payload.actorId} - ${payload.description}`
    );
  }
}

/**
 * Registers idempotent EventEmitter listeners for all ticket lifecycle events.
 * Guards against duplicate listener attachment even if invoked multiple times.
 */
export function registerDefaultWorkflowSubscribers() {
  if (defaultSubscribersRegistered) return;
  defaultSubscribersRegistered = true;

  for (const eventName of Object.values(TICKET_EVENTS)) {
    const handler = (payload) => {
      trackAsyncTask(persistActivityLogListener(payload), eventName);
    };
    // Ensure a single core persistence listener per event type.
    if (eventBus.listenerCount(eventName) === 0) {
      eventBus.on(eventName, handler);
    }
  }
}

/**
 * Emits a ticket lifecycle event without blocking the caller's HTTP response.
 * Ensures default subscribers are registered before emitting.
 */
export function emitTicketEvent({
  actorId,
  ticketId,
  action,
  description,
  details = {}
}) {
  registerDefaultWorkflowSubscribers();

  const payload = {
    actorId,
    ticketId,
    action,
    description: description || buildDefaultDescription(action, details),
    details,
    occurredAt: new Date()
  };

  eventBus.emit(action, payload);
  return payload;
}

/**
 * Registers an additional subscriber for a specific event and returns an unsubscribe handle.
 * Wraps async listeners safely so thrown/rejected errors are logged cleanly.
 */
export function subscribeToTicketEvent(eventName, listener) {
  const safeListener = (payload) => {
    trackAsyncTask(
      Promise.resolve().then(() => listener(payload)),
      `subscriber(${eventName})`
    );
  };

  eventBus.on(eventName, safeListener);
  return () => eventBus.off(eventName, safeListener);
}

/**
 * Waits for all in-flight asynchronous event tasks to finish (used in tests & graceful shutdown).
 */
export async function flushTicketEvents() {
  while (pendingEventTasks.size > 0) {
    await Promise.allSettled(Array.from(pendingEventTasks));
  }
}

/**
 * Exposes current listener count per event (primarily for diagnostics and tests).
 */
export function getListenerCount(eventName) {
  return eventBus.listenerCount(eventName);
}
