import mongoose from 'mongoose';

/**
 * Audit trail schema persisting event-driven actions across the ticket lifecycle.
 */
const activityLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'An activity actor is required.']
    },
    ticket: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ticket',
      required: [true, 'An activity log must reference a ticket.']
    },
    action: {
      type: String,
      required: [true, 'An activity action is required.'],
      trim: true,
      maxlength: [100, 'Activity action cannot exceed 100 characters.'],
      enum: [
        'TICKET_CREATED',
        'TICKET_UPDATED',
        'STATUS_CHANGED',
        'COMMENT_ADDED',
        'TICKET_RESOLVED',
        'TICKET_DELETED'
      ]
    },
    description: {
      type: String,
      required: [true, 'An activity description is required.'],
      trim: true,
      maxlength: [500, 'Activity description cannot exceed 500 characters.']
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  { timestamps: true }
);

activityLogSchema.index({ ticket: 1, createdAt: -1 });
activityLogSchema.index({ actor: 1, createdAt: -1 });
activityLogSchema.index({ action: 1, createdAt: -1 });
activityLogSchema.index({ createdAt: -1 });

const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

export default ActivityLog;
