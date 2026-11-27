import { afterAll, beforeAll, beforeEach, describe, expect, test } from '@jest/globals';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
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

describe('Support Ticket Management System — Full QA API Suite (Jest + Supertest)', () => {
  const users = [];
  const tickets = [];
  const comments = [];
  const activities = [];
  const emittedEvents = [];

  const originals = {
    userFind: User.find,
    userFindOne: User.findOne,
    userFindById: User.findById,
    userCreate: User.create,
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

  let unsubscribers = [];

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

  beforeAll(() => {
    unsubscribers = Object.values(TICKET_EVENTS).map((eventName) =>
      subscribeToTicketEvent(eventName, (payload) => emittedEvents.push(payload.action))
    );

    User.find = (filter = {}) => makeChainableList(users.filter((u) => matchesFilter(u, filter)));
    User.findOne = (filter) => makeUserQuery(users.find((u) => u.email === filter.email) ?? null);
    User.findById = (id) => makeUserQuery(users.find((u) => String(u._id) === String(id)) ?? null);
    User.create = async (input) => {
      const user = {
        _id: new mongoose.Types.ObjectId(),
        name: input.name,
        email: input.email,
        password: await bcrypt.hash(input.password, 12),
        role: input.role ?? 'user',
        createdAt: new Date(),
        comparePassword(candidate) {
          return bcrypt.compare(candidate, this.password);
        }
      };
      users.push(user);
      return user;
    };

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
      const author = users.find((u) => String(u._id) === String(input.author));
      const comment = {
        _id: new mongoose.Types.ObjectId(),
        ticket: input.ticket,
        author: input.author,
        body: input.body,
        createdAt: new Date(),
        async populate() {
          this.author = { _id: author._id, name: author.name, email: author.email, role: author.role };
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
  });

  beforeEach(() => {
    users.length = 0;
    tickets.length = 0;
    comments.length = 0;
    activities.length = 0;
    emittedEvents.length = 0;
  });

  afterAll(() => {
    unsubscribers.forEach((off) => off());
    User.find = originals.userFind;
    User.findOne = originals.userFindOne;
    User.findById = originals.userFindById;
    User.create = originals.userCreate;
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
  });

  test('1-4. Registration, login, JWT auth, role escalation guard & CORS security', async () => {
    // Reject invalid registration payloads
    const badReg = await request(app)
      .post('/api/auth/register')
      .send({ name: ' ', email: 'invalid-email', password: '123' });
    expect(badReg.status).toBe(400);

    // Register user (attempting role: admin must be ignored -> role: user)
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice QA', email: 'alice@example.com', password: 'Password123!', role: 'admin' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('user');
    expect(reg.body.token).toBeTruthy();

    // Duplicate email rejected with 409
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice Clone', email: 'alice@example.com', password: 'Password123!' });
    expect(dup.status).toBe(409);

    // Login failure & success
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'Password123!' });
    expect(login.status).toBe(200);

    // JWT /me verification
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');

    // Role-based authorization: user denied on admin routes
    const userOnAdmin = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(userOnAdmin.status).toBe(403);

    // Disallowed CORS origin rejected with 403
    const corsRejected = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil-site.example');
    expect(corsRejected.status).toBe(403);
  });

  test('5-12. Ticket CRUD, filtering, admin management, comments, events, activity logs & stats', async () => {
    const aliceRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Password123!' });
    const bobRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'Password123!' });

    const admin = await User.create({
      name: 'Admin',
      email: 'admin@example.com',
      password: 'AdminPassword123!',
      role: 'admin'
    });

    const aliceToken = aliceRes.body.token;
    const bobToken = bobRes.body.token;
    const adminToken = generateToken(admin._id);

    // Invalid ticket submission & ObjectId
    expect((await request(app).post('/api/tickets').set('Authorization', `Bearer ${aliceToken}`).send({ subject: 'x', description: 'y' })).status).toBe(400);
    expect((await request(app).get('/api/tickets/bad-object-id').set('Authorization', `Bearer ${aliceToken}`)).status).toBe(400);

    // Create tickets
    const t1 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ subject: 'Billing webhook failure', description: 'Stripe webhook returns 500.', category: 'billing' });
    expect(t1.status).toBe(201);
    const ticketId = t1.body.ticket._id;

    const t2 = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ subject: 'Dark mode contrast', description: 'Text contrast too low on cards.', category: 'bug' });
    expect(t2.status).toBe(201);
    const bobTicketId = t2.body.ticket._id;

    // Cross-user isolation
    expect((await request(app).get(`/api/tickets/${bobTicketId}`).set('Authorization', `Bearer ${aliceToken}`)).status).toBe(403);
    expect((await request(app).put(`/api/tickets/${bobTicketId}`).set('Authorization', `Bearer ${aliceToken}`).send({ subject: 'Hijack' })).status).toBe(403);
    expect((await request(app).delete(`/api/tickets/${bobTicketId}`).set('Authorization', `Bearer ${aliceToken}`)).status).toBe(403);

    // Filtering & NoSQL query-operator injection rejection
    const injectionAttempt = await request(app)
      .get('/api/tickets?search[$gt]=')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(injectionAttempt.status).toBe(400);

    const adminActionInjection = await request(app)
      .get('/api/admin/activity?action[$ne]=TICKET_CREATED')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminActionInjection.status).toBe(400);

    const filtered = await request(app)
      .get('/api/tickets?search=webhook&status=open&priority=medium&page=1&limit=5')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.tickets).toHaveLength(1);
    expect(filtered.body.pagination.total).toBe(1);

    // Edit own open ticket
    const edited = await request(app)
      .put(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ subject: '  Stripe webhook failure  ' });
    expect(edited.status).toBe(200);
    expect(edited.body.ticket.subject).toBe('Stripe webhook failure');

    // Comments by owner & admin; unauthorized user blocked
    expect((await request(app).post(`/api/tickets/${ticketId}/comments`).set('Authorization', `Bearer ${bobToken}`).send({ body: 'Snooping' })).status).toBe(403);
    expect((await request(app).post(`/api/tickets/${ticketId}/comments`).set('Authorization', `Bearer ${aliceToken}`).send({ body: 'Happening since 09:00 UTC.' })).status).toBe(201);
    expect((await request(app).post(`/api/tickets/${ticketId}/comments`).set('Authorization', `Bearer ${adminToken}`).send({ body: 'Investigating webhook signing key.' })).status).toBe(201);

    const commentsRes = await request(app)
      .get(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(commentsRes.status).toBe(200);
    expect(commentsRes.body.comments).toHaveLength(2);

    // Admin updates priority & resolves ticket
    const prioRes = await request(app)
      .patch(`/api/admin/tickets/${ticketId}/priority`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priority: 'high' });
    expect(prioRes.status).toBe(200);
    expect(prioRes.body.ticket.priority).toBe('high');

    const statusRes = await request(app)
      .patch(`/api/admin/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'resolved' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.ticket.status).toBe('resolved');
    expect(statusRes.body.ticket.resolvedAt).toBeTruthy();

    // Resolved ticket cannot be edited or deleted by regular user
    expect((await request(app).put(`/api/tickets/${ticketId}`).set('Authorization', `Bearer ${aliceToken}`).send({ subject: 'Late edit' })).status).toBe(409);
    expect((await request(app).delete(`/api/tickets/${ticketId}`).set('Authorization', `Bearer ${aliceToken}`)).status).toBe(409);

    // Bob deletes his own open ticket
    expect((await request(app).delete(`/api/tickets/${bobTicketId}`).set('Authorization', `Bearer ${bobToken}`)).status).toBe(204);

    // Flush async event listeners and verify ActivityLogs & Stats
    await flushTicketEvents();

    const ticketActivity = await request(app)
      .get(`/api/tickets/${ticketId}/activity`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(ticketActivity.status).toBe(200);
    expect(ticketActivity.body.activities).toHaveLength(7);

    const adminActivity = await request(app)
      .get('/api/admin/activity?action=TICKET_RESOLVED')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminActivity.status).toBe(200);
    expect(adminActivity.body.activities).toHaveLength(1);

    const statsRes = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body).toMatchObject({
      totalTickets: 1,
      openTickets: 0,
      inProgressTickets: 0,
      resolvedTickets: 1,
      closedTickets: 0,
      highPriorityTickets: 1
    });

    expect(emittedEvents).toEqual([
      TICKET_EVENTS.TICKET_CREATED,
      TICKET_EVENTS.TICKET_CREATED,
      TICKET_EVENTS.TICKET_UPDATED,
      TICKET_EVENTS.COMMENT_ADDED,
      TICKET_EVENTS.COMMENT_ADDED,
      TICKET_EVENTS.TICKET_UPDATED,
      TICKET_EVENTS.STATUS_CHANGED,
      TICKET_EVENTS.TICKET_RESOLVED,
      TICKET_EVENTS.TICKET_DELETED
    ]);
  });
});
