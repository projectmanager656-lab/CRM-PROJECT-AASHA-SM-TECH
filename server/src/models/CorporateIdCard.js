import mongoose from 'mongoose';

const idCardHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: ['GENERATED', 'UPDATED', 'REISSUED', 'DEACTIVATED', 'STATUS_CHANGE'],
      trim: true,
    },
    reason: { type: String, default: '', trim: true },
    previousStatus: { type: String, default: '' },
    newStatus: { type: String, default: '' },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    changedByName: { type: String, default: '', trim: true },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: true }
);


const corporateIdCardSchema = new mongoose.Schema(
  {
    cardNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Employee reference is required'],
      index: true,
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    employeeName: {
      type: String,
      required: [true, 'Employee name is required'],
      trim: true,
    },
    employeeEmail: {
      type: String,
      default: '',
      trim: true,
    },
    employeePhoto: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true,
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
    },
    joiningDate: {
      type: Date,
      default: null,
    },
    bloodGroup: {
      type: String,
      default: 'O+',
      trim: true,
    },
    emergencyContact: {
      type: String,
      default: '',
      trim: true,
    },
    cardStatus: {
      type: String,
      enum: ['Active', 'Pending', 'Reissued', 'Deactivated', 'Expired'],
      default: 'Active',
      index: true,
    },
    issueDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    validUntil: {
      type: Date,
      default: () => new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000), // 2 years default
    },
    version: {
      type: Number,
      default: 1,
    },
    cardTheme: {
      type: String,
      enum: ['classic-blue', 'executive-dark', 'modern-emerald'],
      default: 'classic-blue',
    },
    barcode: {
      type: String,
      default: '',
      trim: true,
    },
    verificationHash: {
      type: String,
      default: '',
      trim: true,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    issuedByName: {
      type: String,
      default: 'Administration',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    deactivationReason: {
      type: String,
      default: '',
      trim: true,
    },
    deactivatedAt: {
      type: Date,
      default: null,
    },
    history: [idCardHistorySchema],
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const CorporateIdCard = mongoose.models.CorporateIdCard || mongoose.model('CorporateIdCard', corporateIdCardSchema);
export default CorporateIdCard;
