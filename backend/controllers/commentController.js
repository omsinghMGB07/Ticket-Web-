import Comment from '../models/Comment.js';
import { emitTicketEvent, TICKET_EVENTS } from '../services/eventService.js';
import { findAccessibleTicket } from './ticketController.js';

/**
 * Lists all comments on an accessible ticket in ascending chronological order
 * with author name, email, role, and timestamps.
 */
export async function listComments(req, res, next) {
  try {
    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);

    const comments = await Comment.find({ ticket: ticket._id })
      .populate('author', 'name email role')
      .sort({ createdAt: 1 });
    return res.json({ comments });
  } catch (error) {
    return next(error);
  }
}

/**
 * Appends a comment linked to `ticketId` and `userId`, refreshes ticket `updatedAt`,
 * and emits `ticket.comment_added`.
 */
export async function addComment(req, res, next) {
  try {
    const ticket = await findAccessibleTicket(req.params.ticketId, req.user);

    const comment = await Comment.create({
      ticket: ticket._id,
      author: req.user._id,
      body: req.body.body
    });

    ticket.updatedAt = new Date();
    await ticket.save();

    emitTicketEvent({
      actorId: req.user._id,
      ticketId: ticket._id,
      action: TICKET_EVENTS.COMMENT_ADDED,
      description: `${req.user.role === 'admin' ? 'Admin' : 'User'} added a comment.`,
      details: { commentId: comment._id, preview: comment.body.slice(0, 120) }
    });

    await comment.populate('author', 'name email role');
    return res.status(201).json({ comment });
  } catch (error) {
    return next(error);
  }
}
