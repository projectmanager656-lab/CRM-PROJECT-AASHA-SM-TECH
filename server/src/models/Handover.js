import mongoose from 'mongoose';

const handoverSchema = new mongoose.Schema(
  {
    handoverId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    deal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deal',
      required: true,
      index: true,
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
      index: true,
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
    },
    proposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
    },
    projectName: {
      type: String,
      required: true,
      trim: true,
    },
    finalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    scopeOfWork: {
      type: String,
      default: '',
    },
    requirements: {
      type: String,
      default: '',
    },
    deliverables: {
      type: String,
      default: '',
    },
    timeline: {
      type: String,
      default: '',
    },
    startDate: {
      type: Date,
      default: null,
    },
    targetDeliveryDate: {
      type: Date,
      default: null,
    },
    paymentTerms: {
      type: String,
      default: '',
    },
    specialCommitments: {
      type: String,
      default: '',
    },
    bdNotes: {
      type: String,
      default: '',
    },
    bdOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bdOwnerName: {
      type: String,
      default: '',
    },
    projectManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    projectManagerName: {
      type: String,
      default: '',
    },
    financeOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    financeOwnerName: {
      type: String,
      default: '',
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    advancePayment: {
      type: Number,
      default: 0,
    },
    poNumber: {
      type: String,
      default: '',
      trim: true,
    },
    dependencies: {
      type: String,
      default: '',
    },
    risks: {
      type: String,
      default: '',
    },
    exclusions: {
      type: String,
      default: '',
    },
    clientBillingDetails: {
      type: String,
      default: '',
    },
    invoicePrerequisites: {
      type: String,
      default: '',
    },
    billingMilestones: {
      type: String,
      default: '',
    },
    readinessChecklist: {
      commercialScopeConfirmed: { type: Boolean, default: false },
      deliverablesDocumented: { type: Boolean, default: false },
      proposalVerified: { type: Boolean, default: false },
      projectOwnerAssigned: { type: Boolean, default: false },
      financeOwnerAssigned: { type: Boolean, default: false },
      paymentTermsConfirmed: { type: Boolean, default: false },
      billingInfoVerified: { type: Boolean, default: false },
      documentsAttached: { type: Boolean, default: false },
      risksRecorded: { type: Boolean, default: false },
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    history: [
      {
        action: { type: String, required: true },
        fromStatus: { type: String, default: '' },
        toStatus: { type: String, default: '' },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        performedByName: { type: String, default: '' },
        note: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Under Review', 'Changes Requested', 'Resubmitted', 'Accepted', 'Rejected', 'Completed', 'Archived'],
      default: 'Draft',
      index: true,
    },
    reviewNotes: {
      type: String,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedByName: {
      type: String,
      default: '',
    },
    reviewedAt: {
      type: Date,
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
  },
  { timestamps: true }
);

export default mongoose.models.Handover || mongoose.model('Handover', handoverSchema, 'handovers');
