import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { ITController } from '../controllers/ITController.js';
import { authenticateToken, authorizeDepartment, isITDepartment } from '../middleware/auth.middleware.js';

const requireITOrAdmin = authorizeDepartment(
  (dept, user) => isITDepartment(dept) || String(user?.rbacRoleKey || '').toLowerCase().includes('it'),
  'Access denied: IT / Tech department or Admin role required'
);

const uploadDir = path.resolve('uploads/it-requests');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeName = `ITREQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, safeName);
  },
});

const uploadAttachment = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

// All IT department routes require valid authentication
router.use(authenticateToken);

// ── MODULE 1: IT DASHBOARD ──
router.get('/dashboard/metrics', requireITOrAdmin, ITController.getDashboardMetrics);

// ── MODULE 2: TECHNICAL REQUESTS (ITSM) ──
router.get('/requests/meta', ITController.getRequestMeta);
router.get('/requests/analytics', ITController.getRequestAnalytics);
router.get('/requests', ITController.listRequests);
router.post('/requests', ITController.createRequest);
router.get('/requests/:id', ITController.getRequestDetails);
router.put('/requests/:id', ITController.updateRequest);
router.patch('/requests/:id', ITController.updateRequest);
router.patch('/requests/:id/assign', ITController.assignRequest);
router.patch('/requests/:id/approve', ITController.approveRequest);
router.patch('/requests/:id/reject', ITController.rejectRequest);
router.post('/requests/:id/request-info', ITController.requestMoreInfo);
router.post('/requests/:id/respond-info', ITController.respondToInfoRequest);
router.post('/requests/:id/comments', ITController.addComment);
router.post('/requests/:id/attachments', uploadAttachment.single('file'), ITController.addAttachment);
router.get('/requests/:id/attachments/:attachmentId/download', ITController.downloadAttachment);
router.delete('/requests/:id/attachments/:attachmentId', ITController.deleteAttachment);
router.post('/requests/:id/escalate', ITController.escalateRequest);
router.post('/requests/:id/convert-to-project', ITController.convertToProject);
router.post('/requests/:id/convert-to-task', ITController.convertToTask);
router.post('/requests/:id/convert-to-bug', ITController.convertToBug);
router.post('/requests/:id/convert-to-ticket', ITController.convertToTicket);

// ── MODULE 3: IT PROJECTS ──
router.get('/projects', requireITOrAdmin, ITController.listProjects);
router.post('/projects', requireITOrAdmin, ITController.createProject);
router.get('/projects/:id', requireITOrAdmin, ITController.getProjectDetails);
router.patch('/projects/:id/status', requireITOrAdmin, ITController.updateProjectStatus);
router.post('/projects/:id/milestones', requireITOrAdmin, ITController.addProjectMilestone);

// ── MODULE 4: IT TASKS ──
router.get('/tasks', requireITOrAdmin, ITController.listTasks);
router.post('/tasks', requireITOrAdmin, ITController.createTask);
router.patch('/tasks/:id', requireITOrAdmin, ITController.updateTask);
router.post('/tasks/:id/timelogs', requireITOrAdmin, ITController.addTimeLog);

// ── MODULE 5: BUG TRACKING ──
router.get('/bugs', requireITOrAdmin, ITController.listBugs);
router.post('/bugs', requireITOrAdmin, ITController.createBug);
router.patch('/bugs/:id', requireITOrAdmin, ITController.updateBug);
router.post('/bugs/:id/submit-qa', requireITOrAdmin, ITController.submitBugForQA);
router.post('/bugs/:id/qa-result', requireITOrAdmin, ITController.recordQAResult);

// ── MODULE 6: SUPPORT TICKETS ──
router.get('/tickets', requireITOrAdmin, ITController.listTickets);
router.post('/tickets', requireITOrAdmin, ITController.createTicket);
router.post('/tickets/:id/messages', requireITOrAdmin, ITController.addTicketMessage);
router.patch('/tickets/:id/resolve', requireITOrAdmin, ITController.resolveTicket);

// ── MODULE 7: HOSTING / DOMAIN / SSL INFRASTRUCTURE ──
router.get('/assets', requireITOrAdmin, ITController.listAssets);
router.post('/assets', requireITOrAdmin, ITController.registerAsset);
router.post('/assets/:id/renew', requireITOrAdmin, ITController.recordAssetRenewal);

// ── MODULE 8: GMB MANAGEMENT ──
router.get('/gmb', requireITOrAdmin, ITController.listGmbLocations);
router.post('/gmb', requireITOrAdmin, ITController.createGmbLocation);
router.post('/gmb/:id/posts', requireITOrAdmin, ITController.addGmbPost);

// ── MODULE 9: SECURE CREDENTIALS VAULT ──
router.get('/credentials', requireITOrAdmin, ITController.listCredentials);
router.post('/credentials', requireITOrAdmin, ITController.createCredential);
router.post('/credentials/:id/reveal', requireITOrAdmin, ITController.revealSecret);
router.post('/credentials/:id/copy', requireITOrAdmin, ITController.copySecret);
router.post('/credentials/:id/rotate', requireITOrAdmin, ITController.rotateSecret);
router.post('/credentials/:id/grant', requireITOrAdmin, ITController.grantAccess);
router.post('/credentials/:id/revoke', requireITOrAdmin, ITController.revokeAccess);
router.get('/credentials/:id/audits', requireITOrAdmin, ITController.listCredentialAudits);
router.get('/credential-audits', requireITOrAdmin, ITController.listCredentialAudits);

// ── MODULE 10: IT REPORTS ──
router.post('/reports/generate', requireITOrAdmin, ITController.generateReport);

// ── MODULE 11: MY PERSONAL DESK ──
router.get('/personal-desk', requireITOrAdmin, ITController.getPersonalDesk);

export default router;
