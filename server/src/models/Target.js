import mongoose from 'mongoose';

// ── MEMBER CONTRIBUTION SUBSCHEMA ──────────────────────────────────────────
const memberContributionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    role: { type: String, default: 'Member' },
    weightage: { type: Number, default: 0, min: 0, max: 100 }, // e.g. 25% of team target
    allocatedTarget: { type: Number, default: 0 },
    actualAchievement: { type: Number, default: 0 },
    progressPct: { type: Number, default: 0, min: 0, max: 1000 },
    status: {
      type: String,
      enum: ['On Track', 'At Risk', 'Behind', 'Achieved'],
      default: 'On Track',
    },
  },
  { _id: false }
);

// ── MANUAL ADJUSTMENTS SUBSCHEMA ──────────────────────────────────────────
const manualAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentId: { type: String, required: true },
    proposedValue: { type: Number, required: true },
    type: {
      type: String,
      enum: ['Additive', 'Replacement'],
      default: 'Additive',
    },
    reason: { type: String, required: true },
    evidenceUrl: { type: String, default: '' },
    evidenceName: { type: String, default: '' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    submittedByName: { type: String, default: '' },
    submittedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
  },
  { _id: false }
);

// ── MILESTONES SUBSCHEMA ──────────────────────────────────────────────────
const targetMilestoneSchema = new mongoose.Schema(
  {
    milestoneId: { type: String, required: true },
    title: { type: String, required: true },
    targetDate: { type: Date, default: null },
    targetValue: { type: Number, default: 0 },
    actualValue: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed', 'Missed'],
      default: 'Pending',
    },
    achievedAt: { type: Date, default: null },
  },
  { _id: false }
);

// ── CHECK-INS SUBSCHEMA ───────────────────────────────────────────────────
const targetCheckInSchema = new mongoose.Schema(
  {
    checkInId: { type: String, required: true },
    scheduledDate: { type: Date, required: true },
    completedDate: { type: Date, default: null },
    reportedValue: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Scheduled', 'Completed', 'Missed'],
      default: 'Scheduled',
    },
  },
  { _id: false }
);

// ── RECOVERY PLANS SUBSCHEMA ──────────────────────────────────────────────
const recoveryPlanSchema = new mongoose.Schema(
  {
    planId: { type: String, required: true },
    title: { type: String, required: true },
    identifiedIssue: { type: String, required: true },
    reasonAndImpact: { type: String, default: '' },
    correctiveActions: { type: String, required: true },
    recoveryOwner: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recoveryOwnerName: { type: String, default: '' },
    deadline: { type: Date, default: null },
    expectedOutcome: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved', 'Closed'],
      default: 'Open',
    },
    linkedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    createdAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
  },
  { _id: false }
);

// ── EVIDENCE SUBSCHEMA ────────────────────────────────────────────────────
const targetEvidenceSchema = new mongoose.Schema(
  {
    evidenceId: { type: String, required: true },
    title: { type: String, required: true },
    url: { type: String, default: '' },
    fileType: { type: String, default: 'Document' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    submittedByName: { type: String, default: '' },
    submittedAt: { type: Date, default: Date.now },
    verified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false }
);

// ── COMMENTS SUBSCHEMA ────────────────────────────────────────────────────
const targetCommentSchema = new mongoose.Schema(
  {
    commentId: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    userAvatar: { type: String, default: '' },
    content: { type: String, required: true },
    isInternal: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ── HISTORY SUBSCHEMA ─────────────────────────────────────────────────────
const targetHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    performedByName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ── VERSION HISTORY SUBSCHEMA ─────────────────────────────────────────────
const targetVersionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    changedFields: { type: [String], default: [] },
    previousTargetValue: { type: Number, default: 0 },
    newTargetValue: { type: Number, default: 0 },
    reason: { type: String, default: '' },
    modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    modifiedByName: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ── MAIN TARGET SCHEMA ────────────────────────────────────────────────────
const targetSchema = new mongoose.Schema(
  {
    targetId: {
      type: String,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      enum: [
        'Sales Revenue',
        'Lead Conversion',
        'Deal Closure',
        'Task Completion',
        'Project Delivery',
        'Quality KPI',
        'Productivity',
        'Learning & Development',
        'Custom Metric',
      ],
      default: 'Sales Revenue',
      index: true,
    },
    assignmentLevel: {
      type: String,
      enum: ['Company', 'Department', 'Team', 'Individual'],
      default: 'Individual',
      index: true,
    },

    // Assignment Relationships
    department: { type: String, default: '', index: true },
    departmentCoordinator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    teamName: { type: String, default: '', index: true },
    teamLead: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    assignedToName: { type: String, default: '' },
    targetOwner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    targetOwnerName: { type: String, default: '' },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewerName: { type: String, default: '' },
    collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    memberContributions: { type: [memberContributionSchema], default: [] },

    // Measurement & Goals
    unit: {
      type: String,
      enum: ['INR', 'USD', 'Count', 'Percentage', 'Hours', 'Deals', 'Leads', 'Points'],
      default: 'INR',
    },
    baselineValue: { type: Number, default: 0 },
    targetValue: { type: Number, required: true, min: 0 },
    minimumThreshold: { type: Number, default: 0 },
    stretchGoal: { type: Number, default: 0 },
    direction: {
      type: String,
      enum: ['Higher is Better', 'Lower is Better'],
      default: 'Higher is Better',
    },
    weightage: { type: Number, default: 1, min: 0.1, max: 10 },

    // Tracking Method & Hybrid Reconciliation
    trackingMethod: {
      type: String,
      enum: ['Automatic', 'Manual', 'Hybrid'],
      default: 'Hybrid',
      index: true,
    },
    sourceModule: {
      type: String,
      enum: ['Deals', 'Tasks', 'Projects', 'Leads', 'None'],
      default: 'Deals',
    },
    sourceCriteria: {
      dealStatus: { type: [String], default: ['Won'] },
      dateField: { type: String, default: 'createdAt' },
      minDealValue: { type: Number, default: 0 },
      taskStatus: { type: [String], default: ['Completed'] },
      projectStatus: { type: [String], default: ['Completed'] },
    },
    sourceActualValue: { type: Number, default: 0 },
    manualAdjustmentValue: { type: Number, default: 0 },
    pendingAdjustmentValue: { type: Number, default: 0 },
    actualValue: { type: Number, default: 0 },
    achievementRate: { type: Number, default: 0 }, // %
    remainingGap: { type: Number, default: 0 },
    forecastValue: { type: Number, default: 0 },
    requiredPace: { type: Number, default: 0 },
    lastCalculatedAt: { type: Date, default: Date.now },

    // Period & Planning
    periodType: {
      type: String,
      enum: ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'Custom'],
      default: 'Monthly',
      index: true,
    },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null, index: true },
    periodLabel: { type: String, default: '' },
    year: { type: Number, default: () => new Date().getFullYear(), index: true },
    month: { type: Number, default: () => new Date().getMonth() + 1 },
    quarter: { type: Number, default: () => Math.floor(new Date().getMonth() / 3) + 1 },
    milestones: { type: [targetMilestoneSchema], default: [] },
    checkInSchedule: { type: [targetCheckInSchema], default: [] },

    // Hierarchy & Parent Targets
    parentTargetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Target', default: null },
    parentTargetCode: { type: String, default: '' },
    childTargetIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Target' }],
    aggregationRule: {
      type: String,
      enum: ['Sum', 'Average', 'Weighted', 'Direct Source'],
      default: 'Sum',
    },

    // Lifecycle Status & Governance
    status: {
      type: String,
      enum: [
        'Draft',
        'Pending Approval',
        'Active',
        'Under Review',
        'Achieved',
        'Not Achieved',
        'Cancelled',
        'Archived',
      ],
      default: 'Active',
      index: true,
    },
    healthCondition: {
      type: String,
      enum: ['On Track', 'At Risk', 'Behind', 'Exceeded'],
      default: 'On Track',
      index: true,
    },
    riskReason: { type: String, default: '' },
    isLocked: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false, index: true },

    // Approval Workflow
    approvalDecision: {
      type: String,
      enum: ['Pending', 'Approved', 'Changes Requested', 'Rejected'],
      default: 'Approved',
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    approvalNotes: { type: String, default: '' },

    // Operations & Subcollections
    manualAdjustments: { type: [manualAdjustmentSchema], default: [] },
    recoveryPlans: { type: [recoveryPlanSchema], default: [] },
    linkedTasks: [
      {
        taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task' },
        taskCode: { type: String, default: '' },
        title: { type: String, default: '' },
        status: { type: String, default: 'To Do' },
        progress: { type: Number, default: 0 },
      },
    ],
    linkedProjects: [
      {
        projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
        projectName: { type: String, default: '' },
        status: { type: String, default: 'Active' },
        progress: { type: Number, default: 0 },
      },
    ],
    evidence: { type: [targetEvidenceSchema], default: [] },
    comments: { type: [targetCommentSchema], default: [] },
    history: { type: [targetHistorySchema], default: [] },
    versionHistory: { type: [targetVersionSchema], default: [] },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    createdByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ── INDEXES FOR FAST REPORTING & FILTERING ─────────────────────────────────
targetSchema.index({ status: 1, healthCondition: 1 });
targetSchema.index({ category: 1, periodType: 1 });
targetSchema.index({ assignedTo: 1, year: 1, month: 1 });
targetSchema.index({ department: 1, year: 1 });
targetSchema.index({ teamName: 1, year: 1 });

// ── PRE-SAVE HOOKS ────────────────────────────────────────────────────────
targetSchema.pre('save', async function (next) {
  // 1. Auto-generate unique Target ID: TGT-YYYY-XXXX
  if (!this.targetId) {
    const year = this.year || new Date().getFullYear();
    const count = await mongoose.model('Target').countDocuments();
    this.targetId = `TGT-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  // 2. Reconcile Actual Value: sourceActualValue + approved manual adjustments
  const approvedManualTotal = (this.manualAdjustments || [])
    .filter((a) => a.status === 'Approved')
    .reduce((sum, a) => (a.type === 'Replacement' ? a.proposedValue : sum + a.proposedValue), 0);

  this.manualAdjustmentValue = approvedManualTotal;

  if (this.trackingMethod === 'Automatic') {
    this.actualValue = this.sourceActualValue || 0;
  } else if (this.trackingMethod === 'Manual') {
    this.actualValue = approvedManualTotal || this.actualValue || 0;
  } else {
    // Hybrid: Source + approved adjustments
    this.actualValue = (this.sourceActualValue || 0) + approvedManualTotal;
  }

  // 3. Calculate Achievement Rate (%) & Remaining Gap
  if (this.targetValue && this.targetValue > 0) {
    if (this.direction === 'Lower is Better') {
      if (this.actualValue <= this.targetValue) {
        this.achievementRate = 100;
      } else {
        this.achievementRate = Math.max(0, Math.round((this.targetValue / this.actualValue) * 100 * 10) / 10);
      }
      this.remainingGap = Math.max(0, this.actualValue - this.targetValue);
    } else {
      this.achievementRate = Math.round((this.actualValue / this.targetValue) * 100 * 10) / 10;
      this.remainingGap = Math.max(0, this.targetValue - this.actualValue);
    }
  } else {
    this.achievementRate = 0;
    this.remainingGap = 0;
  }

  // 4. Auto-evaluate Health Condition
  if (this.achievementRate >= 100) {
    this.healthCondition = this.achievementRate > 105 ? 'Exceeded' : 'On Track';
    if (this.status === 'Active') {
      this.status = 'Achieved';
    }
  } else {
    // If active and end date is approaching
    if (this.endDate) {
      const now = new Date();
      const end = new Date(this.endDate);
      const start = this.startDate ? new Date(this.startDate) : new Date(this.createdAt || now);
      const totalDuration = end.getTime() - start.getTime();
      const elapsed = now.getTime() - start.getTime();

      if (totalDuration > 0 && elapsed > 0) {
        const timeElapsedPct = Math.min(100, Math.max(0, (elapsed / totalDuration) * 100));
        // If elapsed time is significantly ahead of achievement
        if (timeElapsedPct > 60 && this.achievementRate < timeElapsedPct * 0.6) {
          this.healthCondition = 'Behind';
        } else if (timeElapsedPct > 40 && this.achievementRate < timeElapsedPct * 0.75) {
          this.healthCondition = 'At Risk';
        } else {
          this.healthCondition = 'On Track';
        }
      }
    }
  }

  next();
});

export default mongoose.models.Target || mongoose.model('Target', targetSchema, 'targets');
