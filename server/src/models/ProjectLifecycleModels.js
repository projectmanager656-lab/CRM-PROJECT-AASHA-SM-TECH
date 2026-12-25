import mongoose from 'mongoose';

const { Schema } = mongoose;

const projectTeamSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    name: { type: String, required: true, trim: true },
    department: { type: String, default: '', trim: true },
    lead: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    leadName: { type: String, default: '' },
    members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const projectAllocationSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, default: '' },
    department: { type: String, default: '', index: true },
    role: { type: String, default: 'Member', trim: true },
    responsibilities: { type: String, default: '' },
    allocationPercent: { type: Number, default: 100, min: 0, max: 100 },
    status: { type: String, enum: ['Active', 'Reassigned', 'Released'], default: 'Active', index: true },
    allocatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    allocatedAt: { type: Date, default: Date.now },
    releasedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
projectAllocationSchema.index({ project: 1, user: 1 });

const projectMilestoneSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    milestoneId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    owner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: '' },
    dueDate: { type: Date, default: null, index: true },
    status: {
      type: String,
      enum: ['Not Started', 'In Progress', 'Blocked', 'Completed', 'Cancelled'],
      default: 'Not Started',
      index: true,
    },
    weight: { type: Number, default: 1, min: 1 },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const projectDependencySchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    depId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    dependencyType: {
      type: String,
      enum: ['Blocks', 'Blocked By', 'Related'],
      default: 'Blocks',
    },
    dependsOnProject: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    dependsOnMilestoneId: { type: String, default: '' },
    delayReason: { type: String, default: '' },
    status: { type: String, enum: ['Open', 'Resolved', 'Blocking'], default: 'Open', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const projectRiskSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    riskId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
    probability: { type: String, enum: ['Low', 'Medium', 'High'], default: 'Medium' },
    impact: { type: String, default: '' },
    owner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    ownerName: { type: String, default: '' },
    mitigationPlan: { type: String, default: '' },
    dueDate: { type: Date, default: null },
    status: { type: String, enum: ['Open', 'Mitigated', 'Resolved', 'Closed'], default: 'Open', index: true },
    resolutionNotes: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const projectIssueSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    issueId: {
      type: String,
      default: () => `ISS-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, enum: ['Blocker', 'Delay', 'Resource', 'Technical', 'Client'], default: 'Blocker' },
    severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'High' },
    escalationLevel: { type: String, enum: ['None', 'L1', 'L2', 'L3'], default: 'None' },
    isEscalated: { type: Boolean, default: false, index: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reportedByName: { type: String, default: '' },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedToName: { type: String, default: '' },
    status: { type: String, enum: ['Open', 'In Progress', 'Escalated', 'Resolved', 'Closed'], default: 'Open', index: true },
    resolutionNotes: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const projectBudgetSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, unique: true, index: true },
    estimatedBudget: { type: Number, default: 0, min: 0 },
    approvedBudget: { type: Number, default: 0, min: 0 },
    actualSpent: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR' },
    notes: { type: String, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const projectExpenseSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    expenseId: {
      type: String,
      default: () => `PEXP-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    category: { type: String, default: 'Operations', trim: true },
    amount: { type: Number, required: true, min: 0 },
    expenseDate: { type: Date, default: Date.now },
    vendorOrPayee: { type: String, default: '' },
    status: { type: String, enum: ['Pending', 'Approved', 'Paid', 'Rejected'], default: 'Approved', index: true },
    notes: { type: String, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    recordedByName: { type: String, default: '' },
  },
  { timestamps: true }
);

const projectDocumentSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    docId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, default: 'File' },
    url: { type: String, default: '' },
    size: { type: Number, default: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByName: { type: String, default: '' },
  },
  { timestamps: true }
);

const projectActivitySchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    action: { type: String, required: true },
    category: { type: String, default: 'Lifecycle' },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

const projectApprovalSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    approvalId: {
      type: String,
      default: () => `APR-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
      index: true,
    },
    approvalType: {
      type: String,
      enum: ['Project Completion', 'Milestone Sign-off', 'Budget Revision', 'Scope Change'],
      default: 'Project Completion',
    },
    milestoneId: { type: String, default: '' },
    title: { type: String, required: true, trim: true },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending', index: true },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    requestedByName: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '' },
    decisionNotes: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ProjectTeam = mongoose.models.ProjectTeam || mongoose.model('ProjectTeam', projectTeamSchema, 'projectteams');
export const ProjectAllocation = mongoose.models.ProjectAllocation || mongoose.model('ProjectAllocation', projectAllocationSchema, 'projectallocations');
export const ProjectMilestone = mongoose.models.ProjectMilestone || mongoose.model('ProjectMilestone', projectMilestoneSchema, 'projectmilestones');
export const ProjectDependency = mongoose.models.ProjectDependency || mongoose.model('ProjectDependency', projectDependencySchema, 'projectdependencies');
export const ProjectRisk = mongoose.models.ProjectRisk || mongoose.model('ProjectRisk', projectRiskSchema, 'projectrisks');
export const ProjectIssue = mongoose.models.ProjectIssue || mongoose.model('ProjectIssue', projectIssueSchema, 'projectissues');
export const ProjectBudget = mongoose.models.ProjectBudget || mongoose.model('ProjectBudget', projectBudgetSchema, 'projectbudgets');
export const ProjectExpense = mongoose.models.ProjectExpense || mongoose.model('ProjectExpense', projectExpenseSchema, 'projectexpenses');
export const ProjectDocument = mongoose.models.ProjectDocument || mongoose.model('ProjectDocument', projectDocumentSchema, 'projectdocuments');
export const ProjectActivity = mongoose.models.ProjectActivity || mongoose.model('ProjectActivity', projectActivitySchema, 'projectactivities');
export const ProjectApproval = mongoose.models.ProjectApproval || mongoose.model('ProjectApproval', projectApprovalSchema, 'projectapprovals');
