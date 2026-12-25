import mongoose from 'mongoose';

const { Schema } = mongoose;

const qaResultSchema = new Schema(
  {
    qaResultId: {
      type: String,
      default: () => `QA-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    passed: { type: Boolean, required: true },
    notes: { type: String, default: '', trim: true },
    testedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    testedByName: { type: String, default: '' },
    testedAt: { type: Date, default: Date.now },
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

const bugSchema = new Schema(
  {
    bugId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Bug title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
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
    environment: {
      type: String,
      enum: ['Production', 'Staging', 'Development', 'Local', 'Client UAT'],
      default: 'Production',
      index: true,
    },
    reproductionSteps: {
      type: String,
      trim: true,
      default: '',
    },
    affectedVersion: {
      type: String,
      trim: true,
      default: '',
    },
    fixVersion: {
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
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    projectName: {
      type: String,
      default: '',
    },
    reportedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reportedByName: {
      type: String,
      default: '',
    },
    assignedDeveloper: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedDeveloperName: {
      type: String,
      default: '',
    },
    qaTester: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    qaTesterName: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: [
        'Reported',
        'Confirmed',
        'In Progress',
        'Fix In Review',
        'Ready for QA',
        'QA Testing',
        'QA Failed',
        'QA Passed',
        'Resolved',
        'Closed Verified',
        'Not Reproducible',
        'Duplicate',
        'Reopened',
      ],
      default: 'Reported',
      index: true,
    },
    rootCause: {
      type: String,
      trim: true,
      default: '',
    },
    technicalInvestigation: {
      type: String,
      trim: true,
      default: '',
    },
    releaseNotes: {
      type: String,
      trim: true,
      default: '',
    },
    notReproducibleReason: {
      type: String,
      trim: true,
      default: '',
    },
    evidence: [attachmentSchema],
    qaResults: [qaResultSchema],
    comments: [commentSchema],
    history: [historySchema],

    // Linked Records
    linkedTask: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
      index: true,
    },
    linkedTicket: {
      type: Schema.Types.ObjectId,
      ref: 'ITTicket',
      default: null,
      index: true,
    },
    linkedRequest: {
      type: Schema.Types.ObjectId,
      ref: 'ITTechnicalRequest',
      default: null,
      index: true,
    },
    mergedInto: {
      type: Schema.Types.ObjectId,
      ref: 'ITBug',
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

bugSchema.index({ status: 1, severity: 1, priority: 1 });

bugSchema.pre('save', async function (next) {
  if (!this.bugId) {
    try {
      const year = new Date().getFullYear();
      const count = (await mongoose.models.ITBug?.countDocuments()) || 0;
      this.bugId = `BUG-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.bugId = `BUG-${Date.now().toString().slice(-6)}`;
    }
  }
  next();
});

const ITBug = mongoose.models.ITBug || mongoose.model('ITBug', bugSchema, 'it_bugs');
export default ITBug;
