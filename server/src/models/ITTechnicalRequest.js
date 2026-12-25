import mongoose from 'mongoose';

const { Schema } = mongoose;

const infoRequestSchema = new Schema(
  {
    infoId: {
      type: String,
      default: () => `INF-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    askedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    askedByName: { type: String, default: '' },
    question: { type: String, required: true, trim: true },
    response: { type: String, default: '', trim: true },
    respondedAt: { type: Date, default: null },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    respondedByName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attachmentSchema = new Schema(
  {
    attachmentId: {
      type: String,
      default: () => `ATT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    name: { type: String, required: true, trim: true },
    storedFilename: { type: String, default: '' },
    url: { type: String, default: '' },
    size: { type: Number, default: 0 },
    type: { type: String, default: 'File' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByName: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const commentSchema = new Schema(
  {
    commentId: {
      type: String,
      default: () => `CMT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    userAvatar: { type: String, default: '' },
    content: { type: String, required: true, trim: true },
    isInternal: { type: Boolean, default: false },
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

const technicalRequestSchema = new Schema(
  {
    requestId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: [
        'Website Development',
        'CRM Development',
        'Software Development',
        'Website Maintenance',
        'WhatsApp API / Account Management / Bulk Campaign / Chatbot',
        'Payment Gateway Accounts',
        'Bug Fixing',
        'Hosting / Server Management',
        'Domain / SSL Management',
        'Technical Support',
      ],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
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
    requester: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    requesterName: {
      type: String,
      default: '',
    },
    requesterEmail: {
      type: String,
      default: '',
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    ownerName: {
      type: String,
      default: '',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
      index: true,
    },
    urgency: {
      type: String,
      enum: ['Standard', 'Expedited', 'Critical'],
      default: 'Standard',
      index: true,
    },
    businessImpact: {
      type: String,
      enum: ['Low', 'Moderate', 'High', 'Severe'],
      default: 'Moderate',
      index: true,
    },
    status: {
      type: String,
      enum: [
        'Draft',
        'Submitted',
        'Under Review',
        'More Info Requested',
        'Revision Requested',
        'Approved',
        'Rejected',
        'Converted to Project',
        'Converted to Task',
        'Converted to Bug',
        'Converted to Ticket',
        'Closed',
        'Archived',
      ],
      default: 'Submitted',
      index: true,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    slaResponseHours: {
      type: Number,
      default: 8,
    },
    slaResolutionHours: {
      type: Number,
      default: 48,
    },
    slaResponseDueAt: {
      type: Date,
      default: null,
    },
    firstResponseAt: {
      type: Date,
      default: null,
    },
    slaDueAt: {
      type: Date,
      default: null,
      index: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    revisionNotes: {
      type: String,
      default: '',
    },
    escalationReason: {
      type: String,
      default: '',
    },
    isEscalated: {
      type: Boolean,
      default: false,
      index: true,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalatedByName: {
      type: String,
      default: '',
    },
    escalationLevel: {
      type: Number,
      default: 0,
    },
    attachments: [attachmentSchema],
    infoRequests: [infoRequestSchema],
    comments: [commentSchema],
    history: [historySchema],

    // Linked Records
    linkedProject: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    linkedProjectName: {
      type: String,
      default: '',
    },
    linkedTask: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
      index: true,
    },
    linkedTaskTitle: {
      type: String,
      default: '',
    },
    linkedBug: {
      type: Schema.Types.ObjectId,
      ref: 'ITBug',
      default: null,
      index: true,
    },
    linkedTicket: {
      type: Schema.Types.ObjectId,
      ref: 'ITTicket',
      default: null,
      index: true,
    },
    mergedInto: {
      type: Schema.Types.ObjectId,
      ref: 'ITTechnicalRequest',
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

technicalRequestSchema.index({ status: 1, priority: 1, dueDate: 1 });

const SLA_BY_PRIORITY = {
  Urgent: { responseHours: 2, resolutionHours: 8 },
  High: { responseHours: 4, resolutionHours: 24 },
  Medium: { responseHours: 8, resolutionHours: 48 },
  Low: { responseHours: 24, resolutionHours: 96 },
};

technicalRequestSchema.pre('save', async function (next) {
  if (!this.requestId) {
    try {
      const year = new Date().getFullYear();
      const latest = await mongoose.models.ITTechnicalRequest
        ?.findOne({ requestId: new RegExp(`^TRQ-${year}-`) })
        .sort({ createdAt: -1 })
        .select('requestId')
        .lean();
      let seq = (await mongoose.models.ITTechnicalRequest?.countDocuments()) || 0;
      if (latest?.requestId) {
        const parsed = parseInt(latest.requestId.split('-').pop(), 10);
        if (!Number.isNaN(parsed) && parsed >= seq) seq = parsed;
      }
      this.requestId = `TRQ-${year}-${String(seq + 1).padStart(4, '0')}`;
    } catch {
      this.requestId = `TRQ-${Date.now().toString().slice(-6)}`;
    }
  }

  const targets = SLA_BY_PRIORITY[this.priority] || SLA_BY_PRIORITY.Medium;
  const baseTime = this.createdAt ? new Date(this.createdAt) : new Date();
  if (!this.slaResponseHours || this.isModified('priority')) {
    this.slaResponseHours = targets.responseHours;
  }
  if (!this.slaResolutionHours || this.isModified('priority')) {
    this.slaResolutionHours = targets.resolutionHours;
  }
  if (!this.slaResponseDueAt) {
    this.slaResponseDueAt = new Date(baseTime.getTime() + targets.responseHours * 60 * 60 * 1000);
  }
  if (!this.slaDueAt || this.isModified('dueDate') || (this.isModified('priority') && !this.dueDate)) {
    this.slaDueAt = this.dueDate
      ? new Date(this.dueDate)
      : new Date(baseTime.getTime() + targets.resolutionHours * 60 * 60 * 1000);
  }

  next();
});

const ITTechnicalRequest =
  mongoose.models.ITTechnicalRequest ||
  mongoose.model('ITTechnicalRequest', technicalRequestSchema, 'it_technical_requests');

export default ITTechnicalRequest;
