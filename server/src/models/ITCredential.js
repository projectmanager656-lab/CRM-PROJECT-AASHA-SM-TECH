import mongoose from 'mongoose';

const { Schema } = mongoose;

const authorizedUserSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    grantedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    grantedByName: { type: String, default: '' },
    grantedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    canReveal: { type: Boolean, default: true },
    canRotate: { type: Boolean, default: false },
  },
  { _id: false }
);

const accessRequestSchema = new Schema(
  {
    requestId: {
      type: String,
      default: () => `ACR-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, default: '' },
    reason: { type: String, required: true, trim: true },
    durationHours: { type: Number, default: 4, min: 1, max: 72 },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    requestedAt: { type: Date, default: Date.now },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
  },
  { _id: false }
);

const historySchema = new Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const credentialSchema = new Schema(
  {
    credentialId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Credential title is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: [
        'Company Email',
        'Website / WordPress',
        'WhatsApp API',
        'Hosting / Server',
        'Domain Registrar',
        'SSL / Certificate',
        'Payment Gateway',
        'Cloud Provider',
        'Database',
        'Other',
      ],
      required: true,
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
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    projectName: {
      type: String,
      default: '',
    },
    linkedAsset: {
      type: Schema.Types.ObjectId,
      ref: 'ITAsset',
      default: null,
    },
    username: {
      type: String,
      trim: true,
      default: '',
    },
    hostUrl: {
      type: String,
      trim: true,
      default: '',
    },
    port: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    secretHint: {
      type: String,
      trim: true,
      default: '',
    },

    // Authenticated AES-256-GCM encrypted payload
    encryptedSecret: {
      ciphertext: { type: String, default: '', select: false },
      iv: { type: String, default: '', select: false },
      tag: { type: String, default: '', select: false },
    },

    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ownerName: {
      type: String,
      default: '',
    },
    authorizedUsers: [authorizedUserSchema],
    accessRequests: [accessRequestSchema],

    status: {
      type: String,
      enum: ['Active', 'Compromised', 'Revoked', 'Rotating'],
      default: 'Active',
      index: true,
    },
    currentVersion: {
      type: Number,
      default: 1,
    },
    lastRotatedAt: {
      type: Date,
      default: Date.now,
    },
    rotationReminderDays: {
      type: Number,
      default: 90,
    },
    compromisedNotes: {
      type: String,
      default: '',
    },
    history: [historySchema],

    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

credentialSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.encryptedSecret;
  return obj;
};

credentialSchema.pre('save', async function (next) {
  if (!this.credentialId) {
    try {
      const year = new Date().getFullYear();
      const count = (await mongoose.models.ITCredential?.countDocuments()) || 0;
      this.credentialId = `CRD-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.credentialId = `CRD-${Date.now().toString().slice(-6)}`;
    }
  }
  next();
});

const ITCredential =
  mongoose.models.ITCredential ||
  mongoose.model('ITCredential', credentialSchema, 'it_secure_credentials');

export default ITCredential;
