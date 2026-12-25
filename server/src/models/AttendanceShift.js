import mongoose from 'mongoose';

const shiftAuditSchema = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, default: 'HR Manager', trim: true },
    remarks: { type: String, default: '', trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const attendanceShiftSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Shift name is required'], trim: true },
    code: { type: String, required: [true, 'Shift code is required'], uppercase: true, trim: true, unique: true },
    startTime: { type: String, required: true, default: '09:30' },
    endTime: { type: String, required: true, default: '18:30' },
    breakMinutes: { type: Number, default: 60, min: 0 },
    graceMinutes: { type: Number, default: 15, min: 0 },
    requiredMinutes: { type: Number, default: 480, min: 60 },
    departments: { type: [String], default: [] },
    assignedEmployees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    description: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    auditTrail: { type: [shiftAuditSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.models.AttendanceShift ||
  mongoose.model('AttendanceShift', attendanceShiftSchema, 'attendanceshifts');
