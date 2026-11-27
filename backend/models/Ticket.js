import mongoose from 'mongoose';

/**
 * Support ticket schema tracking lifecycle status, priority, ownership, and resolution time.
 */
const ticketSchema = new mongoose.Schema(
  {
    subject: {
      type: String,
      required: [true, 'A subject is required.'],
      trim: true,
      minlength: 3,
      maxlength: 160
    },
    description: {
      type: String,
      required: [true, 'A description is required.'],
      trim: true,
      minlength: 5,
      maxlength: 10000
    },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved', 'closed'],
      default: 'open'
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium'
    },
    category: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'general'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'A ticket creator is required.']
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolvedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

ticketSchema.index({ createdBy: 1, updatedAt: -1 });
ticketSchema.index({ createdBy: 1, status: 1, updatedAt: -1 });
ticketSchema.index({ assignedTo: 1, status: 1, updatedAt: -1 });
ticketSchema.index({ status: 1, priority: 1, updatedAt: -1 });
ticketSchema.index({ priority: 1, updatedAt: -1 });
ticketSchema.index({ subject: 'text', description: 'text' });

const Ticket = mongoose.model('Ticket', ticketSchema);

export default Ticket;
