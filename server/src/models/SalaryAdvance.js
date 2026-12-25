import mongoose from 'mongoose';

const salaryAdvanceSchema = new mongoose.Schema(
  {
    advanceNumber: {
      type: String,
      required: [true, 'Advance number is required'],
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
    employeeName: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      default: '',
      trim: true,
    },
    designation: {
      type: String,
      default: '',
      trim: true,
    },
    requestedAmount: {
      type: Number,
      required: [true, 'Requested amount is required'],
      min: [1, 'Amount must be greater than 0'],
    },
    approvedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    disbursedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    recoveredAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstandingBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    recoveryInstallments: {
      type: Number,
      default: 1,
      min: 1,
    },
    monthlyDeduction: {
      type: Number,
      default: 0,
      min: 0,
    },
    reason: {
      type: String,
      required: [true, 'Reason for advance is required'],
      trim: true,
    },
    advanceType: {
      type: String,
      enum: ['Salary Advance', 'Employee Loan', 'Leave Deduction', 'Other Recovery'],
      default: 'Salary Advance',
      index: true,
    },
    startMonth: {
      type: String,
      default: '',
      trim: true,
    },
    endMonth: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Disbursed', 'Recovering', 'In Recovery', 'Paused', 'Recovered', 'Completed', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    requestedDate: {
      type: Date,
      default: Date.now,
      index: true,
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
    disbursedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    disbursedAt: {
      type: Date,
      default: null,
    },
    disbursedPaymentMethod: {
      type: String,
      enum: ['Bank Transfer', 'UPI', 'Cheque', 'Cash'],
      default: 'Bank Transfer',
    },
    disbursementReference: {
      type: String,
      default: '',
      trim: true,
    },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankAccount',
      default: null,
    },
    payment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    recoveryHistory: [
      {
        payroll: { type: mongoose.Schema.Types.ObjectId, ref: 'Payroll' },
        payPeriod: { type: String, default: '' },
        amount: { type: Number, required: true, min: 0 },
        recoveryDate: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
      },
    ],
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

salaryAdvanceSchema.pre('save', function (next) {
  if (this.disbursedAmount > 0) {
    this.outstandingBalance = Math.max(0, Math.round((this.disbursedAmount - this.recoveredAmount) * 100) / 100);
    if (this.outstandingBalance === 0) {
      this.status = 'Recovered';
    } else if (this.recoveredAmount > 0) {
      this.status = 'Recovering';
    } else if (this.status === 'Approved') {
      this.status = 'Disbursed';
    }
  } else {
    this.outstandingBalance = 0;
  }
  next();
});

export const SalaryAdvance =
  mongoose.models.SalaryAdvance || mongoose.model('SalaryAdvance', salaryAdvanceSchema, 'salaryadvances');

export default SalaryAdvance;
