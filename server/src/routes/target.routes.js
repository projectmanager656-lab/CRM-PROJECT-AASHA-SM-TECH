import { Router } from 'express';
import TargetController from '../controllers/TargetController.js';
import { authenticateToken, authorizeDepartment, isBDDepartment } from '../middleware/auth.middleware.js';

const router = Router();

// All target routes require authentication & Business Development (or Admin) access
router.use(authenticateToken);
router.use(
  authorizeDepartment(
    (dept, user) =>
      isBDDepartment(dept) ||
      String(user?.rbacRoleKey || '').toLowerCase().includes('bd') ||
      String(user?.rbacRoleKey || '').toLowerCase().includes('sales'),
    'Access denied: Business Development department or Admin role required'
  )
);

// ── Metrics & Root Collections ──
router.get('/metrics', TargetController.getMetrics);
router.get('/', TargetController.getTargets);
router.post('/', TargetController.createTarget);
router.post('/bulk', TargetController.bulkOperations);

// ── Single Target Details & Updates ──
router.get('/:id', TargetController.getTargetById);
router.put('/:id', TargetController.updateTarget);
router.patch('/:id', TargetController.updateTarget);

// ── Genuine Recalculation against CRM Sources ──
router.post('/:id/recalculate', TargetController.recalculate);

// ── Manual Adjustments & Reconciliation ──
router.post('/:id/adjustments', TargetController.submitAdjustment);
router.patch('/:id/adjustments/:adjustmentId', TargetController.reviewAdjustment);

// ── Governance & Approvals ──
router.post('/:id/review', TargetController.reviewTarget);

// ── Recovery Plans & Risk Management ──
router.post('/:id/recovery-plans', TargetController.addRecoveryPlan);
router.patch('/:id/recovery-plans/:planId', TargetController.updateRecoveryPlan);

// ── Member Contributions & Allocation ──
router.post('/:id/distribute', TargetController.distributeTarget);

// ── Comments ──
router.post('/:id/comments', TargetController.addComment);

// ── Lifecycle Actions ──
router.patch('/:id/lifecycle', TargetController.lifecycleAction);

export default router;
