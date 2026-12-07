import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  code: { type: String, default: '', uppercase: true, trim: true },
  description: { type: String, default: '', trim: true },
  manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  budget: { type: Number, default: 0 },
  location: { type: String, default: '', trim: true },
  tags: { type: [String], default: [] }
}, { timestamps: true });

export default mongoose.models.Department || mongoose.model('Department', schema, 'departments');
