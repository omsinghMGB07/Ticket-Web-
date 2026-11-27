import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Comment from '../models/Comment.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';
import { flushTicketEvents, subscribeToTicketEvent, TICKET_EVENTS } from '../services/eventService.js';
import generateToken from '../utils/generateToken.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';

const { default: app } = await import('../server.js');

function makeUserQuery(user) {
  return {
    select: async () => user,
    then(resolve, reject) {
      return Promise.resolve(user).then(resolve, reject);
    }
  };
}

function makeChainableList(items) {
  const chain = {
    select() {
      return chain;
    },
    populate() {
      return chain;
    },
    sort() {
      return chain;
    },
    skip(n) {
      this._skip = n;
      return chain;
    },
    limit(n) {
      this._limit = n;
      return chain;
    },
    then(resolve, reject) {
      const start = this._skip || 0;
      const end = this._limit !== undefined ? start + this._limit : undefined;
      return Promise.resolve(items.slice(start, end)).then(resolve, reject);
    }
  };
  return chain;
}

test('ticket management REST APIs, validation, RBAC, and event workflows', async () => {
  const userId = new mongoose.Types.ObjectId();
  const otherUserId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const users = [
    { _id: userId, name: 'Regular User', email: 'user@example.com', role: 'user' },
    { _id: otherUserId, name: 'Other User', email: 'other@example.com', role: 'user' },
    { _id: adminId, name: 'Admin User', email: 'admin@example.com', role: 'admin' }
  ];
  const tickets = [];
  const comments = [];
  const activities = [];
  const emittedEvents = [];

  const unsubscribers = Object.values(TICKET_EVENTS).map((eventName) =>
    subscribeToTicketEvent(eventName, (payload) => emittedEvents.push(payload.action))
  );

  const originals = {
    userFindById: User.findById,
    userFind: User.find,
    ticketCreate: Ticket.create,
    ticketFind: Ticket.find,
    ticketFindOne: Ticket.findOne,
    ticketFindById: Ticket.findById,
    ticketCountDocuments: Ticket.countDocuments,
    ticketAggregate: Ticket.aggregate,
    commentCreate: Comment.create,
    commentFind: Comment.find,
    commentDeleteMany: Comment.deleteMany,
    activityCreate: ActivityLog.create,
    activityFind: ActivityLog.find,
    activityCountDocuments: ActivityLog.countDocuments
  };

  function matchesFilter(doc, filter = {}) {
    return Object.entries(filter).every(([key, value]) => {
      if (key === '$or') {
        return value.some((clause) => matchesFilter(doc, clause));
      }
      if (value && typeof value === 'object' && '$regex' in value) {
        return new RegExp(value.$regex, value.$options || '').test(doc[key] || '');
      }
      if (value && typeof value === 'object' && '$in' in value) {
        return value.$in.includes(doc[key]);
      }
      return String(doc[key]) === String(value);
    });
  }

  function wrapTicket(raw) {
    return Object.assign(raw, {
      async populate() {
        return this;
      },
      async save() {
        this.updatedAt = new Date();
        return this;
      },
      async deleteOne() {
        const idx = tickets.findIndex((t) => String(t._id) === String(this._id));
        if (idx !== -1) tickets.splice(idx, 1);
      }
    });
  }

  User.findById = (id) => makeUserQuery(users.find((u) => String(u._id) === String(id)) ?? null);
  User.find = (filter = {}) => makeChainableList(users.filter((u) => matchesFilter(u, filter)));

  Ticket.create = async (input) => {
    const ticket = wrapTicket({
      _id: new mongoose.Types.ObjectId(),
      subject: input.subject,
      description: input.description,
      category: input.category || 'general',
      status: 'open',
      priority: 'medium',
      createdBy: input.createdBy,
      assignedTo: null,
      resolvedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    tickets.push(ticket);
    return ticket;
  };
  Ticket.find = (filter = {}) => makeChainableList(tickets.filter((t) => matchesFilter(t, filter)));
  Ticket.findOne = async (filter = {}) => tickets.find((t) => matchesFilter(t, filter)) ?? null;
  Ticket.findById = async (id) => tickets.find((t) => String(t._id) === String(id)) ?? null;
  Ticket.countDocuments = async (filter = {}) => tickets.filter((t) => matchesFilter(t, filter)).length;
  Ticket.aggregate = async (pipeline = []) => {
    const matchStage = pipeline.find((stage) => '$match' in stage);
    const groupStage = pipeline.find((stage) => '$group' in stage);
    const subset = matchStage
      ? tickets.filter((t) => matchesFilter(t, matchStage.$match))
      : tickets;
    const field = groupStage.$group._id.slice(1);
    const counts = new Map();
    for (const item of subset) {
      counts.set(item[field], (counts.get(item[field]) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([_id, count]) => ({ _id, count }));
  };

  Comment.create = async (input) => {
    const comment = {
      _id: new mongoose.Types.ObjectId(),
      ...input,
      createdAt: new Date(),
      async populate() {
        return this;
      }
    };
    comments.push(comment);
    return comment;
  };
  Comment.find = (filter = {}) => makeChainableList(comments.filter((c) => matchesFilter(c, filter)));
  Comment.deleteMany = async (filter = {}) => {
    for (let i = comments.length - 1; i >= 0; i -= 1) {
      if (matchesFilter(comments[i], filter)) comments.splice(i, 1);
    }
  };

  ActivityLog.create = async (input) => {
    const entry = { _id: new mongoose.Types.ObjectId(), ...input, createdAt: new Date() };
    activities.unshift(entry);
    return entry;
  };
  ActivityLog.find = (filter = {}) => makeChainableList(activities.filter((a) => matchesFilter(a, filter)));
  ActivityLog.countDocuments = async (filter = {}) => activities.filter((a) => matchesFilter(a, filter)).length;

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const userToken = generateToken(userId);
  const otherUserToken = generateToken(otherUserId);
  const adminToken = generateToken(adminId);

  async function request(path, { method = 'GET', body, token } = {}) {
    return fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
  }

  try {
    let res = await request('/api/health');
    assert.equal(res.status, 200);

    // Input & ObjectId validation
    res = await request('/api/tickets', {
      method: 'POST',
      token: userToken,
      body: { subject: 'ab', description: 'short' }
    });
    assert.equal(res.status, 400);

    res = await request('/api/tickets/not-a-valid-id', { token: userToken });
    assert.equal(res.status, 400);

    res = await request('/api/tickets?status=invalid_status', { token: userToken });
    assert.equal(res.status, 400);

    // Create two tickets (one for main user, one for other user)
    res = await request('/api/tickets', {
      method: 'POST',
      token: userToken,
      body: { subject: 'Login timeout issue', description: 'Cannot sign in from Safari.', category: 'auth' }
    });
    assert.equal(res.status, 201);
    const created = (await res.json()).ticket;

    res = await request('/api/tickets', {
      method: 'POST',
      token: otherUserToken,
      body: { subject: 'Billing invoice PDF', description: 'Invoice download returns 404.', category: 'billing' }
    });
    assert.equal(res.status, 201);
    const otherTicket = (await res.json()).ticket;

    // Cross-user isolation: user cannot view, edit, or delete another user's ticket
    res = await request(`/api/tickets/${otherTicket._id}`, { token: userToken });
    assert.equal(res.status, 403);

    res = await request(`/api/tickets/${otherTicket._id}`, {
      method: 'PUT',
      token: userToken,
      body: { subject: 'Unauthorized hijack' }
    });
    assert.equal(res.status, 403);

    res = await request(`/api/tickets/${otherTicket._id}`, {
      method: 'DELETE',
      token: userToken
    });
    assert.equal(res.status, 403);

    // Non-existent valid ObjectId returns 404
    res = await request(`/api/tickets/${new mongoose.Types.ObjectId()}`, { token: userToken });
    assert.equal(res.status, 404);

    // Search, filter & pagination (user only sees own ticket)
    res = await request('/api/tickets?search=Safari&status=open&priority=medium&page=1&limit=5', { token: userToken });
    assert.equal(res.status, 200);
    const listed = await res.json();
    assert.equal(listed.tickets.length, 1);
    assert.equal(listed.pagination.total, 1);

    // User stats
    res = await request('/api/tickets/stats', { token: userToken });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).totalTickets, 1);

    // Update ticket via PUT /api/tickets/:id
    res = await request(`/api/tickets/${created._id}`, {
      method: 'PUT',
      token: userToken,
      body: { subject: 'Safari login timeout', description: 'Updated repro steps for Safari 18.' }
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ticket.subject, 'Safari login timeout');

    // Add comment
    res = await request(`/api/tickets/${created._id}/comments`, {
      method: 'POST',
      token: userToken,
      body: { body: 'Reproduced on iOS 18 as well.' }
    });
    assert.equal(res.status, 201);

    // Admin views all tickets across users, stats & individual ticket
    res = await request('/api/admin/stats', { token: adminToken });
    assert.equal(res.status, 200);
    const adminStats = await res.json();
    assert.equal(adminStats.totalTickets, 2);
    assert.equal(adminStats.openTickets, 2);
    assert.equal(adminStats.inProgressTickets, 0);
    assert.equal(adminStats.resolvedTickets, 0);
    assert.equal(adminStats.closedTickets, 0);
    assert.equal(adminStats.highPriorityTickets, 0);

    res = await request('/api/admin/tickets?page=1&limit=10', { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).pagination.total, 2);

    res = await request(`/api/admin/tickets/${created._id}`, { token: adminToken });
    assert.equal(res.status, 200);

    // Admin priority & status dedicated endpoints + validation
    res = await request(`/api/admin/tickets/${created._id}/priority`, {
      method: 'PATCH',
      token: adminToken,
      body: { priority: 'invalid' }
    });
    assert.equal(res.status, 400);

    res = await request(`/api/admin/tickets/${created._id}/priority`, {
      method: 'PATCH',
      token: adminToken,
      body: { priority: 'urgent' }
    });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ticket.priority, 'urgent');

    res = await request(`/api/admin/tickets/${created._id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'resolved' }
    });
    assert.equal(res.status, 200);
    const resolvedTicket = (await res.json()).ticket;
    assert.equal(resolvedTicket.status, 'resolved');
    assert.ok(resolvedTicket.resolvedAt);

    // Non-admin cannot edit resolved ticket or delete non-open ticket
    res = await request(`/api/tickets/${created._id}`, {
      method: 'PUT',
      token: userToken,
      body: { subject: 'Try editing resolved' }
    });
    assert.equal(res.status, 409);

    res = await request(`/api/tickets/${created._id}`, {
      method: 'DELETE',
      token: userToken
    });
    assert.equal(res.status, 409);

    // Owner CAN delete their own open ticket
    res = await request(`/api/tickets/${otherTicket._id}`, {
      method: 'DELETE',
      token: otherUserToken
    });
    assert.equal(res.status, 204);

    // Activity logs & admin users (flush async event listeners first)
    await flushTicketEvents();
    res = await request(`/api/tickets/${created._id}/activity`, { token: userToken });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).activities.length, 6);

    res = await request('/api/admin/activity', { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).pagination.total, 8);

    res = await request('/api/admin/users', { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).users.length, 3);

    assert.deepEqual(emittedEvents, [
      TICKET_EVENTS.TICKET_CREATED,
      TICKET_EVENTS.TICKET_CREATED,
      TICKET_EVENTS.TICKET_UPDATED,
      TICKET_EVENTS.COMMENT_ADDED,
      TICKET_EVENTS.TICKET_UPDATED,
      TICKET_EVENTS.STATUS_CHANGED,
      TICKET_EVENTS.TICKET_RESOLVED,
      TICKET_EVENTS.TICKET_DELETED
    ]);
  } finally {
    unsubscribers.forEach((off) => off());
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    User.findById = originals.userFindById;
    User.find = originals.userFind;
    Ticket.create = originals.ticketCreate;
    Ticket.find = originals.ticketFind;
    Ticket.findOne = originals.ticketFindOne;
    Ticket.findById = originals.ticketFindById;
    Ticket.countDocuments = originals.ticketCountDocuments;
    Ticket.aggregate = originals.ticketAggregate;
    Comment.create = originals.commentCreate;
    Comment.find = originals.commentFind;
    Comment.deleteMany = originals.commentDeleteMany;
    ActivityLog.create = originals.activityCreate;
    ActivityLog.find = originals.activityFind;
    ActivityLog.countDocuments = originals.activityCountDocuments;
  }
});
