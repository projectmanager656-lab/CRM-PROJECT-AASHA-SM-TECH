import mongoose from 'mongoose';

const { Schema } = mongoose;

const savedReportSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    reportType: {
      type: String,
      enum: [
        'technical_requests',
        'project_delivery',
        'task_workload',
        'timelogs',
        'bugs',
        'tickets',
        'infrastructure',
        'gmb',
        'credential_audits',
      ],
      required: true,
      index: true,
    },
    dateRange: {
      type: String,
      default: 'this_month',
    },
    customStartDate: { type: Date, default: null },
    customEndDate: { type: Date, default: null },
    filters: {
      type: Map,
      of: Schema.Types.Mixed,
      default: {},
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdByName: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

const SavedITReport =
  mongoose.models.SavedITReport ||
  mongoose.model('SavedITReport', savedReportSchema, 'it_saved_reports');

export default SavedITReport;
