import mongoose from 'mongoose';

const payrollSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    month: {
      type: String,
      required: true,
    },
    payPeriod: {
      type: String,
      required: true,
    },
    effectiveDate: {
      type: Date,
      required: true,
    },
    basicSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    allowances: {
      type: Number,
      default: 0,
      min: 0,
    },
    bonus: {
      type: Number,
      default: 0,
      min: 0,
    },
    incentive: {
      type: Number,
      default: 0,
      min: 0,
    },
    overtime: {
      type: Number,
      default: 0,
      min: 0,
    },
    salaryAdvance: {
      type: Number,
      default: 0,
      min: 0,
    },
    lopDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    lopDeductions: {
      type: Number,
      default: 0,
      min: 0,
    },
    gross: {
      type: Number,
      required: true,
      min: 0,
    },
    deductions: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalDeduction: {
      type: Number,
      default: 0,
      min: 0,
    },
    net: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    status: {
      type: String,
      enum: ['Pending', 'Draft', 'Calculated', 'Pending Approval', 'Approved', 'Processing', 'Processed', 'Payment Processing', 'Paid'],
      default: 'Pending',
      index: true,
    },
    workflowStatus: {
      type: String,
      enum: ['Draft', 'Calculated', 'Pending Approval', 'Approved', 'Payment Processing', 'Paid'],
      default: 'Calculated',
      index: true,
    },
    earnings: {
      basic: { type: Number, default: 0, min: 0 },
      hra: { type: Number, default: 0, min: 0 },
      conveyance: { type: Number, default: 0, min: 0 },
      medical: { type: Number, default: 0, min: 0 },
      special: { type: Number, default: 0, min: 0 },
      bonus: { type: Number, default: 0, min: 0 },
      incentive: { type: Number, default: 0, min: 0 },
      overtime: { type: Number, default: 0, min: 0 },
      other: { type: Number, default: 0, min: 0 },
    },
    deductionsBreakdown: {
      pf: { type: Number, default: 0, min: 0 },
      professionalTax: { type: Number, default: 0, min: 0 },
      tds: { type: Number, default: 0, min: 0 },
      loanRecovery: { type: Number, default: 0, min: 0 },
      advanceRecovery: { type: Number, default: 0, min: 0 },
      lopDeduction: { type: Number, default: 0, min: 0 },
      other: { type: Number, default: 0, min: 0 },
    },
    attendanceSummary: {
      totalDays: { type: Number, default: 30 },
      workingDays: { type: Number, default: 26 },
      presentDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 },
      halfDays: { type: Number, default: 0 },
      paidLeaves: { type: Number, default: 0 },
      unpaidLeaves: { type: Number, default: 0 },
      lopDays: { type: Number, default: 0 },
    },
    bankDetailsSnapshot: {
      accountHolderName: { type: String, default: '' },
      bankName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      branchName: { type: String, default: '' },
      isComplete: { type: Boolean, default: false },
    },
    notes: {
      type: String,
      default: '',
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ['Bank Transfer', 'UPI', 'Cheque', 'Cash', 'Direct Deposit', 'Other', ''],
      default: 'Bank Transfer',
    },
    paymentReference: {
      type: String,
      default: '',
      trim: true,
    },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankAccount',
      default: null,
    },
    paymentRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedByName: {
      type: String,
      default: '',
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

payrollSchema.index({ user: 1, payPeriod: 1 }, { unique: true });

export const Payroll = mongoose.models.Payroll || mongoose.model('Payroll', payrollSchema, 'payroll');
export default Payroll;
