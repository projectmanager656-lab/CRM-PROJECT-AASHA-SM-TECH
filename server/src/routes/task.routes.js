import { Router } from 'express';
import TaskController from '../controllers/TaskController.js';
import { authenticateToken } from '../middleware/auth.middleware.js';

const router = Router();

// All task routes require authentication
router.use(authenticateToken);

// ── Metrics & Root Collections ──
router.get('/metrics', TaskController.getMetrics);
router.get('/', TaskController.getTasks);
router.post('/', TaskController.createTask);
router.post('/bulk', TaskController.bulkOperations);

// ── Single Task Core & Status ──
router.get('/:id', TaskController.getTaskById);
router.put('/:id', TaskController.updateTask);
router.patch('/:id', TaskController.updateTask);
router.patch('/:id/status', TaskController.updateStatus);
router.patch('/:id/progress', TaskController.updateProgress);
router.post('/:id/duplicate', TaskController.duplicateTask);
router.patch('/:id/archive', TaskController.archiveTask);
router.patch('/:id/restore', TaskController.restoreTask);
router.delete('/:id', TaskController.deleteTask);

// ── Subtasks ──
router.post('/:id/subtasks', TaskController.addSubtask);
router.put('/:id/subtasks/:subtaskId', TaskController.updateSubtask);
router.delete('/:id/subtasks/:subtaskId', TaskController.deleteSubtask);

// ── Checklist ──
router.post('/:id/checklist', TaskController.addChecklistItem);
router.patch('/:id/checklist/:itemId/toggle', TaskController.toggleChecklistItem);
router.delete('/:id/checklist/:itemId', TaskController.deleteChecklistItem);

// ── Member Responsibilities & Progress (Team & Dept) ──
router.patch('/:id/member-progress', TaskController.updateMemberProgress);

// ── Time Logs ──
router.post('/:id/time-logs', TaskController.addTimeLog);
router.delete('/:id/time-logs/:logId', TaskController.deleteTimeLog);

// ── Review Workflow ──
router.post('/:id/review/submit', TaskController.submitForReview);
router.post('/:id/review/decision', TaskController.reviewTask);

// ── Comments & Attachments ──
router.post('/:id/comments', TaskController.addComment);
router.post('/:id/attachments', TaskController.addAttachment);
router.delete('/:id/attachments/:attachmentId', TaskController.deleteAttachment);

export default router;
