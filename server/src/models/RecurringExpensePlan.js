import mongoose from 'mongoose';

const recurringExpensePlanSchema = new mongoose.Schema(
  {
    planNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    expenseTitle: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
    },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      default: null,
      index: true,
    },
    vendorName: {
      type: String,
      default: '',
      trim: true,
    },
    category: {
      type: String,
      default: 'Software & Subscriptions',
      trim: true,
    },
    categoryType: {
      type: String,
      enum: ['Client Expenses', 'Office Expenses', 'Project Expenses'],
      default: 'Office Expenses',
      index: true,
    },
    billingFrequency: {
      type: String,
      enum: ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'Annually'],
      default: 'Monthly',
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    tax: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
      index: true,
    },
    nextDueDate: {
      type: Date,
      required: [true, 'Next due date is required'],
      index: true,
    },
    endDate: {
      type: Date,
      default: null,
    },
    paymentMethod: {
      type: String,
      default: 'Bank Transfer',
    },
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Cancelled'],
      default: 'Active',
      index: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

recurringExpensePlanSchema.index({ status: 1, nextDueDate: 1 });

export const RecurringExpensePlan =
  mongoose.models.RecurringExpensePlan ||
  mongoose.model('RecurringExpensePlan', recurringExpensePlanSchema, 'recurringexpenseplans');

export default RecurringExpensePlan;
