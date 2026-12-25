import TargetService from '../services/TargetService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createValidationError } from '../utils/apiError.js';
import { successResponse, createdResponse } from '../utils/apiResponse.js';

export class TargetController {
  // Metrics
  static getMetrics = asyncHandler(async (req, res) => {
    const metrics = await TargetService.getDashboardMetrics(req.query, req.user);
    res.json(successResponse(metrics, 'Targets dashboard metrics retrieved successfully'));
  });

  // Target List & Detail
  static getTargets = asyncHandler(async (req, res) => {
    const targets = await TargetService.getTargets(req.query || {}, req.user);
    res.json(successResponse(targets, 'Targets retrieved successfully'));
  });

  static getTargetById = asyncHandler(async (req, res) => {
    const target = await TargetService.getTargetById(req.params.id, req.user);
    res.json(successResponse(target, 'Target details retrieved successfully'));
  });

  // Create & Update
  static createTarget = asyncHandler(async (req, res) => {
    if (!req.body || !req.body.title) {
      throw createValidationError('Target title is required');
    }
    const target = await TargetService.createTarget(req.body, req.user);
    res.status(201).json(createdResponse(target, 'Target created successfully'));
  });

  static updateTarget = asyncHandler(async (req, res) => {
    const updated = await TargetService.updateTarget(req.params.id, req.body, req.user);
    res.json(successResponse(updated, 'Target updated successfully'));
  });

  // Genuine Recalculation against CRM Database Sources
  static recalculate = asyncHandler(async (req, res) => {
    const updated = await TargetService.recalculateTarget(req.params.id, req.user);
    res.json(successResponse(updated, 'Target recalculated against live CRM database records'));
  });

  // Manual Adjustments & Reconciliation
  static submitAdjustment = asyncHandler(async (req, res) => {
    const target = await TargetService.submitManualAdjustment(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(target, 'Manual adjustment submitted successfully'));
  });

  static reviewAdjustment = asyncHandler(async (req, res) => {
    const { decision, reviewNotes } = req.body;
    if (!decision) throw createValidationError('Decision is required');
    const target = await TargetService.reviewAdjustment(req.params.id, req.params.adjustmentId, decision, reviewNotes, req.user);
    res.json(successResponse(target, `Adjustment ${decision} successfully`));
  });

  // Governance & Approvals
  static reviewTarget = asyncHandler(async (req, res) => {
    const { decision, notes } = req.body;
    if (!decision) throw createValidationError('Decision is required');
    const target = await TargetService.reviewTarget(req.params.id, decision, notes, req.user);
    res.json(successResponse(target, `Target review decision "${decision}" recorded successfully`));
  });

  // Recovery Plans & Risk Management
  static addRecoveryPlan = asyncHandler(async (req, res) => {
    const target = await TargetService.addRecoveryPlan(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(target, 'Recovery plan added successfully'));
  });

  static updateRecoveryPlan = asyncHandler(async (req, res) => {
    const { status, notes } = req.body;
    const target = await TargetService.updateRecoveryPlan(req.params.id, req.params.planId, status, notes, req.user);
    res.json(successResponse(target, 'Recovery plan updated successfully'));
  });

  // Allocation & Member Contributions
  static distributeTarget = asyncHandler(async (req, res) => {
    const { distributions } = req.body;
    const target = await TargetService.distributeTarget(req.params.id, distributions, req.user);
    res.json(successResponse(target, 'Target distributed across members successfully'));
  });

  // Comments
  static addComment = asyncHandler(async (req, res) => {
    const { content, isInternal } = req.body;
    const target = await TargetService.addComment(req.params.id, content, isInternal, req.user);
    res.status(201).json(createdResponse(target, 'Comment added successfully'));
  });

  // Lifecycle Actions
  static lifecycleAction = asyncHandler(async (req, res) => {
    const { action, notes } = req.body;
    if (!action) throw createValidationError('Action is required');
    const result = await TargetService.lifecycleAction(req.params.id, action, notes, req.user);
    res.json(successResponse(result, `Action "${action}" completed successfully`));
  });

  // Bulk Operations
  static bulkOperations = asyncHandler(async (req, res) => {
    const result = await TargetService.bulkOperations(req.body, req.user);
    res.json(successResponse(result, 'Bulk operation completed successfully'));
  });
}

export default TargetController;
