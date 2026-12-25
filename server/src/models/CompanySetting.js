import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'company' },
  companyName: { type: String, default: '' }, companyContact: { type: String, default: '' }, officeAddress: { type: String, default: '' },
  requiredWorkingHours: { type: Number, min: 0, default: 8 },
  workStartTime: { type: String, default: '09:30' },
  workEndTime: { type: String, default: '18:30' },
  graceMinutes: { type: Number, min: 0, max: 180, default: 15 },
  halfDayThresholdMinutes: { type: Number, min: 60, max: 480, default: 240 },
  overtimeEnabled: { type: Boolean, default: true },
  overtimeThresholdMinutes: { type: Number, min: 0, max: 240, default: 30 },
  wfhAllowed: { type: Boolean, default: true },
  regularizationWindowDays: { type: Number, min: 1, max: 90, default: 7 },
  weekendDays: { type: [Number], default: [0] },
  allowedIpAddresses: { type: [String], default: [] }, enableIpValidation: { type: Boolean, default: false },
  officeLatitude: { type: Number, default: null }, officeLongitude: { type: Number, default: null },
  allowedGpsRadius: { type: Number, min: 0, default: 100 }, enableGpsValidation: { type: Boolean, default: false },
  enableAttendancePhoto: { type: Boolean, default: false },
}, { timestamps: true });
export default mongoose.models.CompanySetting || mongoose.model('CompanySetting', schema, 'companysettings');
