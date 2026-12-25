import mongoose from 'mongoose';

const { Schema } = mongoose;

const gmbPostSchema = new Schema(
  {
    postId: {
      type: String,
      default: () => `PST-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    ctaType: {
      type: String,
      enum: ['None', 'Book', 'Order Online', 'Buy', 'Learn More', 'Sign Up', 'Call Now'],
      default: 'Learn More',
    },
    ctaUrl: { type: String, default: '' },
    mediaUrl: { type: String, default: '' },
    scheduledFor: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Published', 'Failed'],
      default: 'Draft',
    },
    publishedAt: { type: Date, default: null },
    failureReason: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdByName: { type: String, default: '' },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const gmbReviewSchema = new Schema(
  {
    reviewId: {
      type: String,
      default: () => `REV-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    reviewerName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', trim: true },
    reviewDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['Pending Response', 'Drafted', 'Approved', 'Responded', 'Follow-up Required'],
      default: 'Pending Response',
    },
    responseDraft: { type: String, default: '', trim: true },
    responseText: { type: String, default: '', trim: true },
    respondedAt: { type: Date, default: null },
    respondedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    respondedByName: { type: String, default: '' },
  },
  { _id: false }
);

const gmbIssueSchema = new Schema(
  {
    issueId: {
      type: String,
      default: () => `ISS-${Date.now()}-${Math.random().toString(36).slice(-4)}`,
    },
    title: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved'],
      default: 'Open',
    },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    notes: { type: String, default: '' },
    reportedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null },
  },
  { _id: false }
);

const historySchema = new Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: '' },
    fromValue: { type: String, default: '' },
    toValue: { type: String, default: '' },
    note: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const gmbLocationSchema = new Schema(
  {
    locationId: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    locationName: {
      type: String,
      required: [true, 'Location name is required'],
      trim: true,
    },
    client: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
      index: true,
    },
    clientName: {
      type: String,
      default: '',
    },
    assignedOwner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedOwnerName: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      default: 'IT Services & Consulting',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    verificationStatus: {
      type: String,
      enum: [
        'Pending Verification',
        'Verified',
        'Verification In Progress',
        'Suspended',
        'Needs Re-verification',
      ],
      default: 'Pending Verification',
      index: true,
    },
    verificationMethod: {
      type: String,
      enum: ['Postcard', 'Phone/SMS', 'Email', 'Video', 'Instant'],
      default: 'Postcard',
    },
    verificationFollowUpDate: {
      type: Date,
      default: null,
    },
    googlePlaceId: {
      type: String,
      trim: true,
      default: '',
    },
    googleAccountEmail: {
      type: String,
      trim: true,
      default: '',
    },

    posts: [gmbPostSchema],
    reviews: [gmbReviewSchema],
    issues: [gmbIssueSchema],
    history: [historySchema],

    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

gmbLocationSchema.pre('save', async function (next) {
  if (!this.locationId) {
    try {
      const year = new Date().getFullYear();
      const count = (await mongoose.models.ITGmbLocation?.countDocuments()) || 0;
      this.locationId = `GMB-${year}-${String(count + 1).padStart(4, '0')}`;
    } catch {
      this.locationId = `GMB-${Date.now().toString().slice(-6)}`;
    }
  }
  next();
});

const ITGmbLocation =
  mongoose.models.ITGmbLocation ||
  mongoose.model('ITGmbLocation', gmbLocationSchema, 'it_gmb_locations');

export default ITGmbLocation;
