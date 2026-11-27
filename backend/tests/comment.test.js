import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Comment from '../models/Comment.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';
import { flushTicketEvents, TICKET_EVENTS } from '../services/eventService.js';
import generateToken from '../utils/generateToken.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';

const { default: app } = await import('../server.js');

test('comments system enforces permissions, validation, author population, and ticket integration', async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const otherUserId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const ticketId = new mongoose.Types.ObjectId();

  const users = [
    { _id: ownerId, name: 'Ticket Owner', email: 'owner@example.com', role: 'user' },
    { _id: otherUserId, name: 'Other User', email: 'other@example.com', role: 'user' },
    { _id: adminId, name: 'Support Admin', email: 'admin@example.com', role: 'admin' }
  ];

  const ticket = {
    _id: ticketId,
    subject: 'Email notifications delayed',
    description: 'Notifications take 20 minutes to arrive.',
    status: 'open',
    priority: 'medium',
    createdBy: ownerId,
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    async save() {
      return this;
    }
  };
  const comments = [];
  const activities = [];

  const originals = {
    userFindById: User.findById,
    ticketFindById: Ticket.findById,
    commentCreate: Comment.create,
    commentFind: Comment.find,
    activityCreate: ActivityLog.create
  };

  User.findById = (id) => ({
    select: async () => users.find((u) => String(u._id) === String(id)) ?? null
  });
  Ticket.findById = async (id) => (String(id) === String(ticketId) ? ticket : null);

  Comment.create = async (input) => {
    const author = users.find((u) => String(u._id) === String(input.author));
    const entry = {
      _id: new mongoose.Types.ObjectId(),
      ticket: input.ticket,
      author: input.author,
      body: input.body,
      createdAt: new Date(),
      updatedAt: new Date(),
      async populate() {
        this.author = { _id: author._id, name: author.name, email: author.email, role: author.role };
        return this;
      }
    };
    comments.push(entry);
    return entry;
  };

  Comment.find = (filter = {}) => {
    const matched = comments
      .filter((c) => String(c.ticket) === String(filter.ticket))
      .map((c) => {
        const authorId = c.author._id ?? c.author;
        const author = users.find((u) => String(u._id) === String(authorId));
        return {
          ...c,
          author: { _id: author._id, name: author.name, email: author.email, role: author.role }
        };
      });
    return {
      populate() { return this; },
      sort() { return this; },
      then(resolve, reject) {
        return Promise.resolve(matched).then(resolve, reject);
      }
    };
  };

  ActivityLog.create = async (input) => {
    const log = { _id: new mongoose.Types.ObjectId(), ...input };
    activities.push(log);
    return log;
  };

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const ownerToken = generateToken(ownerId);
  const otherToken = generateToken(otherUserId);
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
    // Unauthenticated & invalid ObjectId / body checks
    let res = await request(`/api/tickets/${ticketId}/comments`);
    assert.equal(res.status, 401);

    res = await request('/api/tickets/bad-id/comments', { token: ownerToken });
    assert.equal(res.status, 400);

    res = await request(`/api/tickets/${new mongoose.Types.ObjectId()}/comments`, { token: ownerToken });
    assert.equal(res.status, 404);

    res = await request(`/api/tickets/${ticketId}/comments`, {
      method: 'POST',
      token: ownerToken,
      body: { body: '   ' }
    });
    assert.equal(res.status, 400);

    // Other regular user cannot view or post comments
    res = await request(`/api/tickets/${ticketId}/comments`, { token: otherToken });
    assert.equal(res.status, 403);

    res = await request(`/api/tickets/${ticketId}/comments`, {
      method: 'POST',
      token: otherToken,
      body: { body: 'Unauthorized comment attempt' }
    });
    assert.equal(res.status, 403);

    // Owner adds comment
    const previousUpdatedAt = ticket.updatedAt.getTime();
    res = await request(`/api/tickets/${ticketId}/comments`, {
      method: 'POST',
      token: ownerToken,
      body: { body: '  Happening on EU region accounts.  ' }
    });
    assert.equal(res.status, 201);
    const ownerComment = (await res.json()).comment;
    assert.equal(ownerComment.body, 'Happening on EU region accounts.');
    assert.equal(ownerComment.author.name, 'Ticket Owner');
    assert.ok(ownerComment.createdAt);
    assert.ok(ticket.updatedAt.getTime() > previousUpdatedAt);

    // Admin responds on the user's ticket
    res = await request(`/api/tickets/${ticketId}/comments`, {
      method: 'POST',
      token: adminToken,
      body: { body: 'Investigating mail queue backlog now.' }
    });
    assert.equal(res.status, 201);
    const adminComment = (await res.json()).comment;
    assert.equal(adminComment.author.name, 'Support Admin');
    assert.equal(adminComment.author.role, 'admin');

    // Both owner and admin can list comments with author info and timestamps
    for (const token of [ownerToken, adminToken]) {
      res = await request(`/api/tickets/${ticketId}/comments`, { token });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.comments.length, 2);
      assert.equal(data.comments[0].author.name, 'Ticket Owner');
      assert.equal(data.comments[1].author.name, 'Support Admin');
      assert.ok(data.comments[0].createdAt);
    }

    await flushTicketEvents();
    assert.equal(activities.length, 2);
    assert.equal(activities[0].action, TICKET_EVENTS.COMMENT_ADDED);
    assert.ok(activities[0].description);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    User.findById = originals.userFindById;
    Ticket.findById = originals.ticketFindById;
    Comment.create = originals.commentCreate;
    Comment.find = originals.commentFind;
    ActivityLog.create = originals.activityCreate;
  }
});
