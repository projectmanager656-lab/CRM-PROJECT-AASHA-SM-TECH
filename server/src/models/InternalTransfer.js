import mongoose from 'mongoose';

const internalTransferSchema = new mongoose.Schema(
  {
    transferId: {
      type: String,
      unique: true,
      default: () => `TRF-${Date.now()}-${Math.random().toString(36).slice(-4).toUpperCase()}`,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    employeeName: { type: String, default: '' },
    employeeCode: { type: String, default: '' },
    changeType: {
      type: String,
      enum: [
        'Department Transfer',
        'Promotion & Role Upgrade',
        'Designation / Title Change',
        'Reporting Line Reassignment',
        'Work Location Transfer',
        'Transfer',
        'Promotion',
        'Designation Change',
        'Manager Change',
        'Location Transfer',
      ],
      default: 'Department Transfer',
    },
    previousDepartment: { type: String, default: '' },
    newDepartment: { type: String, default: '' },
    previousDesignation: { type: String, default: '' },
    newDesignation: { type: String, default: '' },
    previousReportingManager: { type: String, default: '' },
    newReportingManager: { type: String, default: '' },
    newReportingManagerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    previousWorkLocation: { type: String, default: '' },
    newWorkLocation: { type: String, default: '' },
    effectiveDate: { type: Date, required: true, default: Date.now },
    reason: { type: String, required: true, trim: true },
    remarks: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected', 'Applied', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    requestedByName: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    decisionNotes: { type: String, default: '' },
    appliedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

internalTransferSchema.index({ employee: 1, status: 1, effectiveDate: -1 });

export default mongoose.model('InternalTransfer', internalTransferSchema);
