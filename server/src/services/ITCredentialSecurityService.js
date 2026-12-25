import crypto from 'crypto';
import ITCredentialAudit from '../models/ITCredentialAudit.js';
import { logger } from '../utils/logger.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit IV recommended for GCM
const SALT = 'aasha-sm-tech-it-vault-salt-2026';

// Derive 32-byte key outside DB from environment secrets
const getEncryptionKey = () => {
  const secretSource =
    process.env.IT_CREDENTIALS_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'aasha-sm-tech-default-secure-vault-key-prod-2026';
  return crypto.pbkdf2Sync(secretSource, SALT, 100000, 32, 'sha256');
};

/**
 * Encrypt plaintext secret using AES-256-GCM
 */
export const encryptSecret = (plaintext) => {
  if (!plaintext && plaintext !== '') return { ciphertext: '', iv: '', tag: '' };
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(String(plaintext), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');

  return {
    ciphertext: encrypted,
    iv: iv.toString('hex'),
    tag: tag,
  };
};

/**
 * Decrypt ciphertext using AES-256-GCM
 */
export const decryptSecret = ({ ciphertext, iv, tag }) => {
  if (!ciphertext || !iv || !tag) {
    throw new Error('Incomplete encryption payload');
  }
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));

  let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

/**
 * Generates safe masked representation (never reveals actual plaintext)
 */
export const maskSecret = (secretHint = '') => {
  if (secretHint) {
    return `•••••••••••• (${secretHint})`;
  }
  return '••••••••••••';
};

/**
 * Check if a user is authorized to reveal/copy a credential secret
 * Enforces rule: Project Head does NOT automatically grant credential access
 */
export const isUserAuthorizedForSecret = (credential, user) => {
  if (!user) return false;

  const role = String(user.role || '').toLowerCase();
  // SuperAdmin and Admin have enterprise administration permissions
  if (role === 'super_admin' || role === 'admin') {
    return true;
  }

  const userId = String(user._id || user.userId || '');
  if (!userId) return false;

  // Credential creator/owner has access
  if (credential.owner && String(credential.owner._id || credential.owner) === userId) {
    return true;
  }

  // Check explicit, time-bounded authorized users list
  if (Array.isArray(credential.authorizedUsers)) {
    const entry = credential.authorizedUsers.find((u) => {
      const uId = String(u.user?._id || u.user || '');
      return uId === userId;
    });

    if (entry && entry.canReveal) {
      if (!entry.expiresAt || new Date(entry.expiresAt) > new Date()) {
        return true;
      }
    }
  }

  return false;
};

/**
 * Record immutable security audit log without ever recording plaintext secrets
 */
export const logCredentialAccess = async ({
  credential,
  user,
  action,
  result = 'SUCCESS',
  reason = '',
  req,
}) => {
  try {
    const ipAddress =
      req?.headers?.['x-forwarded-for']?.split(',')?.[0]?.trim() ||
      req?.socket?.remoteAddress ||
      '127.0.0.1';
    const userAgent = req?.headers?.['user-agent'] || 'internal';

    await ITCredentialAudit.create({
      credential: credential._id,
      credentialId: credential.credentialId || 'N/A',
      credentialTitle: credential.title || 'Untitled Credential',
      user: user._id || user.userId,
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'Authorized User',
      userEmail: user.email || '',
      userRole: user.role || 'employee',
      action,
      result,
      reason,
      ipAddress,
      userAgent,
      timestamp: new Date(),
    });
  } catch (err) {
    logger.error('Failed to write credential audit log', { error: err.message });
  }
};

export const ITCredentialSecurityService = {
  encryptSecret,
  decryptSecret,
  maskSecret,
  isUserAuthorizedForSecret,
  logCredentialAccess,
};

export default ITCredentialSecurityService;
