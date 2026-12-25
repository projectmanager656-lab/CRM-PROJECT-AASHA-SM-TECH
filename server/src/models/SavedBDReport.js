import mongoose from 'mongoose';

const savedBDReportSchema = new mongoose.Schema(
  {
    reportName: {
      type: String,
      required: [true, 'Report name is required'],
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    reportType: {
      type: String,
      required: true,
      enum: [
        'executive_summary',
        'pipeline_funnel',
        'source_effectiveness',
        'won_lost_analysis',
        'employee_performance',
        'activity_effectiveness',
        'custom',
      ],
      default: 'executive_summary',
      index: true,
    },
    selectedMetrics: {
      type: [String],
      default: [
        'totalLeads',
        'openPipelineValue',
        'wonRevenue',
        'conversionRate',
        'overdueFollowUps',
        'targetAchievement',
      ],
    },
    selectedColumns: {
      type: [String],
      default: [
        'record',
        'client',
        'owner',
        'source',
        'stage',
        'value',
        'date',
        'status',
        'actions',
      ],
    },
    filters: {
      period: { type: String, default: 'this_month' },
      startDate: { type: Date, default: null },
      endDate: { type: Date, default: null },
      ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      ownerName: { type: String, default: 'All' },
      source: { type: String, default: 'all' },
      stage: { type: String, default: 'all' },
      status: { type: String, default: 'all' },
      comparePeriod: { type: Boolean, default: false },
    },
    grouping: {
      type: String,
      default: 'none',
      enum: ['none', 'source', 'stage', 'owner', 'month'],
    },
    sorting: {
      field: { type: String, default: 'createdAt' },
      order: { type: String, enum: ['asc', 'desc'], default: 'desc' },
    },
    chartType: {
      type: String,
      enum: ['bar', 'line', 'pie', 'funnel', 'table_only'],
      default: 'bar',
    },
    comparisonPeriod: {
      type: String,
      enum: ['none', 'previous_period', 'previous_year'],
      default: 'previous_period',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    createdByName: {
      type: String,
      default: 'BD Staff',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

savedBDReportSchema.index({ createdBy: 1, isArchived: 1, updatedAt: -1 });

export default mongoose.models.SavedBDReport || mongoose.model('SavedBDReport', savedBDReportSchema, 'saved_bd_reports');
