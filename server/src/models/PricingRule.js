import mongoose from 'mongoose';

const quantitySlabSchema = new mongoose.Schema(
  {
    minQty: { type: Number, required: true, min: 0 },
    maxQty: { type: Number, default: null }, // null means infinity / unbounded
    rate: { type: Number, required: true, min: 0 },
    slabType: {
      type: String,
      enum: ['graduated', 'volume'],
      default: 'graduated', // graduated = tier-by-tier; volume = flat rate for entire volume
    },
    priority: { type: Number, default: 1 },
    notes: { type: String, default: '', trim: true },
  },
  { _id: true }
);

const discountRuleSchema = new mongoose.Schema(
  {
    discountName: { type: String, required: true, trim: true },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      default: 'percentage',
    },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountLimit: { type: Number, default: 0 }, // max cap
    eligibilityCriteria: { type: String, default: 'All clients' },
    validFrom: { type: Date, default: null },
    validTo: { type: Date, default: null },
    stackable: { type: Boolean, default: false },
    requiresApproval: { type: Boolean, default: false },
    approvalThreshold: { type: Number, default: 15 }, // percentage threshold requiring manager sign-off
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Expired', 'Revoked'],
      default: 'Active',
    },
    utilizationCount: { type: Number, default: 0 },
  },
  { _id: true }
);

const customerOverrideSchema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    clientName: { type: String, required: true, trim: true },
    contractNumber: { type: String, default: '', trim: true },
    negotiatedRate: { type: Number, required: true, min: 0 },
    validFrom: { type: Date, default: Date.now },
    validTo: { type: Date, default: null },
    accountOwner: { type: String, default: 'Account Manager' },
    status: {
      type: String,
      enum: ['Active', 'Pending Approval', 'Expired', 'Suspended', 'Terminated'],
      default: 'Active',
    },
    approvalStatus: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected'],
      default: 'Approved',
    },
    notes: { type: String, default: '' },
  },
  { _id: true }
);

const versionSnapshotSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    revisedBy: { type: String, default: 'System' },
    revisedAt: { type: Date, default: Date.now },
    changeReason: { type: String, default: 'Price adjustment' },
    snapshot: { type: Object, default: {} },
  },
  { _id: true }
);

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: String, default: 'System' },
    timestamp: { type: Date, default: Date.now },
    details: { type: String, default: '' },
    metadata: { type: Object, default: {} },
  },
  { _id: true }
);

const pricingRuleSchema = new mongoose.Schema(
  {
    ruleId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Pricing rule name is required'],
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    productService: {
      type: String,
      required: [true, 'Product or service reference is required'],
      trim: true,
      index: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCatalog',
      default: null,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'Web Development',
      index: true,
    },
    pricingModel: {
      type: String,
      required: true,
      enum: [
        'Fixed Price',
        'Per User',
        'Per Employee',
        'Per Branch',
        'Per Device',
        'Quantity Slab Pricing',
        'Graduated Pricing',
        'Volume Pricing',
        'Monthly Subscription',
        'Annual Subscription',
        'One-time Setup Fee',
        'Recurring Service Fee',
        'Usage-based Pricing',
        'Project-based Pricing',
        'Product Bundle Pricing',
        'Add-on Pricing',
        'Customer-specific Pricing',
        'Contract Pricing',
        'Promotional Pricing',
        'Custom Formula-based Pricing',
      ],
      default: 'Fixed Price',
      index: true,
    },
    baseRate: {
      type: Number,
      required: [true, 'Base rate is required'],
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    unit: {
      type: String,
      default: 'Project',
      trim: true,
    },
    billingFrequency: {
      type: String,
      enum: ['One-time', 'Monthly', 'Quarterly', 'Semi-Annual', 'Annual', 'Usage / Milestone', 'Custom'],
      default: 'One-time',
    },
    minQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },
    minOrderValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    minSellingPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    costBasis: {
      type: Number,
      default: 0,
      min: 0,
    },
    setupFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    recurringFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    additionalCharges: [
      {
        name: { type: String, default: '' },
        amount: { type: Number, default: 0 },
        chargeType: { type: String, default: 'One-time' }, // One-time, Monthly, Annual
      },
    ],
    roundingPrecision: {
      type: Number,
      default: 2,
    },
    // Slabs
    quantitySlabs: [quantitySlabSchema],
    // Discounts
    discounts: [discountRuleSchema],
    // Price List Grouping
    priceListType: {
      type: String,
      enum: ['Standard', 'Enterprise', 'Partner', 'Government', 'SMB', 'Custom Segment'],
      default: 'Standard',
      index: true,
    },
    priceListName: {
      type: String,
      default: 'Standard Global Price List',
      trim: true,
      index: true,
    },
    // Customer/Contract overrides
    customerOverrides: [customerOverrideSchema],
    // Commercial Terms & Tax
    taxInclusive: {
      type: Boolean,
      default: false,
    },
    taxRate: {
      type: Number,
      default: 18,
      min: 0,
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
      trim: true,
    },
    renewalTerms: {
      type: String,
      default: 'Annual auto-renewal with 30-day notice',
      trim: true,
    },
    cancellationTerms: {
      type: String,
      default: '30 days prior written notice required',
      trim: true,
    },
    rulePriority: {
      type: Number,
      default: 1,
      min: 1,
    },
    effectiveStartDate: {
      type: Date,
      default: Date.now,
    },
    effectiveEndDate: {
      type: Date,
      default: null,
    },
    // Governance & Status
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Active', 'Scheduled', 'Paused', 'Deactivated', 'Archived'],
      default: 'Active',
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Changes Requested'],
      default: 'Approved',
      index: true,
    },
    approvalWorkflow: {
      submittedBy: { type: String, default: '' },
      submittedAt: { type: Date, default: null },
      reviewedBy: { type: String, default: '' },
      reviewedAt: { type: Date, default: null },
      comments: { type: String, default: '' },
      rejectionReason: { type: String, default: '' },
      approvalLevel: { type: Number, default: 1 },
    },
    version: {
      type: Number,
      default: 1,
    },
    versionHistory: [versionSnapshotSchema],
    auditTrail: [auditEntrySchema],
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: {
      type: String,
      default: 'System Admin',
    },
    updatedBy: {
      type: String,
      default: 'System Admin',
    },
    owner: {
      type: String,
      default: 'Pricing Committee',
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Helpful Compound Indexes
pricingRuleSchema.index({ productService: 1, status: 1, effectiveStartDate: -1 });
pricingRuleSchema.index({ priceListName: 1, status: 1 });
pricingRuleSchema.index({ pricingModel: 1, category: 1 });

export default mongoose.models.PricingRule || mongoose.model('PricingRule', pricingRuleSchema, 'pricingrules');
