import mongoose from 'mongoose';

const calendarEventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    location: { type: String, trim: true, default: '' },
    meetingLink: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: '' },
    type: {
      type: String,
      enum: [
        'Meeting',
        'HR Meeting',
        'Employee Meeting',
        'Interview',
        'Company Event',
        'HR Event',
        'Workshop',
        'Training',
        'Leave',
        'Holiday',
        'Payroll Deadline',
        'Task',
        'Reminder',
        'Other',
      ],
      default: 'Meeting',
    },
    status: {
      type: String,
      enum: ['Scheduled', 'Completed', 'Rescheduled', 'Cancelled', 'No-show', 'Missed'],
      default: 'Scheduled',
    },
    reminderMinutes: { type: Number, min: 0, default: 0 },
    timezone: { type: String, trim: true, default: 'Asia/Kolkata' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Interview integration fields (optional)
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', default: null },
    candidateName: { type: String, trim: true, default: '' },
    candidateEmail: { type: String, trim: true, default: '' },
    candidatePhone: { type: String, trim: true, default: '' },
    jobPosition: { type: String, trim: true, default: '' },
    interviewRound: { type: String, trim: true, default: '' },
    interviewType: {
      type: String,
      enum: ['Online Video', 'In-Person', 'Telephonic', ''],
      default: 'Online Video',
    },
    notes: { type: String, trim: true, default: '' },
    // BD & CRM Meeting Integration
    relatedEntityType: { type: String, enum: ['Lead', 'Client', 'None'], default: 'None' },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null, index: true },
    deal: { type: mongoose.Schema.Types.ObjectId, ref: 'Deal', default: null, index: true },
    meetingType: { type: String, default: 'Discovery Call', trim: true },
    meetingMode: { type: String, default: 'Google Meet', trim: true },
    priority: { type: String, enum: ['Low', 'Normal', 'Medium', 'High', 'Urgent'], default: 'Normal' },
    agenda: { type: String, trim: true, default: '' },
    preparationNotes: { type: String, trim: true, default: '' },
    outcome: { type: String, trim: true, default: '' },
    nextAction: { type: String, trim: true, default: '' },
    externalParticipants: [
      {
        name: { type: String, trim: true, default: '' },
        email: { type: String, trim: true, default: '' },
        phone: { type: String, trim: true, default: '' },
        role: { type: String, trim: true, default: '' },
      },
    ],
    // Outcome & Minutes Details
    minutes: { type: String, trim: true, default: '' },
    decisions: { type: String, trim: true, default: '' },
    clientRequirements: { type: String, trim: true, default: '' },
    clientFeedback: { type: String, trim: true, default: '' },
    objections: { type: String, trim: true, default: '' },
    agreedNextSteps: { type: String, trim: true, default: '' },
    nextSteps: { type: String, trim: true, default: '' },
    actionItems: [
      {
        task: { type: String, required: true, trim: true },
        owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        ownerName: { type: String, trim: true, default: '' },
        dueDate: { type: Date, default: null },
        isCompleted: { type: Boolean, default: false },
      },
    ],
    nextFollowUpDate: { type: Date, default: null },
    linkedActivity: { type: mongoose.Schema.Types.ObjectId, ref: 'Activity', default: null },
    // Lifecycle Audit & State Tracking
    completedAt: { type: Date, default: null },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actualCompletionDate: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, default: '' },
    cancelledAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    noShowReason: { type: String, trim: true, default: '' },
    noShowAt: { type: Date, default: null },
    rescheduledReason: { type: String, trim: true, default: '' },
    rescheduledAt: { type: Date, default: null },
    previousSchedule: [
      {
        startAt: { type: Date },
        endAt: { type: Date },
        reason: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    isArchived: { type: Boolean, default: false, index: true },
    history: [
      {
        action: { type: String, required: true },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        performedByName: { type: String, default: '' },
        details: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

calendarEventSchema.pre('validate', function validateTimes(next) {
  if (this.startAt && this.endAt && this.endAt <= this.startAt) {
    this.invalidate('endAt', 'End time must be after start time');
  }
  next();
});

export default mongoose.models.CalendarEvent || mongoose.model('CalendarEvent', calendarEventSchema, 'calendarEvents');
