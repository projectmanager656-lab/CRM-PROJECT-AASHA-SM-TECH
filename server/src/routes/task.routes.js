import { Router } from 'express';
import TaskController from '../controllers/TaskController.js';
import { authenticateToken, requirePermission } from '../middleware/auth.middleware.js';

const router = Router();

// All task routes require authentication
router.use(authenticateToken);

// ── Metrics & Root Collections ──
router.get('/metrics', requirePermission('projects', 'tasks', 'view'), TaskController.getMetrics);
router.get('/analytics/workload', requirePermission('projects', 'tasks', 'view'), TaskController.getWorkloadAnalytics);
router.get('/', requirePermission('projects', 'tasks', 'view'), TaskController.getTasks);
router.post('/', requirePermission('projects', 'tasks', 'create'), TaskController.createTask);
router.post('/bulk', requirePermission('projects', 'tasks', 'edit'), TaskController.bulkOperations);

// ── Single Task Core & Status ──
router.get('/:id', requirePermission('projects', 'tasks', 'view'), TaskController.getTaskById);
router.put('/:id', requirePermission('projects', 'tasks', 'edit'), TaskController.updateTask);
router.patch('/:id', requirePermission('projects', 'tasks', 'edit'), TaskController.updateTask);
router.patch('/:id/status', requirePermission('projects', 'tasks', 'edit'), TaskController.updateStatus);
router.patch('/:id/progress', requirePermission('projects', 'tasks', 'edit'), TaskController.updateProgress);
router.post('/:id/duplicate', requirePermission('projects', 'tasks', 'create'), TaskController.duplicateTask);
router.patch('/:id/archive', requirePermission('projects', 'tasks', 'edit'), TaskController.archiveTask);
router.patch('/:id/restore', requirePermission('projects', 'tasks', 'edit'), TaskController.restoreTask);
router.delete('/:id', requirePermission('projects', 'tasks', 'delete'), TaskController.deleteTask);

// ── Subtasks ──
router.post('/:id/subtasks', requirePermission('projects', 'tasks', 'edit'), TaskController.addSubtask);
router.put('/:id/subtasks/:subtaskId', requirePermission('projects', 'tasks', 'edit'), TaskController.updateSubtask);
router.delete('/:id/subtasks/:subtaskId', requirePermission('projects', 'tasks', 'delete'), TaskController.deleteSubtask);

// ── Checklist ──
router.post('/:id/checklist', requirePermission('projects', 'tasks', 'edit'), TaskController.addChecklistItem);
router.patch('/:id/checklist/:itemId/toggle', requirePermission('projects', 'tasks', 'edit'), TaskController.toggleChecklistItem);
router.delete('/:id/checklist/:itemId', requirePermission('projects', 'tasks', 'delete'), TaskController.deleteChecklistItem);

// ── Member Responsibilities & Progress (Team & Dept) ──
router.patch('/:id/member-progress', requirePermission('projects', 'tasks', 'edit'), TaskController.updateMemberProgress);

// ── Time Logs ──
router.post('/:id/time-logs', requirePermission('projects', 'tasks', 'edit'), TaskController.addTimeLog);
router.delete('/:id/time-logs/:logId', requirePermission('projects', 'tasks', 'edit'), TaskController.deleteTimeLog);

// ── Review Workflow ──
router.post('/:id/review/submit', requirePermission('projects', 'tasks', 'edit'), TaskController.submitForReview);
router.post('/:id/review/decision', requirePermission('projects', 'tasks', 'edit'), TaskController.reviewTask);

// ── Comments & Attachments ──
router.post('/:id/comments', requirePermission('projects', 'tasks', 'edit'), TaskController.addComment);
router.post('/:id/attachments', requirePermission('projects', 'tasks', 'edit'), TaskController.addAttachment);
router.delete('/:id/attachments/:attachmentId', requirePermission('projects', 'tasks', 'edit'), TaskController.deleteAttachment);

// ── Escalation Management ──
router.post('/:id/escalate', requirePermission('projects', 'tasks', 'edit'), TaskController.escalateTask);
router.patch('/:id/escalation/resolve', requirePermission('projects', 'tasks', 'edit'), TaskController.resolveEscalation);

// ── Task Dependencies ──
router.post('/:id/dependencies', requirePermission('projects', 'tasks', 'edit'), TaskController.addDependency);
router.delete('/:id/dependencies/:depTaskId', requirePermission('projects', 'tasks', 'edit'), TaskController.removeDependency);

export default router;
