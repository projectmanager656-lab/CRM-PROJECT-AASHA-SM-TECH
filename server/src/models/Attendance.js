import mongoose from 'mongoose';

const locationSchema = {
  latitude: Number,
  longitude: Number,
  status: { type: String, default: 'Not checked' },
  timestamp: Date,
};

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    field: { type: String, default: '', trim: true },
    previousValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: 'System', trim: true },
    performedByRole: { type: String, default: '', trim: true },
    reason: { type: String, default: '', trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true },
    department: { type: String, trim: true, default: '', index: true },
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, default: null },
    status: { type: String, enum: ['Present', 'Late', 'Half Day', 'Absent'], default: 'Present' },
    workMode: { type: String, enum: ['Office', 'WFH', 'Field'], default: 'Office', index: true },
    shift: {
      shiftId: { type: mongoose.Schema.Types.ObjectId, ref: 'AttendanceShift', default: null },
      name: { type: String, default: '' },
      startTime: { type: String, default: '' },
      endTime: { type: String, default: '' },
      graceMinutes: { type: Number, default: 15 },
    },
    notes: { type: String, trim: true, default: '' },
    checkInIp: { type: String, default: '' },
    checkOutIp: { type: String, default: '' },
    checkInLocation: locationSchema,
    checkOutLocation: locationSchema,
    checkInPhoto: { type: String, default: '' },
    checkOutPhoto: { type: String, default: '' },
    totalWorkingMinutes: { type: Number, default: 0 },
    requiredWorkingMinutes: { type: Number, default: 480 },
    lateMinutes: { type: Number, default: 0, min: 0 },
    earlyLeaveMinutes: { type: Number, default: 0, min: 0 },
    overtimeMinutes: { type: Number, default: 0, min: 0 },
    overtimeStatus: {
      type: String,
      enum: ['None', 'Pending', 'Approved', 'Rejected'],
      default: 'None',
    },
    overtimeApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    overtimeApprovedAt: { type: Date, default: null },
    overtimeRemarks: { type: String, trim: true, default: '' },
    isArchived: { type: Boolean, default: false, index: true },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    archivedAt: { type: Date, default: null },
    auditTrail: { type: [auditEntrySchema], default: [] },
  },
  { timestamps: true }
);

schema.index({ user: 1, date: 1 }, { unique: true });

export default mongoose.models.Attendance || mongoose.model('Attendance', schema, 'attendance');
