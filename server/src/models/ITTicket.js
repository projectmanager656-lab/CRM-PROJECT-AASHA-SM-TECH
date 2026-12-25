import mongoose from 'mongoose';

const { Schema } = mongoose;

const messageAttachmentSchema = new Schema(
  {
    name: { type: String, required: true },
    url: { type: String, default: '' },
    size: { type: Number, default: 0 },
    type: { type: String, default: 'File' },
  },
  { _id: false }
);

const communicationSchema = new Schema(
  {
    messageId: {
      type: String,
      default: () => `MSG-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    senderType: {
      type: String,
      enum: ['Client', 'Staff', 'System'],
      default: 'Staff',
    },
    sender: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    senderName: { type: String, default: '' },
    message: { type: String, required: true, trim: true },
    isInternalNote: { type: Boolean, default: false },
    simulatedDeliveryStatus: {
      type: String,
      enum: ['Sent', 'Delivered', 'Failed', 'Internal Only'],
      default: 'Sent',
    },
    attachments: [messageAttachmentSchema],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const historySchema = new Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ticketSchema = new Schema(
  {
    ticketId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    client: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    clientName: {
      type: String,
      default: '',
    },
    requesterName: {
      type: String,
      default: '',
      trim: true,
    },
    requesterEmail: {
      type: String,
      default: '',
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Ticket title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      enum: [
        'Website Issue',
        'Email/Server',
        'Payment Gateway',
        'WhatsApp API',
        'Bug/Incident',
        'Feature Request',
        'General Technical',
      ],
      default: 'General Technical',
      index: true,
    },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
      index: true,
    },
    status: {
      type: String,
      enum: [
        'New',
        'Assigned',
        'In Progress',
        'Awaiting Customer Response',
        'Awaiting Internal Info',
        'Escalated',
        'Resolved',
        'Awaiting Customer Confirmation',
        'Closed',
        'Reopened',
      ],
      default: 'New',
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedToName: {
      type: String,
      default: '',
    },
    watchers: [{ type: Schema.Types.ObjectId, ref: 'User' }],

    // SLA tracking
    firstResponseDueAt: { type: Date, default: null },
    firstResponseAt: { type: Date, default: null },
    resolutionDueAt: { type: Date, default: null },
    resolutionAt: { type: Date, default: null },
    slaBreached: { type: Boolean, default: false, index: true },

    troubleshootingNotes: {
      type: String,
      trim: true,
      default: '',
    },
    resolutionNotes: {
      type: String,
      trim: true,
      default: '',
    },
    closureReason: {
      type: String,
      trim: true,
      default: '',
    },

    communications: [communicationSchema],
    history: [historySchema],

    // Linked Records
    linkedProject: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    linkedBug: {
      type: Schema.Types.ObjectId,
      ref: 'ITBug',
      default: null,
      index: true,
    },
    linkedTask: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
      index: true,
    },
    mergedInto: {
      type: Schema.Types.ObjectId,
      ref: 'ITTicket',
      default: null,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

ticketSchema.index({ status: 1, priority: 1, resolutionDueAt: 1 });

ticketSchema.pre('save', async function (next) {
  if (!this.ticketId) {
    try {
      const year = new Date().getFullYear();
      const count = (await mongoose.models.ITTicket?.countDocuments()) || 0;
      this.ticketId = `TKT-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.ticketId = `TKT-${Date.now().toString().slice(-6)}`;
    }
  }

  // Auto calculate SLA targets based on priority if not already set
  if (!this.firstResponseDueAt || !this.resolutionDueAt) {
    const now = this.createdAt ? new Date(this.createdAt) : new Date();
    let respHours = 8;
    let resHours = 48;
    if (this.priority === 'Urgent') {
      respHours = 1;
      resHours = 8;
    } else if (this.priority === 'High') {
      respHours = 4;
      resHours = 24;
    } else if (this.priority === 'Low') {
      respHours = 24;
      resHours = 96;
    }
    if (!this.firstResponseDueAt) {
      this.firstResponseDueAt = new Date(now.getTime() + respHours * 60 * 60 * 1000);
    }
    if (!this.resolutionDueAt) {
      this.resolutionDueAt = new Date(now.getTime() + resHours * 60 * 60 * 1000);
    }
  }

  // Check SLA breach
  if (!this.resolutionAt && this.resolutionDueAt && new Date() > this.resolutionDueAt) {
    this.slaBreached = true;
  }

  next();
});

ticketSchema.virtual('resolutionDue').get(function () {
  return this.resolutionDueAt;
});

ticketSchema.virtual('resolutionSummary').get(function () {
  return this.resolutionNotes;
});

ticketSchema.set('toJSON', { virtuals: true });
ticketSchema.set('toObject', { virtuals: true });

const ITTicket = mongoose.models.ITTicket || mongoose.model('ITTicket', ticketSchema, 'it_tickets');
export default ITTicket;
