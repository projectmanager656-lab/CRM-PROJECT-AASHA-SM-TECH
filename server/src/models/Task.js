import mongoose from 'mongoose';

const { Schema } = mongoose;

const deliverableSchema = new Schema(
  {
    deliverableId: {
      type: String,
      default: () => `DEL-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Pending', 'Submitted', 'Approved', 'Changes Requested'],
      default: 'Pending',
    },
    reviewNotes: { type: String, default: '' },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

const subtaskSchema = new Schema(
  {
    subtaskId: {
      type: String,
      default: () => `SUB-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedToName: { type: String, default: '' },
    status: {
      type: String,
      enum: ['To Do', 'In Progress', 'Completed'],
      default: 'To Do',
    },
    dueDate: { type: Date, default: null },
    weight: { type: Number, default: 1, min: 1 },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const checklistItemSchema = new Schema(
  {
    itemId: {
      type: String,
      default: () => `CHK-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    text: { type: String, required: true, trim: true },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const memberResponsibilitySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    role: { type: String, default: 'Member' },
    responsibility: { type: String, default: '' },
    status: {
      type: String,
      enum: ['To Do', 'In Progress', 'In Review', 'Completed'],
      default: 'To Do',
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const dependencySchema = new Schema(
  {
    dependsOnTaskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    taskTitle: { type: String, default: '' },
    dependencyType: {
      type: String,
      enum: ['Blocks', 'Blocked By', 'Related'],
      default: 'Blocks',
    },
    status: { type: String, default: '' },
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

const timeLogSchema = new Schema(
  {
    logId: {
      type: String,
      default: () => `LOG-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    durationHours: { type: Number, required: true, min: 0.1 },
    workDate: { type: Date, default: Date.now },
    description: { type: String, default: '' },
    loggedAt: { type: Date, default: Date.now },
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

const taskSchema = new Schema(
  {
    taskId: {
      type: String,
      trim: true,
      index: true,
    },
    title: { type: String, required: [true, 'Title is required'], trim: true },
    description: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'General' },
    type: { type: String, trim: true, default: 'Feature' },
    instructions: { type: String, trim: true, default: '' },
    deliverables: [deliverableSchema],

    // Assignment details
    assignmentType: {
      type: String,
      enum: ['Individual', 'Team', 'Department'],
      default: 'Individual',
      index: true,
    },
    assignedTo: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
    assignedToName: { type: String, default: '' },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null, index: true },
    teamName: { type: String, default: '' },
    teamLead: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    teamLeadName: { type: String, default: '' },
    memberResponsibilities: [memberResponsibilitySchema],
    department: { type: String, trim: true, default: '', index: true },
    departmentCoordinator: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    departmentCoordinatorName: { type: String, default: '' },
    collaborators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    assignedByName: { type: String, default: '' },
    assignmentDate: { type: Date, default: Date.now },

    // Project, Lead, Client & Milestone linkage
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    projectName: { type: String, default: '' },
    leadId: { type: Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
    leadName: { type: String, default: '' },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', default: null, index: true },
    clientName: { type: String, default: '' },
    milestoneId: { type: String, default: '' },
    milestoneTitle: { type: String, default: '' },
    parentTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    parentTaskIdStr: { type: String, default: '' },
    dependencies: [dependencySchema],

    // Dates & Planning
    startDate: { type: Date, default: null },
    dueDate: { type: Date, default: null, index: true },
    estimatedEffort: { type: Number, default: 0 },
    reminder: { type: String, default: 'None' },
    recurrence: {
      type: String,
      enum: ['None', 'Daily', 'Weekly', 'Monthly'],
      default: 'None',
    },

    // Priority & Workflow
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical', 'Urgent'],
      default: 'Medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['To Do', 'Pending', 'In Progress', 'In Review', 'Completed', 'Blocked', 'Cancelled'],
      default: 'To Do',
      index: true,
    },
    blockedReason: { type: String, default: '' },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    progressMode: {
      type: String,
      enum: ['manual', 'calculated'],
      default: 'calculated',
    },

    // Subtasks & Checklist
    subtasks: [subtaskSchema],
    checklist: [checklistItemSchema],

    // Attachments & Time Tracking
    attachments: [attachmentSchema],
    timeLogs: [timeLogSchema],
    totalLoggedHours: { type: Number, default: 0 },

    // Comments & History
    comments: [commentSchema],
    history: [historySchema],

    // Review Process
    reviewRequestedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewDecision: {
      type: String,
      enum: ['None', 'Pending', 'Approved', 'Changes Requested', 'Rejected'],
      default: 'None',
    },
    reviewNotes: { type: String, default: '' },

    // Escalation Management
    escalation: {
      isEscalated: { type: Boolean, default: false, index: true },
      level: { type: String, enum: ['None', 'L1', 'L2', 'L3'], default: 'None' },
      reason: { type: String, default: '' },
      escalatedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      escalatedToName: { type: String, default: '' },
      escalatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      escalatedByName: { type: String, default: '' },
      escalatedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
      resolvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
      resolvedByName: { type: String, default: '' },
      resolutionNotes: { type: String, default: '' },
    },

    // Retention & Author
    isArchived: { type: Boolean, default: false, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdByName: { type: String, default: '' },
    notes: { type: Array, default: [] },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ status: 1, dueDate: 1 });
taskSchema.index({ isArchived: 1 });
taskSchema.index({ assignmentType: 1 });

taskSchema.pre('save', async function (next) {
  // 1. Auto generate unique taskId
  if (!this.taskId) {
    try {
      const year = new Date().getFullYear();
      const count = await mongoose.models.Task.countDocuments();
      this.taskId = `TSK-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.taskId = `TSK-${Date.now().toString().slice(-6)}`;
    }
  }

  // 2. Normalise status: map legacy 'Pending' to 'To Do'
  if (this.status === 'Pending') {
    this.status = 'To Do';
  }

  // 3. Auto calculate total logged hours
  if (Array.isArray(this.timeLogs)) {
    this.totalLoggedHours = this.timeLogs.reduce((sum, log) => sum + (Number(log.durationHours) || 0), 0);
  }

  // 4. Auto calculate progress if in calculated mode and subtasks exist
  if (this.progressMode === 'calculated') {
    if (Array.isArray(this.subtasks) && this.subtasks.length > 0) {
      let totalWeight = 0;
      let earnedWeight = 0;
      this.subtasks.forEach((st) => {
        const w = Number(st.weight) || 1;
        totalWeight += w;
        if (st.status === 'Completed') earnedWeight += w;
        else if (st.status === 'In Progress') earnedWeight += w * 0.5;
      });
      this.progress = totalWeight > 0 ? Math.min(100, Math.round((earnedWeight / totalWeight) * 100)) : 0;
    } else if (Array.isArray(this.checklist) && this.checklist.length > 0) {
      const done = this.checklist.filter((item) => item.completed).length;
      this.progress = Math.round((done / this.checklist.length) * 100);
    }
  }

  // 5. If progress reached 100% and not marked completed
  if (this.progress === 100 && this.status !== 'Completed' && this.status !== 'In Review') {
    this.status = 'Completed';
  }

  next();
});

taskSchema.methods.toJSON = function () {
  const obj = this.toObject();
  return obj;
};

const Task = mongoose.models.Task || mongoose.model('Task', taskSchema);
export default Task;
