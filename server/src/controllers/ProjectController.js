import asyncHandler from '../utils/asyncHandler.js';
import { createdResponse, successResponse } from '../utils/apiResponse.js';
import ProjectService from '../services/ProjectService.js';

export const ProjectController = {
  getMetrics: asyncHandler(async (req, res) => {
    const data = await ProjectService.getDashboardMetrics(req.query, req.user);
    res.json(successResponse(data, 'Project dashboard metrics retrieved'));
  }),

  listProjects: asyncHandler(async (req, res) => {
    const data = await ProjectService.listProjects(req.query, req.user);
    res.json(successResponse(data, 'Projects retrieved successfully'));
  }),

  getProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.getProject(req.params.id, req.user);
    res.json(successResponse(data, 'Project details retrieved'));
  }),

  createProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.createProject(req.body, req.user);
    res.status(201).json(createdResponse(data, 'Project created successfully'));
  }),

  updateProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateProject(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Project updated successfully'));
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateStatus(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Project status updated successfully'));
  }),

  // ── MILESTONES & DELIVERABLES ──
  addMilestone: asyncHandler(async (req, res) => {
    const data = await ProjectService.addMilestone(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Milestone created successfully'));
  }),

  updateMilestone: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateMilestone(req.params.id, req.params.milestoneId, req.body, req.user);
    res.json(successResponse(data, 'Milestone updated successfully'));
  }),

  deleteMilestone: asyncHandler(async (req, res) => {
    const data = await ProjectService.deleteMilestone(req.params.id, req.params.milestoneId, req.user);
    res.json(successResponse(data, 'Milestone deleted successfully'));
  }),

  addDeliverable: asyncHandler(async (req, res) => {
    const data = await ProjectService.addDeliverable(req.params.id, req.params.milestoneId, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Deliverable added successfully'));
  }),

  updateDeliverable: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateDeliverable(
      req.params.id,
      req.params.milestoneId,
      req.params.deliverableId,
      req.body,
      req.user
    );
    res.json(successResponse(data, 'Deliverable updated successfully'));
  }),

  // ── TEAM ──
  addTeamMember: asyncHandler(async (req, res) => {
    const data = await ProjectService.addTeamMember(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Team member assigned successfully'));
  }),

  removeTeamMember: asyncHandler(async (req, res) => {
    const data = await ProjectService.removeTeamMember(req.params.id, req.params.userId, req.user);
    res.json(successResponse(data, 'Team member removed'));
  }),

  // ── RISKS ──
  addRisk: asyncHandler(async (req, res) => {
    const data = await ProjectService.addRisk(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Risk logged successfully'));
  }),

  updateRisk: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateRisk(req.params.id, req.params.riskId, req.body, req.user);
    res.json(successResponse(data, 'Risk updated successfully'));
  }),

  resolveRisk: asyncHandler(async (req, res) => {
    const data = await ProjectService.resolveRisk(req.params.id, req.params.riskId, req.body, req.user);
    res.json(successResponse(data, 'Risk marked as resolved'));
  }),

  deleteRisk: asyncHandler(async (req, res) => {
    const data = await ProjectService.deleteRisk(req.params.id, req.params.riskId, req.user);
    res.json(successResponse(data, 'Risk deleted'));
  }),

  // ── DOCUMENTS ──
  addDocument: asyncHandler(async (req, res) => {
    const data = await ProjectService.addDocument(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Document attached successfully'));
  }),

  deleteDocument: asyncHandler(async (req, res) => {
    const data = await ProjectService.deleteDocument(req.params.id, req.params.docId, req.user);
    res.json(successResponse(data, 'Document removed'));
  }),

  // ── COMMENTS ──
  addComment: asyncHandler(async (req, res) => {
    const data = await ProjectService.addComment(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Comment posted'));
  }),

  // ── DUPLICATE, ARCHIVE, RESTORE, BULK ──
  duplicateProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.duplicateProject(req.params.id, req.user);
    res.status(201).json(createdResponse(data, 'Project duplicated as a new draft'));
  }),

  archiveProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.archiveProject(req.params.id, req.user);
    res.json(successResponse(data, 'Project archived successfully'));
  }),

  restoreProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.restoreProject(req.params.id, req.user);
    res.json(successResponse(data, 'Project restored successfully'));
  }),

  bulkOperations: asyncHandler(async (req, res) => {
    const { action, projectIds, ownerId, status } = req.body;
    let data;
    if (action === 'assign_owner') {
      data = await ProjectService.bulkAssignOwner(projectIds, ownerId, req.user);
    } else if (action === 'update_status') {
      data = await ProjectService.bulkUpdateStatus(projectIds, status, req.user);
    } else if (action === 'archive') {
      data = await ProjectService.bulkArchive(projectIds, req.user);
    } else {
      return res.status(400).json({ success: false, message: 'Invalid bulk action' });
    }
    res.json(successResponse(data, `Bulk operation "${action}" completed successfully`));
  }),

  deleteProject: asyncHandler(async (req, res) => {
    const data = await ProjectService.archiveProject(req.params.id, req.user);
    res.json(successResponse(data, 'Project deleted/archived successfully'));
  }),

  // ── ANALYTICS, ALLOCATIONS, DEPENDENCIES, ISSUES, BUDGET/EXPENSES, APPROVALS, CHANGE REQUESTS ──
  getAnalyticsOverview: asyncHandler(async (req, res) => {
    const data = await ProjectService.getAnalyticsOverview(req.query, req.user);
    res.json(successResponse(data, 'Project analytics retrieved successfully'));
  }),

  addAllocation: asyncHandler(async (req, res) => {
    const data = await ProjectService.addAllocation(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Employee allocated to project successfully'));
  }),

  releaseAllocation: asyncHandler(async (req, res) => {
    const data = await ProjectService.releaseAllocation(req.params.id, req.params.userId, req.user);
    res.json(successResponse(data, 'Employee allocation released successfully'));
  }),

  addDependency: asyncHandler(async (req, res) => {
    const data = await ProjectService.addDependency(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Project dependency added successfully'));
  }),

  updateDependency: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateDependency(req.params.id, req.params.depId, req.body, req.user);
    res.json(successResponse(data, 'Project dependency updated successfully'));
  }),

  deleteDependency: asyncHandler(async (req, res) => {
    const data = await ProjectService.deleteDependency(req.params.id, req.params.depId, req.user);
    res.json(successResponse(data, 'Project dependency removed successfully'));
  }),

  addIssue: asyncHandler(async (req, res) => {
    const data = await ProjectService.addIssue(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Project issue logged successfully'));
  }),

  updateIssue: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateIssue(req.params.id, req.params.issueId, req.body, req.user);
    res.json(successResponse(data, 'Project issue updated successfully'));
  }),

  updateBudget: asyncHandler(async (req, res) => {
    const data = await ProjectService.updateBudget(req.params.id, req.body, req.user);
    res.json(successResponse(data, 'Project budget updated successfully'));
  }),

  addExpense: asyncHandler(async (req, res) => {
    const data = await ProjectService.addExpense(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Project expense recorded successfully'));
  }),

  deleteExpense: asyncHandler(async (req, res) => {
    const data = await ProjectService.deleteExpense(req.params.id, req.params.expenseId, req.user);
    res.json(successResponse(data, 'Project expense deleted successfully'));
  }),

  requestApproval: asyncHandler(async (req, res) => {
    const data = await ProjectService.requestApproval(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Approval request submitted successfully'));
  }),

  decideApproval: asyncHandler(async (req, res) => {
    const data = await ProjectService.decideApproval(req.params.id, req.params.approvalId, req.body, req.user);
    res.json(successResponse(data, 'Approval decision recorded successfully'));
  }),

  addChangeRequest: asyncHandler(async (req, res) => {
    const data = await ProjectService.addChangeRequest(req.params.id, req.body, req.user);
    res.status(201).json(createdResponse(data, 'Change request submitted successfully'));
  }),

  reviewChangeRequest: asyncHandler(async (req, res) => {
    const data = await ProjectService.reviewChangeRequest(req.params.id, req.params.requestId, req.body, req.user);
    res.json(successResponse(data, 'Change request reviewed successfully'));
  }),
};

export default ProjectController;
