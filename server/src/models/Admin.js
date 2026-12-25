import mongoose from 'mongoose';
import { createAccountSchema } from './accountSchema.js';

const adminSchema = createAccountSchema('admin');
adminSchema.add({
  department: { type: String, default: '', trim: true },
  assignedDepartments: { type: [String], default: [] },
  allowedModules: { type: [String], default: [] },
  permissions: { type: Map, of: [String], default: {} },
  designation: { type: String, default: 'Administrator', trim: true },
  phone: { type: String, default: '', trim: true }
});

export default mongoose.models.Admin || mongoose.model('Admin', adminSchema, 'admins');
