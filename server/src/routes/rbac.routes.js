import { Router } from 'express';
import { RbacController } from '../controllers/RbacController.js';
import { ModuleManagementController } from '../controllers/ModuleManagementController.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.middleware.js';

const router = Router();

// All RBAC and User Management endpoints require authenticated Super Admin access
router.use(authenticateToken, authorizeRole('super_admin'));

// Summary Statistics
router.get('/statistics', RbacController.getStatistics);

// Accounts & Bulk Actions
router.get('/accounts', RbacController.listAccounts);
router.post('/accounts/bulk-department', RbacController.bulkAssignDepartment);
router.post('/accounts/bulk-role', RbacController.bulkAssignRole);
router.post('/accounts/bulk-status', RbacController.bulkUpdateStatus);

// Single Account Operations
router.get('/accounts/:accountType/:accountId', RbacController.getAccount);
router.put('/accounts/:accountType/:accountId', RbacController.updateAccount);
router.patch('/accounts/:accountType/:accountId/department', RbacController.assignDepartment);
router.patch('/accounts/:accountType/:accountId/role', RbacController.assignRole);
router.get('/accounts/:accountType/:accountId/permissions', RbacController.getAccountPermissions);
router.put('/accounts/:accountType/:accountId/permissions', RbacController.updateAccountPermissions);
router.patch('/accounts/:accountType/:accountId/status', RbacController.updateAccountStatus);
router.post('/accounts/:accountType/:accountId/reset-password', RbacController.resetPassword);
router.post('/accounts/:accountType/:accountId/force-logout', RbacController.forceLogout);
router.get('/accounts/:accountType/:accountId/activity', RbacController.getAccountActivity);

// Module Management & Governance (static routes must come before :id)
router.get('/modules/overview-stats', ModuleManagementController.getOverviewStats);
router.get('/modules/directory', ModuleManagementController.getModuleDirectory);
router.post('/modules/bulk-action', ModuleManagementController.bulkModuleAction);

router.get('/modules', ModuleManagementController.getModuleDirectory);
router.get('/modules/:id/workspace', ModuleManagementController.getWorkspaceDetails);
router.get('/modules/:id/impact', ModuleManagementController.getPreDeactivationImpact);
router.put('/modules/:id/status', ModuleManagementController.updateModuleStatus);
router.put('/modules/:id/features', ModuleManagementController.updateFeatureFlags);
router.post('/modules/:id/departments', ModuleManagementController.updateDepartmentAssignments);
router.put('/modules/:id/roles/:roleId', ModuleManagementController.updateRolePermissions);
router.put('/modules/:id/admin-access/:adminId', ModuleManagementController.updateAdminAccess);
router.put('/modules/:id/settings', ModuleManagementController.updateModuleSettings);

// Role Catalog & Operations
router.route('/roles').get(RbacController.listRoles).post(RbacController.createRole);
router.route('/roles/:id').get(RbacController.getRole).patch(RbacController.updateRole);
router.put('/roles/:id/permissions', RbacController.updatePermissions);
router.post('/roles/:id/duplicate', RbacController.duplicateRole);
router.get('/roles/:id/users', RbacController.getRoleUsers);
router.get('/roles/:id/activity', RbacController.getRoleActivity);
router.patch('/roles/:id/status', RbacController.updateRoleStatus);

export default router;
