import mongoose from 'mongoose';

const bdTargetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userName: {
      type: String,
      default: '',
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
    },
    year: {
      type: Number,
      required: true,
    },
    leadTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    meetingTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    proposalTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    wonDealTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    revenueTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    setBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

bdTargetSchema.index({ user: 1, month: 1, year: 1 }, { unique: true });

export default mongoose.models.BDTarget || mongoose.model('BDTarget', bdTargetSchema, 'bdtargets');
