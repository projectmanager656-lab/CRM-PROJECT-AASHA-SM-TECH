import mongoose from 'mongoose';

const apiIntegrationsSchema = new mongoose.Schema({
  webhookUrl: { type: String, default: '', trim: true },
  webhookEvents: { type: [String], default: ['user.created', 'leave.updated', 'project.completed'] },
  enableWebhooks: { type: Boolean, default: false },
  apiKeyPrefix: { type: String, default: '' },
  apiKeyHash: { type: String, default: '', select: false },
  apiKeyLastRotatedAt: { type: Date, default: null },
  rateLimitPerMin: { type: Number, min: 10, default: 120 },
  allowedOrigins: { type: String, default: '' },
}, { _id: false });

const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'company' },
  companyName: { type: String, default: '' }, companyContact: { type: String, default: '' }, officeAddress: { type: String, default: '' },
  requiredWorkingHours: { type: Number, min: 0, default: 8 },
  allowedIpAddresses: { type: [String], default: [] }, enableIpValidation: { type: Boolean, default: false },
  officeLatitude: { type: Number, default: null }, officeLongitude: { type: Number, default: null },
  allowedGpsRadius: { type: Number, min: 0, default: 100 }, enableGpsValidation: { type: Boolean, default: false },
  enableAttendancePhoto: { type: Boolean, default: false },
  apiIntegrations: { type: apiIntegrationsSchema, default: () => ({}) },
}, { timestamps: true });
export default mongoose.models.CompanySetting || mongoose.model('CompanySetting', schema, 'companysettings');
