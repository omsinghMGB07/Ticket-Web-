import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import {
  emitTicketEvent,
  flushTicketEvents,
  getListenerCount,
  registerDefaultWorkflowSubscribers,
  subscribeToTicketEvent,
  TICKET_EVENTS
} from '../services/eventService.js';

test('eventService prevents duplicate listeners, handles async errors, and persists activity logs non-blockingly', async () => {
  const originalCreate = ActivityLog.create;
  const originalConsoleError = console.error;
  const persisted = [];
  const loggedErrors = [];

  registerDefaultWorkflowSubscribers();
  registerDefaultWorkflowSubscribers();

  for (const eventName of Object.values(TICKET_EVENTS)) {
    assert.equal(getListenerCount(eventName), 1);
  }

  ActivityLog.create = async (entry) => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    const doc = { _id: new mongoose.Types.ObjectId(), ...entry, createdAt: new Date() };
    persisted.push(doc);
    return doc;
  };
  console.error = (...args) => loggedErrors.push(args.join(' '));

  const unsubscribeFaulty = subscribeToTicketEvent(TICKET_EVENTS.TICKET_RESOLVED, async () => {
    throw new Error('Simulated downstream notification failure');
  });

  try {
    const actorId = new mongoose.Types.ObjectId();
    const ticketId = new mongoose.Types.ObjectId();

    // Emit returns immediately (non-blocking) before async persistence finishes.
    const payload = emitTicketEvent({
      actorId,
      ticketId,
      action: TICKET_EVENTS.STATUS_CHANGED,
      details: { before: { status: 'open' }, after: { status: 'resolved' } }
    });
    assert.equal(persisted.length, 0);
    assert.equal(payload.description, 'Ticket status changed from "open" to "resolved".');

    emitTicketEvent({
      actorId,
      ticketId,
      action: TICKET_EVENTS.TICKET_RESOLVED
    });

    await flushTicketEvents();
    assert.equal(persisted.length, 2);
    assert.equal(loggedErrors.length, 1);
    assert.match(loggedErrors[0], /Simulated downstream notification failure/);

    // Verify DB errors in persistence listener are also caught without crashing.
    ActivityLog.create = async () => {
      throw new Error('Simulated DB write failure');
    };
    emitTicketEvent({
      actorId,
      ticketId,
      action: TICKET_EVENTS.TICKET_CREATED,
      details: { subject: 'Outage' }
    });
    await flushTicketEvents();
    assert.equal(loggedErrors.length, 2);
    assert.match(loggedErrors[1], /Simulated DB write failure/);
  } finally {
    unsubscribeFaulty();
    ActivityLog.create = originalCreate;
    console.error = originalConsoleError;
  }
});
