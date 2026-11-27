import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Idempotently seeds an initial administrator account from environment variables.
 * Refuses to elevate an existing non-admin account for safety.
 */
async function seedAdmin() {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || name.length > 100) {
    throw new Error('ADMIN_NAME must be set and no longer than 100 characters.');
  }
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address.');
  }
  if (
    typeof password !== 'string'
    || password.length < 12
    || Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters and no more than 72 UTF-8 bytes.');
  }

  try {
    await connectDB();
    const existingUser = await User.findOne({ email }).select('+role');

    if (existingUser) {
      if (existingUser.role !== 'admin') {
        throw new Error('That email belongs to a non-admin account; no role changes were made.');
      }

      console.log(`Admin account already exists for ${email}; no changes were made.`);
      return;
    }

    const admin = await User.create({ name, email, password, role: 'admin' });
    console.log(`Admin account created for ${admin.email}.`);
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error) => {
  console.error(`Admin seeding failed: ${error.message}`);
  process.exitCode = 1;
});
