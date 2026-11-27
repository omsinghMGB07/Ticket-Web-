import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../models/User.js';

test('connectDB refuses in-memory fallback outside development and connects cleanly in development', async () => {
  const previousEnv = process.env.NODE_ENV;
  const previousUri = process.env.MONGO_URI;

  try {
    // 1. Production must reject missing or placeholder MONGO_URI.
    process.env.NODE_ENV = 'production';
    process.env.MONGO_URI = 'mongodb+srv://YOUR_USERNAME:YOUR_PASSWORD@YOUR_CLUSTER/';
    await assert.rejects(() => connectDB(), /only allowed in development/i);

    process.env.MONGO_URI = '';
    await assert.rejects(() => connectDB(), /only allowed in development/i);

    // 2. Development falls back to MongoMemoryServer when placeholder is present and avoids duplicate connections.
    process.env.NODE_ENV = 'development';
    process.env.MONGO_URI = 'mongodb+srv://YOUR_USERNAME:YOUR_PASSWORD@YOUR_CLUSTER/';

    const first = await connectDB();
    assert.equal(first.isInMemory, true);
    assert.equal(first.mode, 'in-memory');
    assert.equal(mongoose.connection.readyState, 1);

    const second = await connectDB();
    assert.equal(second.connection, first.connection);
    assert.equal(second.isInMemory, true);

    // Verify real Mongoose model persistence works against the in-memory instance.
    const created = await User.create({
      name: 'InMemory Test User',
      email: 'inmemory@example.com',
      password: 'StrongPassword123!'
    });
    const found = await User.findById(created._id);
    assert.equal(found.email, 'inmemory@example.com');
  } finally {
    await disconnectDB();
    process.env.NODE_ENV = previousEnv;
    if (previousUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = previousUri;
    }
  }
});
