import mongoose from 'mongoose';

const extraSalarySchema = new mongoose.Schema(
  {
    extraSalaryNumber: {
      type: String,
      required: [true, 'Extra salary number is required'],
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
    type: {
      type: String,
      enum: ['Bonus', 'Incentive', 'Overtime', 'Performance Award', 'Special Allowance', 'Other'],
      default: 'Incentive',
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [1, 'Amount must be greater than 0'],
    },
    month: {
      type: String, // e.g. "2026-09"
      required: [true, 'Applicable salary month is required'],
      index: true,
    },
    periodMonth: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    reason: {
      type: String,
      required: [true, 'Reason is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Disbursed', 'Paid', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid'],
      default: 'Pending',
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
    paidBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ['Bank Transfer', 'UPI', 'Cheque', 'Cash'],
      default: 'Bank Transfer',
    },
    transactionReference: {
      type: String,
      default: '',
      trim: true,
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
    rejectionReason: {
      type: String,
      default: '',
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

extraSalarySchema.pre('validate', function (next) {
  if (!this.month && this.periodMonth) this.month = this.periodMonth;
  if (!this.periodMonth && this.month) this.periodMonth = this.month;
  next();
});

extraSalarySchema.pre('save', function (next) {
  if (!this.disbursedBy && this.paidBy) this.disbursedBy = this.paidBy;
  if (!this.paidBy && this.disbursedBy) this.paidBy = this.disbursedBy;
  if (!this.disbursedAt && this.paidAt) this.disbursedAt = this.paidAt;
  if (!this.paidAt && this.disbursedAt) this.paidAt = this.disbursedAt;
  if (!this.payment && this.paymentRecord) this.payment = this.paymentRecord;
  if (!this.paymentRecord && this.payment) this.paymentRecord = this.payment;
  if (!this.transactionReference && this.paymentReference) this.transactionReference = this.paymentReference;
  if (!this.paymentReference && this.transactionReference) this.paymentReference = this.transactionReference;
  if (this.status === 'Paid' || this.status === 'Disbursed') {
    this.paymentStatus = 'Paid';
  }
  next();
});

export const ExtraSalary =
  mongoose.models.ExtraSalary || mongoose.model('ExtraSalary', extraSalarySchema, 'extrasalaries');

export default ExtraSalary;
