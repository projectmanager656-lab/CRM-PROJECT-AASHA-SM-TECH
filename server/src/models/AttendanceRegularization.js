import mongoose from 'mongoose';

const regularizationAuditSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: 'System', trim: true },
    remarks: { type: String, default: '', trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attendanceRegularizationSchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    attendanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Attendance', default: null, index: true },
    date: { type: String, required: [true, 'Attendance date is required'], index: true },
    department: { type: String, trim: true, default: '', index: true },
    requestType: {
      type: String,
      enum: ['Missing Punch', 'Time Correction', 'Work From Home', 'Full Day Correction', 'Overtime Claim', 'Other'],
      default: 'Missing Punch',
    },
    currentCheckIn: { type: Date, default: null },
    currentCheckOut: { type: Date, default: null },
    currentStatus: { type: String, default: '' },
    requestedCheckIn: { type: Date, required: [true, 'Requested check-in time is required'] },
    requestedCheckOut: { type: Date, default: null },
    requestedStatus: {
      type: String,
      enum: ['Present', 'Late', 'Half Day', 'Absent'],
      default: 'Present',
    },
    requestedWorkMode: {
      type: String,
      enum: ['Office', 'WFH', 'Field'],
      default: 'Office',
    },
    reason: { type: String, required: [true, 'Reason is required'], trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedByName: { type: String, default: '', trim: true },
    reviewedAt: { type: Date, default: null },
    reviewRemarks: { type: String, default: '', trim: true },
    auditTrail: { type: [regularizationAuditSchema], default: [] },
  },
  { timestamps: true }
);

attendanceRegularizationSchema.index({ employee: 1, date: 1, status: 1 });

export default mongoose.models.AttendanceRegularization ||
  mongoose.model('AttendanceRegularization', attendanceRegularizationSchema, 'attendanceregularizations');
