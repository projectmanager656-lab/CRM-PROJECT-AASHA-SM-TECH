import mongoose from 'mongoose';

const { Schema } = mongoose;

const credentialAuditSchema = new Schema(
  {
    credential: {
      type: Schema.Types.ObjectId,
      ref: 'ITCredential',
      required: true,
      index: true,
    },
    credentialId: {
      type: String,
      required: true,
      index: true,
    },
    credentialTitle: {
      type: String,
      required: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userName: {
      type: String,
      required: true,
    },
    userEmail: {
      type: String,
      default: '',
    },
    userRole: {
      type: String,
      default: '',
    },
    action: {
      type: String,
      enum: [
        'CREATE',
        'UPDATE_METADATA',
        'REVEAL_SECRET',
        'COPY_SECRET',
        'ROTATE_SECRET',
        'REQUEST_ACCESS',
        'APPROVE_ACCESS',
        'REJECT_ACCESS',
        'REVOKE_ACCESS',
        'MARK_COMPROMISED',
        'ARCHIVE',
        'UNAUTHORIZED_ATTEMPT',
      ],
      required: true,
      index: true,
    },
    result: {
      type: String,
      enum: ['SUCCESS', 'DENIED', 'FAILED'],
      default: 'SUCCESS',
      index: true,
    },
    reason: {
      type: String,
      default: '',
    },
    ipAddress: {
      type: String,
      default: '',
    },
    userAgent: {
      type: String,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

credentialAuditSchema.index({ credential: 1, action: 1, timestamp: -1 });

const ITCredentialAudit =
  mongoose.models.ITCredentialAudit ||
  mongoose.model('ITCredentialAudit', credentialAuditSchema, 'it_credential_audits');

export default ITCredentialAudit;
