import mongoose from 'mongoose';

const serviceCatalogSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'Development',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    tier: {
      type: String,
      trim: true,
      default: 'Standard', // Basic, Standard, Premium, Custom
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    billingUnit: {
      type: String,
      default: 'Project', // Project, Month, Year, Sprint, Hour
    },
    features: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.models.ServiceCatalog || mongoose.model('ServiceCatalog', serviceCatalogSchema, 'servicecatalogs');
