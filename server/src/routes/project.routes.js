import { Router } from 'express';
import { authenticateToken, requirePermission } from '../middleware/auth.middleware.js';
import ProjectController from '../controllers/ProjectController.js';

const router = Router();

router.use(authenticateToken);

// ── Dashboard Metrics & Register ──
router.get('/metrics', requirePermission('projects', 'projects', 'view'), ProjectController.getMetrics);
router.get('/analytics/overview', requirePermission('projects', 'projects', 'view'), ProjectController.getAnalyticsOverview);
router.get('/', requirePermission('projects', 'projects', 'view'), ProjectController.listProjects);
router.post('/', requirePermission('projects', 'projects', 'create'), ProjectController.createProject);
router.post('/bulk', requirePermission('projects', 'projects', 'edit'), ProjectController.bulkOperations);

// ── Single Project Details & Updates ──
router.get('/:id', requirePermission('projects', 'projects', 'view'), ProjectController.getProject);
router.put('/:id', requirePermission('projects', 'projects', 'edit'), ProjectController.updateProject);
router.patch('/:id', requirePermission('projects', 'projects', 'edit'), ProjectController.updateProject);
router.patch('/:id/status', requirePermission('projects', 'projects', 'edit'), ProjectController.updateStatus);
router.post('/:id/duplicate', requirePermission('projects', 'projects', 'create'), ProjectController.duplicateProject);
router.patch('/:id/archive', requirePermission('projects', 'projects', 'edit'), ProjectController.archiveProject);
router.patch('/:id/restore', requirePermission('projects', 'projects', 'edit'), ProjectController.restoreProject);
router.delete('/:id', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteProject);

// ── Milestones & Deliverables ──
router.post('/:id/milestones', requirePermission('projects', 'projects', 'edit'), ProjectController.addMilestone);
router.put('/:id/milestones/:milestoneId', requirePermission('projects', 'projects', 'edit'), ProjectController.updateMilestone);
router.delete('/:id/milestones/:milestoneId', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteMilestone);
router.post('/:id/milestones/:milestoneId/deliverables', requirePermission('projects', 'projects', 'edit'), ProjectController.addDeliverable);
router.put('/:id/milestones/:milestoneId/deliverables/:deliverableId', requirePermission('projects', 'projects', 'edit'), ProjectController.updateDeliverable);

// ── Team & Ownership ──
router.post('/:id/team', requirePermission('projects', 'projects', 'edit'), ProjectController.addTeamMember);
router.delete('/:id/team/:userId', requirePermission('projects', 'projects', 'edit'), ProjectController.removeTeamMember);

// ── Risks & Issues ──
router.post('/:id/risks', requirePermission('projects', 'projects', 'edit'), ProjectController.addRisk);
router.put('/:id/risks/:riskId', requirePermission('projects', 'projects', 'edit'), ProjectController.updateRisk);
router.patch('/:id/risks/:riskId/resolve', requirePermission('projects', 'projects', 'edit'), ProjectController.resolveRisk);
router.delete('/:id/risks/:riskId', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteRisk);

// ── Documents ──
router.post('/:id/documents', requirePermission('projects', 'projects', 'edit'), ProjectController.addDocument);
router.delete('/:id/documents/:docId', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteDocument);

// ── Comments ──
router.post('/:id/comments', requirePermission('projects', 'projects', 'edit'), ProjectController.addComment);

// ── Allocations, Dependencies, Issues, Budget/Expenses, Approvals, Change Requests ──
router.post('/:id/allocations', requirePermission('projects', 'projects', 'edit'), ProjectController.addAllocation);
router.delete('/:id/allocations/:userId', requirePermission('projects', 'projects', 'edit'), ProjectController.releaseAllocation);

router.post('/:id/dependencies', requirePermission('projects', 'projects', 'edit'), ProjectController.addDependency);
router.patch('/:id/dependencies/:depId', requirePermission('projects', 'projects', 'edit'), ProjectController.updateDependency);
router.delete('/:id/dependencies/:depId', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteDependency);

router.post('/:id/issues', requirePermission('projects', 'projects', 'edit'), ProjectController.addIssue);
router.patch('/:id/issues/:issueId', requirePermission('projects', 'projects', 'edit'), ProjectController.updateIssue);

router.put('/:id/budget', requirePermission('projects', 'projects', 'edit'), ProjectController.updateBudget);
router.post('/:id/expenses', requirePermission('projects', 'projects', 'edit'), ProjectController.addExpense);
router.delete('/:id/expenses/:expenseId', requirePermission('projects', 'projects', 'delete'), ProjectController.deleteExpense);

router.post('/:id/approvals/request', requirePermission('projects', 'projects', 'edit'), ProjectController.requestApproval);
router.patch('/:id/approvals/:approvalId/decision', requirePermission('projects', 'projects', 'edit'), ProjectController.decideApproval);

router.post('/:id/change-requests', requirePermission('projects', 'projects', 'edit'), ProjectController.addChangeRequest);
router.patch('/:id/change-requests/:requestId/review', requirePermission('projects', 'projects', 'edit'), ProjectController.reviewChangeRequest);

export default router;
