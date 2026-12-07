import crypto from 'crypto';
import Module from '../models/Module.js';
import Role from '../models/Role.js';
import RolePermission from '../models/RolePermission.js';
import User from '../models/User.js';
import Admin from '../models/Admin.js';
import SuperAdmin from '../models/SuperAdmin.js';
import AccessAudit from '../models/AccessAudit.js';
import EmployeeHistory from '../models/EmployeeHistory.js';
import Department from '../models/Department.js';
import { RbacService } from '../services/RbacService.js';
import { RBAC_MODULES, RBAC_ROLE_DEFAULTS, RBAC_ROLE_TEMPLATES, buildActionState } from '../config/rbacCatalog.js';
import { SUPPORTED_DEPARTMENTS } from '../config/departments.js';
import { createForbiddenError, createNotFoundError, createValidationError } from '../utils/apiError.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const models = { employee: User, admin: Admin, super_admin: SuperAdmin };
const normalizeKey = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const accountName = (account) =>
  `${account.firstName || ''} ${account.lastName || ''}`.trim() || account.email;

async function ensureRbacCatalog() {
  for (const definition of RBAC_MODULES) {
    await Module.findOneAndUpdate({ key: definition.key }, { $setOnInsert: { ...definition, status: 'Active' } }, { upsert: true, new: true });
  }
  for (const definition of RBAC_ROLE_DEFAULTS) {
    await Role.findOneAndUpdate({ key: definition.key }, { $setOnInsert: { ...definition, parentKey: undefined } }, { upsert: true, new: true });
  }
  const roles = await Role.find({ key: { $in: RBAC_ROLE_DEFAULTS.map((role) => role.key) } });
  const byKey = Object.fromEntries(roles.map((role) => [role.key, role]));
  for (const definition of RBAC_ROLE_DEFAULTS) {
    if (definition.parentKey && byKey[definition.key]) {
      await Role.updateOne({ _id: byKey[definition.key]._id }, { parentRoleId: byKey[definition.parentKey]?._id || null });
    }
  }
  const modules = await Module.find({});
  for (const role of roles) {
    const template = RBAC_ROLE_TEMPLATES[role.key];
    if (!template) continue;
    for (const module of modules) {
      const resources = module.resources.map((resource) => ({
        resourceKey: resource.key, resourceName: resource.name, resourcePath: resource.path,
        resourcePaths: resource.paths, actions: buildActionState(template.resourceActions({ resourceKey: resource.key, moduleKey: module.key })),
      }));
      await RolePermission.findOneAndUpdate(
        { roleId: role._id, moduleId: module._id },
        { $setOnInsert: { roleId: role._id, roleKey: role.key, moduleId: module._id, moduleKey: module.key, moduleEnabled: template.moduleEnabled(module.key), resourcePermissions: resources } },
        { upsert: true, new: true }
      );
    }
  }
}

const serializeRole = (role, permissions, userCount) => ({
  ...role.toJSON(),
  usersCount: userCount,
  modulesCount: permissions.filter((permission) => permission.moduleEnabled).length,
  permissionsCount: permissions.reduce((total, permission) => total + permission.resourcePermissions.reduce((sum, resource) => sum + Object.values(resource.actions || {}).filter(Boolean).length, 0), 0),
});

export class RbacController {
  // ── 1. List All Accounts with Complete Attributes ──
  static listAccounts = asyncHandler(async (_req, res) => {
    const [employees, admins, superAdmins, roles] = await Promise.all([
      User.find({}).select('firstName lastName email phone designation department jobDetails personalInfo isActive employmentStatus accessStatus restrictedModules rbacRoleId rbacRoleKey lastLogin createdAt updatedAt').lean(),
      Admin.find({}).select('firstName lastName email isActive rbacRoleId rbacRoleKey lastLogin createdAt updatedAt').lean(),
      SuperAdmin.find({}).select('firstName lastName email isActive rbacRoleId rbacRoleKey lastLogin createdAt updatedAt').lean(),
      Role.find({}).select('key name').lean(),
    ]);

    const roleMap = new Map();
    roles.forEach((r) => {
      roleMap.set(r.key, r.name);
      roleMap.set(String(r._id), r.name);
    });

    const accounts = [
      ...employees.map((account) => {
        const rawDept = account.department || account.jobDetails?.department || '';
        const dept = rawDept.trim() ? rawDept.trim() : 'Department not assigned';
        const designation = account.designation || account.jobDetails?.designation || 'Staff';
        const roleLabel =
          (account.rbacRoleId && roleMap.get(String(account.rbacRoleId))) ||
          (account.rbacRoleKey && roleMap.get(account.rbacRoleKey)) ||
          'Employee';

        return {
          ...account,
          department: dept,
          designation,
          currentRoleLabel: roleLabel,
          accountType: 'employee',
        };
      }),
      ...admins.map((account) => {
        const roleLabel =
          (account.rbacRoleId && roleMap.get(String(account.rbacRoleId))) ||
          (account.rbacRoleKey && roleMap.get(account.rbacRoleKey)) ||
          'Admin';

        return {
          ...account,
          department: 'Administration',
          designation: 'Administrator',
          currentRoleLabel: roleLabel,
          accountType: 'admin',
        };
      }),
      ...superAdmins.map((account) => {
        const roleLabel =
          (account.rbacRoleId && roleMap.get(String(account.rbacRoleId))) ||
          (account.rbacRoleKey && roleMap.get(account.rbacRoleKey)) ||
          'Super Admin';

        return {
          ...account,
          department: 'Executive Administration',
          designation: 'Super Administrator',
          currentRoleLabel: roleLabel,
          accountType: 'super_admin',
        };
      }),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(successResponse(accounts, 'Accounts retrieved successfully'));
  });

  // ── 2. Get Statistics & Department Breakdown ──
  static getStatistics = asyncHandler(async (_req, res) => {
    const [employees, admins, superAdmins, roles, depts] = await Promise.all([
      User.find({}).select('department jobDetails.department isActive rbacRoleKey').lean(),
      Admin.find({}).select('isActive').lean(),
      SuperAdmin.find({}).select('isActive').lean(),
      Role.countDocuments({ status: 'Active' }),
      Department.find({ status: 'Active' }).select('name').lean(),
    ]);

    const totalAccounts = employees.length + admins.length + superAdmins.length;
    const activeEmployees = employees.filter((e) => e.isActive !== false).length;
    const activeAdmins = admins.filter((a) => a.isActive !== false).length;
    const activeSuperAdmins = superAdmins.filter((s) => s.isActive !== false).length;
    const totalActive = activeEmployees + activeAdmins + activeSuperAdmins;
    const totalInactive = totalAccounts - totalActive;

    const deptCounts = {};
    // Initialise with official active departments
    depts.forEach((d) => {
      deptCounts[d.name] = 0;
    });
    SUPPORTED_DEPARTMENTS.forEach((d) => {
      if (deptCounts[d] === undefined) deptCounts[d] = 0;
    });

    let unassignedCount = 0;
    employees.forEach((emp) => {
      const d = (emp.department || emp.jobDetails?.department || '').trim();
      if (!d) {
        unassignedCount++;
      } else {
        deptCounts[d] = (deptCounts[d] || 0) + 1;
      }
    });

    res.json(
      successResponse(
        {
          totalUsers: totalAccounts,
          activeUsers: totalActive,
          inactiveUsers: totalInactive,
          employeeAccounts: employees.length,
          adminAccounts: admins.length,
          superAdminAccounts: superAdmins.length,
          unassignedDepartmentCount: unassignedCount,
          activeRolesCount: roles,
          departmentCounts: deptCounts,
        },
        'User statistics retrieved successfully'
      )
    );
  });

  // ── 3. Get Account Profile Details ──
  static getAccount = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId).lean();
    if (!account) throw createNotFoundError('Account not found');

    let permissionsData = null;
    try {
      permissionsData = await RbacService.effectivePermissions({
        userId: account._id,
        role: accountType,
      });
    } catch {
      // Non-blocking fallback
    }

    // Fetch recent audit logs for this user
    const auditLogs = await AccessAudit.find({
      $or: [{ employee: account._id }, { performedBy: account._id }],
    })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    res.json(
      successResponse(
        {
          ...account,
          accountType,
          effectivePermissions: permissionsData?.permissions || {},
          roleDetails: permissionsData?.role || null,
          auditLogs: auditLogs || [],
        },
        'Account profile retrieved successfully'
      )
    );
  });

  // ── 4. Edit User Information ──
  static updateAccount = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId);
    if (!account) throw createNotFoundError('Account not found');

    const {
      firstName,
      lastName,
      email,
      phone,
      designation,
      department,
      location,
      emergencyContact,
      reportingManager,
      employmentStatus,
      workLocation,
    } = req.body;

    // Email validation and uniqueness check across all models
    if (email && email.trim().toLowerCase() !== account.email.toLowerCase()) {
      const normalizedEmail = email.trim().toLowerCase();
      const [uExists, aExists, sExists] = await Promise.all([
        User.exists({ email: normalizedEmail, _id: { $ne: account._id } }),
        Admin.exists({ email: normalizedEmail, _id: { $ne: account._id } }),
        SuperAdmin.exists({ email: normalizedEmail, _id: { $ne: account._id } }),
      ]);
      if (uExists || aExists || sExists) {
        throw createValidationError('Email address is already in use by another account');
      }
      account.email = normalizedEmail;
    }

    if (firstName !== undefined) account.firstName = String(firstName || '').trim();
    if (lastName !== undefined) account.lastName = String(lastName || '').trim();

    if (accountType === 'employee') {
      if (phone !== undefined) {
        account.phone = String(phone || '').trim();
        account.personalInfo = account.personalInfo || {};
        account.personalInfo.phoneNumber = String(phone || '').trim();
      }
      if (designation !== undefined) {
        account.designation = String(designation || '').trim();
        account.jobDetails = account.jobDetails || {};
        account.jobDetails.designation = String(designation || '').trim();
      }
      if (department !== undefined) {
        const trimmedDept = String(department || '').trim();
        account.department = trimmedDept;
        account.jobDetails = account.jobDetails || {};
        account.jobDetails.department = trimmedDept;
      }
      if (reportingManager !== undefined) {
        account.jobDetails = account.jobDetails || {};
        account.jobDetails.reportingManager = String(reportingManager || '').trim();
      }
      if (workLocation !== undefined || location !== undefined) {
        const loc = String(workLocation || location || '').trim();
        account.location = loc;
        account.jobDetails = account.jobDetails || {};
        account.jobDetails.workLocation = loc;
      }
      if (emergencyContact !== undefined) {
        account.emergencyContact = String(emergencyContact || '').trim();
      }
      if (employmentStatus !== undefined) {
        account.employmentStatus = employmentStatus;
      }
      if (account.personalInfo) {
        account.personalInfo.fullName = `${account.firstName || ''} ${account.lastName || ''}`.trim();
        account.personalInfo.email = account.email;
      }
    }

    await account.save();

    // Log update in AccessAudit
    try {
      await AccessAudit.create({
        employee: account._id,
        employeeName: accountName(account),
        employeeId: account.jobDetails?.employeeId || '',
        department: account.department || account.jobDetails?.department || '',
        designation: account.designation || account.jobDetails?.designation || '',
        role: accountType,
        action: 'Profile Updated',
        reason: 'Super Admin updated user profile details',
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking audit record
    }

    res.json(successResponse(account.toJSON(), 'User details updated successfully'));
  });

  // ── 5. Assign or Transfer Department ──
  static assignDepartment = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    if (accountType !== 'employee') {
      throw createValidationError('Departments can only be assigned to employee accounts');
    }

    const user = await User.findById(accountId);
    if (!user) throw createNotFoundError('User account not found');

    const newDept = String(req.body.department || '').trim();
    if (!newDept) throw createValidationError('Department is required');

    const previousDept = user.department || user.jobDetails?.department || 'Unassigned';
    user.department = newDept;
    user.jobDetails = user.jobDetails || {};
    user.jobDetails.department = newDept;

    if (req.body.reportingManager !== undefined) {
      user.jobDetails.reportingManager = String(req.body.reportingManager || '').trim();
    }

    const reason = req.body.reason || `Department assignment to ${newDept} by Super Admin`;
    const remarks = req.body.remarks || '';

    // Record in User lifecycle history
    user.lifecycleHistory = user.lifecycleHistory || [];
    user.lifecycleHistory.push({
      changeType: previousDept === 'Unassigned' ? 'Joining' : 'Transfer',
      action: previousDept === 'Unassigned' ? `Assigned to ${newDept}` : `Transferred from ${previousDept} to ${newDept}`,
      previousDepartment: previousDept,
      newDepartment: newDept,
      effectiveDate: new Date(),
      reason,
      remarks,
      performedBy: req.user?.userId || null,
      performedByName: accountName(req.user || {}),
    });

    await user.save();

    // Record in EmployeeHistory
    try {
      await EmployeeHistory.create({
        employee: user._id,
        employeeName: accountName(user),
        employeeId: user.jobDetails?.employeeId || '',
        changeType: previousDept === 'Unassigned' ? 'Joining' : 'Transfer',
        action: `Department changed from ${previousDept} to ${newDept}`,
        previousDepartment: previousDept,
        newDepartment: newDept,
        effectiveDate: new Date(),
        reason,
        remarks,
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
      });
    } catch {
      // Non-blocking
    }

    // Record in AccessAudit
    try {
      await AccessAudit.create({
        employee: user._id,
        employeeName: accountName(user),
        employeeId: user.jobDetails?.employeeId || '',
        department: newDept,
        designation: user.designation || user.jobDetails?.designation || '',
        role: 'employee',
        action: 'Department Assigned',
        reason: `Department changed from ${previousDept} to ${newDept}`,
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking
    }

    res.json(successResponse(user.toJSON(), `Department successfully set to ${newDept}`));
  });

  // ── 6. Assign RBAC Role (Single) ──
  static assignRole = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const { roleId } = req.body;
    if (!roleId) throw createValidationError('Role ID is required');

    try {
      const account = await RbacService.assignRole(accountType, accountId, roleId);
      const role = await Role.findById(roleId);

      // Audit log
      try {
        await AccessAudit.create({
          employee: accountId,
          employeeName: accountName(account),
          role: accountType,
          action: 'Role Assigned',
          reason: `Assigned RBAC role ${role?.name || roleId}`,
          result: 'SUCCESS',
          performedBy: req.user?.userId || null,
          performedByName: accountName(req.user || {}),
          date: new Date(),
        });
      } catch {
        // Non-blocking
      }

      res.json(successResponse(account, `Role successfully assigned to ${accountName(account)}`));
    } catch (error) {
      throw createValidationError(error.message);
    }
  });

  // ── 7. Get Account Permissions ──
  static getAccountPermissions = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId).lean();
    if (!account) throw createNotFoundError('Account not found');

    const modules = await Module.find({ status: 'Active' }).sort({ displayOrder: 1, name: 1 }).lean();
    const effective = await RbacService.effectivePermissions({
      userId: account._id,
      role: accountType,
    });

    let rolePermissions = [];
    if (account.rbacRoleId) {
      rolePermissions = await RolePermission.find({ roleId: account.rbacRoleId }).lean();
    }

    res.json(
      successResponse(
        {
          account: {
            _id: account._id,
            name: accountName(account),
            email: account.email,
            accountType,
            role: account.rbacRoleKey || account.role,
            accessStatus: account.accessStatus || 'Active',
            restrictedModules: account.restrictedModules || [],
            customPermissions: account.customPermissions || {},
          },
          modules,
          rolePermissions,
          effectivePermissions: effective?.permissions || {},
        },
        'Permissions retrieved successfully'
      )
    );
  });

  // ── 8. Update Account Permissions (Custom Grants & Restrictions) ──
  static updateAccountPermissions = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    if (accountType !== 'employee') {
      throw createValidationError('Custom module permissions can only be tailored on employee accounts');
    }

    const user = await User.findById(accountId);
    if (!user) throw createNotFoundError('User not found');

    const { customPermissions, restrictedModules, accessStatus, reason } = req.body;

    // Safety checks against privilege escalation
    if (customPermissions && typeof customPermissions === 'object') {
      const forbiddenModules = ['system'];
      for (const mod of forbiddenModules) {
        if (customPermissions[mod]) {
          delete customPermissions[mod];
        }
      }
      user.customPermissions = customPermissions;
    }

    if (Array.isArray(restrictedModules)) {
      user.restrictedModules = restrictedModules.map(String);
    }

    if (accessStatus && ['Active', 'Restricted', 'Revoked'].includes(accessStatus)) {
      user.accessStatus = accessStatus;
    }

    user.lastAccessChange = {
      action: 'Super Admin updated custom permissions and access boundaries',
      date: new Date(),
      performedByName: accountName(req.user || {}),
    };

    await user.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: user._id,
        employeeName: accountName(user),
        department: user.department || user.jobDetails?.department || '',
        designation: user.designation || user.jobDetails?.designation || '',
        role: 'employee',
        action: 'Permissions Tailored',
        reason: reason || 'Super Admin tailored permissions and module restrictions',
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking
    }

    res.json(successResponse(user.toJSON(), 'User permissions updated successfully'));
  });

  // ── 9. Account Status Management (Activate / Deactivate / Suspend / Unlock) ──
  static updateAccountStatus = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId);
    if (!account) throw createNotFoundError('Account not found');

    // Prevent deactivating own currently logged in account
    if (String(account._id) === String(req.user?.userId)) {
      throw createForbiddenError('You cannot deactivate or suspend your own active Super Admin account');
    }

    const statusAction = String(req.body.status || '').toLowerCase().trim();
    const reason = req.body.reason || `Status updated to ${statusAction} by Super Admin`;
    const prevStatus = account.isActive ? 'Active' : 'Inactive';

    if (statusAction === 'active' || statusAction === 'activate' || statusAction === 'unlocked' || statusAction === 'unlock') {
      account.isActive = true;
      if (accountType === 'employee') {
        account.accessStatus = 'Active';
        account.employmentStatus = 'Active';
      }
    } else if (statusAction === 'deactivate' || statusAction === 'inactive') {
      account.isActive = false;
      account.sessionRevokedAt = new Date();
      if (accountType === 'employee') {
        account.accessStatus = 'Restricted';
        account.employmentStatus = 'Inactive';
      }
    } else if (statusAction === 'suspend' || statusAction === 'suspended') {
      account.isActive = false;
      account.sessionRevokedAt = new Date();
      if (accountType === 'employee') {
        account.accessStatus = 'Revoked';
        account.employmentStatus = 'Inactive';
      }
    } else {
      throw createValidationError('Invalid status action. Supported: active, deactivate, suspend, unlock');
    }

    await account.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: account._id,
        employeeName: accountName(account),
        role: accountType,
        action: `Account ${statusAction.toUpperCase()}`,
        previousStatus: prevStatus,
        newStatus: account.isActive ? 'Active' : 'Inactive',
        reason,
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking
    }

    res.json(successResponse(account.toJSON(), `Account status changed to ${account.isActive ? 'Active' : 'Inactive'}`));
  });

  // ── 10. Secure Password Reset Flow ──
  static resetPassword = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId);
    if (!account) throw createNotFoundError('Account not found');

    // Either admin supplied a new secure password, or generate a safe random temporary one
    let tempPassword = req.body.newPassword ? String(req.body.newPassword).trim() : '';
    let isAutoGenerated = false;

    if (!tempPassword) {
      tempPassword = `Aasha@${crypto.randomBytes(4).toString('hex')}!`;
      isAutoGenerated = true;
    }

    if (tempPassword.length < 6) {
      throw createValidationError('Password must be at least 6 characters long');
    }

    account.password = tempPassword;
    account.sessionRevokedAt = new Date(); // Revoke existing sessions so user must log in with new password
    await account.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: account._id,
        employeeName: accountName(account),
        role: accountType,
        action: 'Password Reset',
        reason: 'Super Admin initiated password reset',
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking
    }

    res.json(
      successResponse(
        {
          accountId: account._id,
          email: account.email,
          temporaryPassword: isAutoGenerated ? tempPassword : null,
          message: isAutoGenerated
            ? 'Password has been reset. Provide the temporary password securely to the user.'
            : 'Password successfully updated.',
        },
        'Password reset successfully'
      )
    );
  });

  // ── 11. Force Logout (Revoke Active Tokens) ──
  static forceLogout = asyncHandler(async (req, res) => {
    const { accountType, accountId } = req.params;
    const Model = models[accountType];
    if (!Model) throw createValidationError('Invalid account type');

    const account = await Model.findById(accountId);
    if (!account) throw createNotFoundError('Account not found');

    account.sessionRevokedAt = new Date();
    await account.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: account._id,
        employeeName: accountName(account),
        role: accountType,
        action: 'Force Logout',
        reason: 'Super Admin revoked active user sessions',
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking
    }

    res.json(successResponse({ accountId: account._id }, `Active sessions revoked for ${accountName(account)}. User must re-authenticate.`));
  });

  // ── 12. Activity & Audit History for a Specific User ──
  static getAccountActivity = asyncHandler(async (req, res) => {
    const { accountId } = req.params;

    const [auditLogs, user] = await Promise.all([
      AccessAudit.find({
        $or: [{ employee: accountId }, { performedBy: accountId }],
      })
        .sort({ date: -1, createdAt: -1 })
        .limit(50)
        .lean(),
      User.findById(accountId).select('lifecycleHistory personalInfo jobDetails').lean(),
    ]);

    const combinedHistory = [
      ...(auditLogs || []).map((log) => ({
        id: log._id,
        type: 'Audit',
        action: log.action,
        details: log.reason || log.sensitiveCategory || '',
        date: log.date || log.createdAt,
        performedBy: log.performedByName || 'System',
        result: log.result || 'SUCCESS',
      })),
      ...((user?.lifecycleHistory || []).map((lh) => ({
        id: lh._id,
        type: 'Lifecycle',
        action: lh.action || lh.changeType,
        details: `${lh.previousDepartment ? `From: ${lh.previousDepartment} ` : ''}${lh.newDepartment ? `To: ${lh.newDepartment} ` : ''}${lh.reason || ''}`.trim(),
        date: lh.effectiveDate || lh.createdAt,
        performedBy: lh.performedByName || 'HR / Admin',
        result: 'SUCCESS',
      }))),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json(successResponse(combinedHistory, 'Activity history retrieved successfully'));
  });

  // ── 13. Bulk Department Assignment ──
  static bulkAssignDepartment = asyncHandler(async (req, res) => {
    const { accountIds, department, reason } = req.body;
    if (!Array.isArray(accountIds) || !accountIds.length) {
      throw createValidationError('Please select at least one account');
    }
    const targetDept = String(department || '').trim();
    if (!targetDept) throw createValidationError('Department is required');

    const results = { updated: 0, failed: 0, errors: [] };

    for (const id of accountIds) {
      try {
        const user = await User.findById(id);
        if (!user) {
          results.failed++;
          results.errors.push(`Account ${id} not found`);
          continue;
        }

        const prevDept = user.department || user.jobDetails?.department || 'Unassigned';
        user.department = targetDept;
        user.jobDetails = user.jobDetails || {};
        user.jobDetails.department = targetDept;
        user.lifecycleHistory = user.lifecycleHistory || [];
        user.lifecycleHistory.push({
          changeType: 'Transfer',
          action: `Bulk transferred from ${prevDept} to ${targetDept}`,
          previousDepartment: prevDept,
          newDepartment: targetDept,
          effectiveDate: new Date(),
          reason: reason || 'Bulk department assignment by Super Admin',
          performedBy: req.user?.userId || null,
          performedByName: accountName(req.user || {}),
        });

        await user.save();
        results.updated++;
      } catch (err) {
        results.failed++;
        results.errors.push(`Account ${id}: ${err.message}`);
      }
    }

    res.json(successResponse(results, `Successfully assigned ${results.updated} users to ${targetDept}`));
  });

  // ── 14. Bulk Role Assignment ──
  static bulkAssignRole = asyncHandler(async (req, res) => {
    const { accounts, roleId } = req.body;
    if (!Array.isArray(accounts) || !accounts.length) {
      throw createValidationError('Please select at least one account');
    }
    if (!roleId) throw createValidationError('Role ID is required');

    const role = await Role.findById(roleId);
    if (!role) throw createNotFoundError('Selected role not found');

    const results = { updated: 0, failed: 0, errors: [] };

    for (const item of accounts) {
      try {
        const { accountType, accountId } = item;
        await RbacService.assignRole(accountType, accountId, roleId);
        results.updated++;
      } catch (err) {
        results.failed++;
        results.errors.push(`${item.accountId}: ${err.message}`);
      }
    }

    res.json(successResponse(results, `Successfully assigned role "${role.name}" to ${results.updated} accounts`));
  });

  // ── 15. Bulk Status Update ──
  static bulkUpdateStatus = asyncHandler(async (req, res) => {
    const { accounts, status } = req.body;
    if (!Array.isArray(accounts) || !accounts.length) {
      throw createValidationError('Please select at least one account');
    }
    const targetStatus = String(status || '').toLowerCase().trim();
    const isActive = targetStatus === 'active';

    const results = { updated: 0, failed: 0, errors: [] };

    for (const item of accounts) {
      try {
        const { accountType, accountId } = item;
        if (String(accountId) === String(req.user?.userId)) {
          results.failed++;
          results.errors.push('Cannot deactivate own Super Admin account');
          continue;
        }

        const Model = models[accountType];
        if (!Model) continue;

        const acc = await Model.findById(accountId);
        if (!acc) continue;

        acc.isActive = isActive;
        if (!isActive) acc.sessionRevokedAt = new Date();
        if (accountType === 'employee') {
          acc.accessStatus = isActive ? 'Active' : 'Restricted';
          acc.employmentStatus = isActive ? 'Active' : 'Inactive';
        }
        await acc.save();
        results.updated++;
      } catch (err) {
        results.failed++;
        results.errors.push(`${item.accountId}: ${err.message}`);
      }
    }

    res.json(successResponse(results, `Successfully updated status for ${results.updated} accounts`));
  });

  // ── Existing Role & Module Catalog Methods (Preserved) ──
  static listRoles = asyncHandler(async (_req, res) => {
    await ensureRbacCatalog();
    const [roles, permissions, employeeCounts, adminCounts, superAdminCounts] = await Promise.all([
      Role.find({}).sort({ sortOrder: 1, name: 1 }),
      RolePermission.find({}),
      User.aggregate([{ $match: { rbacRoleId: { $ne: null } } }, { $group: { _id: '$rbacRoleId', count: { $sum: 1 } } }]),
      Admin.aggregate([{ $match: { rbacRoleId: { $ne: null } } }, { $group: { _id: '$rbacRoleId', count: { $sum: 1 } } }]),
      SuperAdmin.aggregate([{ $match: { rbacRoleId: { $ne: null } } }, { $group: { _id: '$rbacRoleId', count: { $sum: 1 } } }]),
    ]);
    const rolePermissions = permissions.reduce((map, permission) => {
      (map[permission.roleId] ||= []).push(permission);
      return map;
    }, {});
    const counts = [...employeeCounts, ...adminCounts, ...superAdminCounts].reduce(
      (map, item) => ({ ...map, [String(item._id)]: (map[String(item._id)] || 0) + item.count }),
      {}
    );
    const result = roles.map((role) => serializeRole(role, rolePermissions[role._id] || [], counts[String(role._id)] || 0));
    res.json(successResponse(result, 'Roles retrieved successfully'));
  });

  static listModules = asyncHandler(async (_req, res) => {
    await ensureRbacCatalog();
    res.json(successResponse(await Module.find({}).sort({ displayOrder: 1, name: 1 }), 'Modules retrieved successfully'));
  });

  static getRole = asyncHandler(async (req, res) => {
    await ensureRbacCatalog();
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');
    const permissions = await RolePermission.find({ roleId: role._id }).sort({ moduleKey: 1 });
    res.json(successResponse({ ...serializeRole(role, permissions, 0), permissions }, 'Role retrieved successfully'));
  });

  static createRole = asyncHandler(async (req, res) => {
    const key = normalizeKey(req.body.key || req.body.name);
    if (!key || !req.body.name?.trim()) throw createValidationError('Role name is required');
    if (await Role.exists({ key })) throw createValidationError('A role with this name already exists');
    const role = await Role.create({
      key,
      name: req.body.name.trim(),
      description: String(req.body.description || '').trim(),
      type: 'custom',
      status: 'Active',
      sortOrder: Number(req.body.sortOrder) || 99,
    });
    const modules = await Module.find({}).sort({ displayOrder: 1 });
    await RolePermission.insertMany(
      modules.map((module) => ({
        roleId: role._id,
        roleKey: role.key,
        moduleId: module._id,
        moduleKey: module.key,
        moduleEnabled: false,
        resourcePermissions: module.resources.map((resource) => ({
          resourceKey: resource.key,
          resourceName: resource.name,
          resourcePath: resource.path,
          resourcePaths: resource.paths,
          actions: buildActionState([]),
        })),
      }))
    );
    res.status(201).json(createdResponse(role, 'Role created successfully'));
  });

  static updateRole = asyncHandler(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');
    if (req.body.name !== undefined) role.name = String(req.body.name).trim();
    if (req.body.description !== undefined) role.description = String(req.body.description).trim();
    if (req.body.status !== undefined) role.status = req.body.status;
    await role.save();
    res.json(successResponse(role, 'Role updated successfully'));
  });

  static updatePermissions = asyncHandler(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');
    if (role.isProtected) throw createForbiddenError('The protected Super Admin role cannot be changed');
    if (!Array.isArray(req.body.permissions)) throw createValidationError('Permissions must be an array');
    const current = await RolePermission.find({ roleId: role._id });
    const allowedModuleIds = new Set(current.map((item) => String(item.moduleId)));
    for (const input of req.body.permissions) {
      if (!allowedModuleIds.has(String(input.moduleId))) throw createValidationError('Invalid module permission');
      const existing = current.find((item) => String(item.moduleId) === String(input.moduleId));
      existing.moduleEnabled = Boolean(input.moduleEnabled);
      for (const resource of input.resourcePermissions || []) {
        const target = existing.resourcePermissions.find((item) => item.resourceKey === resource.resourceKey);
        if (target) target.actions = buildActionState(Object.entries(resource.actions || {}).filter(([, allowed]) => allowed).map(([action]) => action));
      }
      await existing.save();
    }
    res.json(successResponse(await RolePermission.find({ roleId: role._id }), 'Role permissions updated successfully'));
  });

  // ── 5. Duplicate Role ──
  static duplicateRole = asyncHandler(async (req, res) => {
    await ensureRbacCatalog();
    const sourceRole = await Role.findById(req.params.id);
    if (!sourceRole) throw createNotFoundError('Source role not found');

    const requestedName = req.body.name?.trim() || `${sourceRole.name} (Copy)`;
    let candidateKey = normalizeKey(req.body.key || requestedName);
    if (!candidateKey) candidateKey = `${sourceRole.key}_copy`;

    // Ensure unique key
    let uniqueKey = candidateKey;
    let counter = 1;
    while (await Role.exists({ key: uniqueKey })) {
      uniqueKey = `${candidateKey}_${counter++}`;
    }

    const clonedRole = await Role.create({
      key: uniqueKey,
      name: requestedName,
      description: req.body.description?.trim() || `Cloned from ${sourceRole.name}. ${sourceRole.description || ''}`.trim(),
      type: 'custom',
      status: 'Active',
      isProtected: false,
      sortOrder: (sourceRole.sortOrder || 50) + 1,
    });

    // Clone all permissions
    const sourcePermissions = await RolePermission.find({ roleId: sourceRole._id });
    if (sourcePermissions.length > 0) {
      const clonedPermissions = sourcePermissions.map((perm) => ({
        roleId: clonedRole._id,
        roleKey: clonedRole.key,
        moduleId: perm.moduleId,
        moduleKey: perm.moduleKey,
        moduleEnabled: perm.moduleEnabled,
        resourcePermissions: perm.resourcePermissions.map((r) => ({
          resourceKey: r.resourceKey,
          resourceName: r.resourceName,
          resourcePath: r.resourcePath,
          resourcePaths: r.resourcePaths,
          actions: { ...r.actions },
        })),
      }));
      await RolePermission.insertMany(clonedPermissions);
    }

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user?.userId || null,
        employeeName: accountName(req.user || {}),
        role: 'super_admin',
        action: 'Role Duplicated',
        reason: `Cloned role "${sourceRole.name}" into new role "${clonedRole.name}"`,
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking audit record
    }

    res.status(201).json(createdResponse(clonedRole, 'Role duplicated successfully'));
  });

  // ── 6. Get Users Assigned to Role ──
  static getRoleUsers = asyncHandler(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');

    const roleId = role._id;
    const roleKey = role.key;

    const [users, admins, superAdmins] = await Promise.all([
      User.find({
        $or: [{ rbacRoleId: roleId }, { rbacRoleKey: roleKey }],
      }).select('firstName lastName email phone designation department jobDetails personalInfo isActive employmentStatus accessStatus createdAt').lean(),
      Admin.find({
        $or: [{ rbacRoleId: roleId }, { rbacRoleKey: roleKey }],
      }).select('firstName lastName email isActive createdAt').lean(),
      SuperAdmin.find({
        $or: [{ rbacRoleId: roleId }, { rbacRoleKey: roleKey }],
      }).select('firstName lastName email isActive createdAt').lean(),
    ]);

    const result = [
      ...users.map((u) => ({
        _id: u._id,
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        email: u.email,
        phone: u.phone || u.personalInfo?.phone || '—',
        department: (u.department || u.jobDetails?.department || 'Unassigned').trim(),
        designation: (u.designation || u.jobDetails?.designation || 'Staff').trim(),
        accountType: 'employee',
        status: u.isActive !== false ? 'Active' : 'Inactive',
        assignedAt: u.createdAt,
      })),
      ...admins.map((a) => ({
        _id: a._id,
        name: `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email,
        email: a.email,
        phone: '—',
        department: 'Administration',
        designation: 'Admin',
        accountType: 'admin',
        status: a.isActive !== false ? 'Active' : 'Inactive',
        assignedAt: a.createdAt,
      })),
      ...superAdmins.map((s) => ({
        _id: s._id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email,
        email: s.email,
        phone: '—',
        department: 'Executive / Super Admin',
        designation: 'Super Admin',
        accountType: 'super_admin',
        status: s.isActive !== false ? 'Active' : 'Inactive',
        assignedAt: s.createdAt,
      })),
    ];

    res.json(successResponse(result, `Found ${result.length} users assigned to role`));
  });

  // ── 7. Get Role Activity History ──
  static getRoleActivity = asyncHandler(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');

    const escapeRegex = (s) => s.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
    const roleRegex = new RegExp(escapeRegex(role.name), 'i');
    const keyRegex = new RegExp(escapeRegex(role.key), 'i');

    const logs = await AccessAudit.find({
      $or: [
        { reason: roleRegex },
        { action: roleRegex },
        { moduleName: roleRegex },
        { role: keyRegex },
      ],
    })
      .sort({ date: -1, createdAt: -1 })
      .limit(100)
      .lean();

    res.json(successResponse(logs, 'Role activity logs retrieved successfully'));
  });

  // ── 8. Update Role Status (Active / Inactive) ──
  static updateRoleStatus = asyncHandler(async (req, res) => {
    const role = await Role.findById(req.params.id);
    if (!role) throw createNotFoundError('Role not found');
    if (role.isProtected) throw createForbiddenError('Protected system roles cannot be deactivated');

    const nextStatus = req.body.status === 'Inactive' ? 'Inactive' : 'Active';
    role.status = nextStatus;
    await role.save();

    try {
      await AccessAudit.create({
        employee: req.user?.userId || null,
        employeeName: accountName(req.user || {}),
        role: 'super_admin',
        action: `Role ${nextStatus === 'Active' ? 'Activated' : 'Deactivated'}`,
        reason: `Super Admin set role "${role.name}" status to ${nextStatus}`,
        result: 'SUCCESS',
        performedBy: req.user?.userId || null,
        performedByName: accountName(req.user || {}),
        date: new Date(),
      });
    } catch {
      // Non-blocking audit record
    }

    res.json(successResponse(role, `Role ${role.name} is now ${nextStatus}`));
  });
}
