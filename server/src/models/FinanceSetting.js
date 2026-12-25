import mongoose from 'mongoose';

const financeSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'finance_config',
      unique: true,
      immutable: true,
    },
    approvalThreshold: {
      type: Number,
      default: 50000,
      min: 0,
    },
    fiscalYearStartMonth: {
      type: Number,
      default: 4, // April
      min: 1,
      max: 12,
    },
    defaultPaymentTerms: {
      type: Number,
      default: 30, // 30 days
      min: 0,
    },
    defaultTaxRate: {
      type: Number,
      default: 18, // 18% GST
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      trim: true,
    },
    autoRecoveryReminders: {
      type: Boolean,
      default: true,
    },
    overdueGraceDays: {
      type: Number,
      default: 3,
      min: 0,
    },
    incomeCategories: {
      type: [String],
      default: [
        'Website Development',
        'Social Media Management',
        'SEO Services',
        'Google Business Profile Services',
        'Meta Ads / Digital Marketing',
        'Website Maintenance / AMC',
        'Consultation',
        'Other Services',
      ],
    },
    expenseCategories: {
      type: [String],
      default: [
        'Office Expenses',
        'Infrastructure',
        'Software & Subscriptions',
        'Cloud / Server',
        'Travel',
        'Marketing',
        'Client Expenses',
        'Employee Expenses',
        'Utilities',
        'Rent',
        'Professional Services',
        'Miscellaneous',
      ],
    },
    receiptPrefix: {
      type: String,
      default: 'RCP',
      trim: true,
    },
    nextReceiptSequence: {
      type: Number,
      default: 1001,
      min: 1,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const FinanceSetting =
  mongoose.models.FinanceSetting ||
  mongoose.model('FinanceSetting', financeSettingSchema, 'financesettings');

export default FinanceSetting;
