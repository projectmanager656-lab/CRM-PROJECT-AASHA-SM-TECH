import AuthService from '../services/AuthService.js';
import { createUnauthorizedError, createForbiddenError } from '../utils/apiError.js';
import { logger } from '../utils/logger.js';
import { RbacService } from '../services/RbacService.js';
import User from '../models/User.js';
import Admin from '../models/Admin.js';
import SuperAdmin from '../models/SuperAdmin.js';

const normalizeDepartment = (value) => String(value || '').trim().toUpperCase();
export const effectiveDepartment = (user = {}) => normalizeDepartment(user.department || user.jobDetails?.department);

const HR_DEPARTMENTS = new Set(['HR', 'HUMAN RESOURCES', 'HUMAN RESOURCE', 'HR DEPARTMENT', 'HR & ADMIN', 'PEOPLE & HR']);
const FINANCE_DEPARTMENTS = new Set(['FINANCE', 'FINANCE DEPARTMENT', 'FINANCE & ACCOUNTS', 'ACCOUNTS & FINANCE']);
const IT_DEPARTMENTS = new Set(['IT', 'TECH', 'INFORMATION TECHNOLOGY', 'IT DEPARTMENT', 'TECH DEPARTMENT']);
const BD_DEPARTMENTS = new Set(['BUSINESS DEVELOPMENT', 'BD', 'SALES', 'BUSINESS', 'SALES & BD', 'BD DEPARTMENT']);

export const isHrDepartment = (dept) => HR_DEPARTMENTS.has(normalizeDepartment(dept));
export const isFinanceDepartment = (dept) => FINANCE_DEPARTMENTS.has(normalizeDepartment(dept));
export const isITDepartment = (dept) => IT_DEPARTMENTS.has(normalizeDepartment(dept));
export const isBDDepartment = (dept) => BD_DEPARTMENTS.has(normalizeDepartment(dept));

export const authorizeDepartment = (matcher, message = 'Access denied for your department') => (req, _res, next) => {
  if (!req.user) {
    return next(createUnauthorizedError('Authentication required'));
  }
  const role = String(req.user.role || '').trim().toLowerCase();
  if (['admin', 'super_admin'].includes(role)) {
    return next();
  }
  const dept = effectiveDepartment(req.user);
  const allowed = typeof matcher === 'function' ? matcher(dept, req.user) : matcher.has(dept);
  if (allowed) {
    return next();
  }
  return next(createForbiddenError(message));
};

// Middleware to protect routes
export const authenticateToken = async (req, res, next) => {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      throw createUnauthorizedError('No authentication token provided');
    }

    // Verify token
    const decoded = AuthService.verifyToken(token);

    // Attach user data to request
    req.user = decoded;
    if (!['admin', 'super_admin'].includes(decoded.role)) {
      try {
        const u = await User.findById(decoded.userId).select('department designation jobDetails.department isActive accessStatus restrictedModules rbacRoleId rbacRoleKey sessionRevokedAt');
        if (u) {
          if (u.isActive === false || u.accessStatus === 'Revoked') {
            throw createUnauthorizedError('Account access has been revoked');
          }
          if (u.sessionRevokedAt && decoded.iat && new Date(decoded.iat * 1000) < new Date(u.sessionRevokedAt)) {
            throw createUnauthorizedError('Session has been revoked. Please log in again.');
          }
          req.user.department = effectiveDepartment(u);
          req.user.designation = u.designation || req.user.designation || '';
          req.user.accessStatus = u.accessStatus || 'Active';
          req.user.restrictedModules = u.restrictedModules || [];
          req.user.rbacRoleId = u.rbacRoleId;
          req.user.rbacRoleKey = u.rbacRoleKey;
        }
      } catch (e) {
        if (e.statusCode === 401) throw e;
        // Continue if DB lookup fails
      }
    } else if (['admin', 'super_admin'].includes(decoded.role)) {
      try {
        const Model = decoded.role === 'super_admin' ? SuperAdmin : Admin;
        const acc = await Model.findById(decoded.userId).select('isActive sessionRevokedAt');
        if (acc) {
          if (acc.isActive === false) throw createUnauthorizedError('Account access has been revoked');
          if (acc.sessionRevokedAt && decoded.iat && new Date(decoded.iat * 1000) < new Date(acc.sessionRevokedAt)) {
            throw createUnauthorizedError('Session has been revoked. Please log in again.');
          }
        }
      } catch (e) {
        if (e.statusCode === 401) throw e;
      }
    }
    req.user.department = effectiveDepartment(req.user);
    next();
  } catch (error) {
    logger.warn('Authentication failed', { error: error.message });
    next(error);
  }
};

// Middleware to check user role
export const authorizeRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(createUnauthorizedError('Authentication required'));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        createUnauthorizedError(
          `Access denied. Required role(s): ${roles.join(', ')}`
        )
      );
    }

    next();
  };
};

export const authorizeHrOrAdmin = (req, res, next) => {
  if (!req.user) {
    return next(createUnauthorizedError('Authentication required'));
  }
  if (
    ['admin', 'super_admin'].includes(req.user.role)
    || isHrDepartment(effectiveDepartment(req.user))
    || String(req.user.rbacRoleKey || '').toLowerCase().includes('hr')
  ) {
    return next();
  }
  return next(createForbiddenError('Access denied. HR or Administrator access required.'));
};

export const requirePermission = (moduleKey, resourceKey, action) => async (req, _res, next) => {
  try {
    if (!req.user) throw createUnauthorizedError('Authentication required');

    // 1. If access is completely revoked, immediately block
    if (req.user.accessStatus === 'Revoked') {
      throw createForbiddenError('All system access has been revoked for this account');
    }

    // 2. If this specific module or resource is restricted, block immediately (even for HR employees)
    if (
      (req.user.accessStatus === 'Restricted' || (req.user.restrictedModules && req.user.restrictedModules.length > 0)) &&
      (req.user.restrictedModules || []).some((m) => {
        const norm = String(m).toLowerCase();
        return norm === String(moduleKey).toLowerCase() || norm === String(resourceKey).toLowerCase();
      })
    ) {
      throw createForbiddenError(`Access to ${moduleKey}${resourceKey ? '.' + resourceKey : ''} has been restricted`);
    }

    // 3. Departmental bypass for non-restricted modules
    if (
      (isHrDepartment(effectiveDepartment(req.user)) || String(req.user.rbacRoleKey || '').toLowerCase().includes('hr'))
      && ['administration', 'hrms', 'core', 'finance', 'documents', 'communications', 'projects', 'crm'].includes(moduleKey)
    ) {
      return next();
    }

    const effective = await RbacService.effectivePermissions(req.user);
    req.permissions = effective;
    if (effective.bypass || effective.permissions?.[moduleKey]?.[resourceKey]?.[action]) return next();
    throw createForbiddenError(`Permission denied: ${moduleKey}.${resourceKey}.${action}`);
  } catch (error) { next(error); }
};

export const requireBdPermission = (resourceKey, action, { allowBdDepartment = true } = {}) => async (req, _res, next) => {
  try {
    if (!req.user) throw createUnauthorizedError('Authentication required');

    if (req.user.accessStatus === 'Revoked') {
      throw createForbiddenError('All system access has been revoked for this account');
    }

    const restricted = (req.user.restrictedModules || []).map((m) => String(m).toLowerCase());
    if (restricted.includes('crm') || restricted.includes(String(resourceKey).toLowerCase())) {
      throw createForbiddenError(`Access to crm.${resourceKey} has been restricted`);
    }

    const effective = await RbacService.effectivePermissions(req.user);
    req.permissions = effective;

    if (effective.bypass) return next();

    const role = String(req.user.role || '').trim().toLowerCase();
    const dept = effectiveDepartment(req.user);
    const isBdStaff =
      isBDDepartment(dept) ||
      String(req.user.rbacRoleKey || '').toLowerCase().includes('bd') ||
      String(req.user.rbacRoleKey || '').toLowerCase().includes('sales');

    if (effective.permissions?.[ 'crm' ]?.[resourceKey]?.[action]) {
      return next();
    }

    // Preserve legitimate BD department staff operations when not using a denied Admin role
    if (allowBdDepartment && isBdStaff && role !== 'admin') {
      if (action !== 'assign') return next();
      const desig = String(req.user.designation || '').toUpperCase();
      const rbacKey = String(req.user.rbacRoleKey || '').toLowerCase();
      if (['HEAD', 'LEAD', 'MANAGER', 'DIRECTOR', 'VP'].some((k) => desig.includes(k)) || ['head', 'lead', 'manager', 'admin'].some((k) => rbacKey.includes(k))) {
        return next();
      }
    }

    throw createForbiddenError(`Permission denied: crm.${resourceKey}.${action}`);
  } catch (error) {
    next(error);
  }
};

export default {
  authenticateToken,
  authorizeRole,
  authorizeHrOrAdmin,
  authorizeDepartment,
  requirePermission,
  requireBdPermission,
  effectiveDepartment,
  isHrDepartment,
  isFinanceDepartment,
  isITDepartment,
  isBDDepartment,
};
