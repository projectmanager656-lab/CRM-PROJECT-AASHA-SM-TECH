import mongoose from 'mongoose';

const letterHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    performedByName: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const recommendationLetterSchema = new mongoose.Schema(
  {
    letterNumber: {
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
    employeeName: {
      type: String,
      required: [true, 'Employee name is required'],
      trim: true,
    },
    employeeId: {
      type: String,
      default: '',
      trim: true,
    },
    designation: {
      type: String,
      required: [true, 'Designation is required'],
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true,
    },
    employmentDuration: {
      type: String,
      default: '',
      trim: true,
    },
    joiningDate: {
      type: Date,
      default: null,
    },
    relievingDate: {
      type: Date,
      default: null,
    },
    skillsAndStrengths: {
      type: String,
      default: '',
      trim: true,
    },
    performanceHighlights: {
      type: String,
      default: '',
      trim: true,
    },
    recommendationPurpose: {
      type: String,
      default: 'Higher Education / Future Employment',
      trim: true,
    },
    recommendingManager: {
      type: String,
      default: '',
      trim: true,
    },
    authorizedSignatory: {
      type: String,
      default: 'Director / HR Head',
      trim: true,
    },
    signatoryDesignation: {
      type: String,
      default: 'Authorized Signatory',
      trim: true,
    },
    issueDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ['Draft', 'Issued', 'Revoked'],
      default: 'Draft',
      index: true,
    },
    content: {
      type: String,
      default: '',
      trim: true,
    },
    history: [letterHistorySchema],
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

export const RecommendationLetter = mongoose.model('RecommendationLetter', recommendationLetterSchema);
export default RecommendationLetter;
