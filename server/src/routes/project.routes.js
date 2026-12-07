import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import ProjectController from '../controllers/ProjectController.js';

const router = Router();

router.use(authenticateToken);

// ── Dashboard Metrics & Register ──
router.get('/metrics', ProjectController.getMetrics);
router.get('/', ProjectController.listProjects);
router.post('/', ProjectController.createProject);
router.post('/bulk', ProjectController.bulkOperations);

// ── Single Project Details & Updates ──
router.get('/:id', ProjectController.getProject);
router.put('/:id', ProjectController.updateProject);
router.patch('/:id', ProjectController.updateProject);
router.patch('/:id/status', ProjectController.updateStatus);
router.post('/:id/duplicate', ProjectController.duplicateProject);
router.patch('/:id/archive', ProjectController.archiveProject);
router.patch('/:id/restore', ProjectController.restoreProject);
router.delete('/:id', ProjectController.deleteProject);

// ── Milestones & Deliverables ──
router.post('/:id/milestones', ProjectController.addMilestone);
router.put('/:id/milestones/:milestoneId', ProjectController.updateMilestone);
router.delete('/:id/milestones/:milestoneId', ProjectController.deleteMilestone);
router.post('/:id/milestones/:milestoneId/deliverables', ProjectController.addDeliverable);
router.put('/:id/milestones/:milestoneId/deliverables/:deliverableId', ProjectController.updateDeliverable);

// ── Team & Ownership ──
router.post('/:id/team', ProjectController.addTeamMember);
router.delete('/:id/team/:userId', ProjectController.removeTeamMember);

// ── Risks & Issues ──
router.post('/:id/risks', ProjectController.addRisk);
router.put('/:id/risks/:riskId', ProjectController.updateRisk);
router.patch('/:id/risks/:riskId/resolve', ProjectController.resolveRisk);
router.delete('/:id/risks/:riskId', ProjectController.deleteRisk);

// ── Documents ──
router.post('/:id/documents', ProjectController.addDocument);
router.delete('/:id/documents/:docId', ProjectController.deleteDocument);

// ── Comments ──
router.post('/:id/comments', ProjectController.addComment);

export default router;
