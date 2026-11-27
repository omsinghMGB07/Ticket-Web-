import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Comment from '../models/Comment.js';
import Ticket from '../models/Ticket.js';
import User from '../models/User.js';

test('Mongoose models enforce defaults, validations, references, indexes, and password safety', () => {
  // User defaults, validation, and JSON redaction
  const user = new User({
    name: 'Jane Doe',
    email: 'JANE@Example.com',
    password: 'StrongPassword123'
  });
  assert.equal(user.validateSync(), undefined);
  assert.equal(user.email, 'jane@example.com');
  assert.equal(user.role, 'user');
  assert.equal(user.toJSON().password, undefined);

  const invalidUser = new User({ name: '', email: 'bad-email', password: '123' });
  const userErr = invalidUser.validateSync();
  assert.ok(userErr.errors.name);
  assert.ok(userErr.errors.email);
  assert.ok(userErr.errors.password);

  // Ticket references User, enforces defaults & enums, and defines search/filter indexes
  const ticket = new Ticket({
    subject: 'Cannot access billing page',
    description: 'Returning 500 error after clicking invoices.',
    createdBy: user._id
  });
  assert.equal(ticket.validateSync(), undefined);
  assert.equal(ticket.status, 'open');
  assert.equal(ticket.priority, 'medium');
  assert.equal(ticket.category, 'general');
  assert.equal(String(ticket.createdBy), String(user._id));

  const missingCreatorTicket = new Ticket({
    subject: 'Valid subject',
    description: 'Valid description text'
  });
  assert.ok(missingCreatorTicket.validateSync().errors.createdBy);

  const ticketIndexes = Ticket.schema.indexes().map(([fields]) => Object.keys(fields).join(','));
  assert.ok(ticketIndexes.includes('subject,description'));
  assert.ok(ticketIndexes.includes('createdBy,status,updatedAt'));
  assert.ok(ticketIndexes.includes('status,priority,updatedAt'));

  // Comment references both Ticket and User
  const comment = new Comment({
    ticket: ticket._id,
    author: user._id,
    body: 'Attached browser console screenshot.'
  });
  assert.equal(comment.validateSync(), undefined);
  assert.equal(String(comment.ticket), String(ticket._id));
  assert.equal(String(comment.author), String(user._id));

  const invalidComment = new Comment({ body: '' });
  const commentErr = invalidComment.validateSync();
  assert.ok(commentErr.errors.ticket);
  assert.ok(commentErr.errors.author);
  assert.ok(commentErr.errors.body);

  // ActivityLog references actor (User) and ticket (Ticket), and constrains action enum
  const log = new ActivityLog({
    actor: user._id,
    ticket: ticket._id,
    action: 'TICKET_CREATED',
    description: 'Ticket created: "Cannot access billing page"',
    details: { subject: ticket.subject }
  });
  assert.equal(log.validateSync(), undefined);

  const invalidLog = new ActivityLog({
    actor: new mongoose.Types.ObjectId(),
    ticket: ticket._id,
    action: 'ticket.invalid_action'
  });
  assert.ok(invalidLog.validateSync().errors.action);
  assert.ok(invalidLog.validateSync().errors.description);

  // Verify User email unique index and password select: false
  assert.equal(User.schema.path('email').options.unique, true);
  assert.equal(User.schema.path('password').options.select, false);
});
