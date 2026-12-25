import { Router } from 'express';
import { PricingController } from '../controllers/PricingController.js';
import { authenticateToken, authorizeDepartment, isBDDepartment } from '../middleware/auth.middleware.js';

const router = Router();

// Require authentication & Business Development (or Admin) access for all pricing endpoints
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

// ── Dashboard Metrics & Overview ──
router.get('/metrics', PricingController.getMetrics);
router.get('/conflicts', PricingController.getConflicts);
router.get('/reports', PricingController.getReports);

// ── Reports & Analysis Module Dedicated Endpoints ──
router.get('/reports/overview', PricingController.getReportsOverview);
router.get('/reports/product-pricing', PricingController.getProductPricingReport);
router.get('/reports/discounts', PricingController.getDiscountReport);
router.get('/reports/quotations', PricingController.getQuotationPricingReport);
router.get('/reports/approvals', PricingController.getApprovalReport);
router.get('/reports/contracts', PricingController.getContractsReport);
router.get('/reports/revisions', PricingController.getRevisionsReport);
router.get('/reports/profitability', PricingController.getProfitabilityReport);
router.get('/reports/trends', PricingController.getTrendsReport);
router.get('/reports/insights', PricingController.getAdvancedInsights);

// ── Saved Reports Management ──
router.get('/saved-reports', PricingController.listSavedReports);
router.post('/saved-reports', PricingController.createSavedReport);
router.get('/saved-reports/:id', PricingController.getSavedReportById);
router.put('/saved-reports/:id', PricingController.updateSavedReport);
router.post('/saved-reports/:id/run', PricingController.runSavedReport);
router.post('/saved-reports/:id/duplicate', PricingController.duplicateSavedReport);
router.post('/saved-reports/:id/archive', PricingController.archiveSavedReport);
router.delete('/saved-reports/:id', PricingController.deleteSavedReport);

// ── Authoritative Calculation Engine ──
router.post('/calculate', PricingController.calculate);

// ── Deal & Quotation Integration ──
router.post('/apply-to-quotation', PricingController.applyToQuotation);

// ── Bulk Operations ──
router.post('/bulk', PricingController.bulkUpdate);

// ── Pricing Rules CRUD ──
router.get('/', PricingController.getRules);
router.post('/', PricingController.createRule);
router.get('/:id', PricingController.getRuleById);
router.put('/:id', PricingController.updateRule);
router.patch('/:id', PricingController.updateRule);

// ── Approvals & Governance Workflow ──
router.post('/:id/submit-approval', PricingController.submitForApproval);
router.post('/:id/review-approval', PricingController.reviewApproval);

// ── Archival & Restoration ──
router.post('/:id/archive', PricingController.archiveRule);
router.post('/:id/restore', PricingController.restoreRule);
router.delete('/:id', PricingController.deletePermanently);

export default router;
