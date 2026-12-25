import { Router } from 'express';
import { DashboardController, DepartmentController } from '../controllers/AdminController.js';
import { DepartmentWorkspaceController } from '../controllers/DepartmentWorkspaceController.js';
import { TeamController } from '../controllers/TeamController.js';
import { authenticateToken, authorizeRole, authorizeHrOrAdmin, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticateToken);

router.get('/dashboard', authorizeRole('admin', 'super_admin'), requirePermission('core', 'dashboard', 'view'), DashboardController.summary);

// Special department workspace endpoints (must be before :id)
router.get('/departments/overview-stats', authorizeHrOrAdmin, DepartmentWorkspaceController.getOverviewStats);
router.get('/departments/unassigned-employees', authorizeHrOrAdmin, DepartmentWorkspaceController.getUnassignedEmployees);
router.get('/departments/hierarchy', authorizeHrOrAdmin, DepartmentWorkspaceController.getHierarchyTree);
router.get('/departments-enhanced', authorizeHrOrAdmin, DepartmentWorkspaceController.getDepartmentList);

// Team Management & Team Workspace endpoints
router.route('/teams')
  .get(authorizeHrOrAdmin, TeamController.listTeams)
  .post(authorizeHrOrAdmin, TeamController.createTeam);
router.get('/teams/:teamId/workspace', authorizeHrOrAdmin, TeamController.getTeamWorkspace);
router.route('/teams/:teamId')
  .put(authorizeHrOrAdmin, TeamController.updateTeam)
  .patch(authorizeHrOrAdmin, TeamController.updateTeam)
  .delete(authorizeHrOrAdmin, TeamController.deleteTeam);
router.post('/teams/:teamId/members', authorizeHrOrAdmin, TeamController.addTeamMembers);
router.patch('/teams/:teamId/members/:userId', authorizeHrOrAdmin, TeamController.updateTeamMember);
router.delete('/teams/:teamId/members/:userId', authorizeHrOrAdmin, TeamController.removeTeamMember);
router.post('/teams/:teamId/transfer-member', authorizeHrOrAdmin, TeamController.transferTeamMember);
router.post('/teams/:teamId/assign-project', authorizeHrOrAdmin, TeamController.assignProjectToTeam);
router.post('/teams/:teamId/assign-task', authorizeHrOrAdmin, TeamController.assignTaskToTeam);
router.post('/teams/:teamId/goals', authorizeHrOrAdmin, TeamController.addOrUpdateTeamGoal);

// Admin Access Control & Super Admin Actions
router.put('/departments/admin-access/:adminId', authorizeRole('super_admin', 'admin'), DepartmentWorkspaceController.updateAdminAccess);
router.post('/departments/leave-action/:leaveId', authorizeHrOrAdmin, DepartmentWorkspaceController.handleLeaveAction);

// Department Core Listing & Create
router.route('/departments')
  .get(authorizeHrOrAdmin, DepartmentWorkspaceController.getDepartmentList)
  .post(authorizeHrOrAdmin, DepartmentController.create);

// Department Workspace & Operations
router.get('/departments/:id/workspace', authorizeHrOrAdmin, DepartmentWorkspaceController.getWorkspaceDetails);
router.get('/departments/:id/impact', authorizeHrOrAdmin, DepartmentWorkspaceController.getDepartmentImpact);
router.patch('/departments/:id/toggle-status', authorizeHrOrAdmin, DepartmentWorkspaceController.toggleStatus);
router.post('/departments/:id/assign-head', authorizeHrOrAdmin, DepartmentWorkspaceController.assignDepartmentHead);
router.post('/departments/:id/assign-admin', authorizeHrOrAdmin, DepartmentWorkspaceController.assignDepartmentAdmin);
router.post('/departments/:id/transfer-employee', authorizeHrOrAdmin, DepartmentWorkspaceController.transferEmployee);
router.post('/departments/:id/targets', authorizeHrOrAdmin, DepartmentWorkspaceController.createDepartmentTarget);
router.post('/departments/:id/projects', authorizeHrOrAdmin, DepartmentWorkspaceController.createDepartmentProject);
router.post('/departments/:id/tasks', authorizeHrOrAdmin, DepartmentWorkspaceController.createDepartmentTask);

// Department Update & Remove
router.route('/departments/:id')
  .put(authorizeHrOrAdmin, DepartmentController.update)
  .patch(authorizeHrOrAdmin, DepartmentController.update)
  .delete(authorizeHrOrAdmin, DepartmentController.remove);

export default router;
