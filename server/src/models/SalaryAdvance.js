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
    employeeId: {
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
    requestDate: {
      type: Date,
      default: Date.now,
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
    balanceOutstanding: {
      type: Number,
      default: 0,
      min: 0,
    },
    recoveryInstallments: {
      type: Number,
      default: 1,
      min: 1,
    },
    totalInstallments: {
      type: Number,
      default: 1,
      min: 1,
    },
    remainingInstallments: {
      type: Number,
      default: 1,
      min: 0,
    },
    urgency: {
      type: String,
      default: 'Normal',
      trim: true,
    },
    approvalRemarks: {
      type: String,
      default: '',
      trim: true,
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
      enum: ['Pending', 'Approved', 'Disbursed', 'Recovering', 'In Recovery', 'Paused', 'Recovered', 'Fully Recovered', 'Completed', 'Rejected'],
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
    paymentRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
    },
    paymentMethod: {
      type: String,
      default: 'Bank Transfer',
      trim: true,
    },
    paymentReference: {
      type: String,
      default: '',
      trim: true,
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
  if (!this.recoveryInstallments && this.totalInstallments) {
    this.recoveryInstallments = this.totalInstallments;
  } else if (!this.totalInstallments && this.recoveryInstallments) {
    this.totalInstallments = this.recoveryInstallments;
  }
  if (!this.payment && this.paymentRecord) this.payment = this.paymentRecord;
  if (!this.paymentRecord && this.payment) this.paymentRecord = this.payment;
  if (!this.requestedDate && this.requestDate) this.requestedDate = this.requestDate;

  if (this.disbursedAmount > 0) {
    const computed = Math.max(0, Math.round((this.disbursedAmount - this.recoveredAmount) * 100) / 100);
    this.outstandingBalance = computed;
    this.balanceOutstanding = computed;
    if (!['Paused', 'Completed', 'Rejected', 'Pending'].includes(this.status)) {
      if (computed === 0) {
        this.status = 'Recovered';
      } else if (this.recoveredAmount > 0) {
        this.status = 'Recovering';
      } else if (this.status === 'Approved') {
        this.status = 'Disbursed';
      }
    }
  } else {
    this.outstandingBalance = 0;
    this.balanceOutstanding = 0;
  }
  next();
});

export const SalaryAdvance =
  mongoose.models.SalaryAdvance || mongoose.model('SalaryAdvance', salaryAdvanceSchema, 'salaryadvances');

export default SalaryAdvance;
