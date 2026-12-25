import PricingService from '../services/PricingService.js';
import PricingReportService from '../services/PricingReportService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createValidationError } from '../utils/apiError.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';

export class PricingController {
  // ── Metrics & KPIs ──
  static getMetrics = asyncHandler(async (req, res) => {
    const metrics = await PricingService.getDashboardMetrics();
    res.json(successResponse(metrics, 'Pricing overview metrics retrieved successfully'));
  });

  // ── List & Detail ──
  static getRules = asyncHandler(async (req, res) => {
    const data = await PricingService.listPricingRules(req.query || {});
    res.json(successResponse(data, 'Pricing rules retrieved successfully'));
  });

  static getRuleById = asyncHandler(async (req, res) => {
    const rule = await PricingService.getRuleById(req.params.id);
    res.json(successResponse(rule, 'Pricing rule retrieved successfully'));
  });

  // ── Create & Update ──
  static createRule = asyncHandler(async (req, res) => {
    if (!req.body || !req.body.name) {
      throw createValidationError('Pricing rule name is required');
    }
    if (!req.body.productService) {
      throw createValidationError('Product or service name is required');
    }
    const rule = await PricingService.createPricingRule(req.body, req.user);
    res.status(201).json(createdResponse(rule, 'Pricing rule created successfully'));
  });

  static updateRule = asyncHandler(async (req, res) => {
    const updated = await PricingService.updatePricingRule(req.params.id, req.body, req.user);
    res.json(successResponse(updated, 'Pricing rule updated successfully'));
  });

  // ── Authoritative Pricing Calculation Engine ──
  static calculate = asyncHandler(async (req, res) => {
    if (!req.body) {
      throw createValidationError('Calculation parameters are required');
    }
    const result = await PricingService.calculateAuthoritativePrice(req.body);
    res.json(successResponse(result, 'Authoritative pricing calculation completed'));
  });

  // ── Governance & Approvals ──
  static submitForApproval = asyncHandler(async (req, res) => {
    const rule = await PricingService.submitForApproval(req.params.id, req.user, req.body?.notes || '');
    res.json(successResponse(rule, 'Pricing rule submitted for approval'));
  });

  static reviewApproval = asyncHandler(async (req, res) => {
    const { decision } = req.body || {};
    if (!decision) throw createValidationError('Approval decision is required');
    const rule = await PricingService.reviewRule(req.params.id, req.body, req.user);
    res.json(successResponse(rule, `Pricing rule ${decision} successfully`));
  });

  // ── Bulk Operations ──
  static bulkUpdate = asyncHandler(async (req, res) => {
    const { ruleIds } = req.body || {};
    if (!Array.isArray(ruleIds) || ruleIds.length === 0) {
      throw createValidationError('At least one rule ID must be specified for bulk operation');
    }
    const result = await PricingService.bulkUpdateRules(ruleIds, req.body, req.user);
    res.json(successResponse(result, 'Bulk pricing rules update completed'));
  });

  // ── Deal / Quotation Integration ──
  static applyToQuotation = asyncHandler(async (req, res) => {
    const result = await PricingService.applyPricingToQuotation(req.body, req.user);
    res.status(201).json(createdResponse(result, 'Quotation draft created with applied pricing'));
  });

  // ── Rule Conflicts ──
  static getConflicts = asyncHandler(async (req, res) => {
    const conflicts = await PricingService.detectConflicts();
    res.json(successResponse(conflicts, 'Rule conflicts analyzed'));
  });

  // ── Legacy Analytics Summary ──
  static getReports = asyncHandler(async (req, res) => {
    const reports = await PricingService.getAnalyticsReports();
    res.json(successResponse(reports, 'Pricing analytics reports generated'));
  });

  // ── NEW: REPORTS & ANALYSIS MODULE ENDPOINTS ──

  // 1. Overview Intelligence
  static getReportsOverview = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getOverviewIntelligence(req.query);
    res.json(successResponse(data, 'Pricing overview intelligence retrieved'));
  });

  // 2. Specialized Reports
  static getProductPricingReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getProductPricingReport(req.query);
    res.json(successResponse(data, 'Product pricing report generated'));
  });

  static getDiscountReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getDiscountAnalysisReport(req.query);
    res.json(successResponse(data, 'Discount analysis report generated'));
  });

  static getQuotationPricingReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getQuotationDealPricingReport(req.query);
    res.json(successResponse(data, 'Quotation & deal pricing report generated'));
  });

  static getApprovalReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getPricingApprovalReport(req.query);
    res.json(successResponse(data, 'Pricing approval report generated'));
  });

  static getContractsReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getPriceListsContractsReport(req.query);
    res.json(successResponse(data, 'Price lists & contracts report generated'));
  });

  static getRevisionsReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getPriceRevisionImpactReport(req.query);
    res.json(successResponse(data, 'Price revision report generated'));
  });

  static getProfitabilityReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getPricingProfitabilityAnalysis(req.query);
    res.json(successResponse(data, 'Profitability analysis generated'));
  });

  static getTrendsReport = asyncHandler(async (req, res) => {
    const data = await PricingReportService.getPricingTrendsForecastReport(req.query);
    res.json(successResponse(data, 'Trends & forecast report generated'));
  });

  // 3. Advanced Intelligence Insights
  static getAdvancedInsights = asyncHandler(async (_req, res) => {
    const insights = await PricingReportService.getAdvancedPricingInsights();
    res.json(successResponse(insights, 'Advanced pricing intelligence insights calculated'));
  });

  // 4. Saved Reports Management
  static listSavedReports = asyncHandler(async (req, res) => {
    const list = await PricingReportService.listSavedReports(req.user);
    res.json(successResponse(list, 'Saved reports retrieved'));
  });

  static createSavedReport = asyncHandler(async (req, res) => {
    if (!req.body || !req.body.reportName) {
      throw createValidationError('Report name is required');
    }
    const report = await PricingReportService.createSavedReport(req.body, req.user);
    res.status(201).json(createdResponse(report, 'Saved report configuration created'));
  });

  static getSavedReportById = asyncHandler(async (req, res) => {
    const report = await PricingReportService.getSavedReportById(req.params.id);
    res.json(successResponse(report, 'Saved report details retrieved'));
  });

  static updateSavedReport = asyncHandler(async (req, res) => {
    const updated = await PricingReportService.updateSavedReport(req.params.id, req.body, req.user);
    res.json(successResponse(updated, 'Saved report configuration updated'));
  });

  static runSavedReport = asyncHandler(async (req, res) => {
    const result = await PricingReportService.runSavedReport(req.params.id, req.user);
    res.json(successResponse(result, 'Saved report executed and snapshot saved'));
  });

  static duplicateSavedReport = asyncHandler(async (req, res) => {
    const duplicate = await PricingReportService.duplicateSavedReport(req.params.id, req.user);
    res.status(201).json(createdResponse(duplicate, 'Report configuration duplicated'));
  });

  static archiveSavedReport = asyncHandler(async (req, res) => {
    const result = await PricingReportService.archiveSavedReport(req.params.id);
    res.json(successResponse(result, 'Saved report archived'));
  });

  static deleteSavedReport = asyncHandler(async (req, res) => {
    const result = await PricingReportService.deleteSavedReport(req.params.id);
    res.json(successResponse(result, 'Saved report deleted'));
  });

  // ── Archival & Restoration ──
  static archiveRule = asyncHandler(async (req, res) => {
    const rule = await PricingService.archiveRule(req.params.id, req.user);
    res.json(successResponse(rule, 'Pricing rule archived successfully'));
  });

  static restoreRule = asyncHandler(async (req, res) => {
    const rule = await PricingService.restoreRule(req.params.id, req.user);
    res.json(successResponse(rule, 'Pricing rule restored successfully'));
  });

  static deletePermanently = asyncHandler(async (req, res) => {
    const result = await PricingService.deleteRulePermanently(req.params.id, req.user);
    res.json(successResponse(result, 'Pricing rule permanently deleted'));
  });
}
