import mongoose from 'mongoose';
import Module from '../models/Module.js';
import Role from '../models/Role.js';
import RolePermission from '../models/RolePermission.js';
import User from '../models/User.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import AccessAudit from '../models/AccessAudit.js';
import { successResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createNotFoundError, createValidationError } from '../utils/apiError.js';
import { RBAC_MODULES } from '../config/rbacCatalog.js';

// Helper to ensure catalog is synchronized
async function syncModuleCatalog() {
  for (const def of RBAC_MODULES) {
    await Module.findOneAndUpdate(
      { key: def.key },
      {
        $setOnInsert: {
          ...def,
          status: 'Active',
          assignedDepartments: def.category === 'shared' ? ['All'] : [],
          settings: { featureFlags: {}, preferences: {} }
        }
      },
      { upsert: true, new: true }
    );
  }
}

export const ModuleManagementController = {
  // 1. KPI Statistics for Super Admin Dashboard
  getOverviewStats: asyncHandler(async (_req, res) => {
    await syncModuleCatalog();

    const [modules, rolePermissions, users, admins, departments] = await Promise.all([
      Module.find({}).lean(),
      RolePermission.find({ moduleEnabled: true }).lean(),
      User.find({ isActive: true }).select('role rbacRoleKey rbacRoleId department').lean(),
      Admin.find({ isActive: true }).select('allowedModules department assignedDepartments').lean(),
      Department.find({ status: 'Active' }).select('name').lean()
    ]);

    const totalModules = modules.length;
    const activeModules = modules.filter(m => m.status === 'Active').length;
    const inactiveModules = totalModules - activeModules;

    let totalSubmodules = 0;
    let totalFeatures = 0;
    const assignedDeptsSet = new Set();
    let configurationWarnings = 0;

    for (const m of modules) {
      totalSubmodules += (m.resources?.length || 0);
      totalFeatures += (m.features?.length || 0);

      if (Array.isArray(m.assignedDepartments)) {
        m.assignedDepartments.forEach(d => assignedDeptsSet.add(d));
      }

      // Check warnings
      if (m.status === 'Inactive') {
        configurationWarnings++;
      } else if (!m.assignedDepartments || m.assignedDepartments.length === 0) {
        configurationWarnings++;
      }
    }

    const roleAssignments = rolePermissions.length;
    const usersWithAccess = users.filter(u => u.rbacRoleId || u.role).length;

    res.json(successResponse({
      totalModules,
      activeModules,
      inactiveModules,
      totalSubmodules,
      totalFeatures,
      departmentAssignments: assignedDeptsSet.size,
      roleAssignments,
      usersWithAccess,
      configurationWarnings
    }, 'Module overview statistics retrieved successfully'));
  }),

  // 2. Complete Module Directory with real relationships
  getModuleDirectory: asyncHandler(async (req, res) => {
    await syncModuleCatalog();
    const { category, status, search } = req.query;

    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (status && status !== 'All') filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { key: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const [modules, rolePermissions, users, admins] = await Promise.all([
      Module.find(filter).sort({ displayOrder: 1, name: 1 }).lean(),
      RolePermission.find({ moduleEnabled: true }).lean(),
      User.find({ isActive: true }).select('rbacRoleId rbacRoleKey role').lean(),
      Admin.find({ isActive: true }).select('allowedModules').lean()
    ]);

    // Build role set and user counts per module
    const rolesByModule = new Map();
    for (const rp of rolePermissions) {
      const set = rolesByModule.get(rp.moduleKey) || new Set();
      set.add(String(rp.roleId));
      rolesByModule.set(rp.moduleKey, set);
    }

    const enriched = modules.map(m => {
      const roleIdSet = rolesByModule.get(m.key) || new Set();
      const usersCount = users.filter(u => u.rbacRoleId && roleIdSet.has(String(u.rbacRoleId))).length;
      const adminCount = admins.filter(a => Array.isArray(a.allowedModules) && a.allowedModules.includes(m.key)).length;

      let healthStatus = 'Operational';
      if (m.status === 'Inactive') healthStatus = 'Disabled';
      else if (!m.assignedDepartments || m.assignedDepartments.length === 0) healthStatus = 'Unassigned';

      return {
        ...m,
        submoduleCount: m.resources?.length || 0,
        featureCount: m.features?.length || 0,
        assignedRolesCount: roleIdSet.size,
        usersWithAccessCount: usersCount,
        adminAccessCount: adminCount,
        healthStatus
      };
    });

    res.json(successResponse(enriched, 'Module directory retrieved successfully'));
  }),

  // 3. 10-Tab Module Management Workspace Bundle
  getWorkspaceDetails: asyncHandler(async (req, res) => {
    await syncModuleCatalog();
    const { id } = req.params;

    let moduleDoc = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      moduleDoc = await Module.findById(id).lean();
    }
    if (!moduleDoc) {
      moduleDoc = await Module.findOne({ key: id.toLowerCase() }).lean();
    }
    if (!moduleDoc) {
      throw createNotFoundError(`Module "${id}" not found`);
    }

    const modKey = moduleDoc.key;

    // Parallel query of all associated records
    const [
      allDepartments,
      allRoles,
      rolePermissions,
      users,
      allAdmins,
      allModules,
      auditHistory
    ] = await Promise.all([
      Department.find({}).lean(),
      Role.find({}).sort({ sortOrder: 1 }).lean(),
      RolePermission.find({ moduleKey: modKey }).populate('roleId').lean(),
      User.find({ isActive: true })
        .select('firstName lastName email department designation role rbacRoleId rbacRoleKey lastLogin')
        .sort({ firstName: 1 })
        .lean(),
      Admin.find({ isActive: true })
        .select('firstName lastName email department assignedDepartments allowedModules designation isActive lastLogin')
        .lean(),
      Module.find({}).select('key name status dependencies').lean(),
      AccessAudit.find({
        $or: [
          { moduleKey: modKey },
          { reason: { $regex: moduleDoc.name, $options: 'i' } }
        ]
      }).sort({ createdAt: -1, date: -1 }).limit(40).lean()
    ]);

    // Roles map
    const rolePermMap = new Map();
    for (const rp of rolePermissions) {
      if (rp.roleId) {
        rolePermMap.set(String(rp.roleId._id || rp.roleId), rp);
      }
    }

    const rolesMatrix = allRoles.map(r => {
      const rp = rolePermMap.get(String(r._id));
      return {
        roleId: r._id,
        roleKey: r.key,
        roleName: r.name,
        isSystem: r.isSystem,
        moduleEnabled: rp ? rp.moduleEnabled : false,
        resourcePermissions: rp ? rp.resourcePermissions : []
      };
    });

    // Enabled roles set
    const enabledRoleIds = new Set(
      rolesMatrix.filter(r => r.moduleEnabled).map(r => String(r.roleId))
    );

    // Filter users who have access via enabled role
    const usersWithAccess = users.filter(u => u.rbacRoleId && enabledRoleIds.has(String(u.rbacRoleId)));

    // Departments assignment status
    const assignedDeptNames = new Set(moduleDoc.assignedDepartments || []);
    const departmentsStatus = allDepartments.map(d => ({
      _id: d._id,
      name: d.name,
      code: d.code,
      status: d.status,
      isAssigned: assignedDeptNames.has(d.name) || assignedDeptNames.has('All'),
      employeeCount: users.filter(u => u.department === d.name).length
    }));

    // Admins with module access
    const adminsStatus = allAdmins.map(a => ({
      _id: a._id,
      name: `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email,
      email: a.email,
      designation: a.designation || 'Administrator',
      department: a.department || 'All',
      assignedDepartments: a.assignedDepartments || [],
      hasModuleAccess: Array.isArray(a.allowedModules) ? a.allowedModules.includes(modKey) : true,
      lastLogin: a.lastLogin
    }));

    // Connected & dependent modules
    const dependentModules = allModules.filter(m => Array.isArray(m.dependencies) && m.dependencies.includes(modKey));

    // Feature flags state
    const featureFlags = moduleDoc.settings?.featureFlags || {};
    const featuresList = (moduleDoc.features || []).map(feat => ({
      name: feat,
      key: feat.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      isEnabled: featureFlags[feat] !== false
    }));

    // Pre-deactivation impact calculation
    const impact = {
      affectedUsersCount: usersWithAccess.length,
      affectedDepartmentsCount: assignedDeptNames.size,
      affectedRolesCount: enabledRoleIds.size,
      dependentModulesCount: dependentModules.length,
      dependentModules: dependentModules.map(d => d.name),
      impactSeverity: (usersWithAccess.length > 5 || dependentModules.length > 0) ? 'HIGH' : 'LOW'
    };

    res.json(successResponse({
      module: moduleDoc,
      submodules: moduleDoc.resources || [],
      features: featuresList,
      departments: departmentsStatus,
      roles: rolesMatrix,
      users: usersWithAccess,
      admins: adminsStatus,
      dependencies: {
        requiredModules: moduleDoc.dependencies || [],
        dependentModules: dependentModules.map(d => ({ key: d.key, name: d.name, status: d.status }))
      },
      settings: moduleDoc.settings || {},
      impact,
      auditHistory
    }, 'Module workspace data retrieved successfully'));
  }),

  // 4. Update Module Status (Active/Inactive)
  updateModuleStatus: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status, reason } = req.body;

    if (!['Active', 'Inactive'].includes(status)) {
      throw createValidationError('Status must be Active or Inactive');
    }

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    const previousStatus = mod.status;
    mod.status = status;
    await mod.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: `MODULE_STATUS_${status.toUpperCase()}`,
        moduleKey: mod.key,
        moduleName: mod.name,
        previousStatus,
        newStatus: status,
        reason: reason || `Super Admin updated status of ${mod.name} to ${status}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(mod, `Module ${mod.name} is now ${status}`));
  }),

  // 5. Update Feature Flags
  updateFeatureFlags: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { featureName, isEnabled } = req.body;

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    if (!mod.settings) mod.settings = {};
    if (!mod.settings.featureFlags) mod.settings.featureFlags = {};

    mod.settings.featureFlags[featureName] = !!isEnabled;
    mod.markModified('settings');
    await mod.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: isEnabled ? 'FEATURE_ENABLED' : 'FEATURE_DISABLED',
        moduleKey: mod.key,
        moduleName: mod.name,
        reason: `Feature "${featureName}" ${isEnabled ? 'enabled' : 'disabled'} in ${mod.name}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(mod.settings.featureFlags, `Feature "${featureName}" updated successfully`));
  }),

  // 6. Update Department Assignments
  updateDepartmentAssignments: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { assignedDepartments } = req.body; // Array of department names

    if (!Array.isArray(assignedDepartments)) {
      throw createValidationError('assignedDepartments must be an array of department names');
    }

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    mod.assignedDepartments = assignedDepartments;
    await mod.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: 'MODULE_DEPARTMENTS_UPDATED',
        moduleKey: mod.key,
        moduleName: mod.name,
        reason: `Department assignments updated for ${mod.name}: ${assignedDepartments.join(', ') || 'None'}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(mod.assignedDepartments, 'Department assignments updated successfully'));
  }),

  // 7. Update Role Permission for Module
  updateRolePermissions: asyncHandler(async (req, res) => {
    const { id, roleId } = req.params;
    const { moduleEnabled, resourcePermissions } = req.body;

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    const role = await Role.findById(roleId);
    if (!role) throw createNotFoundError('Role not found');

    const updatePayload = {};
    if (moduleEnabled !== undefined) updatePayload.moduleEnabled = !!moduleEnabled;
    if (resourcePermissions !== undefined) updatePayload.resourcePermissions = resourcePermissions;

    const updated = await RolePermission.findOneAndUpdate(
      { roleId: role._id, moduleId: mod._id },
      { $set: updatePayload },
      { new: true, upsert: true }
    );

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: 'MODULE_ROLE_PERMISSIONS_UPDATED',
        moduleKey: mod.key,
        moduleName: mod.name,
        reason: `Super Admin updated permissions for role ${role.name} on module ${mod.name}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(updated, `Permissions updated for role ${role.name}`));
  }),

  // 8. Update Admin Panel Access for specific Admin account
  updateAdminAccess: asyncHandler(async (req, res) => {
    const { id, adminId } = req.params;
    const { hasAccess } = req.body; // Boolean

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    const admin = await Admin.findById(adminId);
    if (!admin) throw createNotFoundError('Admin account not found');

    const modulesSet = new Set(admin.allowedModules || []);
    if (hasAccess) {
      modulesSet.add(mod.key);
    } else {
      modulesSet.delete(mod.key);
    }

    admin.allowedModules = Array.from(modulesSet);
    await admin.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: admin._id,
        employeeName: `${admin.firstName || ''} ${admin.lastName || ''}`.trim() || admin.email,
        department: admin.department || 'Administration',
        action: hasAccess ? 'ADMIN_MODULE_ACCESS_GRANTED' : 'ADMIN_MODULE_ACCESS_REVOKED',
        moduleKey: mod.key,
        moduleName: mod.name,
        reason: `Super Admin ${hasAccess ? 'granted' : 'revoked'} access to ${mod.name} for Admin: ${admin.email}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(admin.allowedModules, `Admin access updated for ${admin.email}`));
  }),

  // 9. Update Module Settings / Configuration
  updateModuleSettings: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { description, category, sidebarVisible, displayOrder, preferences } = req.body;

    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    if (description !== undefined) mod.description = description;
    if (category !== undefined) mod.category = category;
    if (sidebarVisible !== undefined) mod.sidebarVisible = !!sidebarVisible;
    if (displayOrder !== undefined) mod.displayOrder = Number(displayOrder) || 0;

    if (preferences !== undefined) {
      if (!mod.settings) mod.settings = {};
      mod.settings.preferences = preferences;
      mod.markModified('settings');
    }

    await mod.save();

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: 'MODULE_SETTINGS_UPDATED',
        moduleKey: mod.key,
        moduleName: mod.name,
        reason: `Super Admin updated configuration settings for ${mod.name}`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse(mod, 'Module settings saved successfully'));
  }),

  // 10. Pre-deactivation Impact Analysis
  getPreDeactivationImpact: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const mod = await Module.findById(id);
    if (!mod) throw createNotFoundError('Module not found');

    const modKey = mod.key;

    const [rolePerms, users, dependentModules] = await Promise.all([
      RolePermission.find({ moduleKey: modKey, moduleEnabled: true }).select('roleId').lean(),
      User.find({ isActive: true }).select('rbacRoleId department').lean(),
      Module.find({ dependencies: modKey }).select('name key status').lean()
    ]);

    const enabledRoleIds = new Set(rolePerms.map(rp => String(rp.roleId)));
    const affectedUsers = users.filter(u => u.rbacRoleId && enabledRoleIds.has(String(u.rbacRoleId)));

    const severity = (affectedUsers.length > 5 || dependentModules.length > 0) ? 'HIGH' : 'LOW';

    res.json(successResponse({
      moduleName: mod.name,
      moduleKey: modKey,
      affectedUsersCount: affectedUsers.length,
      affectedDepartments: mod.assignedDepartments || [],
      dependentModulesCount: dependentModules.length,
      dependentModules: dependentModules.map(d => d.name),
      severity,
      warningMessage: severity === 'HIGH'
        ? `Warning: Deactivating ${mod.name} will affect ${affectedUsers.length} users and ${dependentModules.length} dependent module(s) (${dependentModules.map(d => d.name).join(', ') || 'None'}).`
        : `Safe to disable. Only ${affectedUsers.length} users currently use this module with zero dependent modules.`
    }, 'Pre-deactivation impact calculated'));
  }),

  // 11. Bulk Module Operations
  bulkModuleAction: asyncHandler(async (req, res) => {
    const { moduleIds, action, value } = req.body; // action: 'activate' | 'deactivate' | 'assign-department'

    if (!Array.isArray(moduleIds) || moduleIds.length === 0) {
      throw createValidationError('moduleIds must be a non-empty array');
    }

    const modules = await Module.find({ _id: { $in: moduleIds } });

    if (action === 'activate') {
      await Module.updateMany({ _id: { $in: moduleIds } }, { $set: { status: 'Active' } });
    } else if (action === 'deactivate') {
      await Module.updateMany({ _id: { $in: moduleIds } }, { $set: { status: 'Inactive' } });
    } else if (action === 'assign-department' && value) {
      await Module.updateMany({ _id: { $in: moduleIds } }, { $addToSet: { assignedDepartments: value } });
    }

    // Audit log
    try {
      await AccessAudit.create({
        employee: req.user._id,
        employeeName: req.user.name || req.user.firstName || 'Super Admin',
        department: 'Administration',
        action: `BULK_MODULE_${action.toUpperCase()}`,
        moduleKey: 'modules',
        moduleName: 'Module Management',
        reason: `Bulk action "${action}" executed across ${modules.length} modules (${modules.map(m => m.name).join(', ')})`,
        performedBy: req.user._id,
        performedByName: req.user.name || req.user.firstName || 'Super Admin'
      });
    } catch (_) {}

    res.json(successResponse({ modifiedCount: modules.length }, `Bulk action "${action}" completed successfully`));
  })
};
