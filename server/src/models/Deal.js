import mongoose from 'mongoose';

const dealServiceItemSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    description: { type: String, default: '' },
    qty: { type: Number, default: 1 },
    rate: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
  },
  { _id: false }
);

const dealSchema = new mongoose.Schema(
  {
    dealId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    company: {
      type: String,
      default: '',
      trim: true,
    },
    service: {
      type: String,
      default: '',
      trim: true,
    },
    probability: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    expectedCloseDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    stage: {
      type: String,
      enum: ['Identified', 'Discussion', 'Proposal', 'Quotation', 'Negotiation', 'Won', 'Lost', 'Lead', 'Contacted', 'Qualified', 'Meeting'],
      default: 'Identified',
    },
    nextAction: {
      type: String,
      default: '',
      trim: true,
    },
    nextActionDate: {
      type: Date,
      default: null,
    },
    priority: {
      type: String,
      enum: ['Urgent', 'High', 'Medium', 'Low'],
      default: 'Medium',
    },
    source: {
      type: String,
      default: 'Direct',
      trim: true,
    },
    stageHistory: [
      {
        fromStage: { type: String, default: '' },
        toStage: { type: String, required: true },
        date: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changedByName: { type: String, default: '' },
        note: { type: String, default: '' },
      },
    ],
    lastActivityDate: {
      type: Date,
      default: Date.now,
    },
    lostReason: {
      type: String,
      default: '',
      trim: true,
    },
    lostDate: {
      type: Date,
      default: null,
    },
    competitor: {
      type: String,
      default: '',
      trim: true,
    },
    futureFollowUpDate: {
      type: Date,
      default: null,
    },
    proposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
    },
    finalValue: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    services: [dealServiceItemSchema],
    paymentTerms: {
      type: String,
      default: '50% Advance, 50% on Final Delivery & Acceptance',
    },
    expectedStartDate: {
      type: Date,
      default: null,
    },
    expectedEndDate: {
      type: Date,
      default: null,
    },
    requirements: {
      type: String,
      default: '',
    },
    scopeOfWork: {
      type: String,
      default: '',
    },
    specialCommitments: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['Opportunity', 'Identified', 'Discussion', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost', 'In Handover', 'Handover Accepted', 'In Progress', 'Completed', 'Closed'],
      default: 'Opportunity',
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    ownerName: {
      type: String,
      default: '',
    },
    handover: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Handover',
      default: null,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export default mongoose.models.Deal || mongoose.model('Deal', dealSchema, 'deals');
