import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
    },
    categoryType: {
      type: String,
      enum: ['Client Expenses', 'Office Expenses', 'Project Expenses'],
      default: 'Office Expenses',
      index: true,
    },
    department: {
      type: String,
      default: 'Finance',
      trim: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    tax: {
      type: Number,
      default: 0,
      min: 0,
    },
    total: {
      type: Number,
      default: 0,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    balance: {
      type: Number,
      default: 0,
    },
    dueDate: {
      type: Date,
      default: null,
      index: true,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    expenseDate: {
      type: Date,
      default: Date.now,
    },
    paymentMethod: {
      type: String,
      default: 'Bank Transfer',
      trim: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Draft', 'Pending', 'Approved', 'Partially Paid', 'Paid', 'Rejected', 'Overdue'],
      default: 'Pending',
      index: true,
    },
    isReconciled: {
      type: Boolean,
      default: false,
      index: true,
    },
    reconciledAt: {
      type: Date,
      default: null,
    },
    reconciledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reconciliationNotes: {
      type: String,
      default: '',
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      default: null,
    },
    vendorName: {
      type: String,
      default: '',
      trim: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    clientName: {
      type: String,
      default: '',
      trim: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    projectName: {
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
    paidAt: {
      type: Date,
      default: null,
    },
    receiptNumber: {
      type: String,
      default: '',
      trim: true,
    },
    receiptDocument: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    receiptUrl: {
      type: String,
      default: '',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    employeeName: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.pre('save', function (next) {
  const base = Number(this.amount) || 0;
  const taxVal = Number(this.tax) || 0;
  this.total = Math.round((base + taxVal) * 100) / 100;
  const paid = Number(this.paidAmount) || 0;
  this.balance = Math.max(0, Math.round((this.total - paid) * 100) / 100);

  if (this.balance === 0 && paid > 0) {
    this.paymentStatus = 'Paid';
    if (!this.paidAt) this.paidAt = new Date();
  } else if (paid > 0 && this.balance > 0) {
    this.paymentStatus = 'Partially Paid';
  }
  next();
});

expenseSchema.index({ expenseDate: -1 });
expenseSchema.index({ department: 1, paymentStatus: 1 });
expenseSchema.index({ categoryType: 1, paymentStatus: 1 });
expenseSchema.index({ employee: 1 });

export const Expense =
  mongoose.models.Expense || mongoose.model('Expense', expenseSchema, 'expenses');

export default Expense;
