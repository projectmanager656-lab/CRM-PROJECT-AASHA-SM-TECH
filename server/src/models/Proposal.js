import mongoose from 'mongoose';

const proposalItemSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    description: { type: String, required: true },
    qty: { type: Number, default: 1, min: 0.01 },
    unit: { type: String, default: 'Unit' },
    rate: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 18, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    amount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const proposalFollowUpSchema = new mongoose.Schema(
  {
    date: { type: Date, default: Date.now },
    followUpBy: { type: String, default: '' },
    status: { type: String, default: 'In Progress' },
    nextFollowUpDate: { type: Date, default: null },
    promiseToPayDate: { type: Date, default: null },
    note: { type: String, required: true },
  },
  { _id: true }
);

const proposalRevisionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    revisedAt: { type: Date, default: Date.now },
    revisedBy: { type: String, default: '' },
    reason: { type: String, default: '' },
    total: { type: Number, default: 0 },
    itemsCount: { type: Number, default: 0 },
    snapshot: { type: Object, default: {} },
  },
  { _id: true }
);

const proposalSchema = new mongoose.Schema(
  {
    proposalNumber: {
      type: String,
      required: [true, 'Proposal number is required'],
      unique: true,
      trim: true,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    title: {
      type: String,
      default: 'Commercial Quotation',
      trim: true,
    },
    documentType: {
      type: String,
      enum: ['Proposal', 'Quotation'],
      default: 'Proposal',
      index: true,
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
    deal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deal',
      default: null,
      index: true,
    },
    clientName: {
      type: String,
      required: true,
      trim: true,
    },
    clientCompany: {
      type: String,
      default: '',
      trim: true,
    },
    clientEmail: {
      type: String,
      default: '',
      trim: true,
    },
    clientPhone: {
      type: String,
      default: '',
      trim: true,
    },
    clientAddress: {
      type: String,
      default: '',
      trim: true,
    },
    clientGstin: {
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
    items: [proposalItemSchema],
    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxableAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    tax: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    cgst: {
      type: Number,
      default: 0,
      min: 0,
    },
    sgst: {
      type: Number,
      default: 0,
      min: 0,
    },
    igst: {
      type: Number,
      default: 0,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    total: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    proposalDate: {
      type: Date,
      default: Date.now,
    },
    validUntil: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'Draft',
        'Pending Approval',
        'Sent',
        'Viewed',
        'Under Review',
        'Negotiation',
        'Under Negotiation',
        'Revision Requested',
        'Accepted',
        'Approved',
        'Declined',
        'Rejected',
        'Expired',
        'Cancelled',
        'Converted to Invoice',
        'Won',
      ],
      default: 'Draft',
      index: true,
    },
    // Commercial Terms
    commercialTerms: {
      paymentTerms: { type: String, default: '30 Days Net' },
      paymentMilestones: { type: String, default: '' },
      deliveryTimeline: { type: String, default: '' },
      scopeOfWork: { type: String, default: '' },
      deliverables: { type: String, default: '' },
      exclusions: { type: String, default: '' },
      assumptions: { type: String, default: '' },
      clientNotes: { type: String, default: '' },
      internalNotes: { type: String, default: '' },
      termsAndConditions: { type: String, default: '' },
    },
    // Approval Workflow
    approval: {
      status: {
        type: String,
        enum: ['Not Required', 'Pending', 'Approved', 'Rejected'],
        default: 'Not Required',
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
      approvalDate: {
        type: Date,
        default: null,
      },
      comments: {
        type: String,
        default: '',
      },
    },
    // Client Response
    clientResponse: {
      status: {
        type: String,
        enum: ['Awaiting Response', 'Accepted', 'Approved', 'Rejected', 'Declined', 'Changes Requested'],
        default: 'Awaiting Response',
      },
      responseDate: {
        type: Date,
        default: null,
      },
      contactPerson: {
        type: String,
        default: '',
      },
      reason: {
        type: String,
        default: '',
      },
      notes: {
        type: String,
        default: '',
      },
    },
    followUps: [proposalFollowUpSchema],
    revisions: [proposalRevisionSchema],
    parentProposal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Proposal',
      default: null,
    },
    convertedInvoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByName: {
      type: String,
      default: '',
    },
    sentAt: {
      type: Date,
      default: null,
    },
    sentTo: {
      type: String,
      default: '',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    history: [
      {
        action: { type: String, default: '' },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        performedByName: { type: String, default: '' },
        details: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

proposalSchema.pre('validate', function (next) {
  if (Array.isArray(this.items) && this.items.length > 0) {
    let sub = 0;
    let totalTax = 0;
    this.items.forEach((item) => {
      const q = Number(item.qty) || 1;
      const r = Number(item.rate) || 0;
      const d = Number(item.discount) || 0;
      const lineBase = Math.max(0, q * r - d);
      item.amount = Math.round(lineBase * 100) / 100;
      sub += item.amount;

      const tRate = Number(item.taxRate) || 0;
      const tAmt = (item.amount * tRate) / 100;
      item.taxAmount = Math.round(tAmt * 100) / 100;
      totalTax += item.taxAmount;
    });

    this.subtotal = Math.round(sub * 100) / 100;
    this.tax = Math.round(totalTax * 100) / 100;
  }

  const taxAmount = Number(this.tax) || 0;
  const discountAmount = Number(this.discount) || 0;
  this.taxableAmount = Math.max(0, Math.round((this.subtotal - discountAmount) * 100) / 100);
  this.total = Math.max(0, Math.round((this.taxableAmount + taxAmount) * 100) / 100);

  // Tax allocation: Inter-state (IGST) vs Intra-state (CGST + SGST)
  if (this.taxType === 'INTER_STATE' || (this.igst > 0 && !this.cgst && !this.sgst)) {
    this.taxType = 'INTER_STATE';
    this.igst = taxAmount;
    this.cgst = 0;
    this.sgst = 0;
  } else {
    this.taxType = 'INTRA_STATE';
    this.cgst = Math.round((taxAmount / 2) * 100) / 100;
    this.sgst = Math.round((taxAmount / 2) * 100) / 100;
    this.igst = 0;
  }

  // Auto-expiry check if Sent and past validUntil
  if (this.validUntil && (this.status === 'Sent' || this.status === 'Pending Approval') && new Date() > new Date(this.validUntil)) {
    this.status = 'Expired';
  }

  next();
});

export const Proposal =
  mongoose.models.Proposal || mongoose.model('Proposal', proposalSchema, 'proposals');

export default Proposal;
