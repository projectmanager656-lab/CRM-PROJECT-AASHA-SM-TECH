import mongoose from 'mongoose';

const recurringIncomePlanSchema = new mongoose.Schema(
  {
    planNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    planName: {
      type: String,
      required: [true, 'Plan name is required'],
      trim: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: [true, 'Client reference is required'],
      index: true,
    },
    clientName: {
      type: String,
      required: true,
      trim: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    projectName: {
      type: String,
      default: '',
      trim: true,
    },
    category: {
      type: String,
      default: 'Website Maintenance / AMC',
      trim: true,
    },
    billingFrequency: {
      type: String,
      enum: ['Weekly', 'Bi-Weekly', 'Monthly', 'Quarterly', 'Semi-Annually', 'Annually'],
      default: 'Monthly',
      index: true,
    },
    contractAmount: {
      type: Number,
      required: [true, 'Contract amount is required'],
      min: [0, 'Contract amount cannot be negative'],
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
    nextBillingDate: {
      type: Date,
      required: [true, 'Next billing date is required'],
      index: true,
    },
    endDate: {
      type: Date,
      default: null,
    },
    paymentTerms: {
      type: String,
      default: 'Net 30',
    },
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Completed', 'Cancelled'],
      default: 'Active',
      index: true,
    },
    linkedProposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
    },
    generatedInvoicesCount: {
      type: Number,
      default: 0,
    },
    totalInvoicedAmount: {
      type: Number,
      default: 0,
    },
    billingHistory: [
      {
        billingDate: { type: Date, default: Date.now },
        amount: { type: Number, required: true },
        invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' },
        invoiceNumber: { type: String, default: '' },
        status: { type: String, default: 'Generated' },
      },
    ],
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

recurringIncomePlanSchema.index({ status: 1, nextBillingDate: 1 });

export const RecurringIncomePlan =
  mongoose.models.RecurringIncomePlan ||
  mongoose.model('RecurringIncomePlan', recurringIncomePlanSchema, 'recurringincomeplans');

export default RecurringIncomePlan;
