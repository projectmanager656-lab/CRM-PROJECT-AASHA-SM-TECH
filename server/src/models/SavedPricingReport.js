import mongoose from 'mongoose';

const reportSnapshotSchema = new mongoose.Schema(
  {
    generatedAt: { type: Date, default: Date.now },
    recordCount: { type: Number, default: 0 },
    summaryMetrics: { type: Object, default: {} },
    generatedBy: { type: String, default: 'System' },
    exportFormat: { type: String, default: 'JSON' },
    notes: { type: String, default: '' },
  },
  { _id: true }
);

const savedPricingReportSchema = new mongoose.Schema(
  {
    reportName: {
      type: String,
      required: [true, 'Report name is required'],
      trim: true,
      index: true,
    },
    reportType: {
      type: String,
      required: true,
      enum: [
        'product_pricing',
        'discount_analysis',
        'quotation_deal',
        'pricing_approvals',
        'pricelists_contracts',
        'price_revisions',
        'profitability_analysis',
        'trends_forecast',
        'custom_matrix',
      ],
      default: 'product_pricing',
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    filters: {
      period: { type: String, default: '30d' }, // 7d, 30d, 90d, 1y, custom, all
      startDate: { type: Date, default: null },
      endDate: { type: Date, default: null },
      category: { type: String, default: 'all' },
      pricingModel: { type: String, default: 'all' },
      priceListType: { type: String, default: 'all' },
      status: { type: String, default: 'all' },
      approvalStatus: { type: String, default: 'all' },
      clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
      clientName: { type: String, default: '' },
      discountMin: { type: Number, default: null },
      discountMax: { type: Number, default: null },
      currency: { type: String, default: 'INR' },
    },
    grouping: {
      type: String,
      default: 'none', // none, category, pricingModel, priceListType, client
    },
    sortField: {
      type: String,
      default: 'createdAt',
    },
    sortOrder: {
      type: String,
      enum: ['asc', 'desc'],
      default: 'desc',
    },
    visibleColumns: {
      type: [String],
      default: [],
    },
    chartType: {
      type: String,
      enum: ['bar', 'line', 'pie', 'table_only'],
      default: 'bar',
    },
    comparisonPeriod: {
      type: String,
      enum: ['none', 'previous_period', 'previous_year'],
      default: 'none',
    },
    owner: {
      type: String,
      default: 'Pricing Analyst',
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    visibility: {
      type: String,
      enum: ['Private', 'Team', 'Public'],
      default: 'Team',
    },
    lastGeneratedAt: {
      type: Date,
      default: Date.now,
    },
    lastGenerationStatus: {
      type: String,
      enum: ['Success', 'Pending', 'Failed'],
      default: 'Success',
    },
    generationCount: {
      type: Number,
      default: 1,
    },
    snapshots: [reportSnapshotSchema],
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

savedPricingReportSchema.index({ reportType: 1, isArchived: 1 });
savedPricingReportSchema.index({ owner: 1, isArchived: 1 });

export default mongoose.models.SavedPricingReport ||
  mongoose.model('SavedPricingReport', savedPricingReportSchema, 'savedpricingreports');
