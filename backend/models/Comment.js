import mongoose from 'mongoose';

/**
 * Ticket comment schema linking user/admin replies to a parent support ticket.
 */
const commentSchema = new mongoose.Schema(
  {
    ticket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ticket',
      required: [true, 'A comment must reference a ticket.']
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'A comment author is required.']
    },
    body: {
      type: String,
      required: [true, 'Comment text is required.'],
      trim: true,
      minlength: 1,
      maxlength: 5000
    }
  },
  { timestamps: true }
);

commentSchema.index({ ticket: 1, createdAt: 1 });
commentSchema.index({ author: 1, createdAt: -1 });

const Comment = mongoose.model('Comment', commentSchema);

export default Comment;
