import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';
import generateToken from '../utils/generateToken.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';

const { default: app } = await import('../server.js');

function queryResult(value) {
  return {
    select: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    }
  };
}

test('registration, login, current-user, and admin authorization APIs', async () => {
  const users = [];
  const originalMethods = {
    find: User.find,
    findOne: User.findOne,
    findById: User.findById,
    create: User.create,
    ticketFind: Ticket.find,
    ticketCountDocuments: Ticket.countDocuments,
    ticketAggregate: Ticket.aggregate,
    activityFind: ActivityLog.find,
    activityCountDocuments: ActivityLog.countDocuments
  };

  const emptyChain = () => ({
    select() { return this; },
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    then(resolve, reject) { return Promise.resolve([]).then(resolve, reject); }
  });

  User.find = () => emptyChain();
  User.findOne = (filter) => queryResult(
    users.find((user) => user.email === filter.email) ?? null
  );
  User.findById = (id) => queryResult(
    users.find((user) => user._id.toString() === id.toString()) ?? null
  );
  User.create = async (input) => {
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name: input.name,
      email: input.email,
      password: await bcrypt.hash(input.password, 12),
      role: input.role ?? 'user',
      comparePassword(candidate) {
        return bcrypt.compare(candidate, this.password);
      }
    };
    users.push(user);
    return user;
  };
  Ticket.find = () => emptyChain();
  Ticket.countDocuments = async () => 0;
  Ticket.aggregate = async () => [];
  ActivityLog.find = () => emptyChain();
  ActivityLog.countDocuments = async () => 0;

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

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
    let response = await request('/api/auth/register', {
      method: 'POST',
      body: []
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Test User', email: 'not-an-email', password: 'securepass123' }
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Test User', email: 'test@example.com', password: 'short' }
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: { name: '   ', email: 'blank@example.com', password: 'securepass123' }
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Test User', email: 'long@example.com', password: 'a'.repeat(73) }
    });
    assert.equal(response.status, 400);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: {
        name: ' Test User ',
        email: 'TEST@example.com',
        password: 'securepass123',
        role: 'admin'
      }
    });
    assert.equal(response.status, 201);
    const registration = await response.json();
    assert.equal(registration.user.name, 'Test User');
    assert.equal(registration.user.role, 'user');
    assert.ok(registration.token);
    assert.notEqual(users[0].password, 'securepass123');
    assert.equal(await bcrypt.compare('securepass123', users[0].password), true);

    response = await request('/api/auth/register', {
      method: 'POST',
      body: { name: 'Duplicate User', email: 'test@example.com', password: 'securepass123' }
    });
    assert.equal(response.status, 409);

    response = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'missing@example.com', password: 'securepass123' }
    });
    assert.equal(response.status, 401);

    response = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'test@example.com', password: 'wrong-password' }
    });
    assert.equal(response.status, 401);

    response = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'test@example.com', password: 'securepass123' }
    });
    assert.equal(response.status, 200);
    const login = await response.json();
    assert.equal(login.user.role, 'user');

    response = await request('/api/auth/me');
    assert.equal(response.status, 401);

    response = await request('/api/auth/me', { token: 'not-a-valid-token' });
    assert.equal(response.status, 401);

    const expiredToken = jwt.sign(
      { sub: users[0]._id.toString() },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '-1s' }
    );
    response = await request('/api/auth/me', { token: expiredToken });
    assert.equal(response.status, 401);

    const ghostToken = generateToken(new mongoose.Types.ObjectId());
    response = await request('/api/auth/me', { token: ghostToken });
    assert.equal(response.status, 401);

    response = await request('/api/auth/me', { token: login.token });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.email, 'test@example.com');

    for (const adminPath of ['/api/admin/stats', '/api/admin/tickets', '/api/admin/activity', '/api/admin/users']) {
      response = await request(adminPath);
      assert.equal(response.status, 401);

      response = await request(adminPath, { token: login.token });
      assert.equal(response.status, 403);
    }

    const admin = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin'
    };
    users.push(admin);
    const adminToken = generateToken(admin._id);
    for (const adminPath of ['/api/admin/stats', '/api/admin/tickets', '/api/admin/activity', '/api/admin/users']) {
      response = await request(adminPath, { token: adminToken });
      assert.equal(response.status, 200);
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    User.find = originalMethods.find;
    User.findOne = originalMethods.findOne;
    User.findById = originalMethods.findById;
    User.create = originalMethods.create;
    Ticket.find = originalMethods.ticketFind;
    Ticket.countDocuments = originalMethods.ticketCountDocuments;
    Ticket.aggregate = originalMethods.ticketAggregate;
    ActivityLog.find = originalMethods.activityFind;
    ActivityLog.countDocuments = originalMethods.activityCountDocuments;
  }
});
