import mongoose from 'mongoose';

const teamMemberEntrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      trim: true,
      default: 'Member',
    },
    allocationPct: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },
    reportingTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const teamGoalSchema = new mongoose.Schema(
  {
    goalId: {
      type: String,
      default: () => `TGL-${Date.now()}-${Math.random().toString(36).slice(-4).toUpperCase()}`,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    targetValue: { type: Number, default: 100, min: 0 },
    currentValue: { type: Number, default: 0, min: 0 },
    unit: { type: String, default: '%', trim: true },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Active', 'On Track', 'At Risk', 'Completed'],
      default: 'Active',
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const teamHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
    },
    code: {
      type: String,
      uppercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    focusArea: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    departmentName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    teamLead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive', 'Archived'],
      default: 'Active',
      index: true,
    },
    capacity: {
      type: Number,
      default: 10,
      min: 1,
      max: 500,
    },
    members: {
      type: [teamMemberEntrySchema],
      default: [],
    },
    goals: {
      type: [teamGoalSchema],
      default: [],
    },
    history: {
      type: [teamHistorySchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

teamSchema.index({ department: 1, name: 1 }, { unique: true });

teamSchema.pre('save', function (next) {
  if (!this.code && this.name) {
    const clean = String(this.name)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '');
    const words = clean.split(/\s+/).filter(Boolean);
    const prefix = words.length > 1
      ? words.slice(0, 3).map((w) => w[0]).join('')
      : clean.slice(0, 4);
    this.code = `${prefix || 'TM'}-${Math.random().toString(36).slice(-3).toUpperCase()}`;
  }

  // Deduplicate members defensively at persistence time
  if (Array.isArray(this.members)) {
    const seen = new Set();
    this.members = this.members.filter((m) => {
      if (!m?.user) return false;
      const key = String(m.user);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  next();
});

export default mongoose.models.Team || mongoose.model('Team', teamSchema, 'teams');
