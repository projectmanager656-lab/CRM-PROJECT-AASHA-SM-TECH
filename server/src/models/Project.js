import mongoose from 'mongoose';

const deliverableSchema = new mongoose.Schema(
  {
    deliverableId: {
      type: String,
      default: () => `DEL-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Pending', 'Submitted', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    reviewNotes: { type: String, default: '' },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const milestoneSchema = new mongoose.Schema(
  {
    milestoneId: {
      type: String,
      default: () => `MS-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: '' },
    startDate: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Not Started', 'In Progress', 'Blocked', 'Completed', 'Cancelled'],
      default: 'Not Started',
    },
    blockedReason: { type: String, default: '' },
    weight: { type: Number, default: 1, min: 1 },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    deliverables: [deliverableSchema],
    order: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const riskSchema = new mongoose.Schema(
  {
    riskId: {
      type: String,
      default: () => `RSK-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
    },
    probability: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    impact: { type: String, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: '' },
    mitigationPlan: { type: String, default: '' },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Open', 'Mitigated', 'Resolved', 'Closed'],
      default: 'Open',
    },
    resolutionNotes: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    docId: {
      type: String,
      default: () => `DOC-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, default: 'File' },
    url: { type: String, default: '' },
    size: { type: Number, default: 0 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByName: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const commentSchema = new mongoose.Schema(
  {
    commentId: {
      type: String,
      default: () => `CMT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    userAvatar: { type: String, default: '' },
    content: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const dependencySchema = new mongoose.Schema(
  {
    depId: {
      type: String,
      default: () => `DEP-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    dependsOnProject: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    dependsOnMilestoneId: { type: String, default: '' },
    delayReason: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Open', 'Resolved', 'Blocking'],
      default: 'Open',
    },
  },
  { _id: false }
);

const teamMemberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    role: { type: String, default: 'Member' },
    responsibilities: { type: String, default: '' },
    assignedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const historySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    projectId: {
      type: String,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    scope: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      enum: ['Tech', 'Non-Tech'],
      required: true,
      default: 'Tech',
    },
    status: {
      type: String,
      enum: ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled', 'Archived'],
      default: 'Planning',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
      index: true,
    },
    health: {
      type: String,
      enum: ['On Track', 'At Risk', 'Delayed'],
      default: 'On Track',
      index: true,
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    actualStartDate: {
      type: Date,
      default: null,
    },
    actualCompletionDate: {
      type: Date,
      default: null,
    },
    closureNotes: {
      type: String,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ownerName: {
      type: String,
      default: '',
    },
    sharedWith: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    team: [teamMemberSchema],
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    deal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deal',
      default: null,
      index: true,
    },
    handover: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Handover',
      default: null,
      index: true,
    },
    department: {
      type: String,
      trim: true,
      default: 'PROJECT MANAGEMENT',
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
      index: true,
    },
    teamName: {
      type: String,
      trim: true,
      default: '',
    },
    budget: {
      type: Number,
      default: 0,
    },
    approvedBudget: {
      type: Number,
      default: 0,
    },
    actualCost: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    budgetNotes: {
      type: String,
      default: '',
    },
    milestones: [milestoneSchema],
    dependencies: [dependencySchema],
    risks: [riskSchema],
    documents: [documentSchema],
    comments: [commentSchema],
    history: [historySchema],
    changeRequests: [
      new mongoose.Schema(
        {
          requestId: {
            type: String,
            default: () => `CR-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
          },
          title: { type: String, required: true, trim: true },
          type: { type: String, default: 'Scope' },
          description: { type: String, default: '' },
          impact: { type: String, default: 'Medium' },
          proposedBudget: { type: Number, default: 0 },
          proposedDeadline: { type: Date, default: null },
          status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
          decisionNotes: { type: String, default: '' },
          requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          requestedByName: { type: String, default: '' },
          reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          reviewedByName: { type: String, default: '' },
          reviewedAt: { type: Date, default: null },
          createdAt: { type: Date, default: Date.now },
        },
        { _id: false }
      ),
    ],
    approvalStatus: {
      type: String,
      enum: ['Pending', 'In Review', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

projectSchema.index({ status: 1 });
projectSchema.index({ category: 1 });
projectSchema.index({ department: 1 });
projectSchema.index({ clientId: 1 });
projectSchema.index({ sharedWith: 1 });
projectSchema.index({ isArchived: 1 });

projectSchema.pre('validate', function (next) {
  if (this.startDate && this.dueDate && this.dueDate < this.startDate) {
    this.invalidate('dueDate', 'Due date must be on or after start date');
  }
  next();
});

projectSchema.pre('save', async function (next) {
  if (!this.projectId) {
    try {
      const year = new Date().getFullYear();
      const count = await mongoose.models.Project.countDocuments();
      this.projectId = `PRJ-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.projectId = `PRJ-${Date.now().toString().slice(-6)}`;
    }
  }
  next();
});

export default mongoose.models.Project || mongoose.model('Project', projectSchema, 'projects');
