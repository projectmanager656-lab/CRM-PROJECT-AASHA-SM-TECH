import mongoose from 'mongoose';

const clientContactPersonSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    designation: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: '' },
    role: { type: String, trim: true, default: 'Primary Contact' },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: true }
);

const clientNoteSchema = new mongoose.Schema(
  {
    content: { type: String, required: true, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const clientServiceSubscriptionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'Digital Services' },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    renewalDate: { type: Date, default: null },
    status: { type: String, enum: ['Active', 'Pending', 'Completed', 'Cancelled', 'Expired'], default: 'Active' },
    value: { type: Number, default: 0 },
    assignedTeam: { type: String, default: 'Operations' },
    notes: { type: String, default: '' },
  },
  { _id: true, timestamps: true }
);

const clientAttachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    size: { type: Number, default: 0 },
    category: { type: String, trim: true, default: 'Client Document' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedByName: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const clientOwnershipHistorySchema = new mongoose.Schema(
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

const clientSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true, default: '' },
  alternatePhone: { type: String, trim: true, default: '' },
  whatsApp: { type: String, trim: true, default: '' },
  company: { type: String, trim: true, default: '' },
  companyType: { type: String, trim: true, default: '' },
  companySize: { type: String, trim: true, default: '' },
  website: { type: String, trim: true, default: '' },
  industry: { type: String, trim: true, default: '' },
  address: { type: String, trim: true, default: '' },
  city: { type: String, trim: true, default: '' },
  state: { type: String, trim: true, default: '' },
  country: { type: String, trim: true, default: 'India' },
  pincode: { type: String, trim: true, default: '' },
  status: {
    type: String,
    enum: ['New', 'Onboarding', 'Active', 'Follow-up Required', 'At Risk', 'Completed', 'Inactive', 'Prospect', 'On Hold', 'Archived'],
    default: 'Active',
    index: true,
  },
  health: {
    type: String,
    enum: ['Healthy', 'Attention', 'Needs Attention', 'At Risk'],
    default: 'Healthy',
    index: true,
  },
  priority: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Urgent'],
    default: 'Medium',
    index: true,
  },
  clientType: { type: String, trim: true, default: 'Standard' },
  clientCode: { type: String, trim: true, default: '', index: true },
  contactPerson: { type: String, trim: true, default: '' },
  designation: { type: String, trim: true, default: '' },
  contacts: [clientContactPersonSchema],
  crmNotes: [clientNoteSchema],
  sourceLead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
  source: { type: String, trim: true, default: 'Direct' },
  convertedFrom: { type: String, trim: true, default: '' },
  initialRequirement: { type: String, trim: true, default: '' },
  previousDiscussion: { type: String, trim: true, default: '' },
  services: [{ type: String, trim: true }],
  activeSubscriptions: [clientServiceSubscriptionSchema],
  dealValue: { type: Number, default: 0 },
  deals: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Deal' }],
  billingAddress: { type: String, trim: true, default: '' },
  gstin: { type: String, trim: true, default: '' },
  pan: { type: String, trim: true, default: '' },
  paymentTerms: { type: Number, default: 30 },
  creditLimit: { type: Number, default: 0 },
  advanceBalance: { type: Number, default: 0 },
  notes: { type: String, default: '' },
  lastContact: { type: Date, default: null },
  nextFollowUp: { type: Date, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  sharedWith: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  attachments: [clientAttachmentSchema],
  ownershipHistory: [clientOwnershipHistorySchema],
  history: [
    {
      action: { type: String, default: '' },
      performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      performedByName: { type: String, default: '' },
      details: { type: String, default: '' },
      timestamp: { type: Date, default: Date.now },
    },
  ],
}, { timestamps: true });

clientSchema.pre('save', async function (next) {
  if (!this.clientCode) {
    const count = await mongoose.model('Client').countDocuments();
    this.clientCode = `CL-${1000 + count + 1}`;
  }
  next();
});

export default mongoose.models.Client || mongoose.model('Client', clientSchema, 'clients');

