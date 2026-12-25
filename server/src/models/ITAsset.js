import mongoose from 'mongoose';

const { Schema } = mongoose;

const incidentSchema = new Schema(
  {
    incidentId: {
      type: String,
      default: () => `INC-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Open', 'Investigating', 'Mitigated', 'Resolved'],
      default: 'Open',
    },
    startedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
    notes: { type: String, default: '' },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
  },
  { _id: false }
);

const renewalHistorySchema = new Schema(
  {
    renewalId: {
      type: String,
      default: () => `RNW-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    renewedAt: { type: Date, default: Date.now },
    previousExpiry: { type: Date, default: null },
    newExpiry: { type: Date, required: true },
    cost: { type: Number, default: 0 },
    renewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    renewedByName: { type: String, default: '' },
    invoiceUrl: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { _id: false }
);

const maintenanceSchema = new Schema(
  {
    scheduleId: {
      type: String,
      default: () => `MNT-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    windowStart: { type: Date, required: true },
    windowEnd: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Scheduled', 'In Progress', 'Completed', 'Cancelled'],
      default: 'Scheduled',
    },
    notes: { type: String, default: '' },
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

const itAssetSchema = new Schema(
  {
    assetId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Asset name is required'],
      trim: true,
    },
    assetType: {
      type: String,
      enum: [
        'Hosting',
        'Domain',
        'SSL Certificate',
        'Cloud VPS / Dedicated Server',
        'DNS Zone',
        'CDN / Security',
      ],
      required: true,
      index: true,
    },
    domain: {
      type: String,
      trim: true,
      default: '',
    },
    ipAddress: {
      type: String,
      trim: true,
      default: '',
    },
    provider: {
      type: String,
      trim: true,
      default: '',
    },
    environment: {
      type: String,
      enum: ['Production', 'Staging', 'Development', 'DR'],
      default: 'Production',
      index: true,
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
    technicalOwner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    technicalOwnerName: {
      type: String,
      default: '',
    },
    registrationDate: {
      type: Date,
      default: null,
    },
    expiryDate: {
      type: Date,
      default: null,
      index: true,
    },
    renewalDate: {
      type: Date,
      default: null,
    },
    renewalCost: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    autoRenew: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: [
        'Active',
        'Expiring Soon',
        'Expired',
        'Renewing',
        'Degraded',
        'Maintenance',
        'Suspended',
      ],
      default: 'Active',
      index: true,
    },

    // Technical details
    dnsDetails: {
      nameservers: [{ type: String }],
      aRecords: [{ type: String }],
      mxRecords: [{ type: String }],
      lastCheckedAt: { type: Date, default: null },
      status: { type: String, default: 'Configured' },
    },
    sslDetails: {
      issuer: { type: String, default: '' },
      sans: [{ type: String }],
      validFrom: { type: Date, default: null },
      validTo: { type: Date, default: null },
      autoRenewStatus: { type: String, default: 'Enabled' },
    },

    // Security & reference linkage (No plaintext credentials stored)
    linkedCredential: {
      type: Schema.Types.ObjectId,
      ref: 'ITCredential',
      default: null,
    },

    incidentHistory: [incidentSchema],
    renewalHistory: [renewalHistorySchema],
    maintenanceHistory: [maintenanceSchema],
    history: [historySchema],

    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

itAssetSchema.index({ expiryDate: 1, status: 1 });

itAssetSchema.pre('save', async function (next) {
  if (!this.assetId) {
    try {
      const year = new Date().getFullYear();
      const count = (await mongoose.models.ITAsset?.countDocuments()) || 0;
      this.assetId = `INF-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.assetId = `INF-${Date.now().toString().slice(-6)}`;
    }
  }

  // Auto calculate Expiring Soon status if within 30 days and not expired
  if (this.expiryDate && this.status !== 'Expired') {
    const daysUntilExpiry = Math.ceil((new Date(this.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
    if (daysUntilExpiry < 0) {
      this.status = 'Expired';
    } else if (daysUntilExpiry <= 30 && this.status === 'Active') {
      this.status = 'Expiring Soon';
    }
  }

  next();
});

const ITAsset = mongoose.models.ITAsset || mongoose.model('ITAsset', itAssetSchema, 'it_infrastructure_assets');
export default ITAsset;
