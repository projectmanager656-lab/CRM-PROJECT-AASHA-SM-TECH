import mongoose from 'mongoose';

const assignmentHistorySchema = new mongoose.Schema(
  {
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedByName: { type: String, default: '' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedToName: { type: String, default: '' },
    assignedAt: { type: Date, default: Date.now },
    reason: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const leadAttachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    category: { type: String, trim: true, default: 'General' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByName: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const leadHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: true }
);

const leadSchema = new mongoose.Schema(
  {
    leadCode: {
      type: String,
      trim: true,
      index: true,
      default: '',
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    company: { type: String, trim: true, default: '' },
    contactPerson: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: 'Direct' },
    industry: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: [
        'New',
        'Contacted',
        'Qualified',
        'Unqualified',
        'Meeting',
        'Proposal',
        'Quotation',
        'Negotiation',
        'Won',
        'Lost',
        'Converted',
      ],
      default: 'New',
      index: true,
    },
    requirement: { type: String, trim: true, default: '' },
    estimatedValue: { type: Number, min: 0, default: 0 },
    expectedClosingDate: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },

    // Additional Company & Contact fields
    website: { type: String, trim: true, default: '' },
    companySize: { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' },
    whatsApp: { type: String, trim: true, default: '' },
    linkedIn: { type: String, trim: true, default: '' },
    interestedService: { type: String, trim: true, default: '' },
    leadScore: { type: Number, default: 0 },

    // Follow-up details
    nextFollowUpTime: { type: String, trim: true, default: '' },
    followUpNotes: { type: String, trim: true, default: '' },

    // Legacy fields preserved for backward compatibility
    decisionMaker: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: '' },
    websiteStatus: { type: String, enum: ['Not Checked', 'Active', 'Inactive', 'Not Available'], default: 'Not Checked' },
    instagramStatus: { type: String, enum: ['Not Checked', 'Active', 'Inactive', 'Not Available'], default: 'Not Checked' },
    gmbStatus: { type: String, enum: ['Not Checked', 'Active', 'Inactive', 'Not Available'], default: 'Not Checked' },
    lastContact: { type: Date, default: null },
    nextFollowUp: { type: Date, default: null },
    proposalValue: { type: Number, min: 0, default: null },
    result: { type: String, trim: true, default: '' },

    // Qualification Details
    qualification: {
      isQualified: { type: Boolean, default: null },
      budget: { type: Number, default: 0 },
      hasBudget: { type: Boolean, default: false },
      decisionMaker: { type: String, default: '' },
      timeline: { type: String, default: '' },
      serviceSuitability: { type: String, default: '' },
      qualificationNotes: { type: String, default: '' },
      disqualificationReason: { type: String, default: '' },
      qualifiedAt: { type: Date, default: null },
      qualifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },

    // Lost Deal Details
    lostReason: {
      type: String,
      trim: true,
      default: '',
    },
    lostNotes: {
      type: String,
      trim: true,
      default: '',
    },
    lostAt: { type: Date, default: null },

    // Won Deal Details
    wonAt: { type: Date, default: null },
    dealValue: { type: Number, default: 0 },
    convertedClient: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    convertedDeal: { type: mongoose.Schema.Types.ObjectId, ref: 'Deal', default: null },

    // Assignment, Attachments & History
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    sharedWith: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    attachments: [leadAttachmentSchema],
    assignmentHistory: [assignmentHistorySchema],
    history: [leadHistorySchema],

    // Metadata
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true }
);

leadSchema.pre('save', async function (next) {
  if (!this.leadCode) {
    const count = await mongoose.model('Lead').countDocuments();
    this.leadCode = `LD-${1000 + count + 1}`;
  }
  if (!this.contactPerson && this.name) {
    this.contactPerson = this.name;
  }
  next();
});

export default mongoose.models.Lead || mongoose.model('Lead', leadSchema, 'leads');

