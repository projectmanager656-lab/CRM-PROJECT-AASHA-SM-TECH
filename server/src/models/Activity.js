import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: [
        'Call',
        'Phone Call',
        'WhatsApp',
        'Email',
        'Meeting',
        'Follow-up',
        'Note',
        'Proposal',
        'Status Change',
        'Assignment',
        'Qualification',
        'Proposal Sent',
        'Quotation Sent',
        'Negotiation',
        'Deal Won',
        'Deal Lost',
        'In-Person',
        'In-Person Discussion',
        'Opportunity Created',
        'Opportunity Updated',
        'Handover',
        'Other',
      ],
      required: true,
      default: 'Note',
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
    title: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    outcome: {
      type: String,
      trim: true,
      default: '',
    },
    nextAction: {
      type: String,
      trim: true,
      default: '',
    },
    nextFollowUpDate: {
      type: Date,
      default: null,
    },
    // For Follow-up activities specifically
    isFollowUp: {
      type: Boolean,
      default: false,
      index: true,
    },
    followUpCode: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    purpose: {
      type: String,
      enum: [
        'Proposal Discussion',
        'Lead Conversion',
        'Requirement Gathering',
        'Payment Reminder',
        'Project Review',
        'Feedback',
        'Renewal',
        'Issue Resolution',
        'Contract Negotiation',
        'Check-in',
        'Custom',
        'Other',
      ],
      default: 'Proposal Discussion',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    secondaryAssignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    contactPerson: {
      name: { type: String, default: '' },
      designation: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
    },
    followUpDate: {
      type: Date,
      default: null,
      index: true,
    },
    followUpTime: {
      type: String,
      default: '10:00 AM',
    },
    followUpStatus: {
      type: String,
      enum: ['Pending', 'Completed', 'Rescheduled', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    status: {
      type: String,
      enum: ['Scheduled', 'In Progress', 'Attempted', 'Completed', 'Rescheduled', 'Cancelled'],
      default: 'Scheduled',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'Normal', 'High', 'Urgent'],
      default: 'Medium',
    },
    startedAt: {
      type: Date,
      default: null,
    },
    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    completedByName: {
      type: String,
      default: '',
    },
    rescheduledTo: {
      type: Date,
      default: null,
    },
    reschedulingHistory: [
      {
        fromDate: { type: Date },
        fromTime: { type: String },
        toDate: { type: Date },
        toTime: { type: String },
        reason: { type: String, default: '' },
        rescheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        rescheduledByName: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    cancellationReason: {
      type: String,
      default: '',
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledByName: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    reopenedAt: {
      type: Date,
      default: null,
    },
    reopenedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reopenedByName: {
      type: String,
      default: '',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    attempts: [
      {
        timestamp: { type: Date, default: Date.now },
        type: { type: String, default: 'Call' },
        outcome: { type: String, default: '' },
        notes: { type: String, default: '' },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        performedByName: { type: String, default: '' },
      },
    ],
    reminders: {
      reminderBeforeMinutes: { type: Number, default: 30 },
      reminderSent: { type: Boolean, default: false },
      reminderSentAt: { type: Date, default: null },
    },
    nextFollowUpId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
      default: null,
    },
  },
  { timestamps: true }
);

activitySchema.index({ lead: 1, createdAt: -1 });
activitySchema.index({ user: 1, followUpDate: 1, followUpStatus: 1 });
activitySchema.index({ isFollowUp: 1, isArchived: 1, followUpDate: 1 });
activitySchema.index({ client: 1, isFollowUp: 1, followUpDate: 1 });

export default mongoose.models.Activity || mongoose.model('Activity', activitySchema, 'activities');
